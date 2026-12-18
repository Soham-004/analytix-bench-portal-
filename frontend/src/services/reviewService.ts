// ==============================================================================
// Human Review Service: Academic Integrity Review Engine (Fail-Closed)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';
import { ReviewDecision, MonitoringEventItem } from '../types';

export interface SubmitReviewInput {
  attemptId: string;
  reviewerId?: string;
  decision: ReviewDecision;
  narrativeReason: string;
  policyVersion?: string;
}

export interface AssignedProctoringReviewItem {
  id: string;
  attemptId: string;
  examinationId: string;
  violationType: string;
  description: string;
  occurredAt: string;
  warningNumber: number;
  decision?: ReviewDecision;
  decidedAt?: string;
}

export interface ActiveReviewerOption {
  id: string;
  displayName: string;
}

export interface ProctoringAssignmentCandidate {
  attemptId: string;
  studentId: string;
  examinationId: string;
  status: string;
  assignedReviewerId?: string;
}

export const reviewService = {
  async getActiveReviewerOptions(): Promise<ActiveReviewerOption[]> {
    assertSupabaseConfigured('reviewer assignment options');
    const { data, error } = await supabase.from('profiles')
      .select('id,display_name').eq('role', 'reviewer').eq('is_active', true)
      .order('display_name', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map((row: any) => ({ id: row.id, displayName: row.display_name }));
  },

  async getProctoringAssignmentCandidates(): Promise<ProctoringAssignmentCandidate[]> {
    assertSupabaseConfigured('proctoring reviewer assignment queue');
    const { data: violationRows, error: violationsError } = await supabase
      .from('proctoring_violations').select('attempt_id').order('occurred_at', { ascending: false });
    if (violationsError) throw new Error(violationsError.message);
    const attemptIds = [...new Set((violationRows || []).map((row: any) => row.attempt_id))];
    if (attemptIds.length === 0) return [];
    const { data, error } = await supabase.from('examination_attempts')
      .select('id,student_id,examination_id,status,assigned_reviewer_id').in('id', attemptIds)
      .order('submitted_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((row: any) => ({
      attemptId: row.id,
      studentId: row.student_id,
      examinationId: row.examination_id,
      status: row.status,
      assignedReviewerId: row.assigned_reviewer_id || undefined,
    }));
  },

  async assignAttemptToReviewer(attemptId: string, reviewerId: string | null, examinationAttempt = false): Promise<void> {
    assertSupabaseConfigured('attempt reviewer assignment');
    const { error } = await supabase.rpc('admin_assign_attempt_reviewer', {
      p_attempt_id: attemptId,
      p_reviewer_id: reviewerId,
      p_examination_attempt: examinationAttempt,
    });
    if (error) throw new Error(error.message);
  },

  /** Returns only rows made visible by the assigned-reviewer RLS policy. */
  async getAssignedProctoringQueue(): Promise<AssignedProctoringReviewItem[]> {
    assertSupabaseConfigured('assigned proctoring review queue');
    const [{ data: violations, error: violationError }, { data: reviews, error: reviewError }] = await Promise.all([
      supabase.from('proctoring_violations')
        .select('id,attempt_id,examination_id,violation_type,description,occurred_at,warning_number')
        .order('occurred_at', { ascending: false }),
      supabase.from('proctoring_reviews').select('attempt_id,decision,decided_at'),
    ]);
    if (violationError) throw new Error(violationError.message);
    if (reviewError) throw new Error(reviewError.message);

    const decisions = new Map((reviews || []).map((row: any) => [row.attempt_id, row]));
    return (violations || []).map((row: any) => {
      const review = decisions.get(row.attempt_id);
      return {
        id: row.id,
        attemptId: row.attempt_id,
        examinationId: row.examination_id,
        violationType: row.violation_type,
        description: row.description,
        occurredAt: row.occurred_at,
        warningNumber: Number(row.warning_number),
        decision: review?.decision,
        decidedAt: review?.decided_at,
      };
    });
  },

  async submitAssignedProctoringDecision(input: SubmitReviewInput): Promise<void> {
    assertSupabaseConfigured('assigned proctoring review decision');
    if (input.narrativeReason.trim().length < 10) {
      throw new Error('A written review reason of at least 10 characters is required.');
    }
    const { error } = await supabase.rpc('submit_proctoring_review', {
      p_attempt_id: input.attemptId,
      p_decision: input.decision,
      p_narrative_reason: input.narrativeReason.trim(),
      p_policy_version: input.policyVersion || '1.0',
    });
    if (error) throw new Error(error.message);
  },
  /**
   * Retrieves monitoring timeline events for an attempt (Reviewer/Admin RLS enforced)
   */
  async getAttemptTimeline(attemptId: string): Promise<MonitoringEventItem[]> {
    assertSupabaseConfigured('monitoring timeline lookup');

    const { data, error } = await supabase
      .from('monitoring_events')
      .select('*')
      .eq('attempt_id', attemptId)
      .order('sequence_number', { ascending: true });

    if (error) throw new Error(error.message);

    return (data || []).map((d: any) => ({
      id: d.id,
      attemptId: d.attempt_id,
      sequenceNumber: d.sequence_number,
      eventType: d.event_type,
      clientTimestamp: d.client_timestamp,
      durationSeconds: Number(d.duration_seconds),
      confidence: d.confidence ? Number(d.confidence) : undefined,
      metadata: d.metadata_json,
    }));
  },

  /**
   * Submits a human review determination via server-authoritative RPC
   */
  async submitReviewDecision(input: SubmitReviewInput): Promise<boolean> {
    assertSupabaseConfigured('monitoring review determination');

    if (input.narrativeReason.trim().length < 10) {
      throw new Error('Mandatory written narrative must be at least 10 characters.');
    }

    const { error } = await supabase.rpc('submit_monitoring_review', {
      p_attempt_id: input.attemptId,
      p_decision: input.decision,
      p_narrative_reason: input.narrativeReason.trim(),
      p_policy_version: input.policyVersion || '1.0',
    });

    if (error) throw new Error(error.message);
    return true;
  },
};
