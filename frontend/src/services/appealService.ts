// ==============================================================================
// Appeal Service: Student Academic Re-evaluation Engine (Fail-Closed)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';
import { AppealItem, AppealStatus } from '../types';

export interface SubmitAppealInput {
  attemptId: string;
  studentId: string;
  reason: string;
}

export interface ResolveAppealInput {
  appealId: string;
  decidedBy: string;
  status: 'resolved' | 'rejected';
  revisedMarks?: number;
  findingNotes: string;
}

export const appealService = {
  /**
   * Retrieves appeals permitted by RLS (own appeals for student; all for reviewer/admin)
   */
  async getAppeals(): Promise<AppealItem[]> {
    assertSupabaseConfigured('appeals lookup');

    const { data, error } = await supabase
      .from('appeals')
      .select(`
        *,
        attempts(
          student_id,
          assessment_versions(
            assessments(title)
          )
        ),
        profiles(display_name)
      `)
      .order('submitted_at', { ascending: false });

    if (error) throw new Error(error.message);

    return (data || []).map((a: any) => ({
      id: a.id,
      attemptId: a.attempt_id,
      studentId: a.student_id,
      studentName: a.profiles?.display_name || 'Candidate',
      assessmentTitle: a.attempts?.assessment_versions?.assessments?.title || 'Assessment',
      reason: a.reason,
      status: a.status as AppealStatus,
      submittedAt: a.submitted_at,
      closedAt: a.closed_at,
    }));
  },

  /**
   * Submits an academic appeal for a released attempt
   */
  async submitAppeal(input: SubmitAppealInput): Promise<AppealItem> {
    assertSupabaseConfigured('appeal submission');

    if (input.reason.trim().length < 10) {
      throw new Error('Appeal justification must be at least 10 characters.');
    }

    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData.user) {
      throw new Error('Authentication required.');
    }

    const { data, error } = await supabase
      .from('appeals')
      .insert({
        attempt_id: input.attemptId,
        student_id: authData.user.id,
        reason: input.reason.trim(),
        status: 'submitted',
      })
      .select()
      .single();

    if (error) throw new Error(error.message);

    return {
      id: data.id,
      attemptId: data.attempt_id,
      studentId: data.student_id,
      assessmentTitle: 'Assessment Appeal',
      reason: data.reason,
      status: data.status as AppealStatus,
      submittedAt: data.submitted_at,
    };
  },

  /**
   * Resolves an appeal (Reviewer/Admin RLS enforced)
   */
  async resolveAppeal(input: ResolveAppealInput): Promise<boolean> {
    assertSupabaseConfigured('appeal resolution');

    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData.user) {
      throw new Error('Authentication required.');
    }

    const { error: updErr } = await supabase
      .from('appeals')
      .update({
        status: input.status,
        closed_at: new Date().toISOString(),
      })
      .eq('id', input.appealId);

    if (updErr) throw new Error(updErr.message);

    const { error: decErr } = await supabase.from('appeal_decisions').insert({
      appeal_id: input.appealId,
      decided_by: authData.user.id,
      previous_marks: 0,
      revised_marks: input.revisedMarks ?? 0,
      finding_notes: input.findingNotes,
    });

    if (decErr) throw new Error(decErr.message);
    return true;
  },
};
