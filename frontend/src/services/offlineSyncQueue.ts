// ==============================================================================
// Offline-Resilient Response Sync Queue
// Project: Student Assessment Platform (DataSpace Academy)
// Stage: Stage 3b - Timed Assessments, Autosave & Receipts
// Constraints: Local-only answers are NEVER labeled Saved (BR-008, AC-007).
//              Retry queue flushes automatically on network reconnect.
// ==============================================================================

import { apiService } from './apiService';

export interface QueuedResponse {
  attemptId: string;
  questionVersionId: string;
  revisionId: number;
  payload: any;
  queuedAt: number;
}

export type SyncStatusListener = (status: {
  isOnline: boolean;
  pendingCount: number;
  lastAcknowledgedRevision: number | null;
  lastSyncError: string | null;
}) => void;

export class OfflineSyncQueue {
  private queueKey: string;
  private pendingQueue: QueuedResponse[] = [];
  private isSyncing: boolean = false;
  private isOnline: boolean = navigator.onLine;
  private listeners: Set<SyncStatusListener> = new Set();
  private lastAcknowledgedRevision: number | null = null;
  private lastSyncError: string | null = null;

  constructor(attemptId: string) {
    this.queueKey = `dataspace_sync_queue_${attemptId}`;
    this.loadPersistedQueue();

    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
  }

  public destroy() {
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
    this.listeners.clear();
  }

  public subscribe(listener: SyncStatusListener): () => void {
    this.listeners.add(listener);
    this.notify();
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const status = {
      isOnline: this.isOnline,
      pendingCount: this.pendingQueue.length,
      lastAcknowledgedRevision: this.lastAcknowledgedRevision,
      lastSyncError: this.lastSyncError,
    };
    this.listeners.forEach((fn) => fn(status));
  }

  private handleOnline = () => {
    this.isOnline = true;
    this.lastSyncError = null;
    this.notify();
    this.flushQueue();
  };

  private handleOffline = () => {
    this.isOnline = false;
    this.notify();
  };

  private loadPersistedQueue() {
    const raw = localStorage.getItem(this.queueKey);
    if (raw) {
      try {
        this.pendingQueue = JSON.parse(raw);
      } catch {
        this.pendingQueue = [];
      }
    }
  }

  private persistQueue() {
    localStorage.setItem(this.queueKey, JSON.stringify(this.pendingQueue));
  }

  /**
   * Enqueues a candidate response edit with monotonic revision ID
   */
  public enqueue(attemptId: string, questionVersionId: string, revisionId: number, payload: any) {
    // Replace older pending edit for the same question if present
    const filtered = this.pendingQueue.filter(
      (item) => !(item.attemptId === attemptId && item.questionVersionId === questionVersionId)
    );

    filtered.push({
      attemptId,
      questionVersionId,
      revisionId,
      payload,
      queuedAt: Date.now(),
    });

    this.pendingQueue = filtered;
    this.persistQueue();
    this.notify();

    if (this.isOnline) {
      this.flushQueue();
    }
  }

  /**
   * Flushes queued answers to server
   */
  public async flushQueue() {
    if (this.isSyncing || this.pendingQueue.length === 0 || !this.isOnline) {
      return;
    }

    this.isSyncing = true;

    try {
      while (this.pendingQueue.length > 0 && this.isOnline) {
        const item = this.pendingQueue[0];
        try {
          const res = await apiService.saveResponse(
            item.attemptId,
            item.questionVersionId,
            item.revisionId,
            item.payload
          );

          if (res.status === 'acknowledged') {
            this.lastAcknowledgedRevision = item.revisionId;
            this.lastSyncError = null;
            this.pendingQueue.shift(); // Remove acknowledged item
            this.persistQueue();
            this.notify();
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Network sync error';
          this.lastSyncError = msg;
          this.notify();
          break; // Stop loop and retry later
        }
      }
    } finally {
      this.isSyncing = false;
      this.notify();
    }
  }

  public getPendingCount(): number {
    return this.pendingQueue.length;
  }
}
