// ==============================================================================
// Assessment Configuration & Protected Answer Key Service (Fail-Closed)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';
import { AssessmentVersion, DomainSubject } from '../types';

export interface AssessmentBlueprintInput {
  title: string;
  subject: DomainSubject;
  durationMinutes: number;
  totalMarks: number;
  passPercentage: number;
  practicalMinimumPercentage?: number;
  instructions: string;
  requiresCamera: boolean;
  questionAllocations: {
    questionVersionId: string;
    displayOrder: number;
    marksAllocated: number;
  }[];
}

export interface ProtectedAnswerKeyItem {
  questionVersionId: string;
  correctOptions?: string[];
  solutionNotes?: string;
  referenceCodeOrQuery?: string;
}

export const assessmentConfigService = {
  /**
   * Retrieves an assessment version with bundled questions (RLS-enforced)
   */
  async getAssessmentVersion(versionId: string): Promise<AssessmentVersion | null> {
    assertSupabaseConfigured('assessment retrieval');

    const { data, error } = await supabase
      .from('assessment_versions')
      .select(`
        *,
        assessments(title, subject),
        assessment_questions(
          question_version_id,
          display_order,
          marks_allocated,
          question_versions(*)
        )
      `)
      .eq('id', versionId)
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Assessment version not found or unauthorized.');
    }

    return {
      id: data.id,
      assessmentId: data.assessment_id,
      title: data.assessments?.title || 'Assessment',
      subject: data.assessments?.subject || 'excel',
      versionNumber: data.version_number,
      durationMinutes: data.duration_minutes,
      totalMarks: Number(data.total_marks),
      passPercentage: Number(data.pass_percentage),
      practicalMinimumPercentage: data.practical_minimum_percentage
        ? Number(data.practical_minimum_percentage)
        : undefined,
      instructions: data.instructions,
      requiresCamera: data.requires_camera,
      isPublished: data.is_published,
      questions: data.assessment_questions?.map((aq: any) => ({
        questionVersionId: aq.question_version_id,
        displayOrder: aq.display_order,
        marksAllocated: Number(aq.marks_allocated),
        question: {
          id: aq.question_versions.id,
          questionId: aq.question_versions.question_id,
          versionNumber: aq.question_versions.version_number,
          subject: data.assessments?.subject || 'excel',
          topic: aq.question_versions.prompt.substring(0, 30),
          type: aq.question_versions.type,
          prompt: aq.question_versions.prompt,
          options: aq.question_versions.options,
          datasetUrl: aq.question_versions.dataset_url,
          rubric: aq.question_versions.rubric,
          marks: Number(aq.marks_allocated),
          difficulty: aq.question_versions.difficulty,
          isPublished: aq.question_versions.is_published,
        },
      })),
    };
  },

  /**
   * Validates and freezes an assessment blueprint (Trainer/Admin RLS enforced)
   */
  async createAssessmentBlueprint(input: AssessmentBlueprintInput): Promise<AssessmentVersion> {
    assertSupabaseConfigured('assessment blueprint creation');

    const sumMarks = input.questionAllocations.reduce((acc, q) => acc + q.marksAllocated, 0);
    if (Math.abs(sumMarks - input.totalMarks) > 0.01) {
      throw new Error(
        `Blueprint marks validation failed: Sum of question marks (${sumMarks}) must equal total marks (${input.totalMarks}).`
      );
    }
    if (input.durationMinutes < 5) {
      throw new Error('Assessment duration must be at least 5 minutes.');
    }
    if (input.passPercentage < 0 || input.passPercentage > 100) {
      throw new Error('Pass percentage must be between 0 and 100.');
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      throw new Error('Authentication required.');
    }

    const { data: asmt, error: asmtErr } = await supabase
      .from('assessments')
      .insert({
        title: input.title,
        subject: input.subject,
        created_by: userData.user.id,
      })
      .select()
      .single();

    if (asmtErr) throw new Error(asmtErr.message);

    const { data: ver, error: verErr } = await supabase
      .from('assessment_versions')
      .insert({
        assessment_id: asmt.id,
        version_number: 1,
        duration_minutes: input.durationMinutes,
        total_marks: input.totalMarks,
        pass_percentage: input.passPercentage,
        practical_minimum_percentage: input.practicalMinimumPercentage,
        instructions: input.instructions,
        requires_camera: input.requiresCamera,
        is_published: true,
        published_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (verErr) throw new Error(verErr.message);

    const questionRows = input.questionAllocations.map((qa) => ({
      assessment_version_id: ver.id,
      question_version_id: qa.questionVersionId,
      display_order: qa.displayOrder,
      marks_allocated: qa.marksAllocated,
    }));

    const { error: linkErr } = await supabase.from('assessment_questions').insert(questionRows);
    if (linkErr) throw new Error(linkErr.message);

    return {
      id: ver.id,
      assessmentId: asmt.id,
      title: input.title,
      subject: input.subject,
      versionNumber: 1,
      durationMinutes: input.durationMinutes,
      totalMarks: input.totalMarks,
      passPercentage: input.passPercentage,
      practicalMinimumPercentage: input.practicalMinimumPercentage,
      instructions: input.instructions,
      requiresCamera: input.requiresCamera,
      isPublished: true,
    };
  },

  /**
   * Retrieves protected answer key for authorized trainers/admins ONLY (DB RLS enforced)
   */
  async getProtectedAnswerKey(questionVersionId: string): Promise<ProtectedAnswerKeyItem | null> {
    assertSupabaseConfigured('protected answer key retrieval');

    const { data, error } = await supabase
      .from('protected_answer_keys')
      .select('*')
      .eq('question_version_id', questionVersionId)
      .single();

    if (error) {
      throw new Error(`Access denied or unavailable: ${error.message}`);
    }
    if (!data) return null;

    return {
      questionVersionId: data.question_version_id,
      correctOptions: data.correct_options,
      solutionNotes: data.solution_notes,
      referenceCodeOrQuery: data.reference_code_or_query,
    };
  },
};
