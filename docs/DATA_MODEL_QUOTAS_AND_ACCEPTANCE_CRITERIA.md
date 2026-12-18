# Data Model, Quotas & Acceptance Criteria Specification
**Project:** Student Assessment Platform (DataSpace Academy)  
**Version:** 1.0 (MVP)  
**Stage:** Stage 1: Discovery and Rules — Sub-stage 1c (Stage 1 Completion)  
**Status:** Approved Technical Baseline  
**Source References:** SRS v1.0 (§6, §8, §9, §10, §13, §14), SAD v1.0 (§6, §7), PRD (§1), SDP v1.0 (§1, §2)

---

## 1. Relational Data Architecture

The platform's data layer is implemented in PostgreSQL 15+ hosted on Supabase Free. The schema enforces referential integrity, version immutability, Row-Level Security (RLS) on every exposed relation, and server-authoritative timestamps in UTC (`TIMESTAMPTZ`).

### 1.1 Complete Entity Catalog

```mermaid
erDiagram
    PROFILES ||--o{ COHORT_MEMBERSHIPS : belongs_to
    COHORTS ||--o{ COHORT_MEMBERSHIPS : contains
    COHORTS ||--o{ ASSIGNMENTS : assigned_to
    ASSESSMENTS ||--o{ ASSESSMENT_VERSIONS : versions
    ASSESSMENT_VERSIONS ||--o{ ASSESSMENT_QUESTIONS : bundles
    QUESTIONS ||--o{ QUESTION_VERSIONS : versions
    QUESTION_VERSIONS ||--|| PROTECTED_ANSWER_KEYS : secures
    QUESTION_VERSIONS ||--o{ ASSESSMENT_QUESTIONS : referenced_in
    ASSESSMENT_VERSIONS ||--o{ ASSIGNMENTS : instantiated_as
    ASSIGNMENTS ||--o{ ATTEMPTS : generates
    PROFILES ||--o{ ATTEMPTS : takes
    ATTEMPTS ||--o{ RESPONSES : records
    ATTEMPTS ||--o{ SUBMISSION_FILES : uploads
    ATTEMPTS ||--|| SUBMISSIONS : seals
    ATTEMPTS ||--o{ MONITORING_EVENTS : logs
    ATTEMPTS ||--o{ MONITORING_REVIEWS : audits
    ATTEMPTS ||--o{ GRADES : scored_with
    ATTEMPTS ||--|| RESULT_RELEASES : published_by
    ATTEMPTS ||--o{ APPEALS : disputed_by
    APPEALS ||--o{ APPEAL_DECISIONS : resolved_with
```

#### Detailed Entity Specifications

1. **`profiles` (User Profiles):**
   - `id: UUID (PK, FK auth.users.id ON DELETE CASCADE)`
   - `display_name: TEXT NOT NULL CHECK (length(display_name) >= 2)`
   - `email: TEXT NOT NULL UNIQUE CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')`
   - `role: user_role NOT NULL DEFAULT 'student'` (`student`, `trainer`, `reviewer`, `admin`, `product_owner`)
   - `is_active: BOOLEAN NOT NULL DEFAULT true`
   - `created_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
   - `updated_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

2. **`cohorts` (Student Cohorts):**
   - `id: UUID (PK DEFAULT gen_random_uuid())`
   - `name: TEXT NOT NULL UNIQUE CHECK (length(name) >= 3)`
   - `is_active: BOOLEAN NOT NULL DEFAULT true`
   - `created_by: UUID (FK profiles.id)`
   - `created_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

3. **`cohort_memberships`:**
   - `cohort_id: UUID (FK cohorts.id ON DELETE CASCADE)`
   - `user_id: UUID (FK profiles.id ON DELETE CASCADE)`
   - `joined_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
   - `PRIMARY KEY (cohort_id, user_id)`

4. **`questions` (Question Containers):**
   - `id: UUID (PK DEFAULT gen_random_uuid())`
   - `subject: domain_subject NOT NULL` (`excel`, `sql`, `power_bi`, `python`)
   - `topic: TEXT NOT NULL`
   - `created_by: UUID (FK profiles.id)`
   - `created_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

5. **`question_versions` (Immutable Published Question Content):**
   - `id: UUID (PK DEFAULT gen_random_uuid())`
   - `question_id: UUID NOT NULL (FK questions.id ON DELETE CASCADE)`
   - `version_number: INTEGER NOT NULL CHECK (version_number >= 1)`
   - `type: question_type NOT NULL` (`mcq_single`, `mcq_multi`, `short_answer`, `practical_upload`)
   - `prompt: TEXT NOT NULL`
   - `options: JSONB DEFAULT '[]'::jsonb` (for MCQs: `[{ id, label }]`, without answers)
   - `dataset_url: TEXT NULL` (reference to downloadable starter file in Storage)
   - `rubric: JSONB NULL` (for short_answer / practical: `[{ criterion, max_marks, levels: [{ level, marks, descriptor }] }]`)
   - `marks: NUMERIC(6,2) NOT NULL CHECK (marks > 0)`
   - `difficulty: difficulty_level NOT NULL DEFAULT 'medium'` (`beginner`, `medium`, `advanced`)
   - `expected_time_minutes: INTEGER NULL`
   - `is_published: BOOLEAN NOT NULL DEFAULT false`
   - `published_at: TIMESTAMPTZ NULL`
   - `UNIQUE (question_id, version_number)`

6. **`protected_answer_keys` (Staff/Server Only Answer Keys):**
   - `question_version_id: UUID (PK, FK question_versions.id ON DELETE CASCADE)`
   - `correct_options: JSONB NULL` (e.g. `["opt_a"]` or `["opt_a", "opt_c"]`)
   - `solution_notes: TEXT NULL`
   - `reference_query_or_code: TEXT NULL`
   - `created_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
   - *Security Rule:* Protected table with zero SELECT grant for `student` and `anon`.

7. **`assessments` (Assessment Containers):**
   - `id: UUID (PK DEFAULT gen_random_uuid())`
   - `title: TEXT NOT NULL CHECK (length(title) >= 3)`
   - `subject: domain_subject NOT NULL`
   - `created_by: UUID (FK profiles.id)`
   - `created_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

8. **`assessment_versions` (Immutable Frozen Blueprints):**
   - `id: UUID (PK DEFAULT gen_random_uuid())`
   - `assessment_id: UUID NOT NULL (FK assessments.id ON DELETE CASCADE)`
   - `version_number: INTEGER NOT NULL CHECK (version_number >= 1)`
   - `duration_minutes: INTEGER NOT NULL CHECK (duration_minutes >= 5)`
   - `total_marks: NUMERIC(6,2) NOT NULL CHECK (total_marks > 0)`
   - `pass_percentage: NUMERIC(5,2) NOT NULL DEFAULT 60.00 CHECK (pass_percentage BETWEEN 0 AND 100)`
   - `practical_minimum_percentage: NUMERIC(5,2) NULL CHECK (practical_minimum_percentage BETWEEN 0 AND 100)`
   - `instructions: TEXT NOT NULL`
   - `requires_camera: BOOLEAN NOT NULL DEFAULT true`
   - `is_published: BOOLEAN NOT NULL DEFAULT false`
   - `published_at: TIMESTAMPTZ NULL`
   - `UNIQUE (assessment_id, version_number)`

9. **`assessment_questions` (Assessment Question Bundles):**
   - `assessment_version_id: UUID NOT NULL (FK assessment_versions.id ON DELETE CASCADE)`
   - `question_version_id: UUID NOT NULL (FK question_versions.id RESTRICT)`
   - `display_order: INTEGER NOT NULL CHECK (display_order >= 1)`
   - `marks_allocated: NUMERIC(6,2) NOT NULL CHECK (marks_allocated > 0)`
   - `PRIMARY KEY (assessment_version_id, question_version_id)`, `UNIQUE (assessment_version_id, display_order)`

10. **`assignments` (Cohort/Student Exam Allocation):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `assessment_version_id: UUID NOT NULL (FK assessment_versions.id RESTRICT)`
    - `cohort_id: UUID NULL (FK cohorts.id ON DELETE CASCADE)`
    - `student_id: UUID NULL (FK profiles.id ON DELETE CASCADE)`
    - `window_start: TIMESTAMPTZ NOT NULL`
    - `window_end: TIMESTAMPTZ NOT NULL CHECK (window_end > window_start)`
    - `attempt_limit: INTEGER NOT NULL DEFAULT 1 CHECK (attempt_limit >= 1)`
    - `created_by: UUID (FK profiles.id)`
    - `created_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
    - `CHECK ((cohort_id IS NOT NULL AND student_id IS NULL) OR (cohort_id IS NULL AND student_id IS NOT NULL))`

11. **`accommodations` (Student Exception Records):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `student_id: UUID NOT NULL (FK profiles.id ON DELETE CASCADE)`
    - `assignment_id: UUID NOT NULL (FK assignments.id ON DELETE CASCADE)`
    - `time_multiplier: NUMERIC(4,2) NOT NULL DEFAULT 1.00 CHECK (time_multiplier >= 1.00)`
    - `camera_exempt: BOOLEAN NOT NULL DEFAULT false`
    - `reason: TEXT NOT NULL`
    - `granted_by: UUID NOT NULL (FK profiles.id)`
    - `granted_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
    - `UNIQUE (student_id, assignment_id)`

12. **`attempts` (Student Examination Attempts):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `assignment_id: UUID NOT NULL (FK assignments.id RESTRICT)`
    - `student_id: UUID NOT NULL (FK profiles.id RESTRICT)`
    - `assessment_version_id: UUID NOT NULL (FK assessment_versions.id RESTRICT)`
    - `started_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
    - `deadline_at: TIMESTAMPTZ NOT NULL`
    - `submitted_at: TIMESTAMPTZ NULL`
    - `status: attempt_status NOT NULL DEFAULT 'in_progress'` (`in_progress`, `submitted`, `expired`)
    - `grading_status: grading_status NOT NULL DEFAULT 'unmarked'` (`unmarked`, `partially_marked`, `marked`)
    - `review_status: review_status NOT NULL DEFAULT 'not_flagged'` (`not_flagged`, `flagged_pending_review`, `cleared`, `caution_noted`, `escalated`)
    - `is_released: BOOLEAN NOT NULL DEFAULT false`
    - `released_at: TIMESTAMPTZ NULL`
    - `idempotency_key: TEXT NOT NULL UNIQUE`
    - `UNIQUE (assignment_id, student_id, started_at)`

13. **`responses` (Student Autosaved Answers):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL (FK attempts.id ON DELETE CASCADE)`
    - `question_version_id: UUID NOT NULL (FK question_versions.id RESTRICT)`
    - `revision_id: INTEGER NOT NULL DEFAULT 1 CHECK (revision_id >= 1)`
    - `payload: JSONB NOT NULL` (e.g. `{ selected_options: ["opt_a"] }` or `{ text_answer: "..." }`)
    - `saved_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
    - `UNIQUE (attempt_id, question_version_id)`

14. **`submission_files` (Practical Work Uploads):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL (FK attempts.id ON DELETE CASCADE)`
    - `question_version_id: UUID NOT NULL (FK question_versions.id RESTRICT)`
    - `file_path: TEXT NOT NULL UNIQUE`
    - `file_name: TEXT NOT NULL`
    - `file_extension: TEXT NOT NULL`
    - `mime_type: TEXT NOT NULL`
    - `file_bytes: BIGINT NOT NULL CHECK (file_bytes > 0 AND file_bytes <= 20971520)` (20 MB limit)
    - `sha256_checksum: TEXT NOT NULL`
    - `uploaded_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

15. **`submissions` (Submission Receipts):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL UNIQUE (FK attempts.id ON DELETE CASCADE)`
    - `receipt_number: TEXT NOT NULL UNIQUE`
    - `verification_hmac: TEXT NOT NULL`
    - `answered_count: INTEGER NOT NULL`
    - `total_count: INTEGER NOT NULL`
    - `submitted_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

16. **`monitoring_events` (Metadata Event Log):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL (FK attempts.id ON DELETE CASCADE)`
    - `sequence_number: INTEGER NOT NULL CHECK (sequence_number >= 1)`
    - `event_type: monitoring_event_type NOT NULL` (`face_absent`, `multiple_faces`, `significant_movement`, `tab_hidden`, `camera_interrupted`)
    - `client_timestamp: TIMESTAMPTZ NOT NULL`
    - `received_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
    - `duration_seconds: NUMERIC(6,2) NOT NULL CHECK (duration_seconds >= 0)`
    - `confidence: NUMERIC(4,3) NULL`
    - `metadata_json: JSONB DEFAULT '{}'::jsonb`
    - `UNIQUE (attempt_id, sequence_number)`

17. **`monitoring_reviews` (Auditor Evaluations):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL (FK attempts.id ON DELETE CASCADE)`
    - `reviewer_id: UUID NOT NULL (FK profiles.id)`
    - `decision: review_decision NOT NULL` (`cleared`, `caution_noted`, `escalated`)
    - `narrative_reason: TEXT NOT NULL CHECK (length(narrative_reason) >= 10)`
    - `policy_version: TEXT NOT NULL DEFAULT '1.0'`
    - `decided_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

18. **`grades` (Marks & Rubric Scoring):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL (FK attempts.id ON DELETE CASCADE)`
    - `question_version_id: UUID NOT NULL (FK question_versions.id RESTRICT)`
    - `revision_number: INTEGER NOT NULL DEFAULT 1 CHECK (revision_number >= 1)`
    - `earned_marks: NUMERIC(6,2) NOT NULL CHECK (earned_marks >= 0)`
    - `max_marks: NUMERIC(6,2) NOT NULL CHECK (max_marks > 0)`
    - `rubric_scores: JSONB NULL` (e.g. `[{ criterion: "Formula", awarded: 5, max: 5 }]`)
    - `feedback: TEXT NULL`
    - `marked_by: UUID NULL (FK profiles.id)` (NULL for auto-graded objective questions)
    - `is_auto_graded: BOOLEAN NOT NULL DEFAULT false`
    - `marked_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
    - `CHECK (earned_marks <= max_marks)`
    - `UNIQUE (attempt_id, question_version_id, revision_number)`

19. **`result_releases` (Authorized Releases):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL UNIQUE (FK attempts.id ON DELETE CASCADE)`
    - `total_earned_marks: NUMERIC(6,2) NOT NULL`
    - `total_max_marks: NUMERIC(6,2) NOT NULL`
    - `percentage: NUMERIC(5,2) NOT NULL`
    - `is_passed: BOOLEAN NOT NULL`
    - `released_by: UUID NOT NULL (FK profiles.id)`
    - `released_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

20. **`appeals` (Student Re-evaluation Requests):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `attempt_id: UUID NOT NULL (FK attempts.id ON DELETE CASCADE)`
    - `student_id: UUID NOT NULL (FK profiles.id)`
    - `reason: TEXT NOT NULL CHECK (length(reason) >= 10)`
    - `status: appeal_status NOT NULL DEFAULT 'submitted'` (`submitted`, `under_review`, `resolved`, `rejected`)
    - `assigned_reviewer_id: UUID NULL (FK profiles.id)`
    - `submitted_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`
    - `closed_at: TIMESTAMPTZ NULL`

21. **`appeal_decisions` (Formal Appeal Findings):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `appeal_id: UUID NOT NULL (FK appeals.id ON DELETE CASCADE)`
    - `decided_by: UUID NOT NULL (FK profiles.id)`
    - `previous_marks: NUMERIC(6,2) NOT NULL`
    - `revised_marks: NUMERIC(6,2) NOT NULL`
    - `finding_notes: TEXT NOT NULL`
    - `decided_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

22. **`audit_logs` (Append-Only Administrative & Integrity Log):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `actor_id: UUID NULL (FK profiles.id)`
    - `actor_role: TEXT NOT NULL`
    - `action: TEXT NOT NULL`
    - `target_type: TEXT NOT NULL`
    - `target_id: UUID NULL`
    - `before_payload: JSONB NULL`
    - `after_payload: JSONB NULL`
    - `occurred_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

23. **`consent_records` (Student Pre-Exam Legal & Privacy Consent):**
    - `id: UUID (PK DEFAULT gen_random_uuid())`
    - `student_id: UUID NOT NULL (FK profiles.id ON DELETE CASCADE)`
    - `attempt_id: UUID NULL (FK attempts.id ON DELETE CASCADE)`
    - `notice_version: TEXT NOT NULL DEFAULT '1.0'`
    - `consent_type: TEXT NOT NULL` (`preflight_camera_consent`, `dpdp_privacy_consent`, `cookie_essential_consent`)
    - `consented_at: TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())`

---

## 2. Infrastructure Quotas & Capacity Planning (Supabase Free Tier)

| Resource Metric | Free-Tier Ceiling | System Allocation / Budget | Circuit Breaker & Safeguards |
| :--- | :--- | :--- | :--- |
| **Database Storage** | **500 MB** | Estimated footprint for pilot cohort (20 students × 5 assessments): **< 25 MB** total. | Indexed queries, JSONB payload optimization, vacuum analyze schedule. |
| **Private File Storage** | **1 GB (1,024 MB)** | Max 20 students × 2 practical files × 10 MB avg = **~400 MB** per cohort exam. | **Upload cap:** 20 MB/file.<br>**70% (700 MB):** Admin warning banner.<br>**85% (850 MB):** New practical upload lock.<br>*Zero deletion of existing answers.* |
| **Monthly Egress** | **5 GB** | Practice starter downloads + student uploads = **< 2.5 GB / month**. | Starter files cached via Cloudflare CDN edge; compressed UI assets. |
| **Database Connections** | **60 direct / 200 pooled** | Supabase built-in Supavisor connection pooler. | Supabase client uses connection pooling (`port 6543`) with transactional functions. |
| **Edge Function Invocations**| **500,000 / month** | RPCs handled natively in PostgreSQL database functions to minimize edge function hops. | Direct PostgreSQL RPCs (`SECURITY DEFINER`) for high-frequency operations. |
| **Pilot Concurrency** | **20 Concurrent Users** | 20 students actively saving answers every 10–30s = **~1 to 2 req/sec** load. | Verified target for pilot execution; resilient retry queue handles bursts. |

---

## 3. Comprehensive Acceptance Criteria Matrix

All 16 core acceptance scenarios (`AC-001` through `AC-016`) defined in SRS Table 19 are normative test fixtures for automated test suites:

| Scenario ID | Name & Objective | Given / When / Then Specification | Verification Level |
| :--- | :--- | :--- | :--- |
| **AC-001** | **Access Isolation** | **Given** Student A and Student B exist in the system,<br>**When** Student A requests Student B's attempt, response, uploaded file, or grade via API,<br>**Then** access is denied (`403/404`) and zero protected data is returned. | Integration / RLS Test |
| **AC-002** | **Practice Separation** | **Given** a student has completed an official graded assessment,<br>**When** the student enters practice mode and retries practice questions,<br>**Then** the official grade, transcript, and graded attempt counters remain strictly unchanged. | Integration Test |
| **AC-003** | **Version Freeze** | **Given** an active attempt references published question version 2,<br>**When** an author publishes question version 3,<br>**Then** the in-progress attempt continues to serve and evaluate against version 2. | Integration / Schema Test |
| **AC-004** | **Idempotent Start** | **Given** an active attempt is currently `in_progress`,<br>**When** `start_attempt` is called again or from a second browser tab,<br>**Then** the existing attempt ID, remaining time, and saved answers are returned without creating a second attempt. | Concurrency / API Test |
| **AC-005** | **Server Deadline Authority** | **Given** an attempt has a server deadline set at `T + 120m`,<br>**When** the student changes local client device time backwards by 1 hour,<br>**Then** the server deadline and timer countdown remain unchanged. | Unit / E2E Test |
| **AC-006** | **Autosave Recovery** | **Given** an answer has been acknowledged by the server with revision ID `N`,<br>**When** the student reloads the browser or recovers from connection drop,<br>**Then** the exact acknowledged answer revision `N` is restored from the server. | Integration / E2E Test |
| **AC-007** | **Unsynced Answer Warning** | **Given** network connection is lost,<br>**When** a student modifies an answer,<br>**Then** the UI displays "Offline - Sync Pending" and strictly never labels the answer as "Saved". | Frontend Unit / E2E Test |
| **AC-008** | **Revision Conflict Rejection** | **Given** server has acknowledged response revision 8,<br>**When** a stale autosave packet with revision 7 arrives,<br>**Then** the server rejects revision 7 and preserves revision 8. | Backend Unit / RPC Test |
| **AC-009** | **Submission Idempotency** | **Given** an attempt is marked `submitted`,<br>**When** the student clicks submit again or retries submission,<br>**Then** the original immutable submission receipt is returned and no duplicate submission record is generated. | API / Integration Test |
| **AC-010** | **Server Objective Scoring** | **Given** a protected answer key exists in `protected_answer_keys` and a response payload is submitted,<br>**When** objective grading runs,<br>**Then** awarded marks match the server answer key exactly, ignoring any client-supplied scores. | Backend RPC Unit Test |
| **AC-011** | **Manual Marking Rubric Cap** | **Given** a rubric criterion has a maximum mark of 15,<br>**When** a trainer attempts to submit an awarded mark of 16,<br>**Then** the transaction is rejected with a validation constraint violation. | Database Constraint Test |
| **AC-012** | **Camera Denial Preflight Block** | **Given** an assessment mandates camera monitoring,<br>**When** camera permission is denied during preflight,<br>**Then** the exam timer does not start, the exam cannot be launched, and troubleshooting / accommodation links appear. | Frontend / E2E Test |
| **AC-013** | **Non-Punitive Monitoring** | **Given** monitoring events (`face_absent`, `tab_hidden`) are generated and recorded,<br>**When** the attempt is submitted,<br>**Then** zero marks are deducted automatically and events are queued for human reviewer inspection. | Integration Test |
| **AC-014** | **Two-Gate Result Release** | **Given** an attempt has uncompleted rubric marks or unresolved integrity flags,<br>**When** an administrator attempts to release results,<br>**Then** release is blocked until both gates are cleared. | Integration Test |
| **AC-015** | **Storage Quota Safeguard** | **Given** Supabase storage bucket reaches 85% capacity (850 MB),<br>**When** an administrator attempts to create a new practical upload assignment,<br>**Then** creation is locked with a quota alert, while existing answers and database transactions continue unaffected. | System Quota Test |
| **AC-016** | **Backup & Restore Drill** | **Given** a database snapshot export,<br>**When** restore procedure is executed in an isolated staging environment,<br>**Then** schema, RLS policies, profiles, questions, attempts, and grades are verified intact. | Operational Recovery Drill |

---

## 4. Stage 1 Exit Sign-Off & Verification Summary
With the completion of Sub-stage 1c:
- All 6 source documents have been synthesized into unambiguous requirements without conflicting directives.
- All 5 user roles, their permission boundaries, and 6 negative authorization rules are documented.
- All assessment lifecycles, timing, autosave, preflight, practical submission, and hybrid grading rules are locked.
- Complete 23-table relational data model with PostgreSQL types and RLS policies is finalized.
- Supabase free-tier quotas and safety circuit breakers are established.
- 16 core acceptance test fixtures (`AC-001` through `AC-016`) are specified.

**Stage 1: Discovery and Rules is formally COMPLETE.**  
We are fully prepared to advance to **Stage 2: Design, Contracts and Proofs of Concept**.
