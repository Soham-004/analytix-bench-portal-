# Student Assessment Portal — P0 Security Hardening Report

**Review date:** 2026-12-06  
**Status:** Partial remediation implemented; **not production-ready and not security-certified**.  
**Scope:** Source review and local frontend changes for authentication, authorization, examinations, proctoring, release, and database migrations. No deployment or live database operation was performed.

## Executive summary

The browser authentication path now delegates identity and credentials to Supabase Auth. Application roles and active status are loaded from `profiles`; exam and result pages use Supabase-backed services; the P0 migration adds scoped RLS and server RPCs for important actions. Reviewer access is now tied to explicit attempt assignments in both assessment models, with a Supabase-backed queue and admin assignment controls. Legacy fixture-backed privileged routes redirect into existing dashboard workflows. The latest TypeScript/Vite build and lint pass, and the generated bundle scan found no service-role/JWT secret patterns.

This work does **not** establish production readiness. The migration has not been applied or executed against PostgreSQL, and there are no authenticated role-by-role RLS tests. Reviewer assignment enforcement is source-implemented but not database-verified. Exam scheduling semantics, the dual assessment models, appeal workflow, legacy seed rows and remaining service fallbacks need resolution. See [Remaining risks](#remaining-risks).

## Architecture and dependency map

```text
Browser
  React Router / RoleProtectedRoute
    -> SessionProvider
       -> Supabase Auth session (identity, refresh, logout)
       -> profiles row (authoritative role + active state)
    -> feature pages and service modules
       -> Supabase JS client using public/anon key
          -> PostgreSQL RLS policies and SECURITY DEFINER RPCs
          -> Supabase Storage policies

Exam flow: assigned exam query -> sanitized question RPC -> start/save/violation/finalize RPCs
Results flow: exam attempts + answers under RLS / separately, legacy attempts -> release RPC
```

Frontend route guards provide navigation control only. Database policy and trusted RPC checks are the intended security boundary. The project currently has two assessment/attempt models (`examination_*` and core `attempts`/`responses`); release/review and proctored exam flows do not yet form one unified workflow.

## Findings and corrections

| Finding | Severity / scenario | Correction in this work | Verification |
|---|---|---|---|
| Local demo account/password authentication could impersonate users | Critical: known local credentials or fabricated account state could grant access | Replaced production login/signup/logout/session restoration with Supabase Auth; role and active state load from `profiles`; generic auth errors; profile creation uses the auth-user trigger. | Source inspection; production build and lint pass. Live login, refresh, expiry and logout were **not tested**. |
| Browser-supplied role/session state could outlive logout or authorize privileged routes | Critical: stale state or modified browser data could access protected UI | Session context listens to Auth changes, verifies profile, tracks loading and synchronization; routes check current role and active account. | Source inspection; build and lint pass. Direct API/RLS bypass attempts **not tested**. |
| Direct table policies and privileged operations needed tighter boundaries | Critical: a student or unassigned staff user could read/write protected records | Added migration `00010_p0_security_hardening.sql`: scoped policies, profile role mutation guard, server-authoritative RPCs, RPC privilege revocation/grants, storage policy updates, profile/auth linkage for new/changed rows, and `public` schema CREATE revocation. | Static SQL review only. Migration parse/application, effective grants, policy behavior and RPC attack tests **not tested**. |
| Student question retrieval could expose correct answers | Critical: inspect table/RPC/network responses before release | Student exam retrieval uses sanitized question data; answer-key table access is restricted; student answer/attempt reads are release-gated by policy helper. | Static source/migration review; bundle secret-pattern scan. Actual Supabase table/RPC/network probes **not tested**. |
| Client state could influence submission, timing, warning counts or ownership | Critical: altered requests could change another attempt, extend time, or duplicate/forge submission | Added server RPC workflows for start, answer save, violation record, and finalization, deriving user from `auth.uid()`; frontend proctored runner uses these paths. | Build and lint pass; SQL static review. Concurrency, timeout, replay, duplicate-submission and modified-payload tests **not tested**. Start RPC does not yet enforce the exam’s scheduled window. |
| Mock exam/results/release flows could present fake records or indicate success | High: staff/student could act on fixtures rather than persisted data | Replaced student assigned exams, preflight, exam player, results and admin release queue with DB-backed queries/actions; result release uses the admin RPC. | Build and lint pass. No live DB end-to-end run. |
| Reviewer RPC and RLS did not enforce per-attempt assignment | Critical: any reviewer could view violation records and submit a decision for an arbitrary attempt ID | Added assignment columns for both attempt models, admin-only assignment RPC, scoped event/profile/review/appeal policies, server-side assignment checks and immutable proctoring decisions. Reviewer dashboard reads assigned records; admin release governance supports assignment. | Static SQL/source review; build/lint pass. Migration and adversarial DB tests **not tested**. |
| Mock pages were wired to privileged routes | High: staff could see fixture records as if they were real | Trainer author/marking paths and admin users route now redirect to existing dashboard tabs; reviewer screen is DB-backed; special trainer demo branch removed. | Source route review; build/lint pass. Legacy fixture page files remain but are not routed by `App.tsx`. |
| Proctoring technical state/false positives and privacy claims require runtime validation | High: users could be misclassified or snapshots retained unexpectedly | Existing MediaPipe flow performs face count/head-pose detection, camera lifecycle cleanup and event submission; migration records events through trusted RPC. | Source inspection only. No supported-browser/device camera, permission-denial, disconnect, model-failure or storage-retention tests. The client event itself remains an observation, not proof of misconduct. |

## Authentication architecture

1. Supabase Auth signs up and authenticates email/password identities; passwords are not verified or hashed by application JavaScript.
2. Supabase-managed session restoration and auth-state callbacks provide identity. Local storage is used for non-authoritative per-user progress/preferences only; it is not proof of identity or role.
3. The session service resolves the authenticated user’s `profiles` row and validates role/active state before exposing the application user.
4. A database trigger creates the profile for a newly registered Auth user with the constrained default role. Privileged role changes use admin RPCs.
5. Route guards check role for navigation; every protected query/write still depends on RLS or an authorization-checked RPC.
6. Logout calls Supabase Auth and clears application state. Auth callback sequencing was adjusted to avoid stale session races.

**Provisioning limitation:** Existing seed migration content includes deterministic profile/sample records, and the new `profiles_auth_user_fk` is `NOT VALID` to preserve legacy rows. Mark seed data local/dev-only and reconcile legacy identities before production. Do not infer that seed profiles can authenticate.

## Role permission matrix

| Capability | Student | Trainer | Reviewer | Admin |
|---|---|---|---|---|
| Own profile and session | Own profile/session | Own profile/session | Own profile/session | Own profile/session; administrative user management via RPC |
| Assignments and exams | Active enrollment/own attempt, subject to RLS | Assigned students or owned exam scope (policy dependent) | No exam authoring intended | Administrative scope |
| Answer keys and grading | No key; own result only after release | Scoped marking, subject to policy | No grade/result release | Administrative release/override scope |
| Proctoring violations | May trigger allowed events; cannot directly write history | Assigned trainer/exam scope intended | Assigned attempt only under reviewer RLS | Administrative scope |
| Review decisions | No | No | Assigned attempt only; server RPC derives reviewer identity | Admin assigns reviewer and has administrative scope |
| User roles, locks, result release | No | No | No | Admin RPCs |

This matrix describes intended and inspected boundaries, not verified effective permissions. DB-level integration tests are required before relying on it.

## Database security review

Migrations reviewed: `00001_initial_schema.sql`, `00002_row_level_security.sql`, `00003_storage_buckets.sql`, `00005_rpc_functions.sql`, `00007_admin_courses_and_sections.sql`, `00008_examination_system.sql`, `00009_proctoring_system.sql`, and `00010_p0_security_hardening.sql`.

The initial/RLS migrations enable RLS for the core profiles, cohorts/memberships, questions/versions/answer keys, assessments/assignments, accommodations, attempts/responses/submissions, monitoring, grades/results, appeals, audit and consent tables. Examination and proctoring migrations enable RLS on their added tables. The P0 migration replaces selected policies and tightens role/ownership scopes, adds reviewer and admin RPC paths, and narrows storage access.

The migration’s `SECURITY DEFINER` functions set a fixed `search_path`, derive actor identity from `auth.uid()`, contain explicit role/ownership checks for the major RPCs, and revoke default `PUBLIC`/`anon` execution before granting to `authenticated`. `public` schema CREATE is revoked from public API roles. This is a source-level review; function owners, effective grants, table grants, all inherited policies, extension/schema resolution and RLS bypass behavior remain unverified in a live database.

| Table family | RLS evidence in migration sources | Assessment / remaining check |
|---|---|---|
| Profiles, cohorts, cohort memberships | Enabled in 00002; scoped/replaced policies in 00010 | Static reviewed; validate self-update columns, cross-role joins and trainer/reviewer assignment scope. |
| Questions, versions, protected answer keys, assessments, assignments | Enabled in 00002; scoped policies in 00010 | Static reviewed; validate each CRUD operation and confirm no answer fields leak through views/RPCs. |
| Accommodations, attempts, responses, files, submissions | Enabled in 00002; scoped policies/RPCs in 00010 | Static reviewed; test ownership transfer, update/delete and file object paths. |
| Monitoring events/reviews, grades, releases, appeals, decisions, audit, consent | Enabled in 00002; policies/RPCs in 00010 | Static reviewed; reviewer assignment added; DB behavior and audit immutability still require live tests. |
| Examination sets/questions/options/attempts/answers/reports | Enabled in 00008; student/release policies updated in 00010 | Static reviewed; no DB test, scheduling window and timezone behavior unresolved. |
| Proctoring violations/alerts | Enabled in 00009; updated policies in 00010 | Reviewer scope uses assigned attempt; verify effective policies, trainer assignment and snapshot storage rules in DB. |
| Storage objects | Bucket/policies in 00003; updates in 00010 | Static review only; direct object download/upload/list probes not performed. |

## Examination security

- **Answer protection:** Student-facing exam data is returned through a sanitized RPC. `student_answers` and `examination_attempts` are gated so correct answers and results are unavailable before configured release conditions. Actual output inspection under a student token is **not tested**.
- **Ownership and writes:** Exam attempt creation, answer save, violation capture and finalization use RPCs that derive the caller from Auth and validate ownership/status. Direct database/API tampering probes are **not tested**.
- **Timing:** The browser timer is not authoritative for the server’s final state. `start_proctored_exam_attempt` currently does not reject starts outside the scheduled exam window. The result helper compares a timestamp assembled from date/time against UTC; timezone meaning must be explicitly defined and tested.
- **Duplicate/transition integrity:** RPC code checks attempt state and performs server-side finalization; database concurrency, replay, repeated submit, autosave/finalize races, and deadline behavior are **not tested**.
- **Release:** Release queue reads DB attempts and admin release calls the server RPC. The project has a separate legacy attempt/release model; end-to-end consistency is **not tested**.
- **Appeals:** The old results screen’s fixture appeals were removed. The existing appeal service targets the legacy model, so the live exam flow lacks a verified appeal workflow.

## Proctoring security

- **Detection:** `faceMonitorService.ts` uses MediaPipe Face Landmarker, camera frames, face counts and head-pose estimates. It runs locally and emits monitoring events; camera/video streams are not intentionally persisted as continuous recordings.
- **Lifecycle:** `ProctoredExamRunner` starts/stops camera monitoring, handles visibility changes, and removes event listeners on cleanup. Browser/device behavior was not exercised.
- **Integrity:** Event writes go through an RPC; event counts and review outcomes should be server-generated. A browser can still spoof a permitted event request, so events are indicators for human review, not independently trustworthy evidence.
- **Reviewer authorization:** Assignment columns and policies now scope event reads and decisions to the assigned reviewer. Admin assignment is audited; proctoring decisions are append-only per reviewer/attempt. This is not production-verified until the migration and cross-reviewer denial tests run against Supabase.
- **False positives/privacy:** Technical camera/model failures are handled in the client flow, but classification, snapshot retention/access, user consent and deletion controls require live verification and policy review. Never treat face/head-pose signals alone as confirmed misconduct.

## Verification results

| Test/check | Expected | Actual | Status | Evidence |
|---|---|---|---|---|
| TypeScript production build | Type-check and bundle complete | Completed; 2,207 modules transformed | **PASS** | `npm run build` in `frontend` |
| Frontend lint | No lint errors | Exit code 0 | **PASS** | `npm run lint -- --quiet` |
| Reviewer assignment source paths | Non-assigned reviewer cannot read or decide attempt | Both review RPCs check assigned reviewer; relevant event, profile and review policies are assignment-scoped | **PASS (static review only)** | `00010_p0_security_hardening.sql`; live RLS not tested |
| Privileged fixture route scan | Staff routes do not render mock-backed workflow pages | Legacy trainer/admin routes redirect to dashboard tabs; reviewer page uses RLS-backed service | **PASS (source review)** | `frontend/src/App.tsx`, `ReviewerDashboard.tsx`, `TrainerDashboard.tsx` |
| Generated bundle secret-pattern scan | No service-role key/JWT-like secret matches | No matches in generated `dist`; frontend `.env*` files absent | **PASS (limited scan)** | Local `rg` scan; patterns cannot prove all secret formats absent |
| Supabase Auth signup/login/restore/expiry/logout | Authenticated session behaves correctly | No configured Supabase project/credentials used for test | **NOT TESTED** | Source review only |
| Four-role RLS matrix and modified-request attacks | Unauthorized reads/writes rejected by DB | No Supabase CLI/database connection; not executed | **NOT TESTED** | Migration source only |
| Migration application/SQL validation | Ordered migration applies cleanly | Supabase CLI unavailable; no database connection | **NOT TESTED** | File exists; not applied |
| Answer-key direct table/RPC/network probe | Student cannot obtain key before release | No student token/database; not executed | **NOT TESTED** | Static policy/RPC inspection only |
| Exam timing/replay/duplicate submission | Server enforces window, deadline and single transition | No integration tests; start window gap found | **FAIL / NOT VERIFIED** | Source review of start and finalization RPCs |
| Reviewer assignment scope | Reviewer sees/decides assigned attempts only | Assignment checks and scoped policies present in migration; behavior has not run against a DB | **PASS (static review only)** | `00010_p0_security_hardening.sql`; live cross-reviewer probe remains **NOT TESTED** |
| Camera/proctoring device tests | Correct behavior under supported browser failures | Not run on browser/device | **NOT TESTED** | Source review only |
| Python test suite | Existing tests execute | `pytest` unavailable; unittest discovery found zero; one-off function runner had 28 passes and 19 failures (many stale source/UI assertions) | **FAIL / INCONCLUSIVE** | Prior local test invocation; do not treat as security validation |

The repository also contains `supabase/tests/00006_security_hardening_and_rls_tests.sql`, but its `RAISE NOTICE` assertions do not establish role-isolated RLS behavior; it was not counted as a successful security test.

## Modified file register

**Important provenance note:** During this work, numerous source files and a full P0 migration appeared/changed concurrently in the shared workspace. There is no `.git` directory in this workspace, so a reliable baseline diff and per-line authorship could not be established. The list below is the observed current set of implementation files involved in this remediation, not a claim that every line was changed by this agent. The report itself is newly created.

| File(s) | Problem and modification summary | Verification |
|---|---|---|
| `frontend/src/context/SessionContext.tsx`, `frontend/src/services/sessionService.ts`, `frontend/src/services/supabase.ts`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/App.tsx`, `frontend/src/layouts/RootLayout.tsx` | Local/fabricated identity replaced with Supabase Auth session and DB profile role; route/session synchronization and auth flows updated. | Build/lint; no live Auth test. |
| `frontend/src/services/apiService.ts`, `accountService.ts`, `accommodationService.ts`, `adminReportService.ts`, `appealService.ts`, `assessmentConfigService.ts`, `auditLogService.ts`, `courseService.ts`, `examinationService.ts`, `faceMonitorService.ts`, `monitoringEngine.ts`, `questionBankService.ts`, `quotaService.ts`, `releaseService.ts`, `reviewService.ts` | Services moved toward Supabase queries/RPCs and fail-closed handling; reviewer queue and assignment services use RLS/RPCs. Some legacy fallback/mock functions remain. | Build/lint; no DB test. |
| `frontend/src/components/ProctoredExamRunner.tsx` | Uses server-backed proctoring workflow and synchronizes warning count from server responses. | Build/lint; no camera/RPC test. |
| `frontend/src/types/index.ts` | Added reviewer assignment field to the release queue attempt type. | Build/lint. |
| `frontend/src/pages/AdminDashboard.tsx`, `TrainerDashboard.tsx`, `StudentDashboard.tsx`, `ReviewerDashboard.tsx`, `ResultsPage.tsx`, `ReleaseGatePage.tsx`, `AssignedAssessments.tsx`, `ExamPreflightPage.tsx`, `ExamPlayerPage.tsx`, `AssessmentBuilderPage.tsx`, `MarkingWorkspacePage.tsx`, `QuestionBankPage.tsx`, `UserCohortPage.tsx` | Role pages and exam/results/release paths updated; reviewer page now uses assigned DB records; admin release governance assigns reviewers; old fixture routes redirect away from fixture pages. | Build/lint; source route scan. |
| `frontend/src/pages/PicOneDarkView.tsx`, `PicTwoLightView.tsx`, `frontend/src/components/CameraPreflight.tsx` | Observed in concurrent changed-file set; exact security delta could not be attributed without a baseline. | Build/lint only. |
| `frontend/package.json` | Lint script configured to lint application source without vendored MediaPipe JS. | Lint pass. |
| `supabase/migrations/00010_p0_security_hardening.sql` | New ordered migration for RLS, Auth profile linkage, answer/result gating, RPC authorization, storage and grants. | Static inspection only; not applied. |
| `docs/SECURITY_HARDENING_REPORT.md` | New report and verification register. | Written in this workspace. |

**Removed insecure implementation:** No existing source file was removed. The session service’s hardcoded seed-account authentication was removed/replaced in place. A temporary duplicate migration created during the work was removed; the current `00010_p0_security_hardening.sql` was retained.

## Remaining risks and required follow-up

1. **P0 — Migration verification:** Apply on an isolated Supabase test project after backup/rollback review; confirm migration ordering, SQL validity, function ownership/search path, grants and policies. Run impersonated four-role tests and cross-reviewer denial/assignment tests plus direct PostgREST/RPC/storage attacks.
2. **P0 — Scheduling and time semantics:** Define timezone and allowed start window; enforce start/deadline server-side and verify auto-submit/duplicate/replay behavior.
3. **P1 — Assessment model split:** Unify or explicitly bridge `examination_*` and legacy core `attempts`/`responses`/`appeals`/`releases`; test grading, release, audit and appeals end-to-end.
4. **P1 — Service fallback audit:** Review remaining localStorage-based course/schedule utilities and older fixture components; ensure no reachable privileged workflow reports success without a server response.
5. **P1 — Seed data:** Gate deterministic seed migration to isolated development/test and reconcile orphan profiles before validating the new Auth foreign key in a real database.
6. **P1 — Proctoring evidence controls:** Verify storage bucket/object authorization, snapshot retention/deletion, consent UX, technical failure classification and supported-browser camera behavior. Treat automated detections as review signals.
7. **P1 — Runtime/browser security:** Validate production CSP/security headers, OAuth redirect allowlists, password reset flow, rate limits, account lockout behavior and secret rotation. No production host or deployment was tested.
8. **P2 — Bundle size:** Vite reports a minified JS chunk of about 1.17 MB; consider route-level code splitting.

No live production data was read or modified, and no deployment was performed. The API key supplied for local Codex setup is intentionally excluded from this report.
