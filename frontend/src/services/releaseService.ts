// ==============================================================================
// Result Release Service: Two-Gate Result Publication Controller (Fail-Closed)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';
import { StudentAttempt } from '../types';

export interface ReleaseVerificationResult {
  canRelease: boolean;
  gate1Passed: boolean;
  gate2Passed: boolean;
  gate1Message: string;
  gate2Message: string;
}

export const releaseService = {
  /** Lists attempts visible to the administrator; release eligibility is rechecked by PostgreSQL. */
  async getReleaseCandidates(): Promise<StudentAttempt[]> {
    assertSupabaseConfigured('result release queue');
    const { data, error } = await supabase
      .from('attempts')
      .select(`
        id, assignment_id, student_id, assessment_version_id, started_at, deadline_at,
        submitted_at, status, grading_status, review_status, assigned_reviewer_id, is_released, released_at,
        profiles!attempts_student_id_fkey(display_name),
        assessment_versions(total_marks, pass_percentage, assessments(title)),
        result_releases(total_earned_marks, total_max_marks, percentage, is_passed)
      `)
      .order('submitted_at', { ascending: false });
    if (error) throw new Error(error.message);

    return (data || []).map((row: any) => {
      const release = Array.isArray(row.result_releases) ? row.result_releases[0] : row.result_releases;
      return {
        id: row.id,
        assignmentId: row.assignment_id,
        studentId: row.student_id,
        studentName: row.profiles?.display_name || 'Student',
        assessmentVersionId: row.assessment_version_id,
        assessmentTitle: row.assessment_versions?.assessments?.title || 'Assessment',
        startedAt: row.started_at,
        deadlineAt: row.deadline_at,
        submittedAt: row.submitted_at || undefined,
        status: row.status,
        gradingStatus: row.grading_status,
        reviewStatus: row.review_status,
        assignedReviewerId: row.assigned_reviewer_id || undefined,
        isReleased: row.is_released,
        releasedAt: row.released_at || undefined,
        totalEarnedMarks: release?.total_earned_marks == null ? undefined : Number(release.total_earned_marks),
        totalMaxMarks: release?.total_max_marks == null ? Number(row.assessment_versions?.total_marks || 0) : Number(release.total_max_marks),
        percentage: release?.percentage == null ? undefined : Number(release.percentage),
        isPassed: release?.is_passed,
      } as StudentAttempt;
    });
  },

  /**
   * Verifies both quality gates for an attempt (UI preview; enforced in DB RPC)
   */
  verifyReleaseGates(attempt: StudentAttempt): ReleaseVerificationResult {
    const gate1Passed = attempt.gradingStatus === 'marked';
    const gate1Message = gate1Passed
      ? 'Gate 1 Cleared: Objective and manual rubric scoring completed.'
      : 'Gate 1 Blocked: Rubric evaluation is still pending in trainer queue.';

    const isClean = attempt.reviewStatus === 'not_flagged';
    const isCleared = attempt.reviewStatus === 'cleared' || attempt.reviewStatus === 'caution_noted';
    const gate2Passed = isClean || isCleared;

    let gate2Message = 'Gate 2 Cleared: No monitoring flags detected.';
    if (!isClean) {
      if (isCleared) {
        gate2Message = 'Gate 2 Cleared: Monitoring flags reviewed and approved by integrity auditor.';
      } else {
        gate2Message = 'Gate 2 Blocked: Integrity review is pending reviewer determination or escalated.';
      }
    }

    return {
      canRelease: gate1Passed && gate2Passed && !attempt.isReleased,
      gate1Passed,
      gate2Passed,
      gate1Message,
      gate2Message,
    };
  },

  /**
   * Publishes assessment results via Administrator-only SECURITY DEFINER RPC
   */
  async executeRelease(attemptId: string): Promise<boolean> {
    assertSupabaseConfigured('result release');
    const { error } = await supabase.rpc('release_results', {
      p_attempt_id: attemptId,
    });
    if (error) throw new Error(error.message);
    return true;
  },
};
