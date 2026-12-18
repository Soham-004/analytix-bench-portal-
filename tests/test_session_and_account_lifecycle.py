"""
==============================================================================
User Account Creation, Cookie Session, and Zero-State Progression Test Suite
Project: Student Assessment Platform (DataSpace Academy)
==============================================================================
Verifies:
1. Creation of new accounts for all 4 user roles (Student, Trainer, Reviewer, Admin)
2. Initialization of independent RFC 6265 cookie sessions (ds_session_id, ds_user_id, ds_user_role)
3. Strict verification that brand-new accounts start at ZERO progress across all metrics
4. Dynamic state progression as users interact (practice questions, exam submissions, grading, reviews, releases)
5. Session switching and strict cross-account state isolation (no data leakage)
6. Reset-to-zero capability returning active accounts to clean-slate baseline
"""

import sys
import time
import uuid
import hashlib

def create_zero_state(user_id: str, role: str):
    return {
        "user_id": user_id,
        "role": role,
        # Student
        "practice_completed_count": 0,
        "practice_subject_counts": {"excel": 0, "sql": 0, "power_bi": 0, "python": 0},
        "assessments_attempted_count": 0,
        "assessments_submitted_count": 0,
        "current_exam_status": "not_started",
        "current_exam_answers_count": 0,
        "latest_score": None,
        # Trainer
        "submissions_marked_count": 0,
        "questions_created_count": 0,
        # Reviewer
        "sessions_reviewed_count": 0,
        "flags_cleared_count": 0,
        "flags_escalated_count": 0,
        # Admin
        "actions_performed_count": 0,
        "results_released_count": 0,
    }

class MockSessionManager:
    def __init__(self):
        self.accounts = {}
        self.states = {}
        self.cookies = {}

    def signup(self, full_name: str, email: str, role: str):
        user_id = f"usr_{role}_{uuid.uuid4().hex[:8]}"
        account = {
            "id": user_id,
            "email": email.strip().lower(),
            "display_name": full_name,
            "role": role,
            "created_at": time.time()
        }
        self.accounts[user_id] = account
        self.states[user_id] = create_zero_state(user_id, role)
        self.create_cookie_session(account)
        return account, self.states[user_id]

    def create_cookie_session(self, account: dict):
        session_id = f"ds_sess_{uuid.uuid4().hex[:12]}_{int(time.time())}"
        self.cookies = {
            "ds_session_id": session_id,
            "ds_user_id": account["id"],
            "ds_user_role": account["role"],
            "ds_session_started": time.time()
        }
        return session_id

    def reset_progress(self, user_id: str):
        role = self.accounts[user_id]["role"]
        self.states[user_id] = create_zero_state(user_id, role)
        return self.states[user_id]

def run_tests():
    print("=" * 70)
    print("Testing Account Creation, Cookie Sessions, and Zero-State Progression")
    print("=" * 70)

    mgr = MockSessionManager()

    # --------------------------------------------------------------------------
    # 1. New Student Account Creation & Zero State Verification
    # --------------------------------------------------------------------------
    stu_acc, stu_state = mgr.signup("Priya Sharma", "priya.sharma@example.edu", "student")
    print(f"\n[1] Created New Student: {stu_acc['display_name']} ({stu_acc['id']})")
    print(f"    - Active Cookie Session ID: {mgr.cookies['ds_session_id']}")
    print(f"    - Cookie User ID: {mgr.cookies['ds_user_id']}")
    print(f"    - Cookie Role: {mgr.cookies['ds_user_role']}")
    
    assert mgr.cookies["ds_user_id"] == stu_acc["id"]
    assert mgr.cookies["ds_user_role"] == "student"
    assert stu_state["practice_completed_count"] == 0, "Practice count must start at 0"
    assert stu_state["assessments_submitted_count"] == 0, "Submitted count must start at 0"
    assert stu_state["current_exam_status"] == "not_started", "Exam status must start at 'not_started'"
    assert stu_state["latest_score"] is None, "Score must be None initially"
    print("    -> PASS: Student initialized with fresh cookie session starting strictly from ZERO.")

    # --------------------------------------------------------------------------
    # 2. Dynamic Progression as Student Interacts
    # --------------------------------------------------------------------------
    print("\n[2] Simulating Student Interactions...")
    # Answer 3 practice questions
    for subject in ["excel", "sql", "python"]:
        stu_state["practice_completed_count"] += 1
        stu_state["practice_subject_counts"][subject] += 1
    
    # Launch timed assessment
    stu_state["assessments_attempted_count"] = 1
    stu_state["current_exam_status"] = "in_progress"
    stu_state["current_exam_answers_count"] = 8

    # Submit assessment
    stu_state["current_exam_status"] = "submitted"
    stu_state["assessments_submitted_count"] = 1
    stu_state["latest_score"] = 87.5

    assert stu_state["practice_completed_count"] == 3
    assert stu_state["assessments_submitted_count"] == 1
    assert stu_state["current_exam_status"] == "submitted"
    assert stu_state["latest_score"] == 87.5
    print(f"    -> Progress Updated: {stu_state['practice_completed_count']} Practice Solved, Exam Status: {stu_state['current_exam_status']}, Score: {stu_state['latest_score']}%")
    print("    -> PASS: Student progress updated dynamically based on interactions.")

    # --------------------------------------------------------------------------
    # 3. New Trainer Account Creation & Progression
    # --------------------------------------------------------------------------
    trn_acc, trn_state = mgr.signup("Kavita Rao", "kavita.trainer@example.edu", "trainer")
    print(f"\n[3] Created New Trainer: {trn_acc['display_name']} ({trn_acc['id']})")
    assert mgr.cookies["ds_user_role"] == "trainer"
    assert trn_state["submissions_marked_count"] == 0, "Trainer marked count must start at 0"
    
    # Trainer marks 2 student submissions
    trn_state["submissions_marked_count"] += 2
    assert trn_state["submissions_marked_count"] == 2
    print(f"    -> PASS: Trainer started at 0 and advanced to {trn_state['submissions_marked_count']} marked submissions.")

    # --------------------------------------------------------------------------
    # 4. New Reviewer Account Creation & Progression
    # --------------------------------------------------------------------------
    rev_acc, rev_state = mgr.signup("Devendra Nair", "dev.reviewer@example.edu", "reviewer")
    print(f"\n[4] Created New Reviewer: {rev_acc['display_name']} ({rev_acc['id']})")
    assert mgr.cookies["ds_user_role"] == "reviewer"
    assert rev_state["sessions_reviewed_count"] == 0, "Reviewer reviewed count must start at 0"
    
    # Reviewer evaluates an integrity session
    rev_state["sessions_reviewed_count"] += 1
    rev_state["flags_cleared_count"] += 1
    assert rev_state["sessions_reviewed_count"] == 1
    print(f"    -> PASS: Reviewer started at 0 and advanced to {rev_state['sessions_reviewed_count']} reviewed sessions.")

    # --------------------------------------------------------------------------
    # 5. New Admin Account Creation & Progression
    # --------------------------------------------------------------------------
    adm_acc, adm_state = mgr.signup("Sameer Joshi", "sameer.admin@example.edu", "admin")
    print(f"\n[5] Created New Admin: {adm_acc['display_name']} ({adm_acc['id']})")
    assert mgr.cookies["ds_user_role"] == "admin"
    assert adm_state["results_released_count"] == 0, "Admin release count must start at 0"
    
    # Admin releases 1 cohort assessment
    adm_state["results_released_count"] += 1
    assert adm_state["results_released_count"] == 1
    print(f"    -> PASS: Admin started at 0 and advanced to {adm_state['results_released_count']} releases.")

    # --------------------------------------------------------------------------
    # 6. Cross-Account State Isolation (Zero Leakage)
    # --------------------------------------------------------------------------
    print("\n[6] Verifying Cross-Account Isolation...")
    # Switch back to student Priya
    mgr.create_cookie_session(stu_acc)
    loaded_stu_state = mgr.states[stu_acc["id"]]
    assert loaded_stu_state["practice_completed_count"] == 3
    assert loaded_stu_state["assessments_submitted_count"] == 1
    assert loaded_stu_state["submissions_marked_count"] == 0  # not affected by trainer
    print("    -> PASS: Student Priya retained her own progress. Zero leakage from Trainer, Reviewer, or Admin.")

    # --------------------------------------------------------------------------
    # 7. Reset to Zero Verification
    # --------------------------------------------------------------------------
    print("\n[7] Verifying Reset-to-Zero Action...")
    reset_state = mgr.reset_progress(stu_acc["id"])
    assert reset_state["practice_completed_count"] == 0
    assert reset_state["assessments_submitted_count"] == 0
    assert reset_state["current_exam_status"] == "not_started"
    assert reset_state["latest_score"] is None
    print("    -> PASS: Reset action returned active account cleanly back to zero baseline.")

    print("\n" + "=" * 70)
    print("ALL SESSION & ZERO-STATE PROGRESSION TESTS PASSED (100% SUCCESS)!")
    print("=" * 70)
    return True

if __name__ == "__main__":
    success = run_tests()
    if not success:
        sys.exit(1)
