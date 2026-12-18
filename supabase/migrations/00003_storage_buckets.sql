-- ==============================================================================
-- Migration: 00003_storage_buckets.sql
-- Project: Student Assessment Platform (DataSpace Academy)
-- Database: Supabase Storage
-- Description: Storage buckets and RLS policies for practical files & datasets
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Create Buckets
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
    (
        'practical-uploads',
        'practical-uploads',
        false, -- Strictly private
        20971520, -- 20 MB ceiling
        ARRAY[
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', -- .xlsx
            'application/vnd.ms-excel',                                         -- .xls
            'application/octet-stream',                                         -- .pbix
            'text/plain',                                                       -- .sql / .py
            'text/x-sql',
            'text/x-python',
            'application/pdf',                                                  -- .pdf
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document' -- .docx
        ]
    ),
    (
        'practice-datasets',
        'practice-datasets',
        true, -- Public read for starter files
        10485760, -- 10 MB ceiling
        ARRAY[
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/csv',
            'application/octet-stream',
            'text/plain'
        ]
    )
ON CONFLICT (id) DO UPDATE SET
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ------------------------------------------------------------------------------
-- 2. Storage RLS Policies for practical-uploads
-- ------------------------------------------------------------------------------
-- Practical upload path convention: practical-uploads/{attempt_id}/{filename}

CREATE POLICY "practical_student_upload" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'practical-uploads' AND
        EXISTS (
            SELECT 1 FROM public.attempts
            WHERE attempts.id::text = (storage.foldername(name))[1]
            AND attempts.student_id = auth.uid()
            AND attempts.status = 'in_progress'
            AND timezone('utc', now()) <= attempts.deadline_at + INTERVAL '60 seconds'
        )
    );

CREATE POLICY "practical_student_read_own" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'practical-uploads' AND
        (
            EXISTS (
                SELECT 1 FROM public.attempts
                WHERE attempts.id::text = (storage.foldername(name))[1]
                AND attempts.student_id = auth.uid()
            )
            OR public.is_trainer()
            OR public.is_admin()
        )
    );

-- ------------------------------------------------------------------------------
-- 3. Storage Policies for practice-datasets
-- ------------------------------------------------------------------------------
CREATE POLICY "practice_datasets_public_read" ON storage.objects
    FOR SELECT TO public
    USING (bucket_id = 'practice-datasets');

CREATE POLICY "practice_datasets_staff_manage" ON storage.objects
    FOR ALL TO authenticated
    USING (bucket_id = 'practice-datasets' AND (public.is_trainer() OR public.is_admin()))
    WITH CHECK (bucket_id = 'practice-datasets' AND (public.is_trainer() OR public.is_admin()));
