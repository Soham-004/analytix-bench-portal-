// ==============================================================================
// Session Context & Hook (Supabase Auth Authoritative Lifecycle)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  ActiveSession,
  UserAccount,
  UserProgressState,
  createZeroState,
  loadVerifiedSupabaseSession,
  signInWithEmailPassword,
  signUpWithEmailPassword,
  signOutFromPortal,
  resendSignupConfirmation,
  updateRecoveryPassword,
  completeFirstLoginPasswordChange,
  resetProgressToZero,
  saveUserState,
  fetchAllAccountsFromSupabase,
  updateUserAvatar,
  updateUserProfile,
  clearCachedAuthArtifacts,
} from '../services/sessionService';
import { supabase, isConfigured } from '../services/supabase';

interface SessionContextType {
  session: ActiveSession | null;
  currentUser: UserAccount | null;
  userState: UserProgressState;
  sessionId: string;
  isAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  passwordRecoveryPending: boolean;
  loginWithPassword: (email: string, password: string, expectedRole?: 'student' | 'trainer' | 'admin') => Promise<{ ok: boolean; error?: string; emailNotConfirmed?: boolean }>;
  registerWithPassword: (params: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<{ ok: boolean; pendingEmailConfirmation?: boolean; error?: string }>;
  resendVerificationEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
  completePasswordRecovery: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  completeTrainerFirstLoginPasswordChange: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  dismissPasswordRecovery: () => void;
  updateAvatar: (avatarUrl: string) => Promise<void>;
  updateProfile: (updates: Partial<Pick<UserAccount, 'displayName' | 'avatarUrl'>>) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  resetProgress: () => void;
  availableAccounts: UserAccount[];

  // UI Session Telemetry Mutators (never authoritative for official grades/auth)
  incrementPractice: (subject: string) => void;
  startAssessment: () => void;
  recordExamAnswer: (count: number) => void;
  submitAssessment: (receipt: {
    receiptNumber: string;
    submittedAt: string;
    totalAnswered: number;
    score: number;
    percentage: number;
  }) => void;
  recordTrainerMarked: (attemptId: string, studentName: string, score: number) => void;
  recordReviewDecision: (attemptId: string, decision: 'cleared' | 'caution_noted' | 'escalated') => void;
  recordAdminAction: (actionType: 'release' | 'cohort' | 'audit') => void;
}

const SessionContext = createContext<SessionContextType | null>(null);

const EMPTY_USER_STATE = createZeroState('unauthenticated', 'student');

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passwordRecoveryPending, setPasswordRecoveryPending] = useState<boolean>(false);
  const [availableAccounts, setAvailableAccounts] = useState<UserAccount[]>([]);
  const initStartedRef = useRef<boolean>(false);
  const sessionSyncSequenceRef = useRef<number>(0);
  const authMutationInFlightRef = useRef<boolean>(false);

  const syncVerifiedSession = useCallback(async () => {
    const invocation = ++sessionSyncSequenceRef.current;
    try {
      const res = await loadVerifiedSupabaseSession();
      if (invocation !== sessionSyncSequenceRef.current) return;
      if (res.lockedMessage || res.error) {
        setAuthError(res.lockedMessage || res.error || null);
      } else {
        setAuthError(null);
      }
      setSession(res.session);

      if (res.session && res.session.account.role === 'admin' && isConfigured) {
        fetchAllAccountsFromSupabase()
          .then(setAvailableAccounts)
          .catch(() => setAvailableAccounts([]));
      } else {
        setAvailableAccounts([]);
      }
    } catch (err) {
      setSession(null);
      setAuthError(err instanceof Error ? err.message : 'Unable to verify authentication session.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initStartedRef.current) {
      initStartedRef.current = true;
      // Preload the active route's dashboard chunk in parallel with Supabase session verification
      const path = typeof window !== 'undefined' ? window.location.pathname : '';
      if (path.startsWith('/student')) void import('../pages/StudentDashboard');
      else if (path.startsWith('/trainer')) void import('../pages/TrainerDashboard');
      else if (path.startsWith('/admin')) void import('../pages/AdminDashboard');
      else if (path.startsWith('/reviewer')) void import('../pages/ReviewerDashboard');
      syncVerifiedSession();
    }

    const handleStateUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<UserProgressState>;
      setSession((prev) => (prev ? { ...prev, state: customEvent.detail } : null));
    };

    const handleLoggedOut = () => {
      setSession(null);
      setAvailableAccounts([]);
    };

    window.addEventListener('ds_state_updated', handleStateUpdate);
    window.addEventListener('ds_session_logged_out', handleLoggedOut);

    let subscription: { unsubscribe: () => void } | null = null;
    if (isConfigured) {
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
          sessionSyncSequenceRef.current += 1;
          clearCachedAuthArtifacts();
          setSession(null);
          setAvailableAccounts([]);
          setPasswordRecoveryPending(false);
          setAuthLoading(false);
          return;
        }
        if (event === 'PASSWORD_RECOVERY') {
          setPasswordRecoveryPending(true);
          setAuthLoading(false);
          return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          if (!authMutationInFlightRef.current) {
            queueMicrotask(() => { void syncVerifiedSession(); });
          }
        }
      });
      subscription = data.subscription;
    }

    return () => {
      window.removeEventListener('ds_state_updated', handleStateUpdate);
      window.removeEventListener('ds_session_logged_out', handleLoggedOut);
      if (subscription) {
        subscription.unsubscribe();
      }
    };
  }, [syncVerifiedSession]);

  const loginWithPassword = async (
    email: string,
    password: string,
    expectedRole?: 'student' | 'trainer' | 'admin'
  ) => {
    setAuthError(null);
    authMutationInFlightRef.current = true;
    try {
      const res = await signInWithEmailPassword(email, password);
      if (res.error || !res.session) {
        setSession(null);
        setAuthError(res.error || 'Authentication failed.');
        return {
          ok: false,
          error: res.error || 'Authentication failed.',
          emailNotConfirmed: res.emailNotConfirmed,
        };
      }
      if (expectedRole && res.session.account.role !== expectedRole) {
        const actualRole = res.session.account.role;
        await signOutFromPortal().catch(() => {});
        setSession(null);
        const msg = `This account is registered as "${actualRole}", not "${expectedRole}". Please select the "${actualRole === 'student' ? 'Students' : actualRole === 'trainer' ? 'Trainers' : 'Admin'}" login tab.`;
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      sessionSyncSequenceRef.current += 1;
      setSession(res.session);
      if (res.session.account.role === 'admin' && isConfigured) {
        fetchAllAccountsFromSupabase()
          .then(setAvailableAccounts)
          .catch(() => setAvailableAccounts([]));
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication service unavailable.';
      setSession(null);
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      authMutationInFlightRef.current = false;
    }
  };

  const registerWithPassword = async (params: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
  }) => {
    setAuthError(null);
    authMutationInFlightRef.current = true;
    try {
      const res = await signUpWithEmailPassword(params);
      if (res.error) {
        setAuthError(res.error);
        return { ok: false, error: res.error };
      }
      if (res.pendingEmailConfirmation) {
        return { ok: true, pendingEmailConfirmation: true };
      }
      sessionSyncSequenceRef.current += 1;
      setSession(res.session);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration service unavailable.';
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      authMutationInFlightRef.current = false;
    }
  };

  const resendVerificationEmail = async (email: string) => {
    return resendSignupConfirmation(email);
  };

  const completePasswordRecovery = async (newPassword: string) => {
    const res = await updateRecoveryPassword(newPassword);
    if (!res.ok) {
      return res;
    }
    setPasswordRecoveryPending(false);
    await syncVerifiedSession();
    return { ok: true };
  };

  const completeTrainerFirstLoginPasswordChange = async (newPassword: string) => {
    const res = await completeFirstLoginPasswordChange(newPassword);
    if (!res.ok || !res.session) {
      return { ok: false, error: res.error || 'Unable to update password.' };
    }
    setSession(res.session);
    return { ok: true };
  };

  const dismissPasswordRecovery = () => {
    setPasswordRecoveryPending(false);
  };

  const updateAvatar = async (avatarUrl: string) => {
    if (!session) return;
    const updatedAccount = await updateUserAvatar(session.account.id, avatarUrl);
    if (updatedAccount) {
      setSession((prev) => (prev ? { ...prev, account: updatedAccount } : null));
    }
  };

  const updateProfile = async (updates: Partial<Pick<UserAccount, 'displayName' | 'avatarUrl'>>) => {
    if (!session) return;
    const updated = await updateUserProfile(session.account.id, updates);
    if (updated) {
      setSession((prev) => (prev ? { ...prev, account: updated } : null));
    }
  };

  const logout = async () => {
    setSession(null);
    setAvailableAccounts([]);
    setAuthError(null);
    await signOutFromPortal();
  };

  const resetProgress = () => {
    if (!session) return;
    const clean = resetProgressToZero(session.account.id, session.account.role);
    setSession((prev) => (prev ? { ...prev, state: clean } : null));
  };

  const incrementPractice = (subject: string) => {
    if (!session) return;
    const currentState = session.state;
    const updated: UserProgressState = {
      ...currentState,
      practiceCompletedCount: currentState.practiceCompletedCount + 1,
      practiceSubjectCounts: {
        ...currentState.practiceSubjectCounts,
        [subject]: (currentState.practiceSubjectCounts[subject] || 0) + 1,
      },
    };
    saveUserState(updated);
  };

  const startAssessment = () => {
    if (!session) return;
    const currentState = session.state;
    const updated: UserProgressState = {
      ...currentState,
      assessmentsAttemptedCount: Math.max(1, currentState.assessmentsAttemptedCount),
      currentExamStatus: 'in_progress',
    };
    saveUserState(updated);
  };

  const recordExamAnswer = (count: number) => {
    if (!session) return;
    const currentState = session.state;
    const updated: UserProgressState = {
      ...currentState,
      currentExamAnswersCount: count,
      currentExamStatus: 'in_progress',
    };
    saveUserState(updated);
  };

  const submitAssessment = (receipt: {
    receiptNumber: string;
    submittedAt: string;
    totalAnswered: number;
    score: number;
    percentage: number;
  }) => {
    if (!session) return;
    const currentState = session.state;
    const updated: UserProgressState = {
      ...currentState,
      assessmentsSubmittedCount: currentState.assessmentsSubmittedCount + 1,
      currentExamStatus: 'submitted',
      currentExamAnswersCount: receipt.totalAnswered,
      latestScore: receipt.percentage,
      submissionReceipt: receipt,
    };
    saveUserState(updated);
  };

  const recordTrainerMarked = (attemptId: string, studentName: string, score: number) => {
    if (!session) return;
    const currentState = session.state;
    const updated: UserProgressState = {
      ...currentState,
      submissionsMarkedCount: currentState.submissionsMarkedCount + 1,
      customMarkingHistory: [
        { attemptId, studentName, markedAt: new Date().toISOString(), score },
        ...currentState.customMarkingHistory,
      ],
    };
    saveUserState(updated);
  };

  const recordReviewDecision = (attemptId: string, decision: 'cleared' | 'caution_noted' | 'escalated') => {
    if (!session) return;
    const currentState = session.state;
    const updated: UserProgressState = {
      ...currentState,
      sessionsReviewedCount: currentState.sessionsReviewedCount + 1,
      flagsClearedCount: decision === 'cleared' ? currentState.flagsClearedCount + 1 : currentState.flagsClearedCount,
      flagsEscalatedCount: decision === 'escalated' ? currentState.flagsEscalatedCount + 1 : currentState.flagsEscalatedCount,
      reviewDecisions: [
        { attemptId, decision, timestamp: new Date().toISOString() },
        ...currentState.reviewDecisions,
      ],
    };
    saveUserState(updated);
  };

  const recordAdminAction = (actionType: 'release' | 'cohort' | 'audit') => {
    if (!session) return;
    const currentState = session.state;
    const updated: UserProgressState = {
      ...currentState,
      actionsPerformedCount: currentState.actionsPerformedCount + 1,
      cohortsCreatedCount: actionType === 'cohort' ? currentState.cohortsCreatedCount + 1 : currentState.cohortsCreatedCount,
      resultsReleasedCount: actionType === 'release' ? currentState.resultsReleasedCount + 1 : currentState.resultsReleasedCount,
    };
    saveUserState(updated);
  };

  return (
    <SessionContext.Provider
      value={{
        session,
        currentUser: session?.account || null,
        userState: session?.state || EMPTY_USER_STATE,
        sessionId: session?.sessionId || '',
        isAuthenticated: Boolean(session?.account),
        authLoading,
        authError,
        passwordRecoveryPending,
        loginWithPassword,
        registerWithPassword,
        resendVerificationEmail,
        completePasswordRecovery,
        completeTrainerFirstLoginPasswordChange,
        dismissPasswordRecovery,
        updateAvatar,
        updateProfile,
        logout,
        refreshSession: syncVerifiedSession,
        resetProgress,
        availableAccounts,
        incrementPractice,
        startAssessment,
        recordExamAnswer,
        submitAssessment,
        recordTrainerMarked,
        recordReviewDecision,
        recordAdminAction,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export function useSession(): SessionContextType {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
}
