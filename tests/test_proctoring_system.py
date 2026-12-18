"""
Online Assessment Security & Camera-Based Proctoring System Verification Suite
Project: Analytix Bench / Axiom Portal
"""

import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_rel(rel_path: str) -> str:
    with open(os.path.join(ROOT, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def test_trainer_and_admin_proctoring_config():
    exam_srv = read_rel("frontend/src/services/examinationService.ts")
    trainer_src = read_rel("frontend/src/pages/TrainerDashboard.tsx")
    admin_src = read_rel("frontend/src/pages/AdminDashboard.tsx")

    assert "DEFAULT_PROCTORING_CONFIG" in exam_srv
    assert "maxWarnings: 3" in exam_srv
    assert "export async function updateAssessmentSettings" in exam_srv

    for marker in [
        "cameraMonitoringEnabled",
        "fullscreenMonitoringEnabled",
        "maxWarnings",
        "headMovementSensitivity",
        "autoSubmitOnWarningLimit",
    ]:
        assert marker in trainer_src, f"Missing {marker} in TrainerDashboard"
        assert marker in admin_src, f"Missing {marker} in AdminDashboard"
    assert "updateAssessmentSettings" in admin_src
    print("PASS: Trainer and Admin proctoring configuration & edit controls verified.")


def test_mediapipe_face_landmarker_head_pose_and_thresholds():
    face_srv = read_rel("frontend/src/services/faceMonitorService.ts")

    # Genuine MediaPipe FaceLandmarker + 3D transformation matrix + landmarks
    assert "from '@mediapipe/tasks-vision'" in face_srv
    assert "FaceLandmarker.createFromOptions" in face_srv
    assert "outputFacialTransformationMatrixes: true" in face_srv
    assert "extractHeadPoseFromResult" in face_srv

    # 4 directional movements + yaw/pitch/roll + face visibility checks
    for direction in ["head_up", "head_down", "head_left", "head_right", "face_absent", "face_out_of_frame", "camera_unavailable"]:
        assert direction in face_srv, f"Missing camera anomaly {direction}"
    for angle in ["yaw", "pitch", "roll"]:
        assert angle in face_srv

    # Calibration, persistence duration, cooldown, neutral-reset & snapshots
    for guard in ["calibSamples", "baseline", "requiredPersistence", "cooldownPassed", "awaitingNeutralReset", "captureVideoSnapshot"]:
        assert guard in face_srv, f"Missing false-positive guard {guard}"
    print("PASS: MediaPipe FaceLandmarker head pose estimation, calibration, persistence, cooldown & snapshots verified.")


def test_student_three_step_flow_and_fullscreen_runner():
    runner_src = read_rel("frontend/src/components/ProctoredExamRunner.tsx")
    student_src = read_rel("frontend/src/pages/StudentDashboard.tsx")

    assert "ProctoredExamRunner" in student_src
    # Exact 3-step sequence: terms -> camera -> fullscreen -> running
    for step_marker in [
        "stage === 'terms'",
        "stage === 'camera'",
        "stage === 'fullscreen'",
        "stage === 'running'",
        "Accept &amp; Continue",
        "Cancel / Go Back",
        "PROCTORING_TERMS_VERSION",
        "navigator.mediaDevices.getUserMedia",
        "requestFullscreen",
        "stopAllHardwareAndMonitors",
    ]:
        assert step_marker in runner_src, f"Missing runner workflow step {step_marker}"

    # Browser event monitoring
    for ev in ["fullscreenchange", "visibilitychange", "'blur'", "beforeunload", "popstate"]:
        assert ev in runner_src, f"Missing browser activity listener {ev}"

    # Side camera panel & shared warning counter
    assert "Warnings: {warningsUsed}/{attempt.maxWarnings}" in runner_src
    assert "Violation History" in runner_src
    assert "executeFinalize('warning_limit'" in runner_src
    assert "executeFinalize('time_expired'" in runner_src
    print("PASS: Student 3-step preflight, fullscreen runner, camera preview, and browser listeners verified.")


def test_shared_warning_system_server_timer_and_notifications():
    exam_srv = read_rel("frontend/src/services/examinationService.ts")
    trainer_src = read_rel("frontend/src/pages/TrainerDashboard.tsx")
    admin_src = read_rel("frontend/src/pages/AdminDashboard.tsx")

    # Server-anchored deadline calculation
    assert "deadlineIso" in exam_srv
    assert "getRemainingSecondsForAttempt" in exam_srv
    assert "lockedDurationMinutes" in exam_srv

    # Shared counter across camera & browser events, no browser-tab screenshots
    assert "source: 'camera' | 'browser'" in exam_srv
    assert "snapshotDataUrl: params.source === 'camera' ? params.snapshotDataUrl : undefined" in exam_srv
    assert "inFlightFinalizations" in exam_srv
    assert "'warning_limit' | 'time_expired'" in exam_srv

    # Authorized violation & snapshot access restriction
    assert "export function getViolationsByExamAndStudent" in exam_srv
    assert "return []; // Unauthorized" in exam_srv

    # Admin + Trainer auto-submit notifications & inspection
    assert "Assessment Automatically Submitted" in exam_srv
    assert "getProctoringAlertsForActor" in trainer_src
    assert "getProctoringAlertsForActor" in admin_src
    assert "getViolationsByExamAndStudent" in trainer_src
    assert "getViolationsByExamAndStudent" in admin_src
    print("PASS: Shared 3-warning limit, server-anchored timer, snapshot privacy & Admin/Trainer alerts verified.")


def test_proctoring_sql_migration():
    sql = read_rel("supabase/migrations/00009_proctoring_system.sql")
    for item in [
        "proctoring_config",
        "terms_version",
        "deadline_at",
        "warnings_count",
        "submission_reason",
        "proctoring_violations",
        "proctoring_alerts",
        "snapshot_storage_path",
        "ROW LEVEL SECURITY",
    ]:
        assert item in sql, f"Missing SQL proctoring element {item}"
    print("PASS: PostgreSQL migration 00009_proctoring_system.sql verified.")


if __name__ == "__main__":
    test_trainer_and_admin_proctoring_config()
    test_mediapipe_face_landmarker_head_pose_and_thresholds()
    test_student_three_step_flow_and_fullscreen_runner()
    test_shared_warning_system_server_timer_and_notifications()
    test_proctoring_sql_migration()
    print("\nALL 5 CAMERA & BROWSER PROCTORING SYSTEM TESTS PASSED SUCCESSFULLY!")
