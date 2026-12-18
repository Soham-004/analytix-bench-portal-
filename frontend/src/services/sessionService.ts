// ==============================================================================
// Session & User Identity Management Service (Supabase Auth Authoritative)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// Security Invariant:
//   - Supabase Auth session is the sole source of authentication truth.
//   - Authoritative roles & active status come strictly from PostgreSQL `profiles`.
//   - Zero hardcoded demo credentials, passwords, or password hashes.
//   - Never treats localStorage or cookies as proof of authentication or role.
// ==============================================================================

import { UserRole } from '../types';
import { supabase, isConfigured, assertSupabaseConfigured } from './supabase';

export interface UserAccount {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
  isCustomAccount?: boolean;
  isActive: boolean;
  avatarUrl?: string;
  phone?: string;
  specialization?: string;
  bio?: string;
  status?: 'active' | 'locked';
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  lockedAt?: string;
  lockedReason?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  batchName?: string;
  cohortId?: string;
  mustChangePassword?: boolean;
  emailVerified?: boolean;
  phoneVerified?: boolean;
}

export interface UserProgressState {
  userId: string;
  role: UserRole;
  practiceCompletedCount: number;
  practiceSubjectCounts: Record<string, number>;
  assessmentsAttemptedCount: number;
  assessmentsSubmittedCount: number;
  currentExamStatus: 'not_started' | 'in_progress' | 'submitted';
  currentExamAnswersCount: number;
  latestScore: number | null;
  submissionReceipt: {
    receiptNumber: string;
    submittedAt: string;
    totalAnswered: number;
    score: number;
    percentage: number;
  } | null;
  questionsCreatedCount: number;
  assessmentsBuiltCount: number;
  submissionsMarkedCount: number;
  customMarkingHistory: Array<{
    attemptId: string;
    studentName: string;
    markedAt: string;
    score: number;
  }>;
  sessionsReviewedCount: number;
  flagsClearedCount: number;
  flagsEscalatedCount: number;
  reviewDecisions: Array<{
    attemptId: string;
    decision: 'cleared' | 'caution_noted' | 'escalated';
    timestamp: string;
  }>;
  actionsPerformedCount: number;
  cohortsCreatedCount: number;
  resultsReleasedCount: number;
}

export interface ActiveSession {
  sessionId: string;
  accessToken: string;
  expiresAt?: number;
  account: UserAccount;
  state: UserProgressState;
  startedAt: string;
}

const VALID_ROLES: UserRole[] = ['student', 'trainer', 'reviewer', 'admin', 'product_owner'];
const USER_STATE_PREFIX = 'ds_user_state_';

export function createZeroState(userId: string, role: UserRole): UserProgressState {
  return {
    userId,
    role,
    practiceCompletedCount: 0,
    practiceSubjectCounts: {
      excel: 0,
      sql: 0,
      power_bi: 0,
      python: 0,
    },
    assessmentsAttemptedCount: 0,
    assessmentsSubmittedCount: 0,
    currentExamStatus: 'not_started',
    currentExamAnswersCount: 0,
    latestScore: null,
    submissionReceipt: null,
    questionsCreatedCount: 0,
    assessmentsBuiltCount: 0,
    submissionsMarkedCount: 0,
    customMarkingHistory: [],
    sessionsReviewedCount: 0,
    flagsClearedCount: 0,
    flagsEscalatedCount: 0,
    reviewDecisions: [],
    actionsPerformedCount: 0,
    cohortsCreatedCount: 0,
    resultsReleasedCount: 0,
  };
}

export function getUserState(userId: string, role: UserRole): UserProgressState {
  try {
    const raw = localStorage.getItem(`${USER_STATE_PREFIX}${userId}`);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore malformed UI cache
  }
  return createZeroState(userId, role);
}

export function saveUserState(state: UserProgressState): void {
  try {
    localStorage.setItem(`${USER_STATE_PREFIX}${state.userId}`, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('ds_state_updated', { detail: state }));
  } catch {
    // ignore storage quota errors on UI cache
  }
}

export function clearCachedAuthArtifacts(): void {
  if (typeof document !== 'undefined') {
    for (const key of ['ds_session_id', 'ds_user_id', 'ds_user_role', 'ds_session_started']) {
      document.cookie = `${key}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
    }
  }
  try {
    localStorage.removeItem('ds_active_session_obj');
    localStorage.removeItem('ds_registered_accounts');
  } catch {
    // ignore
  }
}

function mapProfileRowToUserAccount(row: any): UserAccount {
  const rawRole = String(row.role || 'student') as UserRole;
  const role: UserRole = VALID_ROLES.includes(rawRole) ? rawRole : 'student';
  const isActive = row.is_active !== false;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || row.email,
    role,
    createdAt: row.created_at || new Date().toISOString(),
    isActive,
    status: isActive ? 'active' : 'locked',
    avatarUrl: row.avatar_url || undefined,
    assignedTrainerId: row.assigned_trainer_id || undefined,
    assignedTrainerName: row.assigned_trainer_name || undefined,
    lockedAt: row.locked_at || undefined,
    lockedReason: row.locked_reason || undefined,
    phone: row.phone || undefined,
    approvalStatus: (row.approval_status as 'pending' | 'approved' | 'rejected') || 'approved',
    batchName: row.batch_name || undefined,
    cohortId: row.cohort_id || undefined,
    mustChangePassword: Boolean(row.must_change_password),
    emailVerified: Boolean(row.email_verified),
    phoneVerified: Boolean(row.phone_verified),
  };
}

/**
 * Fetches authoritative session from Supabase Auth + `profiles` table.
 * Returns null if unauthenticated, expired, or misconfigured.
 */
export async function loadVerifiedSupabaseSession(): Promise<{
  session: ActiveSession | null;
  lockedMessage?: string;
  error?: string;
}> {
  if (!isConfigured) {
    return { session: null };
  }

  const { data: sessData, error: sessError } = await supabase.auth.getSession();
  if (sessError || !sessData.session || !sessData.session.user) {
    return { session: null };
  }

  const sbSession = sessData.session;
  // Check token expiration
  if (sbSession.expires_at && sbSession.expires_at * 1000 <= Date.now()) {
    await supabase.auth.signOut().catch(() => {});
    clearCachedAuthArtifacts();
    return { session: null, error: 'Your session has expired. Please sign in again.' };
  }

  // Verify user authenticity with Supabase Auth server and fetch authoritative profile in parallel
  const [userRes, profRes] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('profiles')
      .select('*')
      .eq('id', sbSession.user.id)
      .maybeSingle(),
  ]);

  const { data: userData, error: userErr } = userRes;
  if (userErr || !userData.user) {
    await supabase.auth.signOut().catch(() => {});
    clearCachedAuthArtifacts();
    return { session: null, error: 'Session verification failed. Please sign in again.' };
  }

  let { data: profile, error: profError } = profRes;

  if (profError) {
    const errMsg = profError.message || '';
    const errCode = (profError as { code?: string }).code || '';
    if (
      errCode === 'PGRST205' ||
      errCode === '42P01' ||
      /profiles/i.test(errMsg) && (/schema cache/i.test(errMsg) || /does not exist/i.test(errMsg) || /not found/i.test(errMsg))
    ) {
      await supabase.auth.signOut().catch(() => {});
      clearCachedAuthArtifacts();
      return {
        session: null,
        error: 'Supabase database schema is not initialized yet (`profiles` table missing). Run the SQL migrations in Supabase SQL Editor first.',
      };
    }
    return { session: null, error: `User profile record could not be verified: ${errMsg}` };
  }

  // If the auth user exists without a profile row (e.g., created before trigger setup),
  // ask the server RPC to provision the default 'student' profile safely.
  if (!profile) {
    const { error: ensureErr } = await supabase.rpc('ensure_own_profile');
    if (!ensureErr) {
      const retry = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userData.user.id)
        .maybeSingle();
      profile = retry.data;
    }
  }

  if (!profile) {
    await supabase.auth.signOut().catch(() => {});
    clearCachedAuthArtifacts();
    return {
      session: null,
      error: 'User profile record could not be verified. Ensure the Supabase migrations and `on_auth_user_created` trigger are applied.',
    };
  }

  const account = mapProfileRowToUserAccount(profile);
  if (!account.isActive || account.status === 'locked') {
    const reason = account.lockedReason
      ? `Account Locked: ${account.lockedReason}`
      : 'Account Locked: Your portal access has been restricted by an Administrator.';
    await supabase.auth.signOut().catch(() => {});
    clearCachedAuthArtifacts();
    return { session: null, lockedMessage: reason };
  }

  const state = getUserState(account.id, account.role);
  return {
    session: {
      sessionId: sbSession.access_token.slice(-16),
      accessToken: sbSession.access_token,
      expiresAt: sbSession.expires_at,
      account,
      state,
      startedAt: new Date().toISOString(),
    },
  };
}

function mapSignInError(err: { message?: string; status?: number } | null): {
  message: string;
  emailNotConfirmed?: boolean;
} {
  const msg = err?.message || '';
  if (/email not confirmed/i.test(msg)) {
    return {
      message: 'Email not confirmed. Please open the verification link sent to your inbox (or resend it below) before signing in.',
      emailNotConfirmed: true,
    };
  }
  if (/invalid api key|apikey/i.test(msg)) {
    return { message: 'Supabase API key is invalid. Check VITE_SUPABASE_ANON_KEY in frontend/.env.' };
  }
  if (/failed to fetch|network|fetch/i.test(msg)) {
    return { message: 'Unable to reach Supabase Auth server. Check VITE_SUPABASE_URL and your internet connection.' };
  }
  if (/rate limit|too many requests/i.test(msg)) {
    return { message: 'Too many login attempts. Please wait a minute and try again.' };
  }
  return { message: 'Invalid email or password.' };
}

function mapSignUpError(err: { message?: string } | null): string {
  const msg = err?.message || '';
  if (/user already registered|already been registered|already exists/i.test(msg)) {
    return 'An account with this email already exists. Please sign in or use Forgot Password.';
  }
  if (/database error saving new user/i.test(msg)) {
    return 'Account creation failed in Supabase database trigger. Ensure the SQL setup/migrations (`profiles` table and `on_auth_user_created`) have been run in Supabase SQL Editor.';
  }
  if (/rate limit|too many requests/i.test(msg)) {
    return 'Email sending rate limit reached on Supabase. Wait a bit, or disable "Confirm email" in Supabase Auth -> Providers -> Email for local testing.';
  }
  if (/signups not allowed/i.test(msg)) {
    return 'New user signups are currently disabled in your Supabase Auth settings.';
  }
  if (/password/i.test(msg)) {
    return msg;
  }
  if (/invalid api key|apikey/i.test(msg)) {
    return 'Supabase API key is invalid. Check VITE_SUPABASE_ANON_KEY in frontend/.env.';
  }
  if (/failed to fetch|network/i.test(msg)) {
    return 'Unable to reach Supabase Auth server. Check VITE_SUPABASE_URL and your internet connection.';
  }
  return msg || 'Unable to create the account. Check the details and try again.';
}

/**
 * Authoritative Supabase Auth email + password sign-in.
 */
export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{ session: ActiveSession | null; error?: string; emailNotConfirmed?: boolean }> {
  assertSupabaseConfigured('sign in');

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !data.session || !data.user) {
    const mapped = mapSignInError(error);
    return { session: null, error: mapped.message, emailNotConfirmed: mapped.emailNotConfirmed };
  }

  const verified = await loadVerifiedSupabaseSession();
  if (verified.lockedMessage) {
    return { session: null, error: verified.lockedMessage };
  }
  if (!verified.session) {
    return { session: null, error: verified.error || 'Unable to verify authenticated session.' };
  }

  return { session: verified.session };
}

/**
 * Checks whether an email and phone number are both unused before sending OTPs.
 */
export async function checkRegistrationAvailability(
  email: string,
  phone: string
): Promise<{ emailAvailable: boolean; phoneAvailable: boolean; error?: string }> {
  assertSupabaseConfigured('registration availability check');
  const { data, error } = await supabase.rpc('check_registration_availability', {
    p_email: email.trim().toLowerCase(),
    p_phone: phone.trim(),
  });
  if (error) {
    return { emailAvailable: true, phoneAvailable: true, error: error.message };
  }
  const row = (data || {}) as { email_available?: boolean; phone_available?: boolean };
  return {
    emailAvailable: row.email_available !== false,
    phoneAvailable: row.phone_available !== false,
  };
}

/**
 * Authoritative Supabase Auth registration (Student-only).
 * Role is NEVER chosen by client registration payloads (DB trigger assigns 'student' + 'pending').
 */
export async function signUpWithEmailPassword(params: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<{ session: ActiveSession | null; pendingEmailConfirmation?: boolean; error?: string }> {
  assertSupabaseConfigured('account registration');

  const normalizedEmail = params.email.trim().toLowerCase();
  const normalizedPhone = (params.phone || '').trim();

  const avail = await checkRegistrationAvailability(normalizedEmail, normalizedPhone);
  if (!avail.emailAvailable) {
    return { session: null, error: 'This email address is already registered. Please sign in instead.' };
  }
  if (normalizedPhone && !avail.phoneAvailable) {
    return { session: null, error: 'This mobile number is already registered with another account.' };
  }

  const emailRedirectTo = typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: params.password,
    options: {
      emailRedirectTo,
      data: {
        full_name: params.fullName.trim(),
        phone: normalizedPhone || undefined,
      },
    },
  });

  if (error) {
    return { session: null, error: mapSignUpError(error) };
  }

  // Supabase returns identities: [] when email confirmation is enabled and the email already exists
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      session: null,
      error: 'An account with this email is already registered. Please sign in or use Forgot Password.',
    };
  }

  if (!data.session) {
    return {
      session: null,
      pendingEmailConfirmation: true,
    };
  }

  const verified = await loadVerifiedSupabaseSession();
  if (!verified.session) {
    return { session: null, error: verified.error || 'Profile initialization failed.' };
  }
  return { session: verified.session };
}

/**
 * Verifies the Email OTP code sent during signup and establishes an Auth session.
 */
export async function verifySignupEmailOtp(
  email: string,
  token: string
): Promise<{ ok: boolean; error?: string }> {
  assertSupabaseConfigured('email OTP verification');
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'signup',
  });
  if (error || !data.session) {
    return { ok: false, error: error?.message || 'Invalid or expired email OTP code.' };
  }
  return { ok: true };
}

/**
 * Completes a Trainer's mandatory first-login password change and updates Supabase.
 */
export async function completeFirstLoginPasswordChange(
  newPassword: string
): Promise<{ ok: boolean; session?: ActiveSession | null; error?: string }> {
  assertSupabaseConfigured('first-login password change');
  const { error: authErr } = await supabase.auth.updateUser({ password: newPassword });
  if (authErr) {
    return { ok: false, error: authErr.message };
  }
  const { error: rpcErr } = await supabase.rpc('mark_trainer_password_changed');
  if (rpcErr) {
    return { ok: false, error: rpcErr.message };
  }
  const verified = await loadVerifiedSupabaseSession();
  if (!verified.session) {
    return { ok: false, error: verified.error || 'Unable to refresh session after password update.' };
  }
  return { ok: true, session: verified.session };
}

/**
 * Admin-only Trainer provisioning via Supabase Edge Function `create-trainer`.
 */
export async function provisionTrainerAccount(params: {
  fullName: string;
  email: string;
  temporaryPassword: string;
  batchName?: string;
  cohortId?: string;
  cohortName?: string;
}): Promise<{ ok: boolean; trainer?: { id: string; email: string; displayName: string }; error?: string }> {
  const authCheck = await verifyAuthoritativeAdminRole();
  if (!authCheck.isAdmin) {
    return { ok: false, error: authCheck.error || 'Unauthorized: Only Administrators can add Trainers.' };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  const { data, error } = await supabase.functions.invoke('create-trainer', {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    body: {
      fullName: params.fullName.trim(),
      email: params.email.trim().toLowerCase(),
      temporaryPassword: params.temporaryPassword,
      batchName: params.batchName?.trim() || undefined,
      cohortId: params.cohortId || undefined,
      cohortName: params.cohortName?.trim() || undefined,
    },
  });

  if (error) {
    let detailedMessage = error.message;
    const errCtx = (error as { context?: Response }).context;
    if (errCtx && typeof errCtx.json === 'function') {
      try {
        const parsed = await errCtx.json();
        if (parsed?.error) {
          detailedMessage = String(parsed.error);
        } else if (parsed?.message) {
          detailedMessage = String(parsed.message);
        }
      } catch {
        // fallback to text if non-JSON
        try {
          const text = await errCtx.text();
          if (text) detailedMessage = text;
        } catch {
          // ignore
        }
      }
    }
    return {
      ok: false,
      error: detailedMessage,
    };
  }
  if (data?.error) {
    return { ok: false, error: String(data.error) };
  }

  window.dispatchEvent(new CustomEvent('ds_accounts_updated'));
  return { ok: true, trainer: data?.trainer };
}

/**
 * Admin-only Student approval + batch & cohort assignment via SECURITY DEFINER RPC.
 */
export async function approveStudentAccount(params: {
  studentId: string;
  batchName: string;
  cohortId?: string;
  cohortName?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const authCheck = await verifyAuthoritativeAdminRole();
  if (!authCheck.isAdmin) {
    return { ok: false, error: authCheck.error || 'Unauthorized: Only Administrators can approve students.' };
  }

  const { error } = await supabase.rpc('admin_approve_student', {
    p_student_id: params.studentId,
    p_batch_name: params.batchName.trim(),
    p_cohort_id: params.cohortId || null,
    p_cohort_name: params.cohortName?.trim() || null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  window.dispatchEvent(new CustomEvent('ds_accounts_updated'));
  return { ok: true };
}

/**
 * Admin-only Student rejection via SECURITY DEFINER RPC.
 */
export async function rejectStudentAccount(
  studentId: string,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  const authCheck = await verifyAuthoritativeAdminRole();
  if (!authCheck.isAdmin) {
    return { ok: false, error: authCheck.error || 'Unauthorized: Only Administrators can reject students.' };
  }

  const { error } = await supabase.rpc('admin_reject_student', {
    p_student_id: studentId,
    p_reason: reason?.trim() || null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  window.dispatchEvent(new CustomEvent('ds_accounts_updated'));
  return { ok: true };
}

/**
 * Resends the Supabase signup email confirmation link.
 */
export async function resendSignupConfirmation(email: string): Promise<{ ok: boolean; error?: string }> {
  assertSupabaseConfigured('email confirmation resend');
  const emailRedirectTo = typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: emailRedirectTo ? { emailRedirectTo } : undefined,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Updates password during a Supabase PASSWORD_RECOVERY session.
 */
export async function updateRecoveryPassword(newPassword: string): Promise<{ ok: boolean; error?: string }> {
  assertSupabaseConfigured('password reset');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { ok: false, error: error.message };
  }
  await supabase.rpc('mark_trainer_password_changed');
  return { ok: true };
}

/**
 * Sends a 6-digit password recovery OTP to the user's email.
 */
export async function sendPasswordResetOtp(email: string): Promise<{ ok: boolean; error?: string }> {
  assertSupabaseConfigured('password recovery OTP');
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Verifies the password recovery OTP and updates the user's password in Supabase Auth & DB.
 */
export async function verifyRecoveryOtpAndUpdatePassword(
  email: string,
  otpToken: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  assertSupabaseConfigured('password recovery verification');
  const normalizedEmail = email.trim().toLowerCase();

  const { data, error: verifyErr } = await supabase.auth.verifyOtp({
    email: normalizedEmail,
    token: otpToken.trim(),
    type: 'recovery',
  });

  if (verifyErr || !data.session) {
    return { ok: false, error: verifyErr?.message || 'Invalid or expired recovery OTP.' };
  }

  const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
  if (updateErr) {
    return { ok: false, error: updateErr.message };
  }

  await supabase.rpc('mark_trainer_password_changed');
  await supabase.auth.signOut().catch(() => {});
  clearCachedAuthArtifacts();
  return { ok: true };
}

/**
 * Authoritative logout through Supabase Auth + state cleanup.
 */
export async function signOutFromPortal(): Promise<void> {
  try {
    if (isConfigured) {
      await supabase.auth.signOut();
    }
  } finally {
    clearCachedAuthArtifacts();
    window.dispatchEvent(new CustomEvent('ds_session_logged_out'));
  }
}

/**
 * Fetches all authorized profiles from Supabase (strictly RLS-scoped by DB).
 */
export async function fetchAllAccountsFromSupabase(): Promise<UserAccount[]> {
  assertSupabaseConfigured('user directory lookup');
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return (data || []).map(mapProfileRowToUserAccount);
}

/**
 * Synchronous helper retained ONLY for legacy non-privileged call sites; returns empty array.
 * Never returns hardcoded seed accounts.
 */
export function getAllAccounts(): UserAccount[] {
  return [];
}

/**
 * Verifies authoritative actor role via Supabase session + profiles table.
 */
async function verifyAuthoritativeAdminRole(): Promise<{ isAdmin: boolean; userId?: string; error?: string }> {
  if (!isConfigured) {
    return { isAdmin: false, error: 'Service Unavailable: Supabase is not configured.' };
  }
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !authData.user) {
    return { isAdmin: false, error: 'Authentication required.' };
  }
  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', authData.user.id)
    .single();
  if (profErr || !profile || !profile.is_active) {
    return { isAdmin: false, error: 'Active profile verification failed.' };
  }
  if (profile.role !== 'admin') {
    return { isAdmin: false, error: 'Unauthorized' };
  }
  return { isAdmin: true, userId: authData.user.id };
}

/**
 * Administrator-only account lock / unlock via server-side SECURITY DEFINER RPC.
 */
export async function lockOrUnlockAccount(
  targetUserId: string,
  nextStatus: 'active' | 'locked',
  _actorRole?: string,
  reason?: string
): Promise<{ account: UserAccount | null; error?: string }> {
  const authCheck = await verifyAuthoritativeAdminRole();
  if (!authCheck.isAdmin) {
    return {
      account: null,
      error: authCheck.error === 'Unauthorized'
        ? 'Unauthorized: Only Administrators can lock or unlock user accounts.'
        : authCheck.error || 'Unauthorized: Only Administrators can lock or unlock user accounts.',
    };
  }

  const { error } = await supabase.rpc('admin_lock_unlock_user', {
    p_target_user_id: targetUserId,
    p_is_active: nextStatus === 'active',
    p_reason: reason || null,
  });

  if (error) {
    return { account: null, error: error.message };
  }

  const { data: updatedProfile, error: fetchErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', targetUserId)
    .single();

  if (fetchErr || !updatedProfile) {
    return { account: null, error: fetchErr?.message || 'Failed to reload updated profile.' };
  }

  const mapped = mapProfileRowToUserAccount(updatedProfile);
  window.dispatchEvent(new CustomEvent('ds_accounts_updated'));
  return { account: mapped };
}

export async function removeUserAccount(
  targetUserId: string
): Promise<{ ok: boolean; error?: string }> {
  const authCheck = await verifyAuthoritativeAdminRole();
  if (!authCheck.isAdmin) {
    return { ok: false, error: authCheck.error || 'Unauthorized: Only Administrators can remove accounts.' };
  }

  const { data, error } = await supabase.rpc('admin_remove_user_account', {
    p_target_user_id: targetUserId,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  if (!data?.removed) {
    return { ok: false, error: 'The account was not removed.' };
  }

  window.dispatchEvent(new CustomEvent('ds_accounts_updated'));
  window.dispatchEvent(new CustomEvent('ds_trainer_assignments_updated'));
  return { ok: true };
}

/**
 * Administrator-only trainer assignment via server-side SECURITY DEFINER RPC.
 */
export async function assignTrainerToStudent(
  studentId: string,
  trainerId: string,
  _actorRole?: string
): Promise<{ account: UserAccount | null; error?: string }> {
  const authCheck = await verifyAuthoritativeAdminRole();
  if (!authCheck.isAdmin) {
    return {
      account: null,
      error: authCheck.error === 'Unauthorized'
        ? 'Unauthorized: Only Administrators may assign trainers to students.'
        : authCheck.error || 'Unauthorized: Only Administrators may assign trainers to students.',
    };
  }

  const { error } = await supabase.rpc('admin_assign_trainer', {
    p_student_id: studentId,
    p_trainer_id: trainerId || null,
  });

  if (error) {
    return { account: null, error: error.message };
  }

  const { data: updatedProfile, error: fetchErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', studentId)
    .single();

  if (fetchErr || !updatedProfile) {
    return { account: null, error: fetchErr?.message || 'Failed to reload updated student profile.' };
  }

  const mapped = mapProfileRowToUserAccount(updatedProfile);
  window.dispatchEvent(new CustomEvent('ds_trainer_assignments_updated', { detail: mapped }));
  return { account: mapped };
}

export async function getAssignedTrainerForStudent(studentId: string): Promise<{ id?: string; name?: string }> {
  if (!isConfigured) return {};
  const { data, error } = await supabase
    .from('profiles')
    .select('assigned_trainer_id, assigned_trainer_name')
    .eq('id', studentId)
    .single();
  if (error || !data) return {};
  return { id: data.assigned_trainer_id || undefined, name: data.assigned_trainer_name || undefined };
}

export async function getStudentsAssignedToTrainer(trainerId: string): Promise<UserAccount[]> {
  if (!isConfigured || !trainerId) return [];
  // RLS `profiles_read_scoped` + `is_assigned_trainer_for_student` strictly scopes
  // results to students in this trainer's assigned cohort/batch or directly assigned to this trainer.
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('role', 'student')
    .eq('approval_status', 'approved');
  if (error || !data) return [];
  return data.map(mapProfileRowToUserAccount);
}

export async function updateUserAvatar(userId: string, avatarUrl: string): Promise<UserAccount | null> {
  assertSupabaseConfigured('profile avatar update');
  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl })
    .eq('id', userId)
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to update avatar.');
  return mapProfileRowToUserAccount(data);
}

export async function updateUserProfile(
  userId: string,
  updates: Partial<Pick<UserAccount, 'displayName' | 'avatarUrl'>>
): Promise<UserAccount | null> {
  assertSupabaseConfigured('profile update');
  const payload: Record<string, unknown> = {};
  if (updates.displayName !== undefined) payload.display_name = updates.displayName;
  if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl;

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Unable to update profile.');
  }
  return mapProfileRowToUserAccount(data);
}

export function resetProgressToZero(userId: string, role: UserRole): UserProgressState {
  const zeroState = createZeroState(userId, role);
  saveUserState(zeroState);
  return zeroState;
}
