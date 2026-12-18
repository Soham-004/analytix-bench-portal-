import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, CheckCircle2, AlertTriangle, Shield, RefreshCw } from 'lucide-react';
import { CameraProctorController } from '../services/faceMonitorService';

interface CameraPreflightProps {
  isCameraExempt?: boolean;
  onPreflightComplete: (ready: boolean) => void;
}

export const CameraPreflight: React.FC<CameraPreflightProps> = ({
  isCameraExempt = false,
  onPreflightComplete,
}) => {
  const [streamActive, setStreamActive] = useState<boolean>(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState<boolean>(false);
  const [consentGiven, setConsentGiven] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef<boolean>(true);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    setPermissionError(null);
    setFaceDetected(false);
    setStreamActive(false);
    stopStream();

    try {
      if (isCameraExempt) {
        setStreamActive(true);
        setFaceDetected(true);
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setPermissionError('Camera API is unavailable in this browser.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { min: 640, ideal: 1280 }, height: { min: 480, ideal: 720 }, facingMode: 'user' },
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreamActive(true);

      // Genuine MediaPipe single-face verification (zero simulated setTimeout)
      const controller = new CameraProctorController({
        yawThresholdDeg: 22,
        pitchThresholdDeg: 18,
        persistenceMs: 1800,
        cooldownMs: 7000,
        onViolation: () => {},
      });

      let detected = false;
      for (let i = 0; i < 16; i++) {
        if (!mountedRef.current || !videoRef.current || !streamRef.current) break;
        const res = await controller.verifySingleFace(videoRef.current);
        if (res.detected && res.facesCount === 1) {
          detected = true;
          if (mountedRef.current) setFaceDetected(true);
          break;
        }
        if (res.facesCount > 1) {
          if (mountedRef.current) {
            setPermissionError('Multiple faces detected in frame. Ensure only you are visible.');
          }
          break;
        }
        await new Promise((r) => setTimeout(r, 400));
      }

      if (!detected && mountedRef.current && !permissionError) {
        setPermissionError('Single face not detected clearly. Center your face with adequate lighting and retry.');
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Camera access denied or unavailable.';
      if (mountedRef.current) {
        setPermissionError(errorMsg);
        setStreamActive(false);
        setFaceDetected(false);
      }
    }
  }, [isCameraExempt, permissionError, stopStream]);

  useEffect(() => {
    mountedRef.current = true;
    startCamera();
    return () => {
      mountedRef.current = false;
      stopStream();
    };
  }, [isCameraExempt]);

  useEffect(() => {
    if (isCameraExempt) {
      onPreflightComplete(consentGiven);
    } else {
      onPreflightComplete(streamActive && faceDetected && consentGiven);
    }
  }, [streamActive, faceDetected, consentGiven, isCameraExempt, onPreflightComplete]);

  return (
    <div
      className="p-6 rounded-3xl border shadow-xl max-w-xl mx-auto space-y-4"
      style={{
        backgroundColor: '#3A2418',
        borderColor: 'rgba(168, 132, 98, 0.35)',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)',
      }}
    >
      <div
        className="flex items-center gap-3 pb-3 border-b"
        style={{ borderColor: 'rgba(168, 132, 98, 0.25)' }}
      >
        <div
          className="p-2.5 rounded-2xl border"
          style={{
            backgroundColor: 'rgba(26, 18, 14, 0.8)',
            borderColor: 'rgba(168, 132, 98, 0.4)',
            color: '#D5C4AE',
          }}
        >
          <Camera className="w-5 h-5" style={{ color: '#D5C4AE' }} />
        </div>
        <div>
          <h2 className="text-lg font-bold" style={{ color: '#D5C4AE' }}>
            Device & Camera Preflight
          </h2>
          <p className="text-xs opacity-80" style={{ color: '#D5C4AE' }}>
            Confirm video hardware and academic integrity consent before exam launch.
          </p>
        </div>
      </div>

      {isCameraExempt ? (
        <div
          className="p-4 rounded-2xl border text-sm"
          style={{
            backgroundColor: 'rgba(26, 18, 14, 0.7)',
            borderColor: 'rgba(168, 132, 98, 0.4)',
            color: '#D5C4AE',
          }}
        >
          <p className="font-semibold flex items-center gap-2" style={{ color: '#D5C4AE' }}>
            <CheckCircle2 className="w-4 h-4" style={{ color: '#D5C4AE' }} /> Camera Requirement Waived
          </p>
          <p className="text-xs mt-1 opacity-80" style={{ color: '#D5C4AE' }}>
            An approved academic accommodation is active for your account. You may proceed without an active camera.
          </p>
        </div>
      ) : (
        <div
          className="relative aspect-4/3 rounded-2xl overflow-hidden mb-4 border flex items-center justify-center"
          style={{
            backgroundColor: '#1A120E',
            borderColor: 'rgba(168, 132, 98, 0.35)',
          }}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover mirror ${streamActive ? 'block' : 'hidden'}`}
          />
          {!streamActive && (
            <div className="text-center p-6" style={{ color: '#D5C4AE' }}>
              <Camera className="w-10 h-10 mx-auto mb-2 opacity-50" style={{ color: '#D5C4AE' }} />
              <p className="text-sm font-medium" style={{ color: '#D5C4AE' }}>Camera preview inactive</p>
              {permissionError && (
                <p className="text-xs mt-2 max-w-xs opacity-80" style={{ color: '#D5C4AE' }}>{permissionError}</p>
              )}
              <button
                onClick={startCamera}
                className="mt-4 px-4 py-2 font-bold text-xs rounded-xl flex items-center gap-1.5 mx-auto transition cursor-pointer active:scale-95 border"
                style={{
                  backgroundColor: '#6B4A2E',
                  color: '#D5C4AE',
                  borderColor: '#A88462',
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" style={{ color: '#D5C4AE' }} /> Retry Camera Access
              </button>
            </div>
          )}

          {streamActive && (
            <div
              className="absolute inset-0 border-2 border-dashed rounded-2xl m-8 pointer-events-none flex items-end justify-center pb-3"
              style={{ borderColor: 'rgba(213, 196, 174, 0.4)' }}
            >
              <span
                className="px-3 py-1 text-2xs rounded-md backdrop-blur-md font-mono border"
                style={{
                  backgroundColor: 'rgba(26, 18, 14, 0.8)',
                  color: '#D5C4AE',
                  borderColor: 'rgba(168, 132, 98, 0.4)',
                }}
              >
                {permissionError || 'Position your face inside the frame'}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2 mb-4">
        <div
          className="flex items-center justify-between p-3.5 rounded-2xl border text-xs"
          style={{
            backgroundColor: 'rgba(26, 18, 14, 0.75)',
            borderColor: 'rgba(107, 74, 46, 0.55)',
          }}
        >
          <span className="font-medium" style={{ color: '#D5C4AE' }}>Camera Permission & Video Stream</span>
          {streamActive ? (
            <span className="font-bold flex items-center gap-1" style={{ color: '#D5C4AE' }}>
              <CheckCircle2 className="w-4 h-4" style={{ color: '#D5C4AE' }} /> Ready
            </span>
          ) : (
            <span className="font-bold flex items-center gap-1" style={{ color: '#D5C4AE' }}>
              <AlertTriangle className="w-4 h-4" style={{ color: '#D5C4AE' }} /> Pending
            </span>
          )}
        </div>

        <div
          className="flex items-center justify-between p-3.5 rounded-2xl border text-xs"
          style={{
            backgroundColor: 'rgba(26, 18, 14, 0.75)',
            borderColor: 'rgba(107, 74, 46, 0.55)',
          }}
        >
          <span className="font-medium" style={{ color: '#D5C4AE' }}>Face Visibility & Alignment</span>
          {faceDetected ? (
            <span className="font-bold flex items-center gap-1" style={{ color: '#D5C4AE' }}>
              <CheckCircle2 className="w-4 h-4" style={{ color: '#D5C4AE' }} /> Centered
            </span>
          ) : (
            <span className="font-medium opacity-70" style={{ color: '#D5C4AE' }}>Detecting...</span>
          )}
        </div>
      </div>

      <div
        className="p-4 border rounded-2xl text-xs space-y-2"
        style={{
          backgroundColor: 'rgba(26, 18, 14, 0.65)',
          borderColor: 'rgba(168, 132, 98, 0.35)',
        }}
      >
        <div className="flex items-start gap-2.5">
          <Shield className="w-4 h-4 shrink-0 mt-0.5" style={{ color: '#D5C4AE' }} />
          <div className="space-y-1.5">
            <p className="font-bold" style={{ color: '#D5C4AE' }}>Privacy & Academic Integrity Notice</p>
            <p className="text-2xs leading-relaxed opacity-85" style={{ color: '#D5C4AE' }}>
              Camera presence is analyzed locally on your device using MediaPipe. We strictly log timestamped events (e.g. face absence, multiple faces). <strong>No continuous video or audio stream is ever recorded, stored, or viewed live.</strong>
            </p>
            <label className="flex items-center gap-2 pt-1 font-medium cursor-pointer" style={{ color: '#D5C4AE' }}>
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                className="w-4 h-4 rounded cursor-pointer"
                style={{ accentColor: '#A88462' }}
              />
              <span>I confirm my identity and consent to event-only integrity monitoring.</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
