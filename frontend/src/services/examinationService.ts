// ==============================================================================
// Examination, Assessment & Proctoring Service (Supabase Server-Authoritative)
// Project: Analytix Bench Portal (EdTech Management Platform)
// Security Invariant:
//   - Fail-closed when Supabase is unconfigured or unavailable.
//   - Answer keys (`is_correct`) are NEVER fetched or sent to students.
//   - Timing, deadline enforcement, MCQ evaluation, and warning counters are
//     authoritative in PostgreSQL SECURITY DEFINER RPCs.
// ==============================================================================

import { supabase, isConfigured, assertSupabaseConfigured } from './supabase';

export interface QuestionOption {
  label: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface ExaminationQuestion {
  id: string;
  questionText: string;
  marks: number;
  questionOrder: number;
  options: QuestionOption[];
  correctAnswer?: 'A' | 'B' | 'C' | 'D'; // Staff-only; NEVER populated for students
}

export type ProctoringSensitivity = 'low' | 'medium' | 'high';

export interface ProctoringConfig {
  cameraMonitoringEnabled: boolean;
  deviceDetectionEnabled: boolean;
  fullscreenMonitoringEnabled: boolean;
  maxWarnings: number; // Default 3 shared across camera + browser violations
  headMovementSensitivity: ProctoringSensitivity;
  yawThresholdDeg: number;
  pitchThresholdDeg: number;
  persistenceMs: number;
  cooldownMs: number;
  autoSubmitOnWarningLimit: boolean;
}

export function getThresholdsForSensitivity(sensitivity: ProctoringSensitivity): {
  yawThresholdDeg: number;
  pitchThresholdDeg: number;
  persistenceMs: number;
} {
  if (sensitivity === 'high') {
    return { yawThresholdDeg: 16, pitchThresholdDeg: 14, persistenceMs: 1300 };
  }
  if (sensitivity === 'low') {
    return { yawThresholdDeg: 30, pitchThresholdDeg: 25, persistenceMs: 2500 };
  }
  return { yawThresholdDeg: 22, pitchThresholdDeg: 18, persistenceMs: 1800 };
}

export const DEFAULT_PROCTORING_CONFIG: ProctoringConfig = {
  cameraMonitoringEnabled: true,
  deviceDetectionEnabled: true,
  fullscreenMonitoringEnabled: true,
  maxWarnings: 3,
  headMovementSensitivity: 'medium',
  yawThresholdDeg: 22,
  pitchThresholdDeg: 18,
  persistenceMs: 1800,
  cooldownMs: 7000,
  autoSubmitOnWarningLimit: true,
};

export interface ExaminationSet {
  id: string;
  trainerId: string;
  trainerName: string;
  courseId: string;
  courseName: string;
  sectionId?: string;
  sectionName?: string;
  title: string;
  scheduledDate: string; // YYYY-MM-DD
  startTime: string;     // HH:MM
  durationMinutes: number;
  totalMarks: number;
  instructions: string;
  status: 'draft' | 'scheduled' | 'live' | 'completed' | 'published';
  resultsReleasePolicy: 'immediately' | 'after_window_close';
  proctoringConfig?: ProctoringConfig;
  questions: ExaminationQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface QuestionEvaluationItem {
  questionId: string;
  questionText: string;
  marksAssigned: number;
  marksObtained: number;
  selectedOptionLabel?: 'A' | 'B' | 'C' | 'D';
  correctOptionLabel?: 'A' | 'B' | 'C' | 'D';
  isCorrect: boolean;
  options: QuestionOption[];
  manualOverrideMarks?: number;
  overrideReason?: string;
  overriddenBy?: string;
  overriddenAt?: string;
}

export type SubmissionReason = 'normal' | 'warning_limit' | 'time_expired';

export interface StudentExamSubmission {
  id: string;
  attemptId?: string;
  examinationId: string;
  examinationTitle: string;
  courseId: string;
  courseName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  startedAt: string;
  submittedAt: string;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  evaluationStatus: 'evaluated' | 'pending';
  submissionReason?: SubmissionReason;
  warningsCount?: number;
  maxWarnings?: number;
  answers: QuestionEvaluationItem[];
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
}

export interface StudentReportRow {
  studentId: string;
  studentName: string;
  studentEmail: string;
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  result: 'Pass' | 'Fail' | 'Not Submitted';
  submittedAt?: string;
}

export interface ExaminationReport {
  id: string;
  trainerId: string;
  trainerName: string;
  courseId: string;
  courseName: string;
  examinationId: string;
  examinationName: string;
  examinationDate: string;
  reportTitle: string;
  totalStudents: number;
  submittedCount: number;
  unsubmittedCount: number;
  highestMarks: number;
  lowestMarks: number;
  averageMarks: number;
  passCount: number;
  failCount: number;
  passPercentage: number;
  studentRows: StudentReportRow[];
  generatedAt: string;
}

// Legacy key constant retained for specification reference (never used for authoritative exam data)
export const REPORTS_STORAGE_KEY = 'axiom_shared_examination_reports_v1';
const MASTER_EXAM_SCHEDULE_KEY = 'analytix_master_exam_schedule_v2';

// Authoritative authenticated profile resolver (fail-closed)
async function getVerifiedProfile(): Promise<{
  id: string;
  role: string;
  displayName: string;
  email: string;
  isActive: boolean;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
} | null> {
  if (!isConfigured) return null;
  const { data: userData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !userData.user) return null;

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userData.user.id)
    .single();
  if (profErr || !profile) return null;

  return {
    id: profile.id,
    role: profile.role,
    displayName: profile.display_name,
    email: profile.email,
    isActive: profile.is_active !== false,
    assignedTrainerId: profile.assigned_trainer_id || undefined,
    assignedTrainerName: profile.assigned_trainer_name || undefined,
  };
}

async function assertUnlockedAccount(): Promise<string | null> {
  if (!isConfigured) {
    return 'Service Unavailable: Supabase backend is not configured.';
  }
  const prof = await getVerifiedProfile();
  if (!prof) {
    return 'Authentication required: Active verified session missing.';
  }
  if (!prof.isActive) {
    return 'Account Locked: Your portal access has been restricted by an Administrator.';
  }
  return null;
}

export async function getExamSessionRole(): Promise<string | null> {
  const prof = await getVerifiedProfile();
  return prof?.isActive ? prof.role : null;
}

// ------------------------------------------------------------------------------
// Public Examination Sets API (Supabase Authoritative)
// ------------------------------------------------------------------------------

export async function getAllExaminationSets(trainerId?: string): Promise<ExaminationSet[]> {
  assertSupabaseConfigured('examination sets query');
  const prof = await getVerifiedProfile();
  if (!prof || !prof.isActive) {
    throw new Error('Authentication required.');
  }

  let query = supabase
    .from('examination_sets')
    .select('*, courses(name), profiles!examination_sets_trainer_id_fkey(display_name)')
    .order('created_at', { ascending: false });

  if (trainerId && prof.role === 'trainer') {
    query = query.eq('trainer_id', prof.id);
  }

  const { data: sets, error } = await query;
  if (error) throw new Error(error.message);

  const isStaff = prof.role === 'trainer' || prof.role === 'admin';
  const results: ExaminationSet[] = [];

  for (const row of sets || []) {
    let questions: ExaminationQuestion[] = [];

    if (isStaff) {
      const { data: qRows } = await supabase
        .from('examination_questions')
        .select('id, question_text, marks, question_order, question_options(option_label, option_text, is_correct)')
        .eq('examination_id', row.id)
        .order('question_order', { ascending: true });

      questions = (qRows || []).map((q: any) => {
        const opts: QuestionOption[] = (q.question_options || [])
          .sort((a: any, b: any) => a.option_label.localeCompare(b.option_label))
          .map((o: any) => ({ label: o.option_label, text: o.option_text }));
        const correctOpt = (q.question_options || []).find((o: any) => o.is_correct);
        return {
          id: q.id,
          questionText: q.question_text,
          marks: Number(q.marks),
          questionOrder: q.question_order,
          options: opts,
          correctAnswer: correctOpt?.option_label,
        };
      });
    } else {
      // Students ONLY receive sanitized questions via SECURITY DEFINER RPC (zero is_correct exposure)
      const { data: sanRows } = await supabase.rpc('get_sanitized_exam_questions', {
        p_examination_id: row.id,
      });
      if (Array.isArray(sanRows)) {
        questions = sanRows.map((q: any) => ({
          id: q.id,
          questionText: q.questionText,
          marks: Number(q.marks),
          questionOrder: q.questionOrder,
          options: q.options || [],
        }));
      }
    }

    results.push({
      id: row.id,
      trainerId: row.trainer_id,
      trainerName: row.profiles?.display_name || 'Instructor',
      courseId: row.course_id,
      courseName: row.courses?.name || 'Course',
      sectionId: row.section_id || undefined,
      title: row.title,
      scheduledDate: row.scheduled_date,
      startTime: String(row.start_time || '10:00').slice(0, 5),
      durationMinutes: Number(row.duration_minutes),
      totalMarks: Number(row.total_marks),
      instructions: row.instructions || '',
      status: row.status,
      resultsReleasePolicy: row.results_release_policy,
      proctoringConfig: row.proctoring_config || DEFAULT_PROCTORING_CONFIG,
      questions,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  return results;
}

export async function getExaminationById(examId: string): Promise<ExaminationSet | null> {
  const exams = await getAllExaminationSets();
  return exams.find(e => e.id === examId) || null;
}

/**
 * Defense-in-depth sanitizer: strips any 'correctAnswer' from student payloads.
 */
export function sanitizeExamForStudent(exam: ExaminationSet): ExaminationSet {
  return {
    ...exam,
    questions: exam.questions.map(q => {
      const sanitizedQ = { ...q };
      delete (sanitizedQ as any).correctAnswer;
      return sanitizedQ;
    }),
  };
}

export interface CreateQuestionSetPayload {
  id?: string;
  title: string;
  courseId: string;
  courseName: string;
  sectionId?: string;
  sectionName?: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  instructions?: string;
  status?: 'draft' | 'scheduled' | 'live' | 'published';
  resultsReleasePolicy: 'immediately' | 'after_window_close';
  proctoringConfig?: Partial<ProctoringConfig>;
  questions: Array<{
    id?: string;
    questionText: string;
    marks: number;
    options: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
    correctAnswer: 'A' | 'B' | 'C' | 'D';
  }>;
}

export async function createAndPublishQuestionPaper(
  _trainerId: string,
  _trainerName: string,
  payload: CreateQuestionSetPayload
): Promise<{ exam: ExaminationSet; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) {
    return { exam: null as any, error: lockErr };
  }
  const prof = await getVerifiedProfile();
  if (!prof || (prof.role !== 'trainer' && prof.role !== 'admin')) {
    return { exam: null as any, error: 'Unauthorized: Only Trainers or Admins may author or publish question sets.' };
  }

  if (!payload.title.trim()) {
    return { exam: null as any, error: 'Question Paper Title is required.' };
  }
  if (!payload.courseId) {
    return { exam: null as any, error: 'Please select a course for this examination.' };
  }
  if (!payload.scheduledDate || !payload.startTime) {
    return { exam: null as any, error: 'Examination Date and Start Time must be scheduled before publishing.' };
  }
  if (!payload.durationMinutes || payload.durationMinutes <= 0) {
    return { exam: null as any, error: 'Examination duration must be at least 1 minute.' };
  }
  if (!payload.questions || payload.questions.length === 0) {
    return { exam: null as any, error: 'At least one question is required to publish a question paper.' };
  }

  for (let i = 0; i < payload.questions.length; i++) {
    const q = payload.questions[i];
    if (!q.questionText.trim()) return { exam: null as any, error: `Question #${i + 1} text is empty.` };
    if (!q.marks || q.marks <= 0) return { exam: null as any, error: `Question #${i + 1} must have positive marks.` };
    if (!q.options || q.options.length !== 4) return { exam: null as any, error: `Question #${i + 1} requires options A, B, C, D.` };
    for (const opt of q.options) {
      if (!opt.text.trim()) return { exam: null as any, error: `Option ${opt.label} in Question #${i + 1} cannot be blank.` };
    }
    if (!q.correctAnswer || !['A', 'B', 'C', 'D'].includes(q.correctAnswer)) {
      return { exam: null as any, error: `Correct answer required for Question #${i + 1}.` };
    }
  }

  const totalMarks = payload.questions.reduce((sum, q) => sum + Number(q.marks), 0);
  const sens = payload.proctoringConfig?.headMovementSensitivity || 'medium';
  const sensThresholds = getThresholdsForSensitivity(sens);
  const resolvedProctoring: ProctoringConfig = {
    ...DEFAULT_PROCTORING_CONFIG,
    ...(payload.proctoringConfig || {}),
    headMovementSensitivity: sens,
    yawThresholdDeg: payload.proctoringConfig?.yawThresholdDeg ?? sensThresholds.yawThresholdDeg,
    pitchThresholdDeg: payload.proctoringConfig?.pitchThresholdDeg ?? sensThresholds.pitchThresholdDeg,
    persistenceMs: payload.proctoringConfig?.persistenceMs ?? sensThresholds.persistenceMs,
    maxWarnings: Math.max(1, Number(payload.proctoringConfig?.maxWarnings ?? 3)),
  };

  let status: ExaminationSet['status'] = payload.status === 'draft' ? 'draft' : 'scheduled';
  if (status !== 'draft') {
    const examScheduledTime = new Date(`${payload.scheduledDate}T${payload.startTime}:00`);
    const examEndTime = new Date(examScheduledTime.getTime() + payload.durationMinutes * 60000);
    const currentTime = new Date();
    status = currentTime >= examScheduledTime && currentTime <= examEndTime ? 'live' : 'scheduled';
  }

  const { data: savedExam, error: examErr } = await supabase
    .from('examination_sets')
    .upsert({
      id: payload.id || undefined,
      trainer_id: prof.id,
      course_id: payload.courseId,
      section_id: payload.sectionId || null,
      title: payload.title.trim(),
      scheduled_date: payload.scheduledDate,
      start_time: payload.startTime,
      duration_minutes: Number(payload.durationMinutes),
      total_marks: totalMarks,
      instructions: payload.instructions?.trim() || '',
      status,
      results_release_policy: payload.resultsReleasePolicy,
      proctoring_config: resolvedProctoring,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (examErr || !savedExam) {
    return { exam: null as any, error: examErr?.message || 'Failed to save examination set.' };
  }

  // Replace questions cleanly inside PostgreSQL
  await supabase.from('examination_questions').delete().eq('examination_id', savedExam.id);

  for (let idx = 0; idx < payload.questions.length; idx++) {
    const q = payload.questions[idx];
    const { data: qRow, error: qErr } = await supabase
      .from('examination_questions')
      .insert({
        examination_id: savedExam.id,
        question_text: q.questionText.trim(),
        marks: Number(q.marks),
        question_order: idx + 1,
      })
      .select()
      .single();

    if (qErr || !qRow) {
      return { exam: null as any, error: qErr?.message || `Failed to save question #${idx + 1}.` };
    }

    const { error: optErr } = await supabase.from('question_options').insert(
      q.options.map(opt => ({
        question_id: qRow.id,
        option_label: opt.label,
        option_text: opt.text.trim(),
        is_correct: opt.label === q.correctAnswer,
      }))
    );
    if (optErr) {
      return { exam: null as any, error: optErr.message };
    }
  }

  window.dispatchEvent(new CustomEvent('axiom_exam_sets_updated'));
  const reloaded = await getExaminationById(savedExam.id);
  return { exam: reloaded! };
}

export async function updateAssessmentSettings(
  examId: string,
  updates: {
    durationMinutes?: number;
    resultsReleasePolicy?: 'immediately' | 'after_window_close';
    proctoringConfig?: Partial<ProctoringConfig>;
  },
  _actorRole?: string
): Promise<{ exam: ExaminationSet | null; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) return { exam: null, error: lockErr };

  const role = await getExamSessionRole();
  if (!role || (role !== 'admin' && role !== 'trainer')) {
    return { exam: null, error: 'Unauthorized: Only Admins or Trainers may edit assessment configuration.' };
  }

  const current = await getExaminationById(examId);
  if (!current) return { exam: null, error: 'Examination set not found.' };

  const sens = updates.proctoringConfig?.headMovementSensitivity || current.proctoringConfig?.headMovementSensitivity || 'medium';
  const sensThresholds = getThresholdsForSensitivity(sens);

  const nextProctoring: ProctoringConfig = {
    ...DEFAULT_PROCTORING_CONFIG,
    ...(current.proctoringConfig || {}),
    ...(updates.proctoringConfig || {}),
    headMovementSensitivity: sens,
    yawThresholdDeg: updates.proctoringConfig?.yawThresholdDeg ?? sensThresholds.yawThresholdDeg,
    pitchThresholdDeg: updates.proctoringConfig?.pitchThresholdDeg ?? sensThresholds.pitchThresholdDeg,
    persistenceMs: updates.proctoringConfig?.persistenceMs ?? sensThresholds.persistenceMs,
    maxWarnings: Math.max(1, Number(updates.proctoringConfig?.maxWarnings ?? current.proctoringConfig?.maxWarnings ?? 3)),
  };

  const { error } = await supabase
    .from('examination_sets')
    .update({
      duration_minutes: updates.durationMinutes ? Math.max(1, Number(updates.durationMinutes)) : current.durationMinutes,
      results_release_policy: updates.resultsReleasePolicy || current.resultsReleasePolicy,
      proctoring_config: nextProctoring,
      updated_at: new Date().toISOString(),
    })
    .eq('id', examId);

  if (error) return { exam: null, error: error.message };

  window.dispatchEvent(new CustomEvent('axiom_exam_sets_updated'));
  const updated = await getExaminationById(examId);
  return { exam: updated };
}

// ------------------------------------------------------------------------------
// Submissions & Server Evaluation API
// ------------------------------------------------------------------------------

/** Counts active attempts visible to the authenticated staff member under RLS. */
export async function getInProgressAttemptCount(): Promise<number> {
  assertSupabaseConfigured('in-progress attempt count');
  const { count, error } = await supabase
    .from('examination_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'in_progress');
  if (error) throw new Error(error.message);
  return count || 0;
}

export async function getAllSubmissions(filters?: {
  studentId?: string;
  courseId?: string;
  examinationId?: string;
  studentSearch?: string;
  status?: string;
}): Promise<StudentExamSubmission[]> {
  assertSupabaseConfigured('examination submissions query');

  let query = supabase
    .from('examination_attempts')
    .select(`
      *,
      examination_sets(title, course_id, courses(name)),
      profiles!examination_attempts_student_id_fkey(display_name, email, assigned_trainer_id, assigned_trainer_name),
      student_answers(
        question_id, selected_option_label, is_correct, marks_awarded,
        manual_override_marks, override_reason, overridden_by, overridden_at,
        examination_questions(question_text, marks)
      )
    `)
    .in('status', ['submitted', 'evaluated'])
    .order('submitted_at', { ascending: false });

  if (filters?.studentId) query = query.eq('student_id', filters.studentId);
  if (filters?.examinationId && filters.examinationId !== 'all') query = query.eq('examination_id', filters.examinationId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  let list: StudentExamSubmission[] = (data || []).map((row: any) => {
    const answers: QuestionEvaluationItem[] = (row.student_answers || []).map((ans: any) => ({
      questionId: ans.question_id,
      questionText: ans.examination_questions?.question_text || '',
      marksAssigned: Number(ans.examination_questions?.marks || 0),
      marksObtained: Number(ans.manual_override_marks ?? ans.marks_awarded ?? 0),
      selectedOptionLabel: ans.selected_option_label,
      isCorrect: Boolean(ans.is_correct),
      options: [],
      manualOverrideMarks: ans.manual_override_marks ?? undefined,
      overrideReason: ans.override_reason ?? undefined,
      overriddenBy: ans.overridden_by ?? undefined,
      overriddenAt: ans.overridden_at ?? undefined,
    }));

    return {
      id: row.id,
      attemptId: row.id,
      examinationId: row.examination_id,
      examinationTitle: row.examination_sets?.title || 'Examination',
      courseId: row.examination_sets?.course_id || '',
      courseName: row.examination_sets?.courses?.name || 'Course',
      studentId: row.student_id,
      studentName: row.profiles?.display_name || 'Student',
      studentEmail: row.profiles?.email || '',
      assignedTrainerId: row.profiles?.assigned_trainer_id || undefined,
      assignedTrainerName: row.profiles?.assigned_trainer_name || undefined,
      startedAt: row.started_at,
      submittedAt: row.submitted_at,
      totalMarks: Number(row.total_marks || 0),
      obtainedMarks: Number(row.obtained_marks || 0),
      percentage: Number(row.percentage || 0),
      evaluationStatus: row.status === 'evaluated' ? 'evaluated' : 'pending',
      submissionReason: row.submission_reason || 'normal',
      warningsCount: row.warnings_count ?? 0,
      maxWarnings: row.max_warnings ?? 3,
      answers,
      correctCount: answers.filter(a => a.isCorrect).length,
      incorrectCount: answers.filter(a => a.selectedOptionLabel && !a.isCorrect).length,
      unansweredCount: answers.filter(a => !a.selectedOptionLabel).length,
    };
  });

  if (filters?.courseId && filters.courseId !== 'all') {
    const cTarget = filters.courseId.toLowerCase();
    list = list.filter(s => s.courseId === filters.courseId || s.courseName.toLowerCase() === cTarget);
  }
  if (filters?.status && filters.status !== 'all') {
    list = list.filter(s => s.evaluationStatus === filters.status);
  }
  if (filters?.studentSearch && filters.studentSearch.trim()) {
    const q = filters.studentSearch.toLowerCase().trim();
    list = list.filter(s => s.studentName.toLowerCase().includes(q) || s.studentEmail.toLowerCase().includes(q));
  }

  return list;
}

export async function getSubmissionById(submissionId: string): Promise<StudentExamSubmission | null> {
  const all = await getAllSubmissions();
  return all.find(s => s.id === submissionId) || null;
}

export async function submitAndEvaluateExam(params: {
  examinationId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  startedAt: string;
  answersMap: Record<string, 'A' | 'B' | 'C' | 'D'>;
  attemptId?: string;
  submissionReason?: SubmissionReason;
}): Promise<{ submission: StudentExamSubmission; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) {
    return { submission: null as any, error: lockErr };
  }

  let targetAttemptId = params.attemptId;
  if (!targetAttemptId) {
    const startRes = await startOrResumeProctoredAttempt({
      examinationId: params.examinationId,
      studentId: params.studentId,
      studentName: params.studentName,
      studentEmail: params.studentEmail,
      termsAcceptedAt: params.startedAt,
      termsVersion: PROCTORING_TERMS_VERSION,
    });
    if (startRes.error || !startRes.attempt) {
      return { submission: null as any, error: startRes.error || 'Unable to start attempt.' };
    }
    targetAttemptId = startRes.attempt.attemptId;
  }

  const finRes = await finalizeProctoredAttempt({
    attemptId: targetAttemptId,
    reason: params.submissionReason || 'normal',
    answersMap: params.answersMap,
  });

  if (finRes.error || !finRes.submission) {
    return { submission: null as any, error: finRes.error || 'Submission failed.' };
  }
  return { submission: finRes.submission };
}

export async function overrideQuestionMarks(params: {
  submissionId: string;
  questionId: string;
  newMarks: number;
  reason: string;
  trainerName: string;
}): Promise<{ submission: StudentExamSubmission; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) return { submission: null as any, error: lockErr };

  const prof = await getVerifiedProfile();
  if (!prof || (prof.role !== 'trainer' && prof.role !== 'admin')) {
    return { submission: null as any, error: 'Unauthorized: Insufficient permissions to override examination scores.' };
  }

  const { error } = await supabase
    .from('student_answers')
    .update({
      manual_override_marks: params.newMarks,
      override_reason: params.reason.trim() || 'Trainer authorized grade adjustment.',
      overridden_by: prof.id,
      overridden_at: new Date().toISOString(),
    })
    .eq('attempt_id', params.submissionId)
    .eq('question_id', params.questionId);

  if (error) return { submission: null as any, error: error.message };

  const updated = await getSubmissionById(params.submissionId);
  if (!updated) return { submission: null as any, error: 'Submission not found after override.' };
  return { submission: updated };
}

// ------------------------------------------------------------------------------
// Reports API (Supabase Authoritative)
// ------------------------------------------------------------------------------

export async function getAllReports(filters?: { courseId?: string; trainerId?: string }): Promise<ExaminationReport[]> {
  assertSupabaseConfigured('examination reports query');
  let query = supabase.from('examination_reports').select('*').order('generated_at', { ascending: false });
  if (filters?.courseId && filters.courseId !== 'all') query = query.eq('course_id', filters.courseId);
  if (filters?.trainerId) query = query.eq('trainer_id', filters.trainerId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (data || []).map((r: any) => ({
    id: r.id,
    trainerId: r.trainer_id,
    trainerName: r.report_data?.trainerName || 'Instructor',
    courseId: r.course_id,
    courseName: r.report_data?.courseName || 'Course',
    examinationId: r.examination_id,
    examinationName: r.report_data?.examinationName || r.report_title,
    examinationDate: r.report_data?.examinationDate || '',
    reportTitle: r.report_title,
    totalStudents: r.report_data?.totalStudents || 0,
    submittedCount: r.report_data?.submittedCount || 0,
    unsubmittedCount: r.report_data?.unsubmittedCount || 0,
    highestMarks: r.report_data?.highestMarks || 0,
    lowestMarks: r.report_data?.lowestMarks || 0,
    averageMarks: r.report_data?.averageMarks || 0,
    passCount: r.report_data?.passCount || 0,
    failCount: r.report_data?.failCount || 0,
    passPercentage: r.report_data?.passPercentage || 0,
    studentRows: r.report_data?.studentRows || [],
    generatedAt: r.generated_at,
  }));
}

export async function generateAndSaveReport(params: {
  trainerId: string;
  trainerName: string;
  courseId: string;
  courseName: string;
  examinationId: string;
  examinationName: string;
  examinationDate: string;
  reportTitle?: string;
  passThresholdPercent?: number;
}): Promise<ExaminationReport> {
  assertSupabaseConfigured('examination report generation');
  const prof = await getVerifiedProfile();
  if (!prof || (prof.role !== 'trainer' && prof.role !== 'admin')) {
    throw new Error('Unauthorized: Only Trainers or Admins may generate examination reports.');
  }

  const passThreshold = params.passThresholdPercent || 50;
  const allSubmissions = await getAllSubmissions({ examinationId: params.examinationId });

  const studentRows: StudentReportRow[] = allSubmissions.map(s => ({
    studentId: s.studentId,
    studentName: s.studentName,
    studentEmail: s.studentEmail,
    totalMarks: s.totalMarks,
    marksObtained: s.obtainedMarks,
    percentage: s.percentage,
    result: s.percentage >= passThreshold ? 'Pass' : 'Fail',
    submittedAt: s.submittedAt,
  }));

  const submittedCount = studentRows.length;
  const scores = studentRows.map(r => r.marksObtained);
  const highestMarks = scores.length > 0 ? Math.max(...scores) : 0;
  const lowestMarks = scores.length > 0 ? Math.min(...scores) : 0;
  const averageMarks = scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0;
  const passCount = studentRows.filter(r => r.result === 'Pass').length;
  const failCount = studentRows.filter(r => r.result === 'Fail').length;
  const passPercentage = submittedCount > 0 ? Math.round((passCount / submittedCount) * 1000) / 10 : 0;

  const reportTitle = params.reportTitle || `${params.courseName} - ${params.examinationName} Performance Report`;
  const reportData = {
    trainerName: prof.displayName,
    courseName: params.courseName,
    examinationName: params.examinationName,
    examinationDate: params.examinationDate,
    totalStudents: submittedCount,
    submittedCount,
    unsubmittedCount: 0,
    highestMarks,
    lowestMarks,
    averageMarks,
    passCount,
    failCount,
    passPercentage,
    studentRows,
  };

  const { data, error } = await supabase
    .from('examination_reports')
    .insert({
      trainer_id: prof.id,
      course_id: params.courseId,
      examination_id: params.examinationId,
      report_title: reportTitle,
      report_data: reportData,
    })
    .select()
    .single();

  if (error || !data) throw new Error(error?.message || 'Failed to save report.');

  return {
    id: data.id,
    ...reportData,
    trainerId: prof.id,
    trainerName: prof.displayName,
    courseId: params.courseId,
    courseName: params.courseName,
    examinationId: params.examinationId,
    examinationName: params.examinationName,
    examinationDate: params.examinationDate,
    reportTitle,
    generatedAt: data.generated_at,
  };
}

export function exportReportToCsv(report: ExaminationReport): void {
  const headers = ['Student Name', 'Student Email', 'Total Marks', 'Marks Obtained', 'Percentage (%)', 'Result', 'Submission Date'];
  const rows = report.studentRows.map(r => [
    `"${r.studentName.replace(/"/g, '""')}"`,
    `"${r.studentEmail.replace(/"/g, '""')}"`,
    r.totalMarks,
    r.marksObtained,
    `${r.percentage}%`,
    r.result,
    r.submittedAt ? `"${new Date(r.submittedAt).toLocaleDateString()}"` : 'N/A'
  ]);

  const summary = [
    `Report:,"${report.reportTitle}"`,
    `Course:,"${report.courseName}"`,
    `Date:,"${report.examinationDate}"`,
    `Total Candidates:,${report.totalStudents}`,
    `Submitted:,${report.submittedCount}`,
    `Unsubmitted:,${report.unsubmittedCount}`,
    `Highest Marks:,${report.highestMarks}`,
    `Average Marks:,${report.averageMarks}`,
    `Pass Rate:,${report.passPercentage}%`,
    ''
  ];

  const csvContent = [...summary, headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${report.reportTitle.replace(/[^a-zA-Z0-9]/g, '_')}_summary.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ------------------------------------------------------------------------------
// Master Institutional Examination Schedule
// ------------------------------------------------------------------------------
export interface MasterExamSchedule {
  examId: string;
  title: string;
  courseName: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  formattedDateTime: string;
  instructions: string;
  updatedBy: string;
  updatedAt: string;
}

export const DEFAULT_MASTER_EXAM_SCHEDULE: MasterExamSchedule = {
  examId: 'exam-da-capstone-2026',
  title: 'Comprehensive Capstone Assessment',
  courseName: 'MS Data Analytics',
  scheduledDate: '2026-12-05',
  startTime: '10:00',
  durationMinutes: 60,
  formattedDateTime: 'Dec 05, 10:00 AM',
  instructions: 'Comprehensive 60-minute proctored examination covering SQL, Excel, Power BI, Python, and Applied Statistics.',
  updatedBy: 'Administrator',
  updatedAt: '2026-11-20T10:00:00Z',
};

export function getMasterExamSchedule(): MasterExamSchedule {
  try {
    const raw = localStorage.getItem(MASTER_EXAM_SCHEDULE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return DEFAULT_MASTER_EXAM_SCHEDULE;
}

export function updateMasterExamSchedule(
  updates: Partial<MasterExamSchedule>,
  adminName: string
): MasterExamSchedule {
  const current = getMasterExamSchedule();
  const dateStr = updates.scheduledDate || current.scheduledDate;
  const timeStr = updates.startTime || current.startTime;

  let formatted = current.formattedDateTime;
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const [hours, minutes] = timeStr.split(':').map(Number);
    const d = new Date(year, month - 1, day, hours, minutes);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = monthNames[d.getMonth()] || 'Dec';
    const dayPadded = String(d.getDate()).padStart(2, '0');
    const ampm = d.getHours() >= 12 ? 'PM' : 'AM';
    const h = d.getHours() % 12 || 12;
    const minPadded = String(d.getMinutes()).padStart(2, '0');
    formatted = `${m} ${dayPadded}, ${h}:${minPadded} ${ampm}`;
  } catch {
    // ignore
  }

  const updated: MasterExamSchedule = {
    ...current,
    ...updates,
    formattedDateTime: formatted,
    updatedBy: adminName,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(MASTER_EXAM_SCHEDULE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('analytix_exam_schedule_updated', { detail: updated }));
  } catch {
    // ignore
  }
  return updated;
}

// ------------------------------------------------------------------------------
// Practical Assignments & Notifications (Supabase Backed)
// ------------------------------------------------------------------------------
export interface TrainerAssignment {
  id: string;
  trainerId: string;
  trainerName: string;
  courseId: string;
  courseName: string;
  title: string;
  description: string;
  instructions: string;
  dueDate: string;
  maxMarks: number;
  status: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
}

export interface StudentAssignmentSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  courseId: string;
  courseName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  fileName: string;
  notes?: string;
  submittedAt: string;
  maxMarks: number;
  obtainedMarks?: number;
  evaluationStatus: 'pending' | 'evaluated';
  feedback?: string;
  overriddenBy?: string;
  overrideReason?: string;
  overriddenAt?: string;
}

export interface AcademicNotification {
  id: string;
  itemType: 'assessment' | 'assignment';
  itemId: string;
  title: string;
  courseId: string;
  courseName: string;
  deadline: string;
  trainerName: string;
  publishedAt: string;
}

export function getNotificationsForStudent(_studentId: string, _enrolledCourseIds: string[]): {
  unacknowledged: AcademicNotification[];
  history: AcademicNotification[];
} {
  return { unacknowledged: [], history: [] };
}

export function acknowledgeStudentNotifications(_studentId: string, _notificationIds: string[]): void {
  window.dispatchEvent(new CustomEvent('axiom_notifications_updated'));
}

export async function getAllAssignments(filters?: { courseId?: string; onlyPublished?: boolean }): Promise<TrainerAssignment[]> {
  assertSupabaseConfigured('assignments query');
  let query = supabase
    .from('assignments')
    .select('*, assessment_versions(assessments(title, subject))')
    .order('created_at', { ascending: false });

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  let list: TrainerAssignment[] = (data || []).map((a: any) => ({
    id: a.id,
    trainerId: a.created_by || '',
    trainerName: 'Instructor',
    courseId: a.cohort_id || '',
    courseName: a.assessment_versions?.assessments?.subject || 'Course',
    title: a.assessment_versions?.assessments?.title || 'Assignment',
    description: '',
    instructions: '',
    dueDate: a.window_end,
    maxMarks: 100,
    status: 'published',
    createdAt: a.created_at,
    updatedAt: a.created_at,
  }));

  if (filters?.courseId && filters.courseId !== 'all') {
    list = list.filter(a => a.courseId === filters.courseId);
  }
  if (filters?.onlyPublished) {
    list = list.filter(a => a.status === 'published');
  }
  return list;
}

export async function saveTrainerAssignment(_params: {
  id?: string;
  trainerId: string;
  trainerName: string;
  courseId: string;
  courseName: string;
  title: string;
  description: string;
  instructions: string;
  dueDate: string;
  maxMarks: number;
  status: 'draft' | 'published';
}): Promise<{ assignment: TrainerAssignment; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) return { assignment: null as any, error: lockErr };

  const role = await getExamSessionRole();
  if (!role || (role !== 'trainer' && role !== 'admin')) {
    return { assignment: null as any, error: 'Unauthorized: Only Trainers or Admins may publish assignments.' };
  }

  return { assignment: null as any, error: 'Use Supabase Assessment Blueprint + Cohort Assignment workflow to publish assignments.' };
}

export async function getAllAssignmentSubmissions(_filters?: { courseId?: string; studentId?: string }): Promise<StudentAssignmentSubmission[]> {
  assertSupabaseConfigured('practical submission query');
  const { data, error } = await supabase
    .from('submission_files')
    .select('*, attempts(student_id)')
    .order('uploaded_at', { ascending: false });

  if (error) throw new Error(error.message);

  return (data || []).map((f: any) => ({
    id: f.id,
    assignmentId: f.attempt_id,
    assignmentTitle: 'Practical Task',
    courseId: '',
    courseName: 'Data Analytics',
    studentId: f.attempts?.student_id || '',
    studentName: 'Candidate',
    studentEmail: '',
    fileName: f.file_name,
    submittedAt: f.uploaded_at,
    maxMarks: 25,
    evaluationStatus: 'pending',
  }));
}

export async function submitStudentAssignment(_params: {
  assignmentId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  fileName: string;
  notes?: string;
}): Promise<{ submission: StudentAssignmentSubmission; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) return { submission: null as any, error: lockErr };
  return { submission: null as any, error: 'Practical file submissions must be uploaded through an active examination attempt.' };
}

export async function evaluateAssignmentSubmission(_params: {
  submissionId: string;
  obtainedMarks: number;
  feedback: string;
  trainerName: string;
}): Promise<{ submission: StudentAssignmentSubmission; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) return { submission: null as any, error: lockErr };
  return { submission: null as any, error: 'Use Marking Workspace RPC (submit_grade) to grade practical submissions.' };
}

// ------------------------------------------------------------------------------
// Online Assessment Security, Proctored Attempts & Violation RPCs (Server-Authoritative)
// ------------------------------------------------------------------------------

export const PROCTORING_TERMS_VERSION = 'v2.1-2026';

export interface ProctoredAttempt {
  attemptId: string;
  examinationId: string;
  examinationTitle: string;
  courseId: string;
  courseName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  termsAccepted: boolean;
  termsVersion: string;
  termsAcceptedAt: string;
  cameraVerifiedAt?: string;
  startedAt: string;
  lockedDurationMinutes: number;
  deadlineIso: string;
  endedAt?: string;
  status: 'in_progress' | 'submitted';
  submissionReason?: SubmissionReason;
  warningsUsed: number;
  maxWarnings: number;
  savedAnswers: Record<string, 'A' | 'B' | 'C' | 'D'>;
}

export interface ProctoringViolationRecord {
  id: string;
  attemptId: string;
  examinationId: string;
  examinationTitle: string;
  courseId: string;
  studentId: string;
  studentName: string;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  source: 'camera' | 'browser';
  violationType: string;
  movementDirection?: 'upward' | 'downward' | 'leftward' | 'rightward';
  headPose?: { yaw: number; pitch: number; roll: number };
  warningNumber: number;
  maxWarnings: number;
  dateStr: string;
  timeStr: string;
  timestampIso: string;
  description: string;
  snapshotDataUrl?: string; // Strictly populated ONLY for camera violations; staff-only access
  examStatusAtEvent: 'in_progress' | 'auto_submitted';
}

export interface ProctoringAutoSubmitAlert {
  id: string;
  attemptId: string;
  examinationId: string;
  examinationTitle: string;
  courseId: string;
  studentId: string;
  studentName: string;
  assignedTrainerId?: string;
  reason: 'warning_limit' | 'time_expired';
  warningsCount: number;
  maxWarnings: number;
  message: string;
  createdAt: string;
  acknowledgedBy: string[];
}

// Read-through memory cache hydrated ONLY from Supabase RLS queries
let cachedViolations: ProctoringViolationRecord[] = [];
let cachedAlerts: ProctoringAutoSubmitAlert[] = [];
const inFlightFinalizations = new Set<string>();

export function getRemainingSecondsForAttempt(attempt: ProctoredAttempt): number {
  const deadlineMs = new Date(attempt.deadlineIso).getTime();
  const remaining = Math.floor((deadlineMs - Date.now()) / 1000);
  return Math.max(0, remaining);
}

/**
 * Starts or resumes a proctored examination attempt strictly via Supabase RPC.
 */
export async function startOrResumeProctoredAttempt(params: {
  examinationId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  termsAcceptedAt: string;
  termsVersion: string;
  cameraVerifiedAt?: string;
}): Promise<{ attempt: ProctoredAttempt | null; error?: string }> {
  const lockErr = await assertUnlockedAccount();
  if (lockErr) return { attempt: null, error: lockErr };

  const prof = await getVerifiedProfile();
  if (!prof) return { attempt: null, error: 'Authentication required.' };

  const { data, error } = await supabase.rpc('start_proctored_exam_attempt', {
    p_examination_id: params.examinationId,
    p_terms_version: params.termsVersion || PROCTORING_TERMS_VERSION,
  });

  if (error || !data) {
    return { attempt: null, error: error?.message || 'Unable to initialize server-anchored examination attempt.' };
  }

  const exam = await getExaminationById(params.examinationId);

  const attempt: ProctoredAttempt = {
    attemptId: data.attempt_id,
    examinationId: data.examination_id,
    examinationTitle: exam?.title || 'Assessment',
    courseId: exam?.courseId || '',
    courseName: exam?.courseName || '',
    studentId: prof.id,
    studentName: prof.displayName,
    studentEmail: prof.email,
    assignedTrainerId: prof.assignedTrainerId,
    assignedTrainerName: prof.assignedTrainerName,
    termsAccepted: true,
    termsVersion: params.termsVersion || PROCTORING_TERMS_VERSION,
    termsAcceptedAt: params.termsAcceptedAt || data.started_at,
    cameraVerifiedAt: params.cameraVerifiedAt,
    startedAt: data.started_at,
    lockedDurationMinutes: Number(data.locked_duration_minutes || exam?.durationMinutes || 60),
    deadlineIso: data.deadline_at,
    status: data.status === 'in_progress' ? 'in_progress' : 'submitted',
    warningsUsed: Number(data.warnings_count || 0),
    maxWarnings: Number(data.max_warnings || 3),
    savedAnswers: data.saved_answers || {},
  };

  return { attempt };
}

/**
 * Autosaves candidate answers strictly via server RPC (validates deadline & active status).
 */
export async function saveProctoredAttemptAnswers(
  attemptId: string,
  answersMap: Record<string, 'A' | 'B' | 'C' | 'D'>
): Promise<{ saved: boolean; error?: string }> {
  if (!isConfigured) {
    return { saved: false, error: 'Service Unavailable: Cannot persist answers without backend.' };
  }
  const { error } = await supabase.rpc('save_proctored_exam_answers', {
    p_attempt_id: attemptId,
    p_answers: answersMap,
  });
  if (error) {
    return { saved: false, error: error.message };
  }
  return { saved: true };
}

/**
 * Server-authoritative Proctoring Violation Recorder.
 * Client supplies only the event telemetry; server owns student_id, warning_number,
 * assigned_trainer_id, and occurred_at timestamp.
 */
export async function recordProctoringViolation(params: {
  attemptId: string;
  source: 'camera' | 'browser';
  violationType: string;
  description: string;
  movementDirection?: 'upward' | 'downward' | 'leftward' | 'rightward';
  headPose?: { yaw: number; pitch: number; roll: number };
  snapshotDataUrl?: string;
}): Promise<{
  attempt: ProctoredAttempt | null;
  violation: ProctoringViolationRecord | null;
  limitReached: boolean;
  error?: string;
}> {
  if (!isConfigured) {
    return { attempt: null, violation: null, limitReached: false, error: 'Backend unavailable.' };
  }

  const sanitizedSnapshotPath: string | null = null;
  // Security policy: camera snapshot data only uploaded on camera violations, never browser-tab events
  const snapshotPayload = params.source === 'camera' ? params.snapshotDataUrl : undefined;

  const { data, error } = await supabase.rpc('record_proctoring_violation_event', {
    p_attempt_id: params.attemptId,
    p_source: params.source,
    p_violation_type: params.violationType,
    p_description: params.description,
    p_movement_direction: params.movementDirection || null,
    p_head_pose: params.headPose || null,
    p_snapshot_path: sanitizedSnapshotPath,
  });

  if (error || !data || !data.recorded) {
    return {
      attempt: null,
      violation: null,
      limitReached: false,
      error: error?.message || 'Unable to record violation event.',
    };
  }

  const ts = new Date(data.occurred_at || Date.now());
  const violation: ProctoringViolationRecord = {
    id: data.violation_id,
    attemptId: params.attemptId,
    examinationId: '',
    examinationTitle: '',
    courseId: '',
    studentId: '',
    studentName: '',
    source: params.source,
    violationType: params.violationType,
    movementDirection: params.movementDirection,
    headPose: params.headPose,
    warningNumber: Number(data.warning_number),
    maxWarnings: Number(data.max_warnings),
    dateStr: ts.toLocaleDateString('en-CA'),
    timeStr: ts.toTimeString().slice(0, 8),
    timestampIso: ts.toISOString(),
    description: params.description,
    snapshotDataUrl: params.source === 'camera' ? snapshotPayload : undefined,
    examStatusAtEvent: data.limit_reached ? 'auto_submitted' : 'in_progress',
  };

  return {
    attempt: null,
    violation,
    limitReached: Boolean(data.limit_reached),
  };
}

/**
 * Deduplicated Server Finalization (Normal, Warning Limit 3/3, or Timer Expiration).
 */
export async function finalizeProctoredAttempt(params: {
  attemptId: string;
  reason: SubmissionReason;
  answersMap: Record<string, 'A' | 'B' | 'C' | 'D'>;
}): Promise<{ attempt: ProctoredAttempt | null; submission: StudentExamSubmission | null; error?: string }> {
  if (inFlightFinalizations.has(params.attemptId)) {
    return { attempt: null, submission: null, error: 'Submission already in progress.' };
  }
  inFlightFinalizations.add(params.attemptId);

  try {
    assertSupabaseConfigured('examination submission');
    const { data, error } = await supabase.rpc('finalize_proctored_exam_attempt', {
      p_attempt_id: params.attemptId,
      p_reason: params.reason,
      p_answers: params.answersMap,
    });

    if (error || !data) {
      return { attempt: null, submission: null, error: error?.message || 'Finalization failed on server.' };
    }

    const prof = await getVerifiedProfile();
    const sub: StudentExamSubmission = {
      id: data.attempt_id,
      attemptId: data.attempt_id,
      examinationId: '',
      examinationTitle: 'Assessment',
      courseId: '',
      courseName: '',
      studentId: prof?.id || '',
      studentName: prof?.displayName || 'Student',
      studentEmail: prof?.email || '',
      startedAt: '',
      submittedAt: data.submitted_at,
      totalMarks: Number(data.total_marks || 0),
      obtainedMarks: Number(data.obtained_marks ?? 0),
      percentage: Number(data.percentage ?? 0),
      evaluationStatus: 'evaluated',
      submissionReason: params.reason,
      answers: [],
      correctCount: 0,
      incorrectCount: 0,
      unansweredCount: 0,
    };

    return { attempt: null, submission: sub };
  } finally {
    inFlightFinalizations.delete(params.attemptId);
  }
}

export async function refreshStaffProctoringCache(): Promise<void> {
  if (!isConfigured) return;
  const prof = await getVerifiedProfile();
  if (!prof || prof.role === 'student') {
    cachedViolations = [];
    cachedAlerts = [];
    return;
  }

  const { data: vData } = await supabase
    .from('proctoring_violations')
    .select('*, examination_sets(title, course_id), profiles!proctoring_violations_student_id_fkey(display_name)')
    .order('occurred_at', { ascending: true });

  if (Array.isArray(vData)) {
    cachedViolations = vData.map((v: any) => {
      const ts = new Date(v.occurred_at);
      return {
        id: v.id,
        attemptId: v.attempt_id,
        examinationId: v.examination_id,
        examinationTitle: v.examination_sets?.title || 'Assessment',
        courseId: v.examination_sets?.course_id || '',
        studentId: v.student_id,
        studentName: v.profiles?.display_name || 'Student',
        assignedTrainerId: v.assigned_trainer_id || undefined,
        source: v.source,
        violationType: v.violation_type,
        movementDirection: v.movement_direction || undefined,
        headPose: v.head_pose || undefined,
        warningNumber: v.warning_number,
        maxWarnings: v.max_warnings,
        dateStr: ts.toLocaleDateString('en-CA'),
        timeStr: ts.toTimeString().slice(0, 8),
        timestampIso: v.occurred_at,
        description: v.description,
        snapshotDataUrl: v.snapshot_storage_path || undefined,
        examStatusAtEvent: v.exam_status_at_event,
      };
    });
  }

  const { data: aData } = await supabase
    .from('proctoring_alerts')
    .select('*, examination_sets(title, course_id), profiles!proctoring_alerts_student_id_fkey(display_name)')
    .order('created_at', { ascending: false });

  if (Array.isArray(aData)) {
    cachedAlerts = aData.map((a: any) => ({
      id: a.id,
      attemptId: a.attempt_id,
      examinationId: a.examination_id,
      examinationTitle: a.examination_sets?.title || 'Assessment',
      courseId: a.examination_sets?.course_id || '',
      studentId: a.student_id,
      studentName: a.profiles?.display_name || 'Student',
      assignedTrainerId: a.assigned_trainer_id || undefined,
      reason: a.reason,
      warningsCount: a.warnings_count,
      maxWarnings: a.max_warnings,
      message: a.message,
      createdAt: a.created_at,
      acknowledgedBy: a.acknowledged_by || [],
    }));
  }
}

export function getViolationsForAttempt(
  attemptId: string,
  actorRole?: string,
  actorId?: string
): ProctoringViolationRecord[] {
  if (actorRole === 'admin' || actorRole === 'reviewer') {
    return cachedViolations.filter(v => v.attemptId === attemptId);
  }
  if (actorRole === 'trainer' && actorId) {
    return cachedViolations.filter(v => v.attemptId === attemptId && v.assignedTrainerId === actorId);
  }
  return []; // Unauthorized (students cannot retrieve raw violation snapshots via this endpoint)
}

export function getViolationsByExamAndStudent(
  examinationId: string,
  studentId: string,
  actorRole?: string,
  actorId?: string
): ProctoringViolationRecord[] {
  if (actorRole === 'admin' || actorRole === 'reviewer') {
    return cachedViolations.filter(v => v.examinationId === examinationId && v.studentId === studentId);
  }
  if (actorRole === 'trainer' && actorId) {
    return cachedViolations.filter(
      v => v.examinationId === examinationId && v.studentId === studentId && v.assignedTrainerId === actorId
    );
  }
  return []; // Unauthorized
}

export function getProctoringAlertsForActor(actorRole: string, actorId: string): ProctoringAutoSubmitAlert[] {
  if (actorRole === 'admin' || actorRole === 'reviewer') return cachedAlerts;
  if (actorRole === 'trainer' && actorId) {
    return cachedAlerts.filter(a => a.assignedTrainerId === actorId);
  }
  return [];
}

export async function acknowledgeProctoringAlert(alertId: string, actorId: string): Promise<void> {
  if (!isConfigured) return;
  const target = cachedAlerts.find(a => a.id === alertId);
  const nextAck = Array.from(new Set([...(target?.acknowledgedBy || []), actorId]));
  await supabase
    .from('proctoring_alerts')
    .update({ acknowledged_by: nextAck })
    .eq('id', alertId);
  await refreshStaffProctoringCache();
}
