import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Camera, ShieldCheck, ShieldAlert, AlertTriangle, Maximize2, Clock,
  CheckCircle2, X, Lock, RefreshCw, PlayCircle, ArrowRight, ArrowLeft, Eye
} from 'lucide-react';
import {
  ExaminationSet, StudentExamSubmission, ProctoredAttempt,
  ProctoringViolationRecord, SubmissionReason, DEFAULT_PROCTORING_CONFIG,
  PROCTORING_TERMS_VERSION, startOrResumeProctoredAttempt,
  saveProctoredAttemptAnswers, getRemainingSecondsForAttempt,
  recordProctoringViolation, finalizeProctoredAttempt
} from '../services/examinationService';
import {
  CameraProctorController, HeadPoseAngles
} from '../services/faceMonitorService';

interface ProctoredExamRunnerProps {
  exam: ExaminationSet;
  sanitizedExam: ExaminationSet;
  studentId: string;
  studentName: string;
  studentEmail: string;
  onClose: () => void;
  onSubmitted: (submission: StudentExamSubmission | null) => void;
}

type RunnerStage = 'terms' | 'camera' | 'fullscreen' | 'running' | 'completed';

export const ProctoredExamRunner: React.FC<ProctoredExamRunnerProps> = ({
  exam,
  sanitizedExam,
  studentId,
  studentName,
  studentEmail,
  onClose,
  onSubmitted,
}) => {
  const proctorCfg = { ...DEFAULT_PROCTORING_CONFIG, ...(exam.proctoringConfig || {}) };
  const containerRef = useRef<HTMLDivElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraControllerRef = useRef<CameraProctorController | null>(null);
  const browserCooldownRef = useRef<number>(0);
  const isFinalizingRef = useRef<boolean>(false);

  const [stage, setStage] = useState<RunnerStage>('terms');
  const [termsAcceptedAt, setTermsAcceptedAt] = useState<string>('');
  const [cameraVerifiedAt, setCameraVerifiedAt] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStreamActive, setCameraStreamActive] = useState(false);
  const [faceDetectedInitial, setFaceDetectedInitial] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [isFullscreenActive, setIsFullscreenActive] = useState(false);

  // Compatibility Check
  const isBrowserCompatible =
    typeof navigator !== 'undefined' &&
    (!proctorCfg.cameraMonitoringEnabled || Boolean(navigator.mediaDevices?.getUserMedia)) &&
    typeof document !== 'undefined';

  // Active Attempt & Exam Runner State
  const [attempt, setAttempt] = useState<ProctoredAttempt | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [timeRemaining, setTimeRemaining] = useState<number>((exam.durationMinutes || 60) * 60);
  const [warningsUsed, setWarningsUsed] = useState(0);
  const [violationsLog, setViolationsLog] = useState<ProctoringViolationRecord[]>([]);
  const [activeWarningBanner, setActiveWarningBanner] = useState<string | null>(null);
  const [warningPopup, setWarningPopup] = useState<{
    title: string;
    description: string;
    warningNumber: number;
    maxWarnings: number;
  } | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Live Camera Telemetry Indicator
  const [poseStatus, setPoseStatus] = useState<{
    calibrated: boolean;
    faceDetected: boolean;
    pose?: HeadPoseAngles;
    stateLabel: string;
    isAlerting: boolean;
  }>({
    calibrated: false,
    faceDetected: false,
    stateLabel: 'Initializing facial landmark monitor...',
    isAlerting: false,
  });

  // Final Result
  const [finalSubmission, setFinalSubmission] = useState<StudentExamSubmission | null>(null);
  const [finalReason, setFinalReason] = useState<SubmissionReason>('normal');
  const [startError, setStartError] = useState<string | null>(null);

  const stopAllHardwareAndMonitors = useCallback(() => {
    try {
      cameraControllerRef.current?.stopMonitoring();
      cameraControllerRef.current = null;
    } catch {}
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => {
        t.onended = null;
        t.stop();
      });
      streamRef.current = null;
    }
    setCameraStreamActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopAllHardwareAndMonitors();
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [stopAllHardwareAndMonitors]);

  // Unified Finalization (Normal, 3/3 Warning Limit, or Timer Expiry — Strictly Deduplicated)
  const executeFinalize = useCallback(
    async (reason: SubmissionReason, currentAttempt: ProctoredAttempt | null, currentAnswers: Record<string, 'A' | 'B' | 'C' | 'D'>) => {
      if (isFinalizingRef.current || !currentAttempt) return;
      isFinalizingRef.current = true;
      setShowConfirmModal(false);

      stopAllHardwareAndMonitors();
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {}
      }

      const res = await finalizeProctoredAttempt({
        attemptId: currentAttempt.attemptId,
        reason,
        answersMap: currentAnswers,
      });

      setFinalReason(reason);
      setFinalSubmission(res.submission);
      setStage('completed');
      onSubmitted(res.submission);
    },
    [onSubmitted, stopAllHardwareAndMonitors]
  );

  // Unified Shared Violation Recorder (Camera + Browser share ONE counter 0..maxWarnings)
  const attemptRef = useRef<ProctoredAttempt | null>(null);
  const answersRef = useRef<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  attemptRef.current = attempt;
  answersRef.current = selectedAnswers;

  const handleViolation = useCallback(
    async (payload: {
      source: 'camera' | 'browser';
      violationType: string;
      description: string;
      movementDirection?: 'upward' | 'downward' | 'leftward' | 'rightward';
      headPose?: HeadPoseAngles;
      snapshotDataUrl?: string;
    }) => {
      const currAtt = attemptRef.current;
      if (!currAtt || isFinalizingRef.current || currAtt.status === 'submitted') return;

      const { attempt: nextAtt, violation, limitReached, error: vioError } = await recordProctoringViolation({
        attemptId: currAtt.attemptId,
        source: payload.source,
        violationType: payload.violationType,
        description: payload.description,
        movementDirection: payload.movementDirection,
        headPose: payload.headPose,
        snapshotDataUrl: payload.snapshotDataUrl,
      });

      if (!violation) {
        if (vioError) {
          setActiveWarningBanner(`Proctoring Alert (${payload.violationType}): ${payload.description} — Sync note: ${vioError}`);
        }
        return;
      }
      const updatedAttempt = nextAtt || {
        ...currAtt,
        warningsUsed: violation.warningNumber,
        status: limitReached ? 'submitted' as const : currAtt.status,
      };
      setAttempt(updatedAttempt);
      setWarningsUsed(updatedAttempt.warningsUsed);
      setViolationsLog(prev => [...prev, violation]);

      const bannerMsg = `Warning ${violation.warningNumber}/${violation.maxWarnings}: ${payload.description}`;
      setActiveWarningBanner(bannerMsg);

      const popupTitle =
        payload.violationType === 'phone_detected'
          ? 'Mobile Phone Detected in Camera'
          : payload.violationType === 'unauthorized_device'
          ? 'Unauthorized Electronic Device Detected'
          : 'Proctoring Warning Recorded';

      setWarningPopup({
        title: popupTitle,
        description: payload.description,
        warningNumber: violation.warningNumber,
        maxWarnings: violation.maxWarnings,
      });

      if (limitReached && proctorCfg.autoSubmitOnWarningLimit) {
        setWarningPopup(null);
        executeFinalize('warning_limit', updatedAttempt, answersRef.current);
      }
    },
    [executeFinalize, proctorCfg.autoSubmitOnWarningLimit]
  );

  // Step 1 -> Step 2
  const handleAcceptTerms = () => {
    const ts = new Date().toISOString();
    setTermsAcceptedAt(ts);
    if (proctorCfg.cameraMonitoringEnabled) {
      setStage('camera');
    } else if (proctorCfg.fullscreenMonitoringEnabled) {
      setStage('fullscreen');
    } else {
      handleLaunchExamEnvironment(ts, undefined, false);
    }
  };

  // Step 2: Request Camera & Verify Face
  const initializeCameraAndFaceCheck = useCallback(async () => {
    setCameraError(null);
    setFaceDetectedInitial(false);
    setCameraStreamActive(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser does not support camera capture (MediaDevices API unavailable). Please use Chrome, Edge, or Firefox on desktop.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { min: 640, ideal: 1280 }, height: { min: 480, ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraStreamActive(true);

      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
        await previewVideoRef.current.play();
      }

      // Initialize MediaPipe controller and verify a single face is clearly visible
      const ctrl = new CameraProctorController({
        yawThresholdDeg: proctorCfg.yawThresholdDeg,
        pitchThresholdDeg: proctorCfg.pitchThresholdDeg,
        persistenceMs: proctorCfg.persistenceMs,
        cooldownMs: proctorCfg.cooldownMs,
        deviceDetectionEnabled: proctorCfg.deviceDetectionEnabled,
        deviceSensitivity: proctorCfg.headMovementSensitivity,
        onStatusUpdate: setPoseStatus,
        onViolation: (ev) =>
          handleViolation({
            source: 'camera',
            violationType: ev.violationType,
            description: ev.description,
            movementDirection: ev.movementDirection,
            headPose: ev.headPose,
            snapshotDataUrl: ev.snapshotDataUrl,
          }),
      });
      cameraControllerRef.current = ctrl;

      // Poll MediaPipe face verification for up to ~8s during setup
      let verified = false;
      for (let i = 0; i < 16; i++) {
        if (!previewVideoRef.current || !streamRef.current) break;
        try {
          const check = await ctrl.verifySingleFace(previewVideoRef.current);
          if (check.detected) {
            verified = true;
            setFaceDetectedInitial(true);
            setCameraVerifiedAt(new Date().toISOString());
            break;
          }
        } catch (err) {
          setCameraError(
            err instanceof Error
              ? `Face Landmarker failed to load: ${err.message}. Check internet/WebGL availability and retry.`
              : 'Unable to initialize facial landmark detection.'
          );
          return;
        }
        await new Promise(r => setTimeout(r, 400));
      }

      if (!verified) {
        setCameraError('No face detected in camera frame. Center your face with adequate lighting and click Retry Verification.');
      }
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Camera monitoring is mandatory for this examination.'
          : err?.message || 'Camera is unavailable or blocked by another application.';
      setCameraError(msg);
      setCameraStreamActive(false);
    }
  }, [
    handleViolation,
    proctorCfg.cooldownMs,
    proctorCfg.persistenceMs,
    proctorCfg.pitchThresholdDeg,
    proctorCfg.yawThresholdDeg,
    proctorCfg.deviceDetectionEnabled,
    proctorCfg.headMovementSensitivity,
  ]);

  useEffect(() => {
    if (stage === 'camera') {
      initializeCameraAndFaceCheck();
    }
  }, [stage, initializeCameraAndFaceCheck]);

  // Step 3 -> Running: Request Fullscreen + Initialize Server-Anchored Attempt + Start Monitoring
  const handleLaunchExamEnvironment = async (
    explicitTermsAt?: string,
    explicitCamAt?: string,
    requireFs = proctorCfg.fullscreenMonitoringEnabled
  ) => {
    setFullscreenError(null);
    setStartError(null);

    if (requireFs && containerRef.current?.requestFullscreen) {
      try {
        if (!document.fullscreenElement) {
          await containerRef.current.requestFullscreen();
        }
        setIsFullscreenActive(true);
      } catch {
        setFullscreenError(
          'Browser blocked fullscreen mode. Please click "Enter Fullscreen & Start Exam" below to grant fullscreen access.'
        );
        return;
      }
    }

    const res = await startOrResumeProctoredAttempt({
      examinationId: exam.id,
      studentId,
      studentName,
      studentEmail,
      termsAcceptedAt: explicitTermsAt || termsAcceptedAt || new Date().toISOString(),
      termsVersion: PROCTORING_TERMS_VERSION,
      cameraVerifiedAt: explicitCamAt || cameraVerifiedAt || undefined,
    });

    if (res.error || !res.attempt) {
      setStartError(res.error || 'Unable to launch proctored examination attempt.');
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return;
    }

    const att = res.attempt;
    setAttempt(att);
    setSelectedAnswers(att.savedAnswers || {});
    setWarningsUsed(att.warningsUsed);
    setTimeRemaining(getRemainingSecondsForAttempt(att));
    setStage('running');

    // Attach MediaPipe monitoring to live corner video preview
    setTimeout(async () => {
      if (proctorCfg.cameraMonitoringEnabled && liveVideoRef.current && streamRef.current) {
        liveVideoRef.current.srcObject = streamRef.current;
        await liveVideoRef.current.play().catch(() => {});
        if (cameraControllerRef.current) {
          await cameraControllerRef.current.startMonitoring(liveVideoRef.current, streamRef.current);
        }
      }
    }, 120);
  };

  // Timer Countdown anchored strictly against attempt.deadlineIso
  useEffect(() => {
    if (stage !== 'running' || !attempt) return;
    const interval = window.setInterval(() => {
      const rem = getRemainingSecondsForAttempt(attempt);
      setTimeRemaining(rem);
      if (rem <= 0) {
        window.clearInterval(interval);
        executeFinalize('time_expired', attemptRef.current, answersRef.current);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [stage, attempt, executeFinalize]);

  // Browser Activity & Fullscreen Listeners while Running
  useEffect(() => {
    if (stage !== 'running') return;

    const onFullscreenChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreenActive(fsActive);
      if (!fsActive && proctorCfg.fullscreenMonitoringEnabled && !isFinalizingRef.current) {
        handleViolation({
          source: 'browser',
          violationType: 'fullscreen_exit',
          description: 'You have exited the examination fullscreen mode. Please return to the assessment.',
        });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && !isFinalizingRef.current) {
        browserCooldownRef.current = Date.now();
        handleViolation({
          source: 'browser',
          violationType: 'tab_switch',
          description: 'Leaving the examination window (browser tab switched or hidden) is not permitted.',
        });
      }
    };

    const onWindowBlur = () => {
      if (isFinalizingRef.current) return;
      const now = Date.now();
      // Debounce blur right after visibilitychange to prevent double-counting single switch
      if (now - browserCooldownRef.current < 2500) return;
      browserCooldownRef.current = now;
      handleViolation({
        source: 'browser',
        violationType: 'window_blur',
        description: 'Examination window lost focus. Returning focus immediately is required.',
      });
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isFinalizingRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const onPopState = () => {
      if (!isFinalizingRef.current) {
        window.history.pushState(null, '', window.location.href);
        handleViolation({
          source: 'browser',
          violationType: 'navigation_attempt',
          description: 'Browser back/navigation attempt detected during live examination.',
        });
      }
    };

    window.history.pushState(null, '', window.location.href);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
    };
  }, [stage, proctorCfg.fullscreenMonitoringEnabled, handleViolation]);

  const handleRestoreFullscreen = async () => {
    try {
      if (containerRef.current?.requestFullscreen && !document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreenActive(true);
      }
    } catch {}
  };

  const handleSelectOption = (questionId: string, opt: 'A' | 'B' | 'C' | 'D') => {
    setSelectedAnswers(prev => {
      const next = { ...prev, [questionId]: opt };
      if (attempt) saveProctoredAttemptAnswers(attempt.attemptId, next);
      return next;
    });
  };

  const handleClearOption = (questionId: string) => {
    setSelectedAnswers(prev => {
      const next = { ...prev };
      delete next[questionId];
      if (attempt) saveProctoredAttemptAnswers(attempt.attemptId, next);
      return next;
    });
  };

  const questions = sanitizedExam.questions;
  const currentQ = questions[currentIdx];
  const minsLeft = String(Math.floor(timeRemaining / 60)).padStart(2, '0');
  const secsLeft = String(timeRemaining % 60).padStart(2, '0');

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[95] bg-[#EAE8FA] overflow-y-auto flex flex-col p-4 sm:p-6 font-sans text-[#1E1B4B]"
    >
      {/* STEP 1: EXAMINATION INSTRUCTIONS & TERMS AND CONDITIONS */}
      {stage === 'terms' && (
        <div className="max-w-2xl w-full mx-auto my-auto clay-card p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="clay-subcard px-3 py-1 text-[11px] font-bold text-indigo-700">
                Step 1 of 3 • Examination Rules &amp; Consent ({PROCTORING_TERMS_VERSION})
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold mt-2 text-[#1E1B4B]">{exam.title}</h2>
              <p className="text-xs text-[#64618C] font-semibold mt-0.5">
                {exam.courseName} • Duration: {exam.durationMinutes} Minutes • {questions.length} MCQs ({exam.totalMarks} Marks)
              </p>
            </div>
            <button onClick={() => { stopAllHardwareAndMonitors(); onClose(); }} className="clay-subcard p-2 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          {!isBrowserCompatible && (
            <div className="p-3.5 rounded-2xl bg-rose-100 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Your browser does not appear to support desktop camera/fullscreen proctoring APIs. Please switch to an updated Chrome or Edge browser.</span>
            </div>
          )}

          <div className="clay-subcard p-5 space-y-3 text-xs sm:text-sm text-[#1E1B4B]">
            <h3 className="font-extrabold text-indigo-900 uppercase tracking-wider text-xs flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>Mandatory Assessment Security &amp; Proctoring Terms</span>
            </h3>
            <ul className="space-y-2 list-disc list-inside text-xs leading-relaxed text-[#433E68]">
              {proctorCfg.cameraMonitoringEnabled && (
                <li><strong>Camera Access Required:</strong> Continuous on-device face &amp; head-pose monitoring will remain active while you take this test. No video is recorded or retained.</li>
              )}
              <li><strong>Keep Face Centered:</strong> Your face must remain clearly visible in the camera frame throughout the entire attempt.</li>
              <li><strong>Head Movement Monitoring:</strong> Sustained upward, downward, leftward, or rightward head movements will issue warnings.</li>
              {proctorCfg.fullscreenMonitoringEnabled && (
                <li><strong>Fullscreen &amp; Window Focus:</strong> Leaving fullscreen mode, switching tabs, or unfocusing the exam window triggers a violation warning.</li>
              )}
              <li><strong>Shared {proctorCfg.maxWarnings}-Warning Policy:</strong> Camera and browser violations share ONE counter (Max {proctorCfg.maxWarnings} warnings). <strong>Reaching warning {proctorCfg.maxWarnings}/{proctorCfg.maxWarnings} automatically submits your examination.</strong></li>
              <li><strong>Violation Audit &amp; Snapshots:</strong> Violation events with timestamps are logged; camera violations capture a security frame snapshot visible only to Admin &amp; your assigned Trainer.</li>
              <li><strong>Fixed Server-Anchored Timer:</strong> The {exam.durationMinutes}-minute countdown timer starts once you enter the exam environment and auto-submits at 00:00.</li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-indigo-200/30">
            <button
              onClick={() => { stopAllHardwareAndMonitors(); onClose(); }}
              className="clay-pill px-5 py-2.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Cancel / Go Back</span>
            </button>
            <button
              onClick={handleAcceptTerms}
              className="clay-btn-primary px-6 py-2.5 text-xs font-extrabold flex items-center gap-2 cursor-pointer"
            >
              <span>Accept &amp; Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: CAMERA PERMISSION & FACE ALIGNMENT VERIFICATION */}
      {stage === 'camera' && (
        <div className="max-w-xl w-full mx-auto my-auto clay-card p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="clay-subcard px-3 py-1 text-[11px] font-bold text-indigo-700">
                Step 2 of 3 • Camera Permission &amp; Facial Landmark Calibration
              </span>
              <h2 className="text-xl font-extrabold mt-2 text-[#1E1B4B]">Verify Camera &amp; Face Visibility</h2>
              <p className="text-xs text-[#64618C] mt-0.5">Grant camera access and position your face inside the preview frame.</p>
            </div>
            <button onClick={() => { stopAllHardwareAndMonitors(); onClose(); }} className="clay-subcard p-2 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center border-2 border-indigo-200/60">
            <video
              ref={previewVideoRef}
              muted
              playsInline
              autoPlay
              className={`w-full h-full object-cover ${cameraStreamActive ? 'block' : 'hidden'}`}
            />
            {!cameraStreamActive && (
              <div className="text-center p-6 text-slate-300 space-y-2">
                <Camera className="w-10 h-10 mx-auto opacity-60" />
                <p className="text-xs font-semibold">Waiting for browser camera permission...</p>
              </div>
            )}
            {cameraStreamActive && (
              <div className={`absolute bottom-3 left-3 px-3 py-1.5 rounded-full text-xs font-bold backdrop-blur-md ${
                faceDetectedInitial ? 'bg-emerald-600/90 text-white' : 'bg-amber-500/90 text-white'
              }`}>
                {faceDetectedInitial ? '✓ Single Face Detected & Landmarks Ready' : 'Detecting face landmarks... Please look at camera'}
              </div>
            )}
          </div>

          {cameraError && (
            <div className="p-3.5 rounded-2xl bg-rose-100 text-rose-800 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-indigo-200/30">
            <button
              onClick={initializeCameraAndFaceCheck}
              className="clay-pill px-4 py-2.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-indigo-600" />
              <span>Retry Camera Verification</span>
            </button>
            <button
              disabled={!cameraStreamActive || !faceDetectedInitial}
              onClick={() => {
                if (proctorCfg.fullscreenMonitoringEnabled) setStage('fullscreen');
                else handleLaunchExamEnvironment(undefined, undefined, false);
              }}
              className="clay-btn-primary px-6 py-2.5 text-xs font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Continue to Fullscreen Gate</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: ENTER FULLSCREEN LAUNCH GATE */}
      {stage === 'fullscreen' && (
        <div className="max-w-lg w-full mx-auto my-auto clay-card p-6 sm:p-8 space-y-5 text-center shadow-2xl">
          <div className="w-16 h-16 mx-auto clay-icon-tile bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center">
            <Maximize2 className="w-8 h-8" />
          </div>
          <div>
            <span className="clay-subcard px-3 py-1 text-[11px] font-bold text-indigo-700">Step 3 of 3 • Fullscreen Launch</span>
            <h2 className="text-xl font-extrabold mt-2 text-[#1E1B4B]">Ready to Enter Examination Fullscreen</h2>
            <p className="text-xs text-[#64618C] mt-1.5 leading-relaxed">
              Your {exam.durationMinutes}-minute server-anchored countdown timer and active proctoring monitor will start the moment fullscreen opens.
            </p>
          </div>

          {(fullscreenError || startError) && (
            <div className="p-3.5 rounded-2xl bg-rose-100 text-rose-800 text-xs font-bold text-left">
              {fullscreenError || startError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => { stopAllHardwareAndMonitors(); onClose(); }}
              className="clay-pill px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={() => handleLaunchExamEnvironment()}
              className="clay-btn-primary px-6 py-3 text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              <span>Enter Fullscreen &amp; Start Assessment</span>
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE FULLSCREEN EXAMINATION INTERFACE */}
      {stage === 'running' && attempt && (
        <div className="max-w-[1400px] w-full mx-auto flex-1 flex flex-col gap-4">
          {/* Top Exam Header */}
          <header className="clay-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="clay-subcard px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">{exam.courseName}</span>
                <span className="text-[11px] font-bold text-[#64618C]">Candidate: {studentName} ({studentId.slice(-6).toUpperCase()})</span>
              </div>
              <h1 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] truncate mt-0.5">{exam.title}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Shared Warnings Counter */}
              <div className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 border ${
                warningsUsed === 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : warningsUsed >= attempt.maxWarnings - 1
                  ? 'bg-rose-100 border-rose-300 text-rose-800 animate-pulse'
                  : 'bg-amber-100 border-amber-300 text-amber-800'
              }`}>
                <ShieldAlert className="w-4 h-4" />
                <span>Warnings: {warningsUsed}/{attempt.maxWarnings}</span>
              </div>

              {/* Countdown Timer */}
              <div className={`clay-subcard px-4 py-2 text-xs sm:text-sm font-extrabold flex items-center gap-2 ${
                timeRemaining <= 300 ? 'text-rose-600' : 'text-indigo-700'
              }`}>
                <Clock className="w-4 h-4" />
                <span className="font-mono">{minsLeft}:{secsLeft}</span>
                <span className="text-[10px] font-semibold opacity-70">({attempt.lockedDurationMinutes}m)</span>
              </div>

              <button
                onClick={() => setShowConfirmModal(true)}
                className="px-5 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-md cursor-pointer"
              >
                Submit Assessment
              </button>
            </div>
          </header>

          {/* Fullscreen Exit / Warning Banner */}
          {proctorCfg.fullscreenMonitoringEnabled && !isFullscreenActive && (
            <div className="clay-card p-3.5 bg-amber-50 border-2 border-amber-400 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                <Maximize2 className="w-4 h-4 text-amber-700" />
                <span>Fullscreen mode was exited! Please return to fullscreen immediately to avoid further warnings.</span>
              </div>
              <button onClick={handleRestoreFullscreen} className="clay-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer">
                Return to Fullscreen
              </button>
            </div>
          )}

          {activeWarningBanner && (
            <div className="clay-card p-3.5 bg-rose-50 border-2 border-rose-400 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{activeWarningBanner}</span>
              </div>
              <button onClick={() => setActiveWarningBanner(null)} className="text-rose-700 cursor-pointer p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {warningPopup && (
            <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="max-w-md w-full bg-white rounded-3xl border-2 border-rose-500 shadow-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold">
                        Warning {warningPopup.warningNumber} / {warningPopup.maxWarnings}
                      </span>
                      <h3 className="text-base font-extrabold text-slate-900 mt-1">{warningPopup.title}</h3>
                    </div>
                  </div>
                  <button
                    onClick={() => setWarningPopup(null)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                    aria-label="Close warning popup"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-rose-50/70 border border-rose-200 rounded-2xl p-3.5">
                  {warningPopup.description}
                </p>
                <p className="text-[11px] font-semibold text-slate-500">
                  Remove any mobile phone or electronic device from the camera view immediately. Reaching {warningPopup.maxWarnings}/{warningPopup.maxWarnings} warnings automatically submits your assessment.
                </p>
                <button
                  onClick={() => setWarningPopup(null)}
                  className="w-full py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer transition"
                >
                  Acknowledge &amp; Continue
                </button>
              </div>
            </div>
          )}

          {/* Split Body: Left Question Workspace + Right Side Camera & Violation Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 items-start">
            {/* Questions Area */}
            <div className="lg:col-span-8 clay-card p-6 space-y-5">
              {/* Navigator */}
              <div className="clay-subcard p-3.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#64618C]">Question Navigator</span>
                <div className="flex flex-wrap gap-1.5">
                  {questions.map((q, idx) => {
                    const answered = Boolean(selectedAnswers[q.id]);
                    const isCurr = idx === currentIdx;
                    return (
                      <button
                        key={q.id}
                        onClick={() => setCurrentIdx(idx)}
                        className={`w-8 h-8 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                          isCurr
                            ? 'bg-indigo-600 text-white shadow'
                            : answered
                            ? 'bg-emerald-500/20 text-emerald-700'
                            : 'bg-white/75 text-[#64618C]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {currentQ && (
                <div className="clay-subcard p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] leading-relaxed">
                      Q{currentIdx + 1}. {currentQ.questionText}
                    </h3>
                    <span className="clay-pill px-3 py-1 text-xs font-bold text-indigo-700 shrink-0">
                      {currentQ.marks} Marks
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {currentQ.options.map(opt => {
                      const chosen = selectedAnswers[currentQ.id] === opt.label;
                      return (
                        <button
                          key={opt.label}
                          onClick={() => handleSelectOption(currentQ.id, opt.label)}
                          className={`text-left px-4 py-3.5 rounded-2xl text-xs sm:text-sm font-semibold border transition cursor-pointer flex items-center gap-3 ${
                            chosen
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-950 shadow-xs'
                              : 'border-indigo-200/40 bg-white/80 text-[#1E1B4B] hover:bg-indigo-50/40'
                          }`}
                        >
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                            chosen ? 'bg-indigo-600 text-white' : 'bg-indigo-100 text-indigo-700'
                          }`}>
                            {opt.label}
                          </span>
                          <span>{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Question Footer Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-indigo-200/30">
                <button
                  onClick={() => currentQ && handleClearOption(currentQ.id)}
                  className="clay-pill px-4 py-2 text-xs font-bold text-[#64618C] cursor-pointer"
                >
                  Clear Selection
                </button>
                <div className="flex items-center gap-2">
                  <button
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx(i => Math.max(0, i - 1))}
                    className="clay-pill px-4 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  {currentIdx < questions.length - 1 ? (
                    <button
                      onClick={() => setCurrentIdx(i => Math.min(questions.length - 1, i + 1))}
                      className="clay-btn-primary px-5 py-2 text-xs font-bold cursor-pointer"
                    >
                      Next Question →
                    </button>
                  ) : (
                    <button
                      onClick={() => setShowConfirmModal(true)}
                      className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Submit Assessment
                    </button>
                  )}
                </div>
              </div>

              {showConfirmModal && (
                <div className="clay-subcard border-2 border-indigo-400/50 p-4 flex flex-wrap items-center justify-between gap-3 bg-indigo-50/90">
                  <div className="text-xs font-bold text-[#1E1B4B]">
                    Confirm submission? Answered {Object.keys(selectedAnswers).length} of {questions.length} questions.
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setShowConfirmModal(false)} className="clay-pill px-3.5 py-1.5 text-xs font-bold cursor-pointer">Review</button>
                    <button
                      onClick={() => executeFinalize('normal', attempt, selectedAnswers)}
                      className="clay-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Confirm &amp; Submit
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Side Camera Monitoring & Chronological Violation Log Panel */}
            <aside className="lg:col-span-4 clay-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#1E1B4B]">
                  <Camera className="w-4 h-4 text-indigo-600" />
                  <span>Live Proctoring Feed</span>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1 ${
                  proctorCfg.cameraMonitoringEnabled && cameraStreamActive
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-200 text-slate-700'
                }`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{proctorCfg.cameraMonitoringEnabled ? (cameraStreamActive ? 'Camera Monitoring Active' : 'Camera Error') : 'Camera Waived'}</span>
                </span>
              </div>

              {proctorCfg.cameraMonitoringEnabled && (
                <div className="space-y-2">
                  <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 border border-indigo-200/60">
                    <video ref={liveVideoRef} muted playsInline autoPlay className="w-full h-full object-cover" />
                    <div className={`absolute bottom-2 left-2 right-2 px-2.5 py-1 rounded-xl text-[10px] font-bold backdrop-blur-md truncate ${
                      poseStatus.isAlerting ? 'bg-rose-600/90 text-white' : 'bg-slate-900/75 text-emerald-300'
                    }`}>
                      {poseStatus.stateLabel}
                    </div>
                  </div>
                  {poseStatus.pose && (
                    <div className="clay-subcard px-3 py-1.5 text-[10px] font-mono text-[#64618C] flex justify-between">
                      <span>Yaw: {poseStatus.pose.yaw}°</span>
                      <span>Pitch: {poseStatus.pose.pitch}°</span>
                      <span>Roll: {poseStatus.pose.roll}°</span>
                    </div>
                  )}
                </div>
              )}

              {/* Chronological Violation History */}
              <div className="space-y-2 pt-2 border-t border-indigo-200/30">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#1E1B4B]">
                  <span>Violation History ({violationsLog.length})</span>
                  <span className="text-[10px] text-[#64618C]">Limit: {attempt.maxWarnings}</span>
                </div>
                {violationsLog.length === 0 ? (
                  <div className="clay-subcard p-3.5 text-[11px] text-emerald-700 font-semibold">
                    ✓ Clean attempt — zero violations detected.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {violationsLog.map(v => (
                      <div key={v.id} className="clay-subcard p-2.5 text-[11px] space-y-1">
                        <div className="flex items-center justify-between font-bold">
                          <span className="text-rose-700">Warning {v.warningNumber}/{v.maxWarnings} ({v.source.toUpperCase()})</span>
                          <span className="font-mono text-[#64618C]">{v.timeStr}</span>
                        </div>
                        <p className="text-[#1E1B4B] font-medium">{v.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* COMPLETED / AUTO-SUBMITTED CONFIRMATION SCREEN */}
      {stage === 'completed' && (
        <div className="max-w-xl w-full mx-auto my-auto clay-card p-6 sm:p-8 space-y-5 text-center shadow-2xl">
          <div className={`w-16 h-16 mx-auto clay-icon-tile text-white flex items-center justify-center ${
            finalReason === 'warning_limit' ? 'bg-gradient-to-br from-rose-500 to-red-600' : 'bg-gradient-to-br from-emerald-400 to-teal-600'
          }`}>
            {finalReason === 'warning_limit' ? <ShieldAlert className="w-8 h-8" /> : <CheckCircle2 className="w-8 h-8" />}
          </div>

          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E1B4B]">
              {finalReason === 'warning_limit'
                ? 'Assessment Automatically Submitted (Warning Limit Reached)'
                : finalReason === 'time_expired'
                ? 'Assessment Automatically Submitted (Time Expired)'
                : 'Assessment Submitted Successfully!'}
            </h2>
            <p className="text-xs sm:text-sm text-[#64618C] mt-1.5">
              {finalReason === 'warning_limit'
                ? `The maximum shared limit of ${warningsUsed}/${attempt?.maxWarnings || 3} warnings was reached. All responses, violation logs, and snapshots have been submitted to your Trainer & Admin.`
                : finalReason === 'time_expired'
                ? 'The examination countdown reached 00:00 and your latest saved answers were automatically finalized.'
                : 'Your responses have been recorded and synchronized to your Trainer and Admin portals.'}
            </p>
          </div>

          {finalSubmission && (
            <div className="clay-subcard p-4 grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-[#64618C] font-semibold">Submission Mode</div>
                <div className="font-extrabold text-[#1E1B4B] capitalize mt-0.5">{finalReason.replace('_', ' ')}</div>
              </div>
              <div>
                <div className="text-[#64618C] font-semibold">Warnings Recorded</div>
                <div className="font-extrabold text-rose-700 mt-0.5">{warningsUsed} / {attempt?.maxWarnings || 3}</div>
              </div>
              <div>
                <div className="text-[#64618C] font-semibold">Score Recorded</div>
                <div className="font-extrabold text-emerald-700 mt-0.5">
                  {exam.resultsReleasePolicy === 'immediately'
                    ? `${finalSubmission.obtainedMarks} / ${finalSubmission.totalMarks}`
                    : 'Released on Schedule'}
                </div>
              </div>
            </div>
          )}

          <button onClick={onClose} className="clay-btn-primary px-7 py-3 text-xs sm:text-sm font-extrabold cursor-pointer">
            Return to Student Assessments
          </button>
        </div>
      )}
    </div>
  );
};
