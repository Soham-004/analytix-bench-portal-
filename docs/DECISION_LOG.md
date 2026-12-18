# Project Decision Log & Audit Register
**Project:** Student Assessment Platform (DataSpace Academy)  
**Version:** 1.0 (MVP)  
**Stage:** Stage 1: Discovery and Rules — Sub-stage 1a  
**Status:** Approved Technical Decisions for Implementation Baseline

This document consolidates and formally records the resolution of all architectural, operational, and UX decisions identified across the Software Requirements Specification (SRS Table 22: DEC-001 through DEC-035) and UI/UX Specification (Table 16: UX-D01 through UX-D09).

---

## 1. Core Architectural & Operational Decisions (SRS DEC-001 – DEC-035)

| Decision ID | Area & Topic | Source Ref | Approved Resolution & Implementation Rule |
| :--- | :--- | :--- | :--- |
| **DEC-001** | **Authentication Provider & Login Method** | SRS §1, §10 | **Supabase Auth with Email and Password.** Pilot users sign in via institutional email and secure password. Magic links and OAuth are deferred to avoid third-party provider complexity. |
| **DEC-002** | **Account Provisioning & Registration** | SRS §1, §4.1 | **Admin-Provisioned Onboarding.** Administrators create user accounts and assign initial roles and cohorts. Public self-registration is closed to enforce the pilot boundary and preserve free-tier quotas. |
| **DEC-003** | **Learner Age Scope & Data Protection** | SRS §1.2, §10 | **Adult-Only Pilot (Age 18+).** Restricting initial pilot to adult learners simplifies compliance under India's Digital Personal Data Protection (DPDP) Act / MeitY guidelines. Age consent checkbox enforced at onboarding. |
| **DEC-004** | **Cohort Sizing & Validation Target** | SRS §1.2, §10 | **20 Concurrent Students Benchmark.** Pilot validation test is sized at 20 concurrent students on Supabase Free and Cloudflare Pages. System enforces throttled batching if cohorts exceed 25 users. |
| **DEC-005** | **Canonical Institute Timezone** | SRS §6 | **UTC Database Storage with Asia/Kolkata (IST) Presentation.** All database timestamps (`created_at`, `submitted_at`, `window_start`, `window_end`) store UTC ISO-8601 strings. Frontend renders Indian Standard Time (IST / UTC+05:30) with explicit timezone indicators. |
| **DEC-006** | **Passing Mark & Thresholds** | SRS §4.5 | **Default 60% Overall Pass Mark.** Configurable per assessment by authors. Practical section requires minimum 50% earned marks to pass full domain assessment. |
| **DEC-007** | **Assessment Blueprint & Workload** | SRS §4.5, §17.2 | **Illustrative 100 Marks / 120 Minutes Blueprint:** 20 MCQ marks (auto-graded), 30 Short-Answer theory marks (rubric-graded), 50 Practical marks (rubric-graded file submissions across Excel/SQL/PowerBI/Python). |
| **DEC-008** | **Negative Marking & Multi-Select Scoring** | SRS §4.5 | **Zero Negative Marking.** Partial credit for multi-select questions is calculated as: `(Correct_Selected - Incorrect_Selected) / Total_Correct`, floored at 0. Single-choice MCQs are all-or-nothing. |
| **DEC-009** | **Late Answers & Interruption Policy** | SRS §4.4 | **Server-Authoritative Hard Deadline.** A 60-second grace window is permitted exclusively for in-flight autosave network latency sync. Any response received by the server past deadline + grace is rejected. Disconnected students resume with server-calculated remaining time. |
| **DEC-010** | **Camera Interruption Handling** | SRS §4.4, §4.10 | **Non-Punitive Event Logging.** Camera disconnects, permission revokes, or video stream stalls log an `interruption_event` and mark a coverage gap in the timeline. The exam timer continues; answers remain saved; student is alerted to reconnect camera without aborting the exam. |
| **DEC-011** | **Monitoring Calibration & Event Thresholds** | SRS §4.10, §5 | **Standard Heuristic Thresholds:** <br>• Face absent > 10 consecutive seconds &rarr; `face_absent`<br>• Multiple faces detected > 3 consecutive seconds &rarr; `multiple_faces`<br>• Head pose pitch/yaw deviation > 25° for > 5 consecutive seconds &rarr; `significant_movement`<br>• Tab switch / browser unfocus > 3 seconds &rarr; `tab_hidden`<br>Sampling rate: 2 FPS (500 ms interval) via Web Worker. |
| **DEC-012** | **Monitoring Evidence Scope** | SRS §2.2, §4.10 | **Strictly Event-Based Metadata.** No continuous video recording, no audio capture, and no periodic full webcam snapshots stored. Only timestamped JSON metadata rows (`event_type`, `timestamp_utc`, `duration_seconds`, `confidence`) are persisted. |
| **DEC-013** | **Accommodations & Camera Alternatives** | SRS §4.10 | **Administrative Accommodation Records.** Admins can grant extra time (e.g. +25% or +50% duration) and camera check waivers for students with approved accommodations or hardware incompatibilities. |
| **DEC-014** | **Appeal Workflow & Lifecyle** | SRS §4.13 | **Formal 3-Stage Appeal Process:** `Submitted` &rarr; `Under_Review` &rarr; `Resolved` / `Rejected`. Appeals permit independent re-marking of rubric-scored items. Original marks, reasons, and updated marks are preserved with auditor IDs. |
| **DEC-015** | **Trainer Marking Turnaround** | SRS §4.5 | **Target Turnaround:** 3 business days from assessment window close. System provides a trainer queue sorted by submission timestamp. |
| **DEC-016** | **Practical File Upload Limit** | SRS §4.4, §10 | **20 MB Cap Per Practical File.** Allowed extensions: `.xlsx`, `.xls`, `.pbix`, `.sql`, `.py`, `.pdf`, `.docx`. Enforced by client pre-validation and Supabase Storage bucket policy. |
| **DEC-017** | **Storage Quotas & Circuit Breakers** | SRS §10, SDP §2.2 | **Circuit Breaker Levels on 1 GB Bucket:**<br>• Normal: < 700 MB (70%)<br>• Warning: &ge; 700 MB (70%) &rarr; Admin alert notification<br>• Restrictive Lock: &ge; 850 MB (85%) &rarr; Block new uploads; preserve existing answers and DB transactions. |
| **DEC-018** | **Monitoring Metadata Retention** | SRS §10 | **30-Day Retention Window.** Monitoring event logs are scheduled for hard deletion 30 days after results are released, unless an active appeal is open. |
| **DEC-019** | **Official Academic Grade Retention** | SRS §10 | **Permanent / 3-Year Academic Archive.** Core attempt records, rubric evaluations, and final percentages are preserved indefinitely in PostgreSQL tables with RLS. |
| **DEC-020** | **Database Backup Cadence** | SRS §10, §11 | **Weekly Snapshot + Pre-Exam Export.** Supabase daily automated backup plus automated manual schema/data dump prior to scheduled cohort exam windows. Restore procedure tested in Stage 5b. |
| **DEC-021** | **Practical Task Fallbacks** | SRS §4.4, SAD §17 | **Download Starter Files + Fallback Prompts.** Practice and exam modes supply downloadable `.xlsx` / `.pbix` templates. If a student computer lacks Power BI Desktop, conceptual analytical queries are provided. |
| **DEC-022** | **Free-Tier Verification Protocol** | SRS §10 | **Automated Quota Polling.** Health check function monitors DB size (`pg_database_size`) and storage usage against free-tier thresholds. |
| **DEC-023** | **Backend Implementation Contracts** | SRS §7, SDP §3 | **Versioned PostgreSQL Functions / Edge Functions.** All client-to-backend operations follow strongly-typed TypeScript interfaces matching PostgreSQL RPC contracts. |
| **DEC-024** | **Accessibility Conformance Target** | SRS §10, UI/UX §13 | **WCAG 2.1 AA Compliance.** Minimum 4.5:1 contrast for regular text; full keyboard accessibility on question palette and action buttons; screen-reader accessible form fields with explicit labels. |
| **DEC-025** | **Latency & Performance Targets** | SRS §10 | **P95 Save Latency &le; 2 seconds; Dashboard Load &le; 4 seconds.** Offline queue handles packet drops; UI indicates "Syncing..." and "Saved" truthfully. |
| **DEC-026** | **Automated Cleanup Cron** | SRS §10 | **Scheduled Supabase PG_CRON / Edge Function.** Runs nightly to purge monitoring logs older than 30 days post-result release without pending appeals. |
| **DEC-027** | **CSV Export Security & Privacy** | SRS §4.7 | **Sanitized CSV Outputs.** Trainer/Admin result exports prepend a single quote (`'`) to cells starting with `=`, `+`, `-`, or `@` to eliminate formula injection. Personal emails masked where appropriate. |
| **DEC-028** | **Release Gates** | SRS §4.12 | **Two-Gate Release Criteria:** 1) All manual rubrics marked; 2) Any flagged monitoring reviews resolved by Reviewer. Unflagged attempts release without requiring manual reviewer sign-off. |
| **DEC-029** | **MeitY & DPDP Regulatory Alignment** | SRS §10, §15 | **Strict Data Minimization.** Local face processing; no raw biometric templates; clear privacy policy; purpose-limited processing; explicit student consent. |
| **DEC-030** | **Result Release Operation Role** | SRS §3.1, §15 | **Admin Only.** Resolved contradiction: Administrator role exclusively executes result publication. |
| **DEC-031** | **Marking Model Phrase Clarification** | SRS §4.5, §15 | **Hybrid.** Resolved contradiction: MCQs are server auto-graded; theory short-answers and practical files are manually graded by trainers. |
| **DEC-032** | **Browser Code Execution Placement** | SRS §12, §15 | **Practice Sandbox Only.** Pyodide and sql.js run exclusively inside browser Web Workers during practice mode; never during graded exams and never on backend servers. |
| **DEC-033** | **Camera Requirement vs. Accommodation** | SRS §4.10, §15 | **Admin Accommodation Override.** Accommodations waive camera preflight and allow completion without camera without penalization. |
| **DEC-034** | **Optional Evidence vs Event-Only Scope** | SRS §2.2, §15 | **Event Metadata Only in MVP.** No video or image evidence is captured or retained in MVP release. |
| **DEC-035** | **Monitoring Gate Release Dependency** | SRS §4.12, §15 | **Flagged-Only Gate.** Clean attempts do not require reviewer sign-off to be released once marked. |

---

## 2. UI/UX Decisions & Token Conventions (UI/UX UX-D01 – UX-D09)

| UX ID | Decision Area | Approved Specification |
| :--- | :--- | :--- |
| **UX-D01** | **Login & Recovery Screens** | Email + Password screen; clean error messages that do not enumerate user accounts. Password reset request sends email link. |
| **UX-D02** | **Role-Based Navigation** | Role-segmented routes: `/student/*`, `/trainer/*`, `/reviewer/*`, `/admin/*`. Navigation sidebars dynamically show only permitted items. |
| **UX-D03** | **Unfinished Screens Guard** | Only production-ready MVP screens in navigation. No placeholder links. |
| **UX-D04** | **Appeal UI & Deadlines** | Student results screen displays "Request Review" button for 7 calendar days following result release. |
| **UX-D05** | **Design System Tokens** | Professional slate palette (`slate-900` text, `indigo-600` primary accent, `emerald-600` success, `amber-600` warning, `rose-600` critical). Contrast tested &ge; 4.5:1. |
| **UX-D06** | **Device Scope** | Primary design targets: Desktop & Laptop (viewport &ge; 1024px). Responsive tablet view for admin/trainer review. Monitored graded exams mandate laptop/desktop with webcam. |
| **UX-D07** | **Neutral Monitoring Language** | Events labelled neutrally in Reviewer UI: "Camera Feed Interruption", "Face Not Visible", "Multiple Persons Detected", "Window Switched". Never use accusatory words like "Cheating" or "Fraud". |
| **UX-D08** | **Storage Feedback** | File upload component displays real-time progress, file size check against 20 MB cap, and human-readable error messages. |
| **UX-D09** | **Onboarding & Notice** | Preflight screen displays clear notice: "Camera check active for academic integrity. No video is recorded or stored. Only event timestamps are processed." |
