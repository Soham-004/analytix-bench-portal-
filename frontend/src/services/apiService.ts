// ==============================================================================
// API Client Service: Server-Authoritative RPC Invocation (Fail-Closed)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// Security Invariant:
//   - Zero simulated successes or mock fallbacks in production/runtime.
//   - Requires verified Supabase Auth session and backend RPC acknowledgment.
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';

export interface StartAttemptResult {
  attempt_id: string;
  assignment_id: string;
  student_id: string;
  assessment_version_id: string;
  status: string;
  started_at: string;
  server_deadline: string;
  duration_minutes: number;
  is_existing_attempt: boolean;
  saved_responses: any[];
}

export interface SaveResponseResult {
  status: 'acknowledged';
  attempt_id: string;
  question_version_id: string;
  revision_id: number;
  server_timestamp: string;
}

export interface SubmitAttemptResult {
  receipt_number: string;
  attempt_id: string;
  submitted_at: string;
  verification_hmac: string;
  answered_count: number;
  total_count: number;
  is_duplicate: boolean;
}

async function requireAuthenticatedSession(): Promise<void> {
  assertSupabaseConfigured('server RPC operation');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Authentication required: Active session missing or expired.');
  }
}

export const apiService = {
  /**
   * Idempotently starts or resumes an examination attempt via server RPC
   */
  async startAttempt(assignmentId: string, idempotencyKey: string): Promise<StartAttemptResult> {
    await requireAuthenticatedSession();
    const { data, error } = await supabase.rpc('start_attempt', {
      p_assignment_id: assignmentId,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return data as StartAttemptResult;
  },

  /**
   * Autosaves candidate response with monotonic revision tracking via server RPC
   */
  async saveResponse(
    attemptId: string,
    questionVersionId: string,
    revisionId: number,
    payload: any
  ): Promise<SaveResponseResult> {
    await requireAuthenticatedSession();
    const { data, error } = await supabase.rpc('save_response', {
      p_attempt_id: attemptId,
      p_question_version_id: questionVersionId,
      p_revision_id: revisionId,
      p_payload: payload,
    });
    if (error) throw new Error(error.message);
    return data as SaveResponseResult;
  },

  /**
   * Submits candidate examination atomically, freezes answers, and triggers MCQ auto-marking
   */
  async submitAttempt(attemptId: string, idempotencyKey: string): Promise<SubmitAttemptResult> {
    await requireAuthenticatedSession();
    const { data, error } = await supabase.rpc('submit_attempt', {
      p_attempt_id: attemptId,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return data as SubmitAttemptResult;
  },

  /**
   * Commits trainer rubric score for theory short-answer or practical file
   */
  async submitGrade(
    attemptId: string,
    questionVersionId: string,
    earnedMarks: number,
    rubricScores: any[],
    feedback: string
  ) {
    await requireAuthenticatedSession();
    const { data, error } = await supabase.rpc('submit_grade', {
      p_attempt_id: attemptId,
      p_question_version_id: questionVersionId,
      p_earned_marks: earnedMarks,
      p_rubric_scores: rubricScores,
      p_feedback: feedback,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  /**
   * Two-Gate Result Release execution by Administrator
   */
  async releaseResults(attemptId: string) {
    await requireAuthenticatedSession();
    const { data, error } = await supabase.rpc('release_results', {
      p_attempt_id: attemptId,
    });
    if (error) throw new Error(error.message);
    return data;
  },
};
