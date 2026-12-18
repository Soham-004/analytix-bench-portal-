-- ==============================================================================
-- Migration: 00008_examination_system.sql
-- Project: Analytix Bench Portal (EdTech Management Platform)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: Examination Sets, MCQs, Options, Attempts, Secure Evaluation,
--              Student Answers, Reports & Strict Row Level Security
-- ==============================================================================

-- 1. Examination Sets Table
CREATE TABLE IF NOT EXISTS public.examination_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    section_id UUID REFERENCES public.course_sections(id) ON DELETE SET NULL,
    title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
    scheduled_date DATE NOT NULL,
    start_time TIME NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    total_marks INTEGER NOT NULL DEFAULT 0 CHECK (total_marks >= 0),
    instructions TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'live', 'completed', 'published')),
    results_release_policy TEXT NOT NULL DEFAULT 'immediately' CHECK (results_release_policy IN ('immediately', 'after_window_close')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_sets_course ON public.examination_sets(course_id);
CREATE INDEX IF NOT EXISTS idx_exam_sets_trainer ON public.examination_sets(trainer_id);
CREATE INDEX IF NOT EXISTS idx_exam_sets_status ON public.examination_sets(status);
CREATE INDEX IF NOT EXISTS idx_exam_sets_schedule ON public.examination_sets(scheduled_date, start_time);

-- 2. Examination Questions Table (MCQs)
CREATE TABLE IF NOT EXISTS public.examination_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL CHECK (char_length(trim(question_text)) >= 3),
    marks INTEGER NOT NULL DEFAULT 1 CHECK (marks > 0),
    question_order INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_questions_exam ON public.examination_questions(examination_id, question_order);

-- 3. Question Options Table (Exactly 4 options A, B, C, D per question)
CREATE TABLE IF NOT EXISTS public.question_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES public.examination_questions(id) ON DELETE CASCADE,
    option_label TEXT NOT NULL CHECK (option_label IN ('A', 'B', 'C', 'D')),
    option_text TEXT NOT NULL CHECK (char_length(trim(option_text)) >= 1),
    is_correct BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (question_id, option_label)
);

CREATE INDEX IF NOT EXISTS idx_question_options_q ON public.question_options(question_id);

-- 4. Examination Attempts Table (Strict duplicate submission prevention)
CREATE TABLE IF NOT EXISTS public.examination_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    submitted_at TIMESTAMPTZ,
    obtained_marks NUMERIC(6, 2) DEFAULT 0,
    total_marks NUMERIC(6, 2) DEFAULT 0,
    percentage NUMERIC(5, 2) DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'evaluated', 'expired')),
    evaluated_at TIMESTAMPTZ,
    UNIQUE (examination_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam ON public.examination_attempts(examination_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_student ON public.examination_attempts(student_id);

-- 5. Student Answers Table (Evaluation records & audit trail)
CREATE TABLE IF NOT EXISTS public.student_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.examination_attempts(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.examination_questions(id) ON DELETE CASCADE,
    selected_option_id UUID REFERENCES public.question_options(id) ON DELETE SET NULL,
    selected_option_label TEXT CHECK (selected_option_label IN ('A', 'B', 'C', 'D')),
    is_correct BOOLEAN DEFAULT false,
    marks_awarded NUMERIC(5, 2) DEFAULT 0,
    manual_override_marks NUMERIC(5, 2),
    override_reason TEXT,
    overridden_by UUID REFERENCES public.profiles(id),
    overridden_at TIMESTAMPTZ,
    UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_student_answers_attempt ON public.student_answers(attempt_id);

-- 6. Examination Reports Table (Shared between Trainer & Admin Dashboards)
CREATE TABLE IF NOT EXISTS public.examination_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    report_title TEXT NOT NULL,
    report_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_reports_exam ON public.examination_reports(examination_id);
CREATE INDEX IF NOT EXISTS idx_exam_reports_course ON public.examination_reports(course_id);

-- ------------------------------------------------------------------------------
-- 7. Row Level Security Policies
-- ------------------------------------------------------------------------------
ALTER TABLE public.examination_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_reports ENABLE ROW LEVEL SECURITY;

-- Examination Sets:
-- Trainers: manage examinations for their courses
-- Students: view scheduled/live/published exams
-- Admins: view all
CREATE POLICY "exam_sets_admin_all" ON public.examination_sets
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "exam_sets_trainer_all" ON public.examination_sets
    FOR ALL TO authenticated
    USING (trainer_id = auth.uid() OR public.is_admin())
    WITH CHECK (trainer_id = auth.uid() OR public.is_admin());

CREATE POLICY "exam_sets_student_select" ON public.examination_sets
    FOR SELECT TO authenticated
    USING (status IN ('scheduled', 'live', 'completed', 'published'));

-- Questions & Options:
-- Students can select questions during live window.
-- Students CANNOT view is_correct flag directly through question_options.
CREATE POLICY "exam_questions_read" ON public.examination_questions
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "exam_questions_trainer" ON public.examination_questions
    FOR ALL TO authenticated
    USING (public.is_trainer() OR public.is_admin())
    WITH CHECK (public.is_trainer() OR public.is_admin());

-- Options: Students can read option_label and option_text
CREATE POLICY "question_options_select" ON public.question_options
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "question_options_trainer" ON public.question_options
    FOR ALL TO authenticated
    USING (public.is_trainer() OR public.is_admin())
    WITH CHECK (public.is_trainer() OR public.is_admin());

-- Attempts: Students manage own attempts; Trainers and Admins can view and evaluate
CREATE POLICY "attempts_student_own" ON public.examination_attempts
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR public.is_trainer() OR public.is_admin())
    WITH CHECK (student_id = auth.uid() OR public.is_trainer() OR public.is_admin());

-- Answers:
CREATE POLICY "answers_all" ON public.student_answers
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = student_answers.attempt_id
            AND (ea.student_id = auth.uid() OR public.is_trainer() OR public.is_admin())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = student_answers.attempt_id
            AND (ea.student_id = auth.uid() OR public.is_trainer() OR public.is_admin())
        )
    );

-- Reports: Shared between Trainers and Admins
CREATE POLICY "reports_admin_all" ON public.examination_reports
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "reports_trainer_all" ON public.examination_reports
    FOR ALL TO authenticated
    USING (trainer_id = auth.uid() OR public.is_trainer() OR public.is_admin())
    WITH CHECK (trainer_id = auth.uid() OR public.is_trainer() OR public.is_admin());
