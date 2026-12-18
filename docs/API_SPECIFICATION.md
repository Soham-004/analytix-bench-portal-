# API Specification & Data Contracts
**Project:** Student Assessment Platform (DataSpace Academy)  
**Version:** 1.0 (MVP)  
**Stage:** Stage 2: Design, Contracts and Proofs of Concept — Sub-stage 2b  
**Status:** Approved Engineering Baseline  
**Source References:** SRS v1.0 (§7, Table 12), SAD v1.0 (§7), PRD (§1, §2)

---

## 1. Architecture & Protocol Standards

The platform implements an untrusted-client, server-authoritative architecture. All operations mutating state or retrieving protected data pass through PostgreSQL Database Functions (`SECURITY DEFINER` RPCs) or Supabase PostgREST endpoints governed by Row-Level Security (RLS).

### 1.1 Global Contract Conventions
- **Transport:** HTTPS exclusively with TLS 1.3.
- **Authentication:** Bearer token via `Authorization: Bearer <supabase_jwt>` header.
- **Identifiers:** Standard UUID v4 strings for all primary and foreign keys.
- **Timestamps:** ISO-8601 UTC strings (`YYYY-MM-DDTHH:mm:ss.sssZ`). Client receive times are informational; server receive timestamps are authoritative.
- **Marks & Percentages:** High precision numbers; percentages rounded to 2 decimal places in outputs (`82.50%`).
- **Error Format:** Standard RFC 7807 problem details:
  ```json
  {
    "code": "ERR_REVISION_CONFLICT",
    "message": "Stale revision rejected. Server has acknowledged revision 8.",
    "details": { "attemptedRevision": 7, "serverRevision": 8 }
  }
  ```

---

## 2. Core RPC API Contracts

```mermaid
sequenceDiagram
    autonumber
    actor Student as Student Browser
    participant API as Supabase RPC / Backend
    participant DB as PostgreSQL 15 (RLS)
    participant Storage as Private Storage

    Note over Student, DB: Idempotent Attempt Start
    Student->>API: rpc/start_attempt { assignment_id, idempotency_key }
    API->>DB: Check cohort, window, attempt limits (FOR UPDATE)
    alt Active Attempt Exists
        DB-->>API: Return existing attempt & deadline
    else New Attempt
        DB->>DB: Calculate server deadline = now() + (duration * multiplier)
        DB->>DB: Insert into attempts (status = 'in_progress')
    end
    API-->>Student: 200 OK { attempt_id, server_deadline, status, saved_responses }

    Note over Student, DB: Monotonic Revision Autosave
    Student->>API: rpc/save_response { attempt_id, question_id, revision_id, payload }
    API->>DB: Verify attempt active, now <= deadline + 60s grace, revision > stored
    DB->>DB: Upsert response with monotonic revision_id
    API-->>Student: 200 OK { status: "acknowledged", revision_id: 4, timestamp }

    Note over Student, DB: Idempotent Submission & Auto-Marking
    Student->>API: rpc/submit_attempt { attempt_id, idempotency_key }
    API->>DB: Lock attempt (status = 'submitted', submitted_at = now())
    DB->>DB: Auto-grade MCQs against protected_answer_keys
    DB->>DB: Generate immutable receipt HMAC
    API-->>Student: 200 OK { receipt_number, submitted_at, verification_hmac }
```

---

### 2.1 `rpc/start_attempt` (Idempotent Start)
- **Role:** `student` (Authenticated session owner)
- **Security:** `SECURITY DEFINER` with caller identity check `auth.uid()`.
- **Idempotency Guarantee:** If an active attempt already exists for this student and assignment, the server returns the existing attempt record without error, preventing dual-tab exam spawning.

#### Request Payload
```json
{
  "p_assignment_id": "ffffffff-ffff-ffff-ffff-ffffffff0001",
  "p_idempotency_key": "start_ffffffff-ffff-ffff-ffff-ffffffff0001_44444444-4444-4444-4444-444444444441"
}
```

#### Response Payload (`200 OK`)
```json
{
  "attempt_id": "99999999-9999-9999-9999-999999999991",
  "assignment_id": "ffffffff-ffff-ffff-ffff-ffffffff0001",
  "student_id": "44444444-4444-4444-4444-444444444441",
  "assessment_version_id": "eeeeeeee-eeee-eeee-eeee-eeeeeeee0001",
  "status": "in_progress",
  "started_at": "2026-11-18T10:00:00.000Z",
  "server_deadline": "2026-11-18T12:00:00.000Z",
  "duration_minutes": 120,
  "accommodations": {
    "time_multiplier": 1.00,
    "camera_exempt": false
  },
  "saved_responses": [
    {
      "question_version_id": "cccccccc-cccc-cccc-cccc-cccccccc0001",
      "revision_id": 3,
      "payload": { "selected_options": ["opt_b"] },
      "saved_at": "2026-11-18T10:12:00.000Z"
    }
  ]
}
```

#### Error Codes
- `403 FORBIDDEN` (`ERR_NOT_IN_COHORT`): Student is not a member of the assigned cohort.
- `403 FORBIDDEN` (`ERR_WINDOW_CLOSED`): Current server time is outside `[window_start, window_end]`.
- `409 CONFLICT` (`ERR_ATTEMPT_LIMIT_REACHED`): Student has already completed permitted attempts.

---

### 2.2 `rpc/save_response` (Monotonic Revision Autosave)
- **Role:** `student` (Attempt owner)
- **Security:** Checks that `attempt.student_id = auth.uid()` and attempt status is `in_progress`.
- **Revision Authority:** Evaluates `p_revision_id > existing.revision_id`. Out-of-order stale network packets are rejected with `409 Conflict`.
- **Grace Window:** Permits writes within `server_deadline + 60 seconds` to absorb in-flight transit latency.

#### Request Payload
```json
{
  "p_attempt_id": "99999999-9999-9999-9999-999999999991",
  "p_question_version_id": "cccccccc-cccc-cccc-cccc-cccccccc0004",
  "p_revision_id": 4,
  "p_payload": {
    "text_answer": "WITH RankedCustomers AS (...) SELECT * FROM RankedCustomers WHERE rnk <= 2;"
  }
}
```

#### Response Payload (`200 OK`)
```json
{
  "status": "acknowledged",
  "attempt_id": "99999999-9999-9999-9999-999999999991",
  "question_version_id": "cccccccc-cccc-cccc-cccc-cccccccc0004",
  "revision_id": 4,
  "server_timestamp": "2026-11-18T10:15:32.418Z"
}
```

#### Error Codes
- `409 CONFLICT` (`ERR_REVISION_STALE`): Received revision is less than or equal to current stored revision.
- `403 FORBIDDEN` (`ERR_DEADLINE_EXPIRED`): Server time exceeds deadline + 60-second grace window.
- `403 FORBIDDEN` (`ERR_ATTEMPT_FROZEN`): Attempt has already been submitted.

---

### 2.3 `rpc/submit_attempt` (Idempotent Submission & Auto-Marking)
- **Role:** `student` (Attempt owner)
- **Security:** Atomic lock. Updates status to `submitted`. Answers become completely immutable.
- **Idempotency Guarantee:** Repeated submit requests return the existing receipt without recreating records.
- **Server Auto-Marking:** Objective questions (MCQs) are evaluated against `protected_answer_keys` immediately upon submission.

#### Request Payload
```json
{
  "p_attempt_id": "99999999-9999-9999-9999-999999999991",
  "p_idempotency_key": "sub_99999999-9999-9999-9999-999999999991"
}
```

#### Response Payload (`200 OK`)
```json
{
  "receipt_number": "REC-2026-482910",
  "attempt_id": "99999999-9999-9999-9999-999999999991",
  "submitted_at": "2026-11-18T11:45:00.000Z",
  "verification_hmac": "sha256:d8a9e7f82b7c6a51d9e2b0f4a7c8e9b0d1e2f3a4",
  "answered_count": 8,
  "total_questions": 8,
  "objective_questions_graded": 4,
  "manual_questions_pending": 4,
  "review_status": "not_flagged"
}
```

---

### 2.4 `rpc/submit_grade` (Trainer Rubric Marking)
- **Role:** `trainer` or `admin`
- **Security:** Verifies trainer is assigned to the attempt's cohort. Validates criterion caps against question version max marks.
- **Audit Preservation:** Increments grade revision number and preserves past marks and comments.

#### Request Payload
```json
{
  "p_attempt_id": "99999999-9999-9999-9999-999999999991",
  "p_question_version_id": "cccccccc-cccc-cccc-cccc-cccccccc0002",
  "p_earned_marks": 22.50,
  "p_rubric_scores": [
    { "criterion": "Formula Architecture & Dynamic Lookups", "awarded": 10.0, "max": 10.0 },
    { "criterion": "IRR & Sensitivity Matrix Execution", "awarded": 8.0, "max": 10.0 },
    { "criterion": "Workbook Formatting & Professionalism", "awarded": 4.5, "max": 5.0 }
  ],
  "p_feedback": "Excellent dynamic lookups. Sensitivity matrix has minor cell reference offset."
}
```

#### Response Payload (`200 OK`)
```json
{
  "status": "grade_recorded",
  "attempt_id": "99999999-9999-9999-9999-999999999991",
  "question_version_id": "cccccccc-cccc-cccc-cccc-cccccccc0002",
  "revision_number": 1,
  "earned_marks": 22.50,
  "max_marks": 25.00,
  "all_questions_marked": true
}
```

---

### 2.5 `rpc/release_results` (Two-Gate Result Publication)
- **Role:** `admin` (Sole authority)
- **Quality Gates Enforced:**
  1. *Gate 1 (Academic Grading):* Every question has a recorded grade.
  2. *Gate 2 (Integrity Review):* If `attempts.review_status` is flagged, an auditor determination must be `cleared` or `caution_noted`. Unflagged attempts clear automatically.

#### Request Payload
```json
{
  "p_attempt_id": "99999999-9999-9999-9999-999999999991"
}
```

#### Response Payload (`200 OK`)
```json
{
  "status": "released",
  "attempt_id": "99999999-9999-9999-9999-999999999991",
  "total_earned_marks": 82.50,
  "total_max_marks": 100.00,
  "percentage": 82.50,
  "is_passed": true,
  "released_at": "2026-11-18T16:00:00.000Z"
}
```

---

## 3. Storage API Contracts (Practical File Uploads)
- **Endpoint:** Supabase Storage `POST /storage/v1/object/practical-uploads/{attempt_id}/{filename}`
- **Pre-validation Constraints:**
  - File size &le; **20,971,520 bytes (20 MB)**.
  - Allowed extensions: `.xlsx`, `.xls`, `.pbix`, `.sql`, `.py`, `.pdf`, `.docx`.
  - Stored in private bucket accessible only to the student owner, assigned trainer, and admin.
- **Client Checksum:** Client computes SHA-256 hash prior to upload. Stored in `submission_files.sha256_checksum`.
