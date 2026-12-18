-- ==============================================================================
-- Migration: 00007_admin_courses_and_sections.sql
-- Project: Analytix Bench Portal (EdTech Management Platform)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: Courses, Course Sections, Rich Materials, Links, Attachments,
--              Student Enrollments, Progress Tracking, User Activity & RLS
-- ==============================================================================

-- 1. Courses Table
CREATE TABLE IF NOT EXISTS public.courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 2),
    slug TEXT UNIQUE,
    category TEXT DEFAULT 'Data & Analytics',
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_courses_status ON public.courses(status);
CREATE INDEX IF NOT EXISTS idx_courses_name ON public.courses(name);

-- 2. Course Sections Table
CREATE TABLE IF NOT EXISTS public.course_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_course_sections_course ON public.course_sections(course_id, order_index);

-- 3. Section Learning Materials (Rich Text / Markdown)
CREATE TABLE IF NOT EXISTS public.section_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL UNIQUE REFERENCES public.course_sections(id) ON DELETE CASCADE,
    content_html TEXT NOT NULL DEFAULT '',
    content_markdown TEXT DEFAULT '',
    word_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4. Section External Links
CREATE TABLE IF NOT EXISTS public.section_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES public.course_sections(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
    url TEXT NOT NULL CHECK (url ~* '^https?://'),
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_section_links_section ON public.section_links(section_id);

-- 5. Section Attachments (Stored in Supabase Private Storage)
CREATE TABLE IF NOT EXISTS public.section_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES public.course_sections(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type TEXT NOT NULL,
    storage_bucket TEXT NOT NULL DEFAULT 'practical-uploads',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_section_attachments_section ON public.section_attachments(section_id);

-- 6. Student Enrollments
CREATE TABLE IF NOT EXISTS public.student_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'enrolled' CHECK (status IN ('enrolled', 'completed', 'dropped')),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (student_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_student_enrollments_student ON public.student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_student_enrollments_course ON public.student_enrollments(course_id);

-- 7. Student Section Progress
CREATE TABLE IF NOT EXISTS public.student_section_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    section_id UUID NOT NULL REFERENCES public.course_sections(id) ON DELETE CASCADE,
    is_completed BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (student_id, section_id)
);

CREATE INDEX IF NOT EXISTS idx_student_progress_student ON public.student_section_progress(student_id);

-- 8. User Activity Audit Log
CREATE TABLE IF NOT EXISTS public.user_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    activity_type TEXT NOT NULL, -- 'login', 'section_read', 'exam_start', 'exam_submit', 'course_enrolled'
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_user_activity_user ON public.user_activity(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 9. Row Level Security Policies
-- ------------------------------------------------------------------------------
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_section_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;

-- Helper security functions
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin' AND is_active = true
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Courses: Everyone authenticated can read active courses, only admin can create/update/delete
CREATE POLICY "courses_read_all" ON public.courses
    FOR SELECT TO authenticated
    USING (status = 'active' OR public.is_admin());

CREATE POLICY "courses_admin_all" ON public.courses
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Course Sections: Read by authenticated, modified by admin
CREATE POLICY "sections_read_all" ON public.course_sections
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "sections_admin_all" ON public.course_sections
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Materials, Links, Attachments: Read by authenticated, modified by admin
CREATE POLICY "materials_read_all" ON public.section_materials FOR SELECT TO authenticated USING (true);
CREATE POLICY "materials_admin_all" ON public.section_materials FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "links_read_all" ON public.section_links FOR SELECT TO authenticated USING (true);
CREATE POLICY "links_admin_all" ON public.section_links FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "attachments_read_all" ON public.section_attachments FOR SELECT TO authenticated USING (true);
CREATE POLICY "attachments_admin_all" ON public.section_attachments FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Enrollments: Student can view their own, Admin can view/modify all
CREATE POLICY "enrollments_student_read" ON public.student_enrollments
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR public.is_admin());

CREATE POLICY "enrollments_admin_all" ON public.student_enrollments
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Progress: Student can view/modify own, Admin can view all
CREATE POLICY "progress_student_all" ON public.student_section_progress
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR public.is_admin())
    WITH CHECK (student_id = auth.uid() OR public.is_admin());

-- User Activity: Student can insert own, Admin can view all
CREATE POLICY "activity_insert_own" ON public.user_activity
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "activity_admin_read" ON public.user_activity
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());
