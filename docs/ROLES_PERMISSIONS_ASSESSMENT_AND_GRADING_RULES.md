# Roles, Permissions, Assessment & Grading Rules Specification
**Project:** Student Assessment Platform (DataSpace Academy)  
**Version:** 1.0 (MVP)  
**Stage:** Stage 1: Discovery and Rules — Sub-stage 1b  
**Status:** Approved Specification  
**Source References:** SRS v1.0 (§3, §4, §5), SAD v1.0 (§3, §4), PRD (§1, §2), UI/UX (§3, §6, §7, §9)

---

## 1. User Roles & Permission Matrix

The platform strictly segregates duties across five defined roles. Every request is verified server-side through authenticated Supabase sessions, role extraction, and PostgreSQL Row-Level Security (RLS). Frontend route guards are usability aids only; the backend is the sole authority.

### 1.1 Role Definitions
1. **Student (`student`):** Enrolled learner. Can access learning practice modules, view assigned assessments, complete preflight checks, execute timed attempts, autosave responses, upload practical files, view released results, and submit appeals. Cannot access unassigned cohorts, other students' data, answer keys, unreleased marks, or staff tools.
2. **Trainer / Author (`trainer`):** Academic instructor and author. Can create/edit draft questions, manage datasets and rubrics, assemble assessments, view submissions for assigned cohorts, manually score short answers and practical files using rubrics, and provide qualitative feedback. Cannot publish assessments, release grades, manage user roles, or access unassigned cohorts.
3. **Reviewer (`reviewer`):** Academic integrity auditor. Can inspect assigned monitoring event timelines, analyze event metadata (camera interruptions, face absence, multiple faces, tab visibility), and submit neutral review determinations (`Clear`, `Inconclusive`, `Misconduct_Suspected`) with required narrative justification. Cannot alter student marks, view answer keys, or release grades.
4. **Administrator (`admin`):** Institutional administrator. Can provision accounts, manage cohorts and assignments, grant student accommodations (extra time, camera waivers), configure quota thresholds, manage audit logs, and formally execute result release once grading and integrity gates are satisfied.
5. **Product Owner (`product_owner`):** Governance and stakeholder role. Owns operational policies, scope boundaries, pilot metrics, and launch sign-offs. Has read-only oversight across pilot analytics; operational mutations require an administrative role.

---

### 1.2 Comprehensive Permission Matrix

| Operation / Endpoint | Student | Trainer | Reviewer | Admin | Product Owner | Enforcement Mechanism |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Authenticate / Sign In** | Allowed | Allowed | Allowed | Allowed | Allowed | Supabase Auth (`auth.users`) |
| **View Dashboard** | Own Data | Assigned Scope | Assigned Scope | Global | High-Level | Profile + RLS |
| **View Assigned Assessments** | Own Active | Assigned Cohorts | Denied | Global | Global Read | RLS (`assessments` & `cohorts`) |
| **Access Practice Mode** | Allowed | Allowed | Allowed | Allowed | Allowed | Public/Auth RLS (`practice_*`) |
| **Start Timed Attempt** | Own Assigned | Denied | Denied | Denied | Denied | PostgreSQL RPC `start_attempt` |
| **Autosave Responses** | Own Active | Denied | Denied | Denied | Denied | PostgreSQL RPC `save_response` |
| **Upload Practical Files** | Own Active | Denied | Denied | Denied | Denied | Supabase Storage RLS (Private Bucket) |
| **Submit Assessment** | Own Active | Denied | Denied | Denied | Denied | PostgreSQL RPC `submit_attempt` |
| **View Assessment Results** | Own Released | Assigned Cohort | Denied | Global | Global Read | RLS (`attempts.released = true`) |
| **Create/Edit Draft Questions** | Denied | Allowed | Denied | Conditional | Denied | RLS (`questions.author_id`) |
| **Publish Question Versions** | Denied | Conditional | Denied | Allowed | Denied | PostgreSQL RPC `publish_question` |
| **Create Assessments** | Denied | Allowed Draft | Denied | Allowed | Denied | RLS (`assessments`) |
| **Publish Assessments** | Denied | Denied | Denied | Allowed | Policy Sign-off | PostgreSQL RPC `publish_assessment` |
| **Assign Cohorts / Windows** | Denied | Denied | Denied | Allowed | Denied | RLS (`assessment_assignments`) |
| **Mark Theory & Practicals** | Denied | Assigned Submissions | Denied | Conditional | Denied | PostgreSQL RPC `submit_grade` |
| **Inspect Monitoring Logs** | Denied | Denied | Assigned Attempts | Global | Denied | RLS (`monitoring_events`) |
| **Submit Integrity Review** | Denied | Denied | Assigned Attempts | Allowed | Denied | PostgreSQL RPC `submit_review` |
| **Release Graded Results** | Denied | Denied | Denied | **Allowed** | Denied | PostgreSQL RPC `release_results` |
| **Manage Users & Cohorts** | Denied | Denied | Denied | Allowed | Denied | Service Role / Admin RPCs |
| **Grant Accommodations** | Request Only | Recommend | Denied | Allowed | Denied | RLS (`accommodations`) |
| **Submit / Process Appeals** | Submit Own | Feedback Input | Review Input | Manage / Resolve | Policy Oversight | PostgreSQL RPC `process_appeal` |
| **Export CSV Reports** | Denied | Assigned Cohort | Denied | Global | Global Read | Edge Function (Formula Sanitized) |
| **View Audit Trail** | Denied | Denied | Scoped | Global | Global Read | RLS (`audit_logs`) |

---

### 1.3 Mandatory Negative Authorization Tests
To ensure zero cross-student data leakage and strict privilege containment, the backend enforces:
1. `AUTHZ-NEG-01`: Student A calling `GET /attempts/:id` or `GET /responses/:id` belonging to Student B receives `404 Not Found` or `403 Forbidden`; RLS returns 0 rows.
2. `AUTHZ-NEG-02`: Student invoking `POST /questions`, `POST /grades`, or `POST /release-results` is rejected with `403 Forbidden` and audited as an unauthorized privilege escalation attempt.
3. `AUTHZ-NEG-03`: Trainer attempting to read or mark an attempt for a cohort not explicitly assigned to them receives `403 Forbidden`.
4. `AUTHZ-NEG-04`: Reviewer attempting to modify student marks or trigger result release receives `403 Forbidden`.
5. `AUTHZ-NEG-05`: Direct PostgreSQL or Storage bucket access without valid signed JWT receives immediate connection/policy rejection.
6. `AUTHZ-NEG-06`: Student attempting to query question answer keys before, during, or after an attempt receives schema-level denial (keys reside in a separate protected table not accessible via student RLS).

---

## 2. Assessment Operational Rules

### 2.1 Practice Mode vs. Graded Assessment Mode
- **Practice Mode:**
  - Unlimited attempts across all 4 domains (Excel, SQL, Power BI, Python).
  - Immediate question-level feedback, complete explanations, and topic breakdowns.
  - Optional in-browser Pyodide (Python) and sql.js (SQLite) practice runners isolated in Web Workers.
  - Camera monitoring disabled by default.
  - Scores and metrics are educational feedback only; never count toward official marks, transcripts, or attempt counters.
- **Official Graded Assessment Mode:**
  - Strict cohort membership, defined availability window (`window_start` to `window_end`), and attempt limits (default 1 attempt).
  - Mandatory camera and hardware preflight before examination launch.
  - Server-authoritative timer, real-time autosave with revision tracking, and immutable submission receipts.
  - Event-only camera monitoring active throughout the attempt.
  - Submitted practical files marked manually by trainers against rubrics.

### 2.2 Timed Attempt Lifecycle & Server Authority
The complete lifecycle follows strict state machine transitions:

```mermaid
stateDiagram-v2
    [*] --> Scheduled: Admin Assigns Cohort
    Scheduled --> Preflight: Student Opens Exam Window
    Preflight --> In_Progress: Camera Check Passes (RPC start_attempt)
    In_Progress --> In_Progress: Autosave Responses (RPC save_response)
    In_Progress --> Submitted: Student Clicks Submit (RPC submit_attempt)
    In_Progress --> Expired: Server Deadline + 60s Elapsed
    Submitted --> Marking: Objective Auto-Graded; Trainer Queue
    Expired --> Marking: Objective Auto-Graded; Trainer Queue
    Marking --> Completed: Manual Rubrics Scored
    Completed --> Flagged_Review: Events Present > Threshold
    Completed --> Ready_For_Release: Clean Attempt / No Flags
    Flagged_Review --> Ready_For_Release: Reviewer Resolves Flag
    Ready_For_Release --> Released: Admin Triggers Release
    Released --> Appealed: Student Requests Review (within 7d)
    Appealed --> Released: Re-mark Decided & Audit Logged
    Released --> [*]
```

#### State Transition Specifications
1. **Creation & Idempotent Start (`start_attempt`):**
   - Atomically verifies student cohort eligibility, current time within `[window_start, window_end]`, and remaining attempts.
   - Idempotency Guarantee: If an attempt is already `in_progress` for the assignment, the server returns the existing attempt ID, remaining time, and saved responses rather than spawning a duplicate attempt.
   - Server calculates `server_deadline = now() + (assessment.duration_minutes * accommodation_multiplier)`. Client device clocks are ignored.
2. **Autosave & Monotonic Revision Tracking (`save_response`):**
   - Every answer modification generates an incremented local revision ID (`revision_id: int`).
   - Server validates attempt status is `in_progress` and `now() <= server_deadline + 60s_grace`.
   - Rejects stale writes (`payload.revision_id <= db.revision_id`).
   - Responds with `{ status: "acknowledged", revision_id: n, server_timestamp: ISO }`.
   - The UI displays "Saving..." during transit and changes to "Saved" ONLY upon server acknowledgment.
3. **Idempotent Submission & Receipt Generation (`submit_attempt`):**
   - Submissions are atomic and irrevocable. Answers freeze permanently upon submission.
   - Repeated submission requests return the existing submission receipt without error.
   - Receipt contains: `attempt_id`, `student_hash`, `submission_timestamp_utc`, `total_questions_answered`, `file_checksums`, and a cryptographic verification HMAC.
4. **Hard Deadline & Grace Window Policy:**
   - Server enforces a strict hard deadline. A 60-second grace window is granted exclusively to accommodate network transit latency for in-flight autosave packets.
   - Disconnected students who reconnect before the deadline resume with server-calculated remaining time. Technical disconnection does not extend the deadline unless an administrator grants an accommodation.

### 2.3 Monitoring Preflight & Event Metadata Rules
1. **Preflight Protocol:**
   - Preflight occurs *before* starting the timer.
   - Checks: 1) Camera permission granted over HTTPS; 2) Video stream active; 3) MediaPipe Face Landmarker initialized; 4) User face centered in bounding frame; 5) Baseline lighting and stability confirmed.
   - If preflight fails or is denied, the exam timer **does not start**. Student receives actionable troubleshooting guidance or requests an admin accommodation.
2. **Event Detection & Thresholds:**
   - Processed locally in a browser Web Worker at 2 FPS (500 ms sampling interval):
     - `face_absent`: No face detected for > 10 consecutive seconds.
     - `multiple_faces`: 2+ distinct faces detected for > 3 consecutive seconds.
     - `significant_movement`: Head pitch/yaw rotation > 25° for > 5 consecutive seconds.
     - `tab_hidden`: Document visibility state changes to hidden for > 3 seconds.
     - `camera_interrupted`: Video stream stops, permission revoked, or hardware disconnected.
3. **Non-Punitive Event Handling:**
   - Events are logged as neutral timestamped metadata records: `{ event_type, start_time, end_time, duration_seconds, confidence }`.
   - Camera disconnection preserves all saved answers, keeps the timer running, alerts the student to reconnect, and logs a `camera_interrupted` event.
   - Technical interruptions, single tab switches, or ordinary posture shifts never deduct marks, never trigger automatic failure, and never accuse the student of cheating.

### 2.4 File Upload Rules & Free-Tier Quota Guards
1. **Practical File Submission:**
   - Permitted file types: Microsoft Excel (`.xlsx`, `.xls`), Power BI (`.pbix`), SQL (`.sql`), Python (`.py`), and documentation (`.pdf`, `.docx`).
   - Maximum file size cap: **20 MB per file**.
   - Client pre-validates MIME type, file extension, and file size before initiating upload.
   - Uploads write directly to Supabase Private Storage with generated UUID paths (`practical-uploads/{attempt_id}/{question_id}_{uuid}.ext`).
   - Server computes and stores SHA-256 checksum and file byte size.
2. **Storage Quota Safeguards (1 GB Ceiling):**
   - **Normal (< 70% / 700 MB):** Standard operations.
   - **Warning (&ge; 70% / 700 MB):** Administrative dashboard alert; automated notification to review storage.
   - **Restriction (&ge; 85% / 850 MB):** Circuit breaker locks creation of new practical file assignments; existing in-progress uploads complete; student text answer autosaves remain unaffected.
   - Student answers and submitted files are **never deleted** automatically to free up quota.

---

## 3. Grading & Scoring Rules

### 3.1 Hybrid Scoring Model
Scoring combines server-authoritative objective auto-grading with rubric-driven manual marking:

```
Total Assessment Marks = Objective Auto Marks + Manual Theory Marks + Manual Practical Marks
Earned Percentage = (Total Earned Marks / Maximum Assessment Marks) * 100
```
- Total percentage is displayed to **two decimal places** (e.g. `84.25%`), while internal calculations retain full floating-point precision.
- Default pass threshold is **60%**, configurable per assessment.
- Optional practical domain threshold requires at least **50%** in practical questions to pass the domain.

### 3.2 Objective Question Auto-Grading Rules
1. **Single-Choice Multiple Choice Questions (MCQ):**
   - Correct option selected: **100% of question marks**.
   - Incorrect option or unselected: **0 marks**.
   - Negative marking: **Off by default (0 marks for wrong answers)**.
2. **Multi-Select Multiple Choice Questions:**
   - Partial credit is calculated server-side using the balanced formula:
     $$\text{Earned} = \max\left(0, \frac{\text{Correct Selected} - \text{Incorrect Selected}}{\text{Total Correct Options}}\right) \times \text{Question Marks}$$
   - Penalizes guessing without dropping the question score below zero.
3. **Protected Answer Keys:**
   - Answer keys (`correct_options`, `solution_notes`) reside exclusively in `assessment_answer_keys` and are accessible solely by trusted database functions (`SECURITY DEFINER`). Answer keys are never returned to student clients.

### 3.3 Manual Grading & Rubric Rules
1. **Short-Answer Theory & Practical Files:**
   - Evaluated by assigned trainers using structured, multi-criterion rubrics frozen at assessment publication.
   - Each rubric contains 2 to 5 distinct criteria (e.g., *Formula Accuracy*, *Data Modeling / DAX*, *Efficiency & Formatting*, *Business Insight*).
   - Each criterion specifies: `criterion_name`, `max_marks`, `scoring_levels` (e.g., Excellent, Good, Partial, Inadequate), and explicit performance descriptors.
   - Trainers input awarded marks per criterion and provide qualitative feedback.
   - Server validates: `sum(criterion_awarded_marks) <= question_max_marks` and `criterion_awarded_marks >= 0`.
2. **SQL & Python Equivalence:**
   - Trainers are required to accept equivalent correct solutions (e.g., equivalent ANSI SQL joins, CTEs vs. subqueries, list comprehensions vs. loops) matching expected output.

---

## 4. Review, Release & Appeals Lifecycle

### 4.1 Two-Gate Result Release Policy
Results remain strictly masked (`attempts.is_released = false`) until an Administrator executes release. Release requires two quality gates:
1. **Gate 1 — Grading Completion:** All objective questions auto-graded and all manual short-answer and practical questions evaluated with completed rubrics.
2. **Gate 2 — Integrity Clearance:**
   - Attempts with **zero flags**: Automatically cleared for release upon grading completion.
   - Attempts with **flagged monitoring events**: Must have an explicit human review decision recorded by an assigned Reviewer (`Clear`, `Inconclusive`, or `Escalated`) with written narrative justification.
- Unflagged attempts are never held back by pending reviews of flagged peers.

### 4.2 Human Review Workflow
- Reviewers inspect the chronological event timeline: timestamp, event type, duration, and confidence.
- Reviewer submits a structured evaluation:
  - `Determination`: `Clear` (routine movement / false positive), `Caution_Noted` (minor unverified anomalies), or `Formal_Review_Recommended`.
  - `Narrative Reason`: Mandatory explanation of context.
- Reviewers have **no ability** to alter student marks or issue academic penalties. Any penalty recommendation escalates to the Academic Board.

### 4.3 Student Appeals Workflow
1. Students can submit an appeal within **7 calendar days** of result release.
2. Appeal requires selecting specific questions and providing written justification.
3. Status moves: `Submitted` &rarr; `Under_Review` &rarr; `Resolved` / `Rejected`.
4. Administrator assigns a second independent trainer for re-evaluation.
5. Re-marking updates rubric marks, stores revision numbers, and preserves previous marks and feedback in `grade_audit_logs`.

---

## 5. Website Trust & Legal Compliance Policies
To satisfy institutional and regulatory trust requirements:
- **Privacy Policy (`/privacy`):** Fully outlines purpose-limited monitoring, zero continuous video recording, client-side MediaPipe computation, 30-day monitoring retention, and DPDP / MeitY adult-learner compliance.
- **Terms of Service (`/terms`):** Codifies academic integrity, ownership of question materials, assessment attempt rules, and student appeal rights.
- **Cookie & Storage Consent (`/cookies`):** Transparently discloses Supabase authentication cookies and IndexedDB offline exam queues; zero third-party tracking or advertising scripts.
- **Accessibility & Contrast:** WCAG 2.1 AA compliant across all assessment workflows with accessible forms, focus indicators, and keyboard palette navigation.
- **Data Deletion:** Clear administrative channel (`/privacy/data-request`) allowing verified adult learners to request data access or account deletion following mandatory institutional audit retention.
