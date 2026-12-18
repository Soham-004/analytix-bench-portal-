-- ==============================================================================
-- Migration: 00009_proctoring_system.sql
-- Project: Analytix Bench / Axiom Portal
-- Description: Camera & Browser Proctoring Configuration, Server-Anchored
--              Examination Attempts, Timestamped Violation Logs, Private
--              Snapshots Metadata & Admin/Trainer Violation Notifications
-- ==============================================================================

-- 1. Extend examination_sets with proctoring configuration
ALTER TABLE public.examination_sets
    ADD COLUMN IF NOT EXISTS proctoring_config JSONB NOT NULL DEFAULT '{
      "cameraMonitoringEnabled": true,
      "fullscreenMonitoringEnabled": true,
      "maxWarnings": 3,
      "headMovementSensitivity": "medium",
      "yawThresholdDeg": 22,
      "pitchThresholdDeg": 18,
      "persistenceMs": 1800,
      "cooldownMs": 7000,
      "autoSubmitOnWarningLimit": true
    }'::jsonb;

-- 2. Extend examination_attempts with server-authoritative timing, terms & warning state
ALTER TABLE public.examination_attempts
    ADD COLUMN IF NOT EXISTS terms_version TEXT,
    ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS locked_duration_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS deadline_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS warnings_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_warnings INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN IF NOT EXISTS submission_reason TEXT NOT NULL DEFAULT 'normal'
      CHECK (submission_reason IN ('normal', 'warning_limit', 'time_expired'));

-- 3. Proctoring Violations Log Table (Independent lifecycle; snapshots private)
CREATE TABLE IF NOT EXISTS public.proctoring_violations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.examination_attempts(id) ON DELETE CASCADE,
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    source TEXT NOT NULL CHECK (source IN ('camera', 'browser')),
    violation_type TEXT NOT NULL,
    movement_direction TEXT,
    head_pose JSONB,
    warning_number INTEGER NOT NULL CHECK (warning_number >= 1),
    max_warnings INTEGER NOT NULL DEFAULT 3,
    description TEXT NOT NULL,
    snapshot_storage_path TEXT,
    exam_status_at_event TEXT NOT NULL DEFAULT 'in_progress',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_proctoring_violations_attempt ON public.proctoring_violations(attempt_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_proctoring_violations_student ON public.proctoring_violations(student_id);
CREATE INDEX IF NOT EXISTS idx_proctoring_violations_trainer ON public.proctoring_violations(assigned_trainer_id);

-- 4. Admin & Trainer Automatic-Submission Alerts Table
CREATE TABLE IF NOT EXISTS public.proctoring_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.examination_attempts(id) ON DELETE CASCADE,
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reason TEXT NOT NULL CHECK (reason IN ('warning_limit', 'time_expired')),
    warnings_count INTEGER NOT NULL,
    max_warnings INTEGER NOT NULL,
    message TEXT NOT NULL,
    acknowledged_by UUID[] NOT NULL DEFAULT '{}'::uuid[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_proctoring_alerts_trainer ON public.proctoring_alerts(assigned_trainer_id);

-- 5. Row Level Security (Authorized Admins & Assigned Trainers only for snapshots & violations)
ALTER TABLE public.proctoring_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proctoring_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "proctoring_violations_admin_all" ON public.proctoring_violations
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "proctoring_violations_trainer_read" ON public.proctoring_violations
    FOR SELECT TO authenticated
    USING (
      public.is_trainer() AND (
        assigned_trainer_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.examination_sets es
          WHERE es.id = proctoring_violations.examination_id AND es.trainer_id = auth.uid()
        )
      )
    );

CREATE POLICY "proctoring_violations_student_insert_own" ON public.proctoring_violations
    FOR INSERT TO authenticated
    WITH CHECK (student_id = auth.uid());

CREATE POLICY "proctoring_alerts_admin_trainer" ON public.proctoring_alerts
    FOR ALL TO authenticated
    USING (public.is_admin() OR (public.is_trainer() AND assigned_trainer_id = auth.uid()));
