// ==============================================================================
// Question Bank Service: Versioned Repository (Fail-Closed & Staff-Scoped)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';
import { QuestionVersion, DomainSubject, QuestionType, DifficultyLevel } from '../types';

export interface CreateQuestionInput {
  subject: DomainSubject;
  topic: string;
  type: QuestionType;
  prompt: string;
  options?: { id: string; label: string }[];
  correctOptions?: string[];
  rubric?: any[];
  marks: number;
  difficulty: DifficultyLevel;
  expectedTimeMinutes?: number;
  datasetUrl?: string;
  solutionNotes?: string;
}

export const questionBankService = {
  /**
   * Retrieves published question versions (RLS restricts students to active/released attempts)
   */
  async getQuestions(subject?: DomainSubject): Promise<QuestionVersion[]> {
    assertSupabaseConfigured('question bank retrieval');

    let query = supabase
      .from('question_versions')
      .select('*, questions!inner(subject, topic)')
      .eq('is_published', true);

    if (subject) {
      query = query.eq('questions.subject', subject);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    return (data || []).map((item: any) => ({
      id: item.id,
      questionId: item.question_id,
      versionNumber: item.version_number,
      subject: item.questions?.subject || 'excel',
      topic: item.questions?.topic || 'General',
      type: item.type,
      prompt: item.prompt,
      options: item.options,
      datasetUrl: item.dataset_url,
      rubric: item.rubric,
      marks: Number(item.marks),
      difficulty: item.difficulty,
      expectedTimeMinutes: item.expected_time_minutes,
      isPublished: item.is_published,
    }));
  },

  /**
   * Publishes a new immutable question version (Trainer/Admin RLS enforced)
   */
  async publishQuestion(input: CreateQuestionInput): Promise<QuestionVersion> {
    assertSupabaseConfigured('question publication');

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      throw new Error('Authentication required to author questions.');
    }

    const { data: qData, error: qError } = await supabase
      .from('questions')
      .insert({
        subject: input.subject,
        topic: input.topic,
        created_by: userData.user.id,
      })
      .select()
      .single();

    if (qError) throw new Error(qError.message);

    const { data: vData, error: vError } = await supabase
      .from('question_versions')
      .insert({
        question_id: qData.id,
        version_number: 1,
        type: input.type,
        prompt: input.prompt,
        options: input.options || [],
        dataset_url: input.datasetUrl,
        rubric: input.rubric,
        marks: input.marks,
        difficulty: input.difficulty,
        expected_time_minutes: input.expectedTimeMinutes,
        is_published: true,
        published_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (vError) throw new Error(vError.message);

    if (input.correctOptions || input.solutionNotes) {
      const { error: keyErr } = await supabase.from('protected_answer_keys').insert({
        question_version_id: vData.id,
        correct_options: input.correctOptions || [],
        solution_notes: input.solutionNotes,
      });
      if (keyErr) throw new Error(keyErr.message);
    }

    return {
      id: vData.id,
      questionId: qData.id,
      versionNumber: 1,
      subject: input.subject,
      topic: input.topic,
      type: input.type,
      prompt: input.prompt,
      options: input.options,
      datasetUrl: input.datasetUrl,
      rubric: input.rubric,
      marks: input.marks,
      difficulty: input.difficulty,
      isPublished: true,
    };
  },
};
