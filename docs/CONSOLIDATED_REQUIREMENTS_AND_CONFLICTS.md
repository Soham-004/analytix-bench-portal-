# Consolidated Requirements & Conflict Resolution Specification
**Project:** Student Assessment Platform (DataSpace Academy)  
**Version:** 1.0 (MVP)  
**Stage:** Stage 1: Discovery and Rules — Sub-stage 1a  
**Governing Documents Reconciled:**
1. Original Client Requirements Document (`Assessment_Platform_Requirements.docx`)
2. Product Requirements Document — PRD v0.1 / v1.0 (`1. Product Requirements Document - Student Asssesment Portal.pdf`)
3. Software Requirements Specification — SRS v1.0 (`2. Student_Assessment_Platform_SRS_v1.0.docx`)
4. System Architecture Document — SAD v1.0 (`3. System Architecture Document - Student Assessment Platform.pdf`)
5. UI/UX Design Specification — UI/UX v1.0 (`4. Student_Assessment_Platform_UI_UX_Design_v1.0.docx`)
6. Software Development Plan — SDP v1.0 (`5. Student Assessment Platform - Software Development Plan v1.0.pdf`)

---

## 1. Conflict Resolution Hierarchy
Per the project mandate, where the six source documents present conflicting details or ambiguities, the precedence order is:
1. **Technical Requirements & Constraints:** Controlled by the **SRS (Software Requirements Specification v1.0)**.
2. **Product Scope & Role Boundaries:** Controlled by the **PRD (Product Requirements Document)**.
3. **Data Structures, Schemas & System Boundaries:** Controlled by the **System Architecture Document (SAD) / Database Design**.
4. **Silence / Unspecified Areas:** Select the simplest, most secure, zero-cost-compliant option satisfying stated rules and record it in the **Decision Register**.

---

## 2. Reconciled Conflict Register & Canonical Decisions

| Conflict ID | Topic / Area | Document Divergence | Approved Resolution | Governing Authority |
| :--- | :--- | :--- | :--- | :--- |
| **CR-01** | **Practical Task Execution** | PRD mentions practical assessments across Excel, SQL, Power BI, Python; mentions optional browser execution. | **Official graded assessments rely exclusively on manual file evaluation.** Graded students download resources and upload `.xlsx`, `.pbix`, `.sql`, `.py` work (max 20 MB). Trainers mark them against multi-criterion rubrics. Client-side Pyodide/sql.js is restricted strictly to optional practice mode; never executed server-side. | SRS §12, SDP §1.1, SAD §1 |
| **CR-02** | **Monitoring Stream vs. Storage Cap** | PRD mentions webcam supervision; video streaming would exceed Supabase Free 1 GB file storage in minutes. | **Event-only metadata monitoring.** MediaPipe Face Landmarker runs entirely on-device (client-side) over HTTPS. Detects `face_absent`, `multiple_faces`, `significant_movement`, and browser `tab_hidden`. Only timestamped event logs and coverage gaps are posted to the database. **Zero continuous video or audio retention.** No automatic mark deductions or misconduct verdicts. | SRS §2.2, SAD §1.2, SDP §1.1 |
| **CR-03** | **Result Release Authority** | PRD narrative mentions trainer marking and release; SRS clarifies role boundaries. | **Administrator holds sole authority to release graded results.** Trainers submit completed marks and feedback; reviewers submit integrity evaluations; results remain hidden from students until an Administrator formally triggers cohort or individual release. | SRS §3.1, DEC-030, PRD §1 |
| **CR-04** | **Marking Model: Objective vs. Manual** | PRD mentions manual marking for theory and practicals; also mentions MCQs. | **Hybrid Marking Engine.** Objective MCQs and multi-choice questions are auto-graded by trusted server functions immediately upon submission using protected answer keys. Short-answer and practical uploads are marked manually by assigned trainers via rubric grids. | SRS §4.5, DEC-031 |
| **CR-05** | **Camera Accommodations & Hardware Exemptions** | Graded assessments mandate camera preflight; students with hardware failures or disabilities need access. | **Administrator Accommodation Workflow.** Administrators can grant accommodations (camera waiver, extra time multiplier). When camera waiver is granted, preflight bypasses webcam check, logs the accommodation flag, and permits exam entry. | SRS §4.10, DEC-013, DEC-033 |
| **CR-06** | **Monitoring Review Release Gate** | Ambiguity on whether every single submission requires reviewer sign-off before results can be released. | **Exception-based Release Gate.** Only attempts with flagged monitoring events require formal human review prior to release. Clean attempts without flags can proceed to release once trainer marking is complete. | SRS §4.12, DEC-028, DEC-035 |
| **CR-07** | **Authentication & Account Provisioning** | Provider baseline is Supabase Auth; self-registration vs invite. | **Admin-provisioned accounts.** Self-registration is disabled for the closed single-institute pilot to prevent quota exhaustion and spam. Admins invite/provision student and staff accounts with email/password. | SRS §4.1, DEC-001, DEC-002 |
| **CR-08** | **Free-Tier Limits & Storage Safeguards** | Risk of exceeding free Supabase limits (500 MB DB, 1 GB Storage, 5 GB Egress). | **Enforced Caps & Circuit Breakers.** Individual file upload cap: **20 MB**. Allowed MIME types restricted to `.xlsx`, `.xls`, `.pbix`, `.sql`, `.py`, `.pdf`, `.docx`, `.png`, `.jpg`. System generates admin warning at 70% storage (700 MB) and restricts new uploads at 85% storage (850 MB). Autosave answers are text payloads in DB and remain unaffected. | SRS §10, SDP §2.2, SAD §1 |
| **CR-09** | **Scoring & Pass Threshold** | 100 marks / 120 mins mentioned as blueprint; 60% pass threshold proposed. | **Configurable Assessment Blueprint.** Standard blueprint is 100 marks over 120 minutes (e.g. 20 MCQ, 30 short-answer, 50 practical). Pass threshold default is 60%, configurable per assessment. Total score is earned/max displayed to 2 decimal places. | SRS §4.5, DEC-006, DEC-007 |
| **CR-08** | **Appeals & Integrity Separation** | Clarification on whether appeals can alter monitoring flags. | **Strict Separation of Grading and Integrity Statuses.** Appeals can trigger a second-trainer re-mark of rubrics. Historical marks and auditor logs are permanently preserved with revision numbers. Monitoring logs are immutable audit records and cannot be overwritten. | SRS §4.13, DEC-014, SAD §4 |

---

## 3. Consolidated Technical Baseline
- **Frontend Layer:** React 18+ with TypeScript, Vite, Tailwind CSS, Lucide Icons, deployed on Cloudflare Pages.
- **Backend & Database:** Supabase (PostgreSQL 15+, Supabase Auth, Supabase Storage for practical uploads, PostgreSQL Row-Level Security on all tables).
- **Server-Side Authority:** Server-authoritative timing, attempt creation, question delivery, objective evaluation, and result release using Supabase Database Functions / RPCs and Edge Functions. Client receive timestamp is strictly informational; server arrival time governs deadlines.
- **Local Monitoring:** Google MediaPipe Face Landmarker loaded in browser web worker over HTTPS. Timestamped metadata events emitted to backend; zero continuous video/audio streams recorded or uploaded.
- **Resilient Exam State:** Local IndexedDB/LocalStorage retry queue for offline-resilience; answers are marked "Saved" only upon server acknowledgement with monotonic revision tracking. Idempotent attempt start and submit.

---

## 4. Website Compliance & Trust Checklist Integration
All 19 compliance, trust, and legal privacy items are integrated directly into system specifications:
1. **Privacy Policy (`/privacy`):** Detail event-only monitoring, zero continuous video recording, local MediaPipe processing, MeitY / DPDP adult-learner notice, and data retention windows (30-day monitoring retention).
2. **Terms of Service (`/terms`):** Specify institutional code of conduct, academic integrity standards, intellectual property of assessment questions, and appeal procedures.
3. **Refund Policy (`/refund`):** Institutional educational policy clause (pilot non-commercial notice).
4. **Cookie Policy (`/cookies`):** Disclose essential session cookies (Supabase Auth tokens) and local storage keys (IndexedDB exam cache); no advertising/tracking cookies.
5. **Cookie & Data Consent Banner:** Accessible banner on first visit explaining essential storage and camera access permissions with affirmative consent.
6. **Form Consent:** Explicit consent checkbox prior to starting any monitored assessment explaining event telemetry and human review.
7. **Data Minimization:** No biometric face templates, emotion inference, eye gaze tracking, or continuous camera feeds stored.
8. **Third-Party SDK Audit:** Only open-source / official vetted SDKs: `@supabase/supabase-js`, `@mediapipe/tasks-vision`, `sql.js`, `pyodide`. No telemetry/analytics trackers.
9. **No Dark Patterns:** Honest timer display, truthful autosave state (never claim saved until server acknowledges), neutral monitoring wording (no accusatory alerts).
10. **No Hidden Fees:** Platform is pilot zero-cost; clear display of resources.
11. **Authentic Reviews / Neutral Monitoring:** Monitoring reviewers are human staff with structured review rubrics; flags are purely informational context.
12. **Supported Claims:** Performance targets clearly qualified as pilot validation benchmarks (20 concurrent users), not unconditional SLA guarantees.
13. **Accessibility Alt Text:** All UI images, diagrams, dataset previews, and icons include descriptive `alt` tags and `aria-label` attributes.
14. **Color Contrast Ratio:** Strict compliance with WCAG 2.1 AA (minimum 4.5:1 for normal text, 3:1 for large text and UI components); never rely on color alone for exam status.
15. **Keyboard Navigation:** Full keyboard navigation support (tabbing, focus indicators, shortcuts) across exam player and question palette.
16. **Business & Institute Details:** Footer and about sections explicitly display DataSpace Academy contact info, support email, and physical/registered details.
17. **Age Consent:** Enrolment restricted to adult learners (18+) for the pilot; clear age verification declaration during onboarding.
18. **Unsubscribe Link:** System emails (password resets, notifications) include clear administrative management links.
19. **Data Deletion Request:** Data privacy route (`/privacy/data-request`) allowing students to request account/submission review and deletion in accordance with institutional policy.

---

## 5. Scope Freeze for MVP Release (Stage 1 Exit Baseline)
- **Included Roles:** Student, Trainer/Author, Reviewer, Administrator, Product Owner.
- **Included Domains:** Microsoft Excel, SQL, Microsoft Power BI, Python.
- **Included Modes:** Ungraded Learning Practice Mode (unlimited attempts, immediate feedback, optional sandbox) and Formal Graded Timed Assessments (device preflight, server timer, autosave, practical file upload, manual marking, human monitoring review, appeals).
- **Explicitly Excluded / Deferred:** Continuous video streaming/recording, facial identification/recognition, emotion detection, eye-gaze cheating verdicts, live proctoring multi-webcam grids, paid cloud code sandboxes, paid AI autograding, and automated student penalties.
