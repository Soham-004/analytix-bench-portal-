// ==============================================================================
// Assessment Engine: Lifecycle, Autosave, Timers & Idempotent Submission
// Project: Student Assessment Platform (DataSpace Academy)
// Stage: Stage 3b - Timed Assessments, Autosave & Receipts
// ==============================================================================

import { apiService, SubmitAttemptResult, StartAttemptResult } from './apiService';
import { OfflineSyncQueue } from './offlineSyncQueue';

export interface AssessmentSessionState {
  attemptId: string;
  assignmentId: string;
  studentId: string;
  deadlineIso: string;
  remainingSeconds: number;
  isExpired: boolean;
  isSubmitted: boolean;
  receipt: SubmitAttemptResult | null;
}

export class AssessmentEngine {
  private attemptId: string;
  private assignmentId: string;
  private deadlineIso: string;
  private syncQueue: OfflineSyncQueue;
  private revisionMap: Map<string, number> = new Map();

  constructor(attemptId: string, assignmentId: string, deadlineIso: string) {
    this.attemptId = attemptId;
    this.assignmentId = assignmentId;
    this.deadlineIso = deadlineIso;
    this.syncQueue = new OfflineSyncQueue(attemptId);
  }

  public getSyncQueue(): OfflineSyncQueue {
    return this.syncQueue;
  }

  public getRemainingSeconds(): number {
    const deadlineMs = new Date(this.deadlineIso).getTime();
    const nowMs = Date.now();
    return Math.max(0, Math.floor((deadlineMs - nowMs) / 1000));
  }

  public isDeadlineExpired(): boolean {
    return this.getRemainingSeconds() <= 0;
  }

  /**
   * Records candidate answer change and delegates to sync queue
   */
  public recordAnswer(questionVersionId: string, payload: any): number {
    const currentRev = this.revisionMap.get(questionVersionId) || 0;
    const nextRev = currentRev + 1;
    this.revisionMap.set(questionVersionId, nextRev);

    this.syncQueue.enqueue(this.attemptId, questionVersionId, nextRev, payload);
    return nextRev;
  }

  /**
   * Atomically submits attempt and generates receipt
   */
  public async submit(): Promise<SubmitAttemptResult> {
    // Flush any pending queue items first
    await this.syncQueue.flushQueue();

    const idempotencyKey = `sub_${this.attemptId}`;
    const receipt = await apiService.submitAttempt(this.attemptId, idempotencyKey);
    return receipt;
  }

  public destroy() {
    this.syncQueue.destroy();
  }
}
