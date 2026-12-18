import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye, EyeOff, CheckCircle2, AlertCircle, X, Check, ShieldCheck,
  Mail, KeyRound, GraduationCap, UserCheck, Shield, UserPlus, ArrowRight
} from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { isConfigured } from '../services/supabase';
import {
  verifySignupEmailOtp,
  sendPasswordResetOtp,
  verifyRecoveryOtpAndUpdatePassword,
} from '../services/sessionService';

// ─────────────────────────────────────────────────────────────────────────────
// Password Validation Rules (Industry-Standard)
// ─────────────────────────────────────────────────────────────────────────────
const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { label: 'One uppercase letter (A-Z)', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'One lowercase letter (a-z)', test: (p: string) => /[a-z]/.test(p) },
  { label: 'One numeric digit (0-9)', test: (p: string) => /[0-9]/.test(p) },
  { label: 'One special character (!@#$%^&*…)', test: (p: string) => /[^A-Za-z0-9]/.test(p) },
  { label: 'No more than 64 characters', test: (p: string) => p.length <= 64 },
];

function passwordScore(pw: string): number {
  return PASSWORD_RULES.filter(r => r.test(pw)).length;
}

function allPasswordRulesPass(pw: string): boolean {
  return PASSWORD_RULES.every(r => r.test(pw));
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOGIN PAGE COMPONENT — Reference Dark Geometric UI + Right Expandable Rail
// ═══════════════════════════════════════════════════════════════════════════════
export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    loginWithPassword,
    registerWithPassword,
    resendVerificationEmail,
    completePasswordRecovery,
    completeTrainerFirstLoginPasswordChange,
    dismissPasswordRecovery,
    passwordRecoveryPending,
    refreshSession,
    logout,
    isAuthenticated,
    currentUser,
    authError,
  } = useSession();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loginRole, setLoginRole] = useState<'student' | 'trainer' | 'admin'>('student');

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authStage, setAuthStage] = useState<'idle' | 'verifying' | 'success'>('idle');
  const [error, setError] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const urlErrorDesc =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    return urlErrorDesc ? decodeURIComponent(urlErrorDesc.replace(/\+/g, ' ')) : null;
  });
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);

  // Forgot Password with OTP verification state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'verify_otp' | 'done'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPw, setForgotNewPw] = useState('');
  const [forgotConfirmPw, setForgotConfirmPw] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

  // Link-based password recovery completion state
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySaving, setRecoverySaving] = useState(false);

  // Signup form state (Student-only)
  const [signupStep, setSignupStep] = useState<'details' | 'verify_otp'>('details');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupConfirm, setSignupConfirm] = useState('');
  const [showSignupConfirm, setShowSignupConfirm] = useState(false);

  // Email OTP verification state
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  // Trainer first-login password change state
  const [firstLoginNewPw, setFirstLoginNewPw] = useState('');
  const [firstLoginConfirmPw, setFirstLoginConfirmPw] = useState('');
  const [firstLoginPwError, setFirstLoginPwError] = useState<string | null>(null);
  const [firstLoginPwSaving, setFirstLoginPwSaving] = useState(false);

  // Clean Supabase error query/hash from address bar after reading initial state
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (
      searchParams.has('error_description') ||
      hashParams.has('error_description') ||
      searchParams.has('error') ||
      hashParams.has('error')
    ) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Redirect already-authenticated users to their authoritative role workspace
  useEffect(() => {
    if (isAuthenticated && currentUser && !passwordRecoveryPending && !currentUser.mustChangePassword) {
      navigate(`/${currentUser.role}`, { replace: true });
    }
  }, [isAuthenticated, currentUser, passwordRecoveryPending, navigate]);

  const signupPasswordChecks = useMemo(
    () => PASSWORD_RULES.map(r => ({ label: r.label, met: r.test(signupPassword) })),
    [signupPassword]
  );
  const signupPwScore = useMemo(() => passwordScore(signupPassword), [signupPassword]);

  // ─────────────────────────── LOGIN HANDLER ────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    setUnconfirmedEmail(null);

    if (!isConfigured) {
      setError('Authentication unavailable: Supabase configuration is missing for this environment.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    setAuthStage('verifying');

    const res = await loginWithPassword(email, password, loginRole);
    if (!res.ok) {
      setLoading(false);
      setAuthStage('idle');
      setError(res.error || 'Invalid email or password.');
      if (res.emailNotConfirmed) {
        setUnconfirmedEmail(email.trim().toLowerCase());
      }
      return;
    }

    setAuthStage('success');
    setLoading(false);
  };

  const handleResendVerification = async () => {
    if (!unconfirmedEmail) return;
    setResendingVerification(true);
    setError(null);
    const res = await resendVerificationEmail(unconfirmedEmail);
    setResendingVerification(false);
    if (!res.ok) {
      setError(res.error || 'Unable to resend verification email.');
      return;
    }
    setInfoNotice(`Verification email resent to ${unconfirmedEmail}. Please check your inbox.`);
  };

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    if (!allPasswordRulesPass(recoveryPassword)) {
      setRecoveryError('New password must meet all 6 security rules (8+ chars, upper, lower, digit, symbol).');
      return;
    }
    if (recoveryPassword !== recoveryConfirm) {
      setRecoveryError('Passwords do not match.');
      return;
    }
    setRecoverySaving(true);
    const res = await completePasswordRecovery(recoveryPassword);
    setRecoverySaving(false);
    if (!res.ok) {
      setRecoveryError(res.error || 'Unable to update password.');
      return;
    }
    setRecoveryPassword('');
    setRecoveryConfirm('');
    setInfoNotice('Password updated! Signing you into the portal...');
  };

  // ─────────────────────────── SIGNUP HANDLER ────────────────────────────
  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);

    if (!isConfigured) {
      setError('Account registration unavailable: Supabase configuration is missing for this environment.');
      return;
    }
    if (!signupName.trim() || signupName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!isValidEmail(signupEmail)) {
      setError('Please enter a valid email address (e.g. name@domain.com).');
      return;
    }
    if (!allPasswordRulesPass(signupPassword)) {
      setError('Password does not meet all security requirements. Please check the checklist below.');
      return;
    }
    if (signupPassword !== signupConfirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setAuthStage('verifying');

    const res = await registerWithPassword({
      fullName: signupName.trim(),
      email: signupEmail.trim(),
      password: signupPassword,
    });

    if (!res.ok) {
      setLoading(false);
      setAuthStage('idle');
      setError(res.error || 'Unable to register account.');
      return;
    }

    setLoading(false);
    setAuthStage('idle');

    if (res.pendingEmailConfirmation) {
      setSignupStep('verify_otp');
      setInfoNotice(`An Email OTP has been sent to ${signupEmail.trim().toLowerCase()}. Enter it below to verify your Student account.`);
      return;
    }

    setAuthStage('success');
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!emailOtpCode.trim()) {
      setError('Please enter the OTP sent to your email.');
      return;
    }
    setOtpBusy(true);
    const emailRes = await verifySignupEmailOtp(signupEmail, emailOtpCode);
    setOtpBusy(false);
    if (!emailRes.ok) {
      setError(emailRes.error || 'Email OTP verification failed.');
      return;
    }
    setInfoNotice('Email verified! Redirecting to your Student portal...');
    await refreshSession();
  };

  const handleFirstLoginPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFirstLoginPwError(null);
    if (!allPasswordRulesPass(firstLoginNewPw)) {
      setFirstLoginPwError('New password must meet all 6 security rules.');
      return;
    }
    if (firstLoginNewPw !== firstLoginConfirmPw) {
      setFirstLoginPwError('Passwords do not match.');
      return;
    }
    setFirstLoginPwSaving(true);
    const res = await completeTrainerFirstLoginPasswordChange(firstLoginNewPw);
    setFirstLoginPwSaving(false);
    if (!res.ok) {
      setFirstLoginPwError(res.error || 'Unable to update password.');
      return;
    }
    setFirstLoginNewPw('');
    setFirstLoginConfirmPw('');
    setInfoNotice('Password updated! Opening your Trainer workspace...');
  };

  // ─────────────────────────── FORGOT PASSWORD (OTP + UPDATE) ────────────
  const handleSendForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!forgotEmail || !isValidEmail(forgotEmail)) {
      setForgotError('Please enter a valid registered email address.');
      return;
    }
    if (!isConfigured) {
      setForgotError('Password recovery unavailable: Supabase is not configured.');
      return;
    }
    setForgotBusy(true);
    const res = await sendPasswordResetOtp(forgotEmail);
    setForgotBusy(false);
    if (!res.ok) {
      setForgotError(res.error || 'Unable to send recovery OTP.');
      return;
    }
    setForgotStep('verify_otp');
  };

  const handleVerifyForgotOtpAndReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!forgotOtp.trim()) {
      setForgotError('Please enter the OTP sent to your email.');
      return;
    }
    if (!allPasswordRulesPass(forgotNewPw)) {
      setForgotError('New password must meet all 6 security rules (8+ chars, upper, lower, digit, symbol).');
      return;
    }
    if (forgotNewPw !== forgotConfirmPw) {
      setForgotError('Passwords do not match.');
      return;
    }
    setForgotBusy(true);
    const res = await verifyRecoveryOtpAndUpdatePassword(forgotEmail, forgotOtp, forgotNewPw);
    setForgotBusy(false);
    if (!res.ok) {
      setForgotError(res.error || 'OTP verification or password update failed.');
      return;
    }
    setForgotStep('done');
    setInfoNotice('Password updated in Supabase! You can now sign in with your new password.');
    setTimeout(() => {
      setShowForgotModal(false);
      setForgotStep('email');
      setForgotOtp('');
      setForgotNewPw('');
      setForgotConfirmPw('');
    }, 1800);
  };

  const getStrengthInfo = () => {
    if (!signupPassword) return null;
    if (signupPwScore <= 2) return { label: 'Weak', color: '#f87171', barPct: 25 };
    if (signupPwScore <= 3) return { label: 'Fair', color: '#fbbf24', barPct: 50 };
    if (signupPwScore <= 4) return { label: 'Good', color: '#60a5fa', barPct: 75 };
    return { label: 'Strong', color: '#34d399', barPct: 100 };
  };
  const strengthInfo = getStrengthInfo();

  const displayedError = error || authError;

  const railItems = [
    {
      id: 'student' as const,
      label: 'Students',
      icon: GraduationCap,
      active: mode === 'login' && loginRole === 'student',
      onClick: () => { setMode('login'); setLoginRole('student'); setError(null); setInfoNotice(null); },
    },
    {
      id: 'trainer' as const,
      label: 'Trainers',
      icon: UserCheck,
      active: mode === 'login' && loginRole === 'trainer',
      onClick: () => { setMode('login'); setLoginRole('trainer'); setError(null); setInfoNotice(null); },
    },
    {
      id: 'admin' as const,
      label: 'Admin',
      icon: Shield,
      active: mode === 'login' && loginRole === 'admin',
      onClick: () => { setMode('login'); setLoginRole('admin'); setError(null); setInfoNotice(null); },
    },
    {
      id: 'signup' as const,
      label: 'Create Account',
      icon: UserPlus,
      active: mode === 'signup',
      onClick: () => { setMode('signup'); setSignupStep('details'); setError(null); setInfoNotice(null); setAuthStage('idle'); setLoading(false); },
    },
  ];

  return (
    <div
      className="relative min-h-screen w-full flex items-center justify-center p-4 sm:p-8 overflow-hidden select-none"
      style={{ background: 'radial-gradient(circle at 20% 20%, #3a375f 0%, #2b2949 55%, #23213c 100%)' }}
    >
      {/* Extreme Right Expandable Icon Rail (Students, Trainers, Admin, Create Account) */}
      <nav
        aria-label="Portal role & account selector"
        className="fixed right-4 sm:right-6 top-1/2 -translate-y-1/2 z-30 flex flex-col items-end gap-3"
      >
        {railItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              title={item.label}
              aria-label={item.label}
              className={`group flex items-center justify-end h-11 rounded-full transition-all duration-300 ease-out shadow-lg cursor-pointer overflow-hidden border ${
                item.active
                  ? 'bg-white text-[#14132e] border-white'
                  : 'bg-[#1a1838]/90 text-[#c9c7e5] border-white/15 hover:bg-[#25234d] hover:text-white'
              }`}
            >
              <span className="max-w-0 overflow-hidden whitespace-nowrap text-xs font-bold tracking-wide transition-all duration-300 ease-out group-hover:max-w-[140px] group-hover:pl-4 group-hover:pr-1">
                {item.label}
              </span>
              <span className="w-11 h-11 flex items-center justify-center shrink-0">
                <Icon className="w-4.5 h-4.5" />
              </span>
            </button>
          );
        })}
      </nav>

      {/* Main Centered Dark Canvas Container (Matching Reference Structure) */}
      <div
        className="relative w-full max-w-[920px] min-h-[580px] rounded-2xl overflow-hidden flex flex-col items-center justify-center px-4 py-12 sm:py-16"
        style={{
          backgroundColor: '#13122b',
          boxShadow: '0 32px 90px rgba(7, 6, 20, 0.72)',
        }}
      >
        {/* Background Geometric Pill / Circle / Sparkle Artwork */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          {/* Sweeping diagonal rounded pill shapes */}
          <div
            className="absolute -top-24 left-[28%] w-[420px] h-[160px] rounded-full -rotate-45 opacity-95"
            style={{ backgroundColor: '#1c1a3d' }}
          />
          <div
            className="absolute top-[16%] left-[22%] w-[640px] h-[180px] rounded-full -rotate-45 opacity-95"
            style={{ backgroundColor: '#1c1a3d' }}
          />
          <div
            className="absolute bottom-[8%] right-[-8%] w-[420px] h-[110px] rounded-full -rotate-45 opacity-95"
            style={{ backgroundColor: '#1c1a3d' }}
          />
          {/* Subtle glowing orb on bottom-left */}
          <div
            className="absolute bottom-[18%] left-[11%] w-[78px] h-[78px] rounded-full"
            style={{ backgroundColor: '#28264b' }}
          />
          {/* Small + and dot accents */}
          <span className="absolute top-[14%] left-[14%] text-[#4b4876] text-lg font-bold rotate-12">+</span>
          <span className="absolute top-[33%] left-[12%] text-[#4b4876] text-sm font-bold -rotate-12">+</span>
          <span className="absolute top-[22%] left-[4%] w-1.5 h-1.5 rounded-full bg-[#4b4876]" />
          <span className="absolute bottom-[12%] right-[12%] text-[#383562] text-base font-bold rotate-12">+</span>
        </div>

        {/* Center Content */}
        <div className="relative z-10 w-full flex flex-col items-center">
          {/* Wordmark ("Analytix Bench" in exact bold geometric Poppins font like gratafy) */}
          <div className="mb-7 text-center">
            <h1
              className="text-[32px] sm:text-[36px] font-bold text-white tracking-[-0.03em] leading-none inline-flex items-start"
              style={{ fontFamily: "'Poppins', sans-serif" }}
            >
              <span>Analytix Bench</span>
              <span className="text-[9px] font-semibold ml-1 mt-1 tracking-normal opacity-80">TM</span>
            </h1>
            {mode === 'login' && (
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7e7ca3]">
                {loginRole === 'student' ? 'Student Portal' : loginRole === 'trainer' ? 'Trainer Portal' : 'Admin Portal'}
              </p>
            )}
          </div>

          {/* Alerts */}
          {!isConfigured && (
            <div className="mb-4 w-full max-w-[370px] p-3 bg-amber-500/15 border border-amber-400/30 text-amber-200 rounded-xl text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <span>Supabase configuration is missing. Check <code>frontend/.env</code>.</span>
            </div>
          )}

          {infoNotice && (
            <div className="mb-4 w-full max-w-[370px] p-3 bg-teal-500/15 border border-teal-400/30 text-teal-200 rounded-xl text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-300" />
              <span>{infoNotice}</span>
            </div>
          )}

          {displayedError && (
            <div className="mb-4 w-full max-w-[370px] p-3 bg-rose-500/15 border border-rose-400/35 text-rose-200 rounded-xl text-xs flex flex-col gap-1.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{displayedError}</span>
              </div>
              {unconfirmedEmail && (
                <button
                  type="button"
                  disabled={resendingVerification}
                  onClick={handleResendVerification}
                  className="self-start text-[11px] font-semibold text-teal-300 hover:text-white underline cursor-pointer disabled:opacity-60"
                >
                  {resendingVerification ? 'Resending verification email...' : `Resend verification email to ${unconfirmedEmail}`}
                </button>
              )}
            </div>
          )}

          {/* Compact Elevated Login Card */}
          {mode === 'login' && (
            <>
              <div
                className="w-full max-w-[340px] rounded-xl p-6 sm:p-7"
                style={{
                  backgroundColor: '#201f3d',
                  boxShadow: '0 22px 50px rgba(6, 5, 18, 0.55)',
                  border: '1px solid rgba(255, 255, 255, 0.05)',
                }}
              >
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="rounded-md px-3.5 py-2.5" style={{ backgroundColor: '#484664' }}>
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#a6a4c2] mb-0.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setError(null); }}
                      placeholder="name@domain.com"
                      className="w-full bg-transparent text-xs font-semibold text-white placeholder:text-[#9c9ab8] focus:outline-none"
                    />
                  </div>

                  <div className="rounded-md px-3.5 py-2.5 relative" style={{ backgroundColor: '#484664' }}>
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#a6a4c2] mb-0.5">
                      Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); setError(null); }}
                        placeholder="••••••••"
                        className="w-full pr-7 bg-transparent text-xs font-semibold text-white placeholder:text-[#9c9ab8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        className="absolute right-0 text-[#b7b5d4] hover:text-white transition cursor-pointer"
                        title={showLoginPassword ? 'Hide password' : 'Show password'}
                      >
                        {showLoginPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-center">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-7 py-2.5 rounded-full bg-white hover:bg-slate-100 text-[#14132e] font-bold text-[11px] uppercase tracking-[0.14em] shadow-lg transition active:scale-95 cursor-pointer disabled:opacity-70 inline-flex items-center gap-2.5"
                    >
                      {authStage === 'verifying' ? (
                        <span className="w-4 h-4 border-2 border-[#14132e] border-t-transparent rounded-full animate-spin" />
                      ) : authStage === 'success' ? (
                        <>
                          <span>VERIFIED</span>
                          <CheckCircle2 className="w-4 h-4 text-teal-500" />
                        </>
                      ) : (
                        <>
                          <span>LOG IN</span>
                          <span className="w-4 h-4 rounded-full bg-[#4fd1c5] text-white flex items-center justify-center">
                            <ArrowRight className="w-2.5 h-2.5" />
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowForgotModal(true);
                  setForgotStep('email');
                  setForgotError(null);
                  setForgotEmail(email);
                }}
                className="mt-6 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7e7ca3] hover:text-white underline underline-offset-4 cursor-pointer transition"
              >
                FORGOT YOUR PASSWORD?
              </button>
            </>
          )}

          {/* Create Student Account Card (Matching Dark Theme) */}
          {mode === 'signup' && (
            <div
              className="w-full max-w-[390px] rounded-xl p-6 sm:p-7"
              style={{
                backgroundColor: '#201f3d',
                boxShadow: '0 22px 50px rgba(6, 5, 18, 0.55)',
                border: '1px solid rgba(255, 255, 255, 0.05)',
              }}
            >
              <div className="mb-4 text-center">
                <h2 className="text-base font-bold text-white">
                  {signupStep === 'details' ? 'Create Student Account' : 'Verify Email OTP'}
                </h2>
                <p className="text-[11px] text-[#9c9ab8] mt-1">
                  {signupStep === 'details'
                    ? 'Self-registration is exclusively for Students.'
                    : `Enter the 6-digit OTP sent to ${signupEmail}`}
                </p>
              </div>

              {signupStep === 'details' ? (
                <form onSubmit={handleSignup} className="space-y-3">
                  <div className="rounded-md px-3.5 py-2" style={{ backgroundColor: '#484664' }}>
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#a6a4c2] mb-0.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={signupName}
                      onChange={(e) => { setSignupName(e.target.value); setError(null); }}
                      placeholder="e.g. Priya Sharma"
                      className="w-full bg-transparent text-xs font-semibold text-white placeholder:text-[#9c9ab8] focus:outline-none"
                    />
                  </div>

                  <div className="rounded-md px-3.5 py-2" style={{ backgroundColor: '#484664' }}>
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#a6a4c2] mb-0.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={signupEmail}
                      onChange={(e) => { setSignupEmail(e.target.value); setError(null); }}
                      placeholder="name@domain.com"
                      className="w-full bg-transparent text-xs font-semibold text-white placeholder:text-[#9c9ab8] focus:outline-none"
                    />
                  </div>

                  <div className="rounded-md px-3.5 py-2" style={{ backgroundColor: '#484664' }}>
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#a6a4c2] mb-0.5">
                      Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={showSignupPassword ? 'text' : 'password'}
                        required
                        value={signupPassword}
                        onChange={(e) => { setSignupPassword(e.target.value); setError(null); }}
                        placeholder="Create a strong password"
                        className="w-full pr-7 bg-transparent text-xs font-semibold text-white placeholder:text-[#9c9ab8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword(!showSignupPassword)}
                        className="absolute right-0 text-[#b7b5d4] hover:text-white cursor-pointer"
                      >
                        {showSignupPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {signupPassword && (
                    <div className="p-2.5 rounded-lg bg-[#16152e] border border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#9c9ab8]">Strength</span>
                        {strengthInfo && (
                          <span className="font-bold" style={{ color: strengthInfo.color }}>
                            {strengthInfo.label}
                          </span>
                        )}
                      </div>
                      <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${strengthInfo?.barPct ?? 0}%`,
                            backgroundColor: strengthInfo?.color ?? '#64748b',
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-0.5">
                        {signupPasswordChecks.map((c, i) => (
                          <div key={i} className={`flex items-center gap-1.5 text-[10px] ${c.met ? 'text-emerald-300' : 'text-[#8b89a8]'}`}>
                            {c.met ? <Check className="w-3 h-3 text-emerald-400" /> : <X className="w-3 h-3 text-[#5b5978]" />}
                            <span>{c.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-md px-3.5 py-2" style={{ backgroundColor: '#484664' }}>
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#a6a4c2] mb-0.5">
                      Confirm Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={showSignupConfirm ? 'text' : 'password'}
                        required
                        value={signupConfirm}
                        onChange={(e) => { setSignupConfirm(e.target.value); setError(null); }}
                        placeholder="Re-enter password"
                        className="w-full pr-7 bg-transparent text-xs font-semibold text-white placeholder:text-[#9c9ab8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupConfirm(!showSignupConfirm)}
                        className="absolute right-0 text-[#b7b5d4] hover:text-white cursor-pointer"
                      >
                        {showSignupConfirm ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-teal-500/10 border border-teal-400/20 text-[10px] text-teal-200 flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                    <span>Requires Email OTP &amp; Admin batch/cohort approval.</span>
                  </div>

                  <div className="pt-1 flex justify-center">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-7 py-2.5 rounded-full bg-white hover:bg-slate-100 text-[#14132e] font-bold text-[11px] uppercase tracking-[0.14em] shadow-lg transition active:scale-95 cursor-pointer disabled:opacity-70 inline-flex items-center gap-2.5"
                    >
                      {authStage === 'verifying' ? (
                        <span className="w-4 h-4 border-2 border-[#14132e] border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>CREATE ACCOUNT</span>
                          <span className="w-4 h-4 rounded-full bg-[#4fd1c5] text-white flex items-center justify-center">
                            <ArrowRight className="w-2.5 h-2.5" />
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleVerifyEmailOtp} className="space-y-4">
                  <div className="rounded-md px-3.5 py-2.5" style={{ backgroundColor: '#484664' }}>
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#a6a4c2] mb-0.5">
                      Email OTP Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={emailOtpCode}
                      onChange={(e) => setEmailOtpCode(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="w-full bg-transparent text-xs font-semibold text-white placeholder:text-[#9c9ab8] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <button
                      type="button"
                      onClick={() => void resendVerificationEmail(signupEmail).then(r => {
                        if (r.ok) setInfoNotice(`Email OTP resent to ${signupEmail}.`);
                        else setError(r.error || 'Could not resend email OTP.');
                      })}
                      className="text-teal-300 hover:underline cursor-pointer"
                    >
                      Resend OTP
                    </button>
                    <button
                      type="button"
                      onClick={() => { setSignupStep('details'); setError(null); }}
                      className="text-[#9c9ab8] hover:text-white cursor-pointer"
                    >
                      Edit details
                    </button>
                  </div>
                  <div className="flex justify-center">
                    <button
                      type="submit"
                      disabled={otpBusy}
                      className="px-7 py-2.5 rounded-full bg-white hover:bg-slate-100 text-[#14132e] font-bold text-[11px] uppercase tracking-[0.14em] shadow-lg transition active:scale-95 cursor-pointer disabled:opacity-70"
                    >
                      {otpBusy ? 'VERIFYING...' : 'VERIFY OTP'}
                    </button>
                  </div>
                </form>
              )}

              <p className="mt-4 text-center text-[11px] text-[#9c9ab8]">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('login'); setSignupStep('details'); setError(null); }}
                  className="text-white font-bold hover:underline cursor-pointer"
                >
                  Log In
                </button>
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Mandatory First-Login Password Change Modal (Trainers) */}
      {isAuthenticated && currentUser?.mustChangePassword && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="rounded-2xl max-w-md w-full p-6 shadow-2xl border border-white/10 bg-[#201f3d] text-white space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#4fd1c5]" />
                <h3 className="font-bold text-base">Change Temporary Password</h3>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="text-xs text-[#9c9ab8] hover:text-white cursor-pointer"
              >
                Sign out
              </button>
            </div>
            <form onSubmit={handleFirstLoginPasswordSubmit} className="space-y-3">
              <p className="text-xs text-[#c9c7e5] leading-relaxed">
                Welcome, <strong>{currentUser.displayName}</strong> ({currentUser.email}). Please set a new personal password on your first login to continue.
              </p>
              {firstLoginPwError && (
                <p className="text-xs text-rose-200 bg-rose-500/20 border border-rose-400/30 rounded-lg p-2">{firstLoginPwError}</p>
              )}
              <input
                type="password"
                required
                value={firstLoginNewPw}
                onChange={(e) => setFirstLoginNewPw(e.target.value)}
                placeholder="New password (8+ chars, upper, lower, digit, symbol)"
                className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
              />
              <input
                type="password"
                required
                value={firstLoginConfirmPw}
                onChange={(e) => setFirstLoginConfirmPw(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={firstLoginPwSaving}
                className="w-full py-2.5 rounded-full bg-white text-[#14132e] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {firstLoginPwSaving ? 'Updating...' : 'Update Password & Continue'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Link-based Password Recovery Completion Modal */}
      {passwordRecoveryPending && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-white/10 bg-[#201f3d] text-white space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="font-bold text-base">Set New Password</h3>
              <button
                type="button"
                onClick={dismissPasswordRecovery}
                className="p-1 rounded-lg text-[#9c9ab8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCompleteRecovery} className="space-y-3">
              {recoveryError && (
                <p className="text-xs text-rose-200 bg-rose-500/20 border border-rose-400/30 rounded-lg p-2">{recoveryError}</p>
              )}
              <input
                type="password"
                required
                value={recoveryPassword}
                onChange={(e) => setRecoveryPassword(e.target.value)}
                placeholder="New password (8+ chars, upper, lower, digit, symbol)"
                className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
              />
              <input
                type="password"
                required
                value={recoveryConfirm}
                onChange={(e) => setRecoveryConfirm(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={recoverySaving}
                className="w-full py-2.5 rounded-full bg-white text-[#14132e] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {recoverySaving ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Forgot Password Modal with Email OTP Verification + DB Update */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-white/10 bg-[#201f3d] text-white space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#4fd1c5]" />
                <h3 className="font-bold text-sm uppercase tracking-wider">Password Recovery</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="p-1 rounded-lg text-[#9c9ab8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {forgotStep === 'done' ? (
              <div className="p-4 rounded-xl bg-teal-500/15 border border-teal-400/30 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#4fd1c5] mx-auto" />
                <p className="text-sm font-bold text-white">Password Updated!</p>
                <p className="text-xs text-[#c9c7e5]">
                  Your new password has been saved to Supabase. You can now log in.
                </p>
              </div>
            ) : forgotStep === 'email' ? (
              <form onSubmit={handleSendForgotOtp} className="space-y-3">
                <p className="text-xs text-[#c9c7e5] leading-relaxed">
                  Enter your registered email address. We will send a verification OTP to reset your password.
                </p>
                {forgotError && (
                  <p className="text-xs text-rose-200 bg-rose-500/20 border border-rose-400/30 rounded-lg p-2">{forgotError}</p>
                )}
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="name@domain.com"
                  className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="px-4 py-2 text-xs text-[#9c9ab8] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="px-5 py-2 rounded-full bg-white text-[#14132e] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                  >
                    {forgotBusy ? 'Sending...' : 'Send OTP'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyForgotOtpAndReset} className="space-y-3">
                <p className="text-xs text-[#c9c7e5]">
                  Enter the OTP sent to <strong>{forgotEmail}</strong> and choose your new password.
                </p>
                {forgotError && (
                  <p className="text-xs text-rose-200 bg-rose-500/20 border border-rose-400/30 rounded-lg p-2">{forgotError}</p>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={forgotOtp}
                  onChange={(e) => setForgotOtp(e.target.value)}
                  placeholder="6-digit Recovery OTP"
                  className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={forgotNewPw}
                  onChange={(e) => setForgotNewPw(e.target.value)}
                  placeholder="New password (8+ chars, upper, lower, digit, symbol)"
                  className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={forgotConfirmPw}
                  onChange={(e) => setForgotConfirmPw(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full px-4 py-2.5 text-xs rounded-lg bg-[#484664] text-white placeholder:text-[#9c9ab8] focus:outline-none"
                />
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={forgotBusy}
                    onClick={() => void sendPasswordResetOtp(forgotEmail)}
                    className="text-[11px] text-[#4fd1c5] hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="px-5 py-2 rounded-full bg-white text-[#14132e] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                  >
                    {forgotBusy ? 'Updating...' : 'Verify & Update'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
