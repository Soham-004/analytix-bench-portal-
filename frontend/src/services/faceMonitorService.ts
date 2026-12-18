// ==============================================================================
// Real-Time Browser Computer Vision Engine (MediaPipe Face Landmarker)
// Project: Analytix Bench / Axiom Portal
// Estimates 3D head orientation (Yaw, Pitch, Roll), face presence, and multiple
// faces detection with neutral calibration, persistence checks, and cooldown.
// ==============================================================================

import {
  FaceLandmarker,
  FilesetResolver,
  ObjectDetector,
  type Detection,
  type ObjectDetectorResult,
} from '@mediapipe/tasks-vision';

export type CameraViolationType =
  | 'head_up'
  | 'head_down'
  | 'head_left'
  | 'head_right'
  | 'face_absent'
  | 'multiple_faces'
  | 'face_out_of_frame'
  | 'camera_unavailable'
  | 'phone_detected'
  | 'unauthorized_device';

export interface HeadPoseAngles {
  yaw: number;   // degrees (+ right / - left)
  pitch: number; // degrees (+ down / - up)
  roll: number;  // degrees (head tilt)
}

export interface CameraMonitorViolationEvent {
  violationType: CameraViolationType;
  movementDirection?: 'upward' | 'downward' | 'leftward' | 'rightward';
  headPose?: HeadPoseAngles;
  facesDetected?: number;
  detectedDevices?: DetectedDevice[];
  isTechnicalFailure?: boolean;
  description: string;
  snapshotDataUrl: string;
}

export interface DetectedDevice {
  label: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export interface CameraMonitorOptions {
  yawThresholdDeg: number;
  pitchThresholdDeg: number;
  persistenceMs: number;
  cooldownMs: number;
  faceAbsentPersistenceMs?: number;
  deviceDetectionEnabled?: boolean;
  deviceSensitivity?: 'low' | 'medium' | 'high';
  onStatusUpdate?: (status: {
    calibrated: boolean;
    faceDetected: boolean;
    facesDetected?: number;
    pose?: HeadPoseAngles;
    deltaPose?: HeadPoseAngles;
    stateLabel: string;
    isAlerting: boolean;
    isTechnicalFailure?: boolean;
  }) => void;
  onViolation: (event: CameraMonitorViolationEvent) => void;
  onTechnicalFailure?: (description: string) => void;
}

const LOCAL_WASM_PATH = '/mediapipe/wasm';
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const LOCAL_OBJECT_MODEL_URL = '/mediapipe/models/efficientdet_lite2.tflite';
const CDN_OBJECT_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite';

let sharedLandmarkerPromise: Promise<FaceLandmarker> | null = null;
let sharedObjectDetectorPromise: Promise<ObjectDetector> | null = null;

export async function initializeFaceLandmarker(): Promise<FaceLandmarker> {
  if (!sharedLandmarkerPromise) {
    sharedLandmarkerPromise = (async () => {
      let vision;
      try {
        vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
      } catch {
        vision = await FilesetResolver.forVisionTasks(CDN_WASM_PATH);
      }
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 2,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      }).catch(async () => {
        // Fallback to CPU delegate if WebGL GPU initialization fails
        return FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFacialTransformationMatrixes: true,
        });
      });
    })().catch((err) => {
      sharedLandmarkerPromise = null;
      throw err;
    });
  }
  return sharedLandmarkerPromise;
}

export async function initializeObjectDetector(): Promise<ObjectDetector> {
  if (!sharedObjectDetectorPromise) {
    sharedObjectDetectorPromise = (async () => {
      let vision;
      try {
        vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
      } catch {
        vision = await FilesetResolver.forVisionTasks(CDN_WASM_PATH);
      }

      const createDetector = (delegate: 'GPU' | 'CPU') =>
        ObjectDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: LOCAL_OBJECT_MODEL_URL,
            delegate,
          },
          runningMode: 'VIDEO',
          maxResults: 5,
          scoreThreshold: 0.26,
          categoryAllowlist: ['cell phone', 'laptop', 'tv', 'remote'],
        });

      try {
        return await createDetector('GPU');
      } catch {
        try {
          return await createDetector('CPU');
        } catch {
          const localToCdn = await ObjectDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: CDN_OBJECT_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            maxResults: 5,
            scoreThreshold: 0.26,
            categoryAllowlist: ['cell phone', 'laptop', 'tv', 'remote'],
          });
          return localToCdn;
        }
      }
    })().catch((err) => {
      sharedObjectDetectorPromise = null;
      throw err;
    });
  }
  return sharedObjectDetectorPromise;
}

export type DeviceAnomalyType = 'phone_detected' | 'unauthorized_device';

export function prioritizeCameraViolation(
  headViolation: CameraViolationType | null,
  deviceViolation: DeviceAnomalyType | null
): CameraViolationType | null {
  return deviceViolation || headViolation;
}

interface DeviceFrame {
  phoneHits: number;
  phoneConfidence: number;
  unauthorizedHits: number;
  unauthorizedConfidence: number;
  devices: DetectedDevice[];
}

export class DeviceDetectionTracker {
  private frames: DeviceFrame[] = [];
  private activeType: DeviceAnomalyType | null = null;
  private sensitivity: 'low' | 'medium' | 'high';

  constructor(sensitivity: 'low' | 'medium' | 'high' = 'medium') {
    this.sensitivity = sensitivity;
  }

  public setSensitivity(sensitivity: 'low' | 'medium' | 'high') {
    this.sensitivity = sensitivity;
  }

  public reset() {
    this.frames = [];
    this.activeType = null;
  }

  public filterAndAddFrame(
    result: ObjectDetectorResult,
    frameWidth: number,
    frameHeight: number
  ): { activeType: DeviceAnomalyType | null; devices: DetectedDevice[] } {
    const frameArea = frameWidth * frameHeight;
    const phoneCandidates: DetectedDevice[] = [];
    const unauthorizedCandidates: DetectedDevice[] = [];

    for (const detection of result.detections as Detection[]) {
      const category = detection.categories[0];
      if (!category || !detection.boundingBox) continue;
      const label = (category.categoryName || category.displayName || '').toLowerCase();
      if (!['cell phone', 'laptop', 'tablet', 'tv', 'remote'].includes(label)) continue;

      const box = detection.boundingBox;
      const areaRatio = (box.width * box.height) / Math.max(1, frameArea);
      const aspectRatio = box.width / Math.max(1, box.height);
      if (areaRatio < 0.004 || areaRatio > 0.45) continue;
      if (aspectRatio < 0.25 || aspectRatio > 4.0) continue;

      const score = category.score;
      const device: DetectedDevice = {
        label,
        confidence: score,
        bbox: {
          x: box.originX / frameWidth,
          y: box.originY / frameHeight,
          width: box.width / frameWidth,
          height: box.height / frameHeight,
        },
      };

      if (label === 'cell phone') {
        if (score >= 0.30) phoneCandidates.push(device);
      } else if (label === 'remote' && score >= 0.38 && aspectRatio >= 0.30 && aspectRatio <= 1.0) {
        // EfficientDet often classifies phone backs/cases as "remote"
        phoneCandidates.push({ ...device, label: 'cell phone (remote-like)' });
      } else if (label === 'laptop') {
        if (score >= 0.55 && areaRatio <= 0.65) unauthorizedCandidates.push(device);
      } else if ((label === 'tv' || label === 'remote') && score >= 0.55) {
        unauthorizedCandidates.push(device);
      }
    }

    const phoneHit = phoneCandidates.length > 0;
    const unauthorizedHit = unauthorizedCandidates.length > 0;
    this.frames.push({
      phoneHits: phoneHit ? 1 : 0,
      phoneConfidence: phoneHit
        ? phoneCandidates.reduce((sum, item) => sum + item.confidence, 0) / phoneCandidates.length
        : 0,
      unauthorizedHits: unauthorizedHit ? 1 : 0,
      unauthorizedConfidence: unauthorizedHit
        ? unauthorizedCandidates.reduce((sum, item) => sum + item.confidence, 0) / unauthorizedCandidates.length
        : 0,
      devices: [...phoneCandidates, ...unauthorizedCandidates],
    });
    if (this.frames.length > 8) this.frames.shift();

    const phoneConfig =
      this.sensitivity === 'high'
        ? { window: 4, required: 2, confidence: 0.32 }
        : this.sensitivity === 'low'
        ? { window: 6, required: 4, confidence: 0.42 }
        : { window: 5, required: 3, confidence: 0.35 };

    const phoneRecent = this.frames.slice(-phoneConfig.window);
    const phoneHits = phoneRecent.reduce((sum, frame) => sum + frame.phoneHits, 0);
    const phoneFrameConfidence = phoneRecent
      .filter((frame) => frame.phoneHits)
      .reduce((sum, frame) => sum + frame.phoneConfidence, 0);
    const phoneMean = phoneHits ? phoneFrameConfidence / phoneHits : 0;

    const unauthorizedRecent = this.frames.slice(-7);
    const unauthorizedHits = unauthorizedRecent.reduce((sum, frame) => sum + frame.unauthorizedHits, 0);
    const unauthorizedFrameConfidence = unauthorizedRecent
      .filter((frame) => frame.unauthorizedHits)
      .reduce((sum, frame) => sum + frame.unauthorizedConfidence, 0);
    const unauthorizedMean = unauthorizedHits ? unauthorizedFrameConfidence / unauthorizedHits : 0;

    if (phoneHits >= phoneConfig.required && phoneMean >= phoneConfig.confidence) {
      this.activeType = 'phone_detected';
    } else if (unauthorizedHits >= 5 && unauthorizedMean >= 0.62) {
      this.activeType = 'unauthorized_device';
    } else {
      const recentFive = this.frames.slice(-5);
      const recentHits = recentFive.reduce((sum, frame) => sum + frame.phoneHits + frame.unauthorizedHits, 0);
      if (recentHits <= 1) this.activeType = null;
    }

    const latestDevices = this.frames[this.frames.length - 1]?.devices || [];
    return { activeType: this.activeType, devices: latestDevices };
  }
}

export function extractHeadPoseFromResult(
  matrixData: number[] | Float32Array | undefined,
  landmarks: Array<{ x: number; y: number; z?: number }> | undefined
): HeadPoseAngles | null {
  if (matrixData && matrixData.length >= 12) {
    const r00 = matrixData[0];
    const r10 = matrixData[1];
    const r20 = matrixData[2];
    const r21 = matrixData[6];
    const r22 = matrixData[10];

    const sy = Math.sqrt(r00 * r00 + r10 * r10);
    const rad2deg = 180 / Math.PI;
    const pitch = Math.atan2(r21, r22) * rad2deg;
    const yaw = Math.atan2(-r20, sy) * rad2deg;
    const roll = Math.atan2(r10, r00) * rad2deg;

    return {
      yaw: Math.round(yaw * 10) / 10,
      pitch: Math.round(pitch * 10) / 10,
      roll: Math.round(roll * 10) / 10,
    };
  }

  if (landmarks && landmarks.length > 263) {
    const nose = landmarks[1];
    const leftEye = landmarks[33];
    const rightEye = landmarks[263];
    const forehead = landmarks[10];
    const chin = landmarks[152];

    const eyeMidX = (leftEye.x + rightEye.x) / 2;
    const eyeMidY = (leftEye.y + rightEye.y) / 2;
    const faceWidth = Math.max(0.05, Math.abs(rightEye.x - leftEye.x));
    const faceHeight = Math.max(0.05, Math.abs(chin.y - forehead.y));

    const yaw = ((nose.x - eyeMidX) / faceWidth) * 65;
    const pitch = ((nose.y - (eyeMidY + faceHeight * 0.18)) / faceHeight) * 65;
    const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);

    return {
      yaw: Math.round(yaw * 10) / 10,
      pitch: Math.round(pitch * 10) / 10,
      roll: Math.round(roll * 10) / 10,
    };
  }

  return null;
}

export function captureVideoSnapshot(video: HTMLVideoElement): string {
  try {
    const w = video.videoWidth || 480;
    const h = video.videoHeight || 360;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(480, w);
    canvas.height = Math.min(360, Math.round((h / w) * Math.min(480, w)) || 360);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.68);
    }
  } catch {
    // Canvas taint / detached video element
  }
  return '';
}

export class CameraProctorController {
  private landmarker: FaceLandmarker | null = null;
  private objectDetector: ObjectDetector | null = null;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private options: CameraMonitorOptions;
  private timerId: number | null = null;
  private running = false;
  private objectSampleTick = 0;
  private deviceTracker: DeviceDetectionTracker;
  private latestDetectedDevices: DetectedDevice[] = [];
  private lastDeviceWarningAt = 0;
  private activeDeviceType: DeviceAnomalyType | null = null;

  // Calibration samples
  private calibrated = false;
  private calibSamples: HeadPoseAngles[] = [];
  private baseline: HeadPoseAngles = { yaw: 0, pitch: 0, roll: 0 };

  // Persistence & cooldown state
  private activeAnomalyType: CameraViolationType | null = null;
  private anomalyStartedAt: number | null = null;
  private lastWarningAt = 0;
  private awaitingNeutralReset = false;
  private trackInterrupted = false;

  constructor(options: CameraMonitorOptions) {
    this.options = options;
    this.deviceTracker = new DeviceDetectionTracker(options.deviceSensitivity || 'medium');
  }

  public async verifySingleFace(videoEl: HTMLVideoElement): Promise<{ detected: boolean; facesCount: number; pose?: HeadPoseAngles; detectedDevices?: DetectedDevice[] }> {
    if (!this.landmarker) {
      this.landmarker = await initializeFaceLandmarker();
    }
    if (videoEl.readyState < 2) return { detected: false, facesCount: 0 };
    const result = this.landmarker.detectForVideo(videoEl, performance.now());
    const facesCount = result.faceLandmarks?.length || 0;
    let detectedDevices: DetectedDevice[] = [];
    if (this.options.deviceDetectionEnabled) {
      if (!this.objectDetector) this.objectDetector = await initializeObjectDetector();
      if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
        const deviceResult = this.objectDetector.detectForVideo(videoEl, performance.now());
        const singleFrame = this.deviceTracker.filterAndAddFrame(deviceResult, videoEl.videoWidth, videoEl.videoHeight);
        detectedDevices = singleFrame.devices;
      }
    }
    if (facesCount !== 1) {
      return { detected: false, facesCount, detectedDevices };
    }
    const pose = extractHeadPoseFromResult(
      result.facialTransformationMatrixes?.[0]?.data,
      result.faceLandmarks[0]
    );
    return { detected: true, facesCount: 1, pose: pose || undefined, detectedDevices };
  }

  public async verifyProctoringEnvironment(videoEl: HTMLVideoElement) {
    return this.verifySingleFace(videoEl);
  }

  public async startMonitoring(videoEl: HTMLVideoElement, stream: MediaStream) {
    this.video = videoEl;
    this.stream = stream;
    this.running = true;
    this.calibrated = false;
    this.calibSamples = [];
    this.activeAnomalyType = null;
    this.anomalyStartedAt = null;
    this.awaitingNeutralReset = false;
    this.trackInterrupted = false;
    this.objectSampleTick = 0;
    this.latestDetectedDevices = [];
    this.lastDeviceWarningAt = 0;
    this.activeDeviceType = null;
    this.deviceTracker.reset();
    this.deviceTracker.setSensitivity(this.options.deviceSensitivity || 'medium');

    if (!this.landmarker) {
      this.landmarker = await initializeFaceLandmarker();
    }
    if (this.options.deviceDetectionEnabled) {
      try {
        this.objectDetector = await initializeObjectDetector();
      } catch (err) {
        console.warn('[Proctoring] ObjectDetector failed to initialize:', err);
        this.objectDetector = null;
      }
    }

    const track = stream.getVideoTracks()[0];
    if (track) {
      track.onended = () => {
        if (!this.running || this.trackInterrupted) return;
        this.trackInterrupted = true;
        const desc = 'Camera hardware feed was stopped or disconnected during examination.';
        this.options.onTechnicalFailure?.(desc);
        this.options.onViolation({
          violationType: 'camera_unavailable',
          isTechnicalFailure: true,
          description: desc,
          snapshotDataUrl: this.video ? captureVideoSnapshot(this.video) : '',
        });
      };
    }

    this.timerId = window.setInterval(() => this.sampleFrame(), 250);
  }

  public stopMonitoring() {
    this.running = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => {
        t.onended = null;
        t.stop();
      });
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    if (this.objectDetector) {
      this.objectDetector.close();
      this.objectDetector = null;
      sharedObjectDetectorPromise = null;
    }
  }

  private sampleFrame() {
    if (!this.running || !this.video || !this.landmarker) return;

    const now = Date.now();
    const track = this.stream?.getVideoTracks()[0];
    if (this.video.readyState < 2 || !track || track.readyState === 'ended' || track.muted) {
      this.handleCandidateAnomaly(
        'camera_unavailable',
        undefined,
        undefined,
        'Camera stream unavailable or interrupted (technical failure).',
        now,
        0,
        true
      );
      return;
    }

    if (this.options.deviceDetectionEnabled && this.objectDetector) {
      this.objectSampleTick += 1;
      try {
        if (this.video.videoWidth > 0 && this.video.videoHeight > 0) {
          const objectResult = this.objectDetector.detectForVideo(this.video, performance.now());
          const tracked = this.deviceTracker.filterAndAddFrame(
            objectResult,
            this.video.videoWidth,
            this.video.videoHeight
          );
          this.activeDeviceType = tracked.activeType;
          this.latestDetectedDevices = tracked.devices;
        }
      } catch {
        // Keep face monitoring running if one object-detection frame fails.
      }

      if (this.activeDeviceType) {
        this.handleDeviceAnomaly(this.activeDeviceType, now);
        return;
      }
    }

    let result;
    try {
      result = this.landmarker.detectForVideo(this.video, performance.now());
    } catch {
      return;
    }

    const facesCount = result.faceLandmarks?.length || 0;
    if (facesCount === 0) {
      this.handleCandidateAnomaly(
        'face_absent',
        undefined,
        undefined,
        'Face is not visible in the camera frame.',
        now,
        0,
        false
      );
      return;
    }

    if (facesCount > 1) {
      this.handleCandidateAnomaly(
        'multiple_faces',
        undefined,
        undefined,
        `Multiple faces detected in camera frame (${facesCount} faces).`,
        now,
        facesCount,
        false
      );
      return;
    }

    const landmarks = result.faceLandmarks[0];
    const pose = extractHeadPoseFromResult(result.facialTransformationMatrixes?.[0]?.data, landmarks);
    if (!pose) return;

    // 1. Calibration phase (~1.5s of valid samples)
    if (!this.calibrated) {
      this.calibSamples.push(pose);
      if (this.calibSamples.length >= 6) {
        const count = this.calibSamples.length;
        this.baseline = {
          yaw: this.calibSamples.reduce((s, p) => s + p.yaw, 0) / count,
          pitch: this.calibSamples.reduce((s, p) => s + p.pitch, 0) / count,
          roll: this.calibSamples.reduce((s, p) => s + p.roll, 0) / count,
        };
        this.calibrated = true;
      }
      this.options.onStatusUpdate?.({
        calibrated: this.calibrated,
        faceDetected: true,
        facesDetected: 1,
        pose,
        stateLabel: this.calibrated ? 'Posture Calibrated ✓' : 'Calibrating neutral head posture...',
        isAlerting: false,
      });
      return;
    }

    // 2. Check frame centering via nose tip landmark
    const nose = landmarks[1];
    if (nose.x < 0.14 || nose.x > 0.86 || nose.y < 0.10 || nose.y > 0.90) {
      this.handleCandidateAnomaly(
        'face_out_of_frame',
        undefined,
        pose,
        'Candidate face moved significantly outside the expected camera monitoring zone.',
        now,
        1,
        false
      );
      return;
    }

    // 3. Check relative Yaw & Pitch deviations against calibrated thresholds
    const deltaYaw = Math.round((pose.yaw - this.baseline.yaw) * 10) / 10;
    const deltaPitch = Math.round((pose.pitch - this.baseline.pitch) * 10) / 10;
    const deltaRoll = Math.round((pose.roll - this.baseline.roll) * 10) / 10;
    const deltaPose: HeadPoseAngles = { yaw: deltaYaw, pitch: deltaPitch, roll: deltaRoll };

    const { yawThresholdDeg, pitchThresholdDeg } = this.options;
    let anomalyType: CameraViolationType | null = null;
    let direction: CameraMonitorViolationEvent['movementDirection'] = undefined;
    let desc = '';

    if (Math.abs(deltaYaw) > yawThresholdDeg) {
      if (deltaYaw < 0) {
        anomalyType = 'head_left';
        direction = 'leftward';
        desc = `Sustained leftward head movement detected (Yaw delta: ${deltaYaw}°).`;
      } else {
        anomalyType = 'head_right';
        direction = 'rightward';
        desc = `Sustained rightward head movement detected (Yaw delta: ${deltaYaw}°).`;
      }
    } else if (Math.abs(deltaPitch) > pitchThresholdDeg) {
      if (deltaPitch < 0) {
        anomalyType = 'head_up';
        direction = 'upward';
        desc = `Sustained upward head movement detected (Pitch delta: ${deltaPitch}°).`;
      } else {
        anomalyType = 'head_down';
        direction = 'downward';
        desc = `Sustained downward head movement detected (Pitch delta: ${deltaPitch}°).`;
      }
    }

    if (anomalyType) {
      this.handleCandidateAnomaly(anomalyType, direction, deltaPose, desc, now, 1, false);
    } else {
      this.activeAnomalyType = null;
      this.anomalyStartedAt = null;
      if (
        this.awaitingNeutralReset &&
        Math.abs(deltaYaw) < yawThresholdDeg * 0.65 &&
        Math.abs(deltaPitch) < pitchThresholdDeg * 0.65
      ) {
        this.awaitingNeutralReset = false;
      }
      this.options.onStatusUpdate?.({
        calibrated: true,
        faceDetected: true,
        facesDetected: 1,
        pose,
        deltaPose,
        stateLabel: 'Face Centered • Normal Posture',
        isAlerting: false,
      });
    }
  }

  private handleDeviceAnomaly(type: DeviceAnomalyType, now: number) {
    const devices = this.latestDetectedDevices;
    const strongest = devices.reduce<DetectedDevice | null>((best, device) =>
      !best || device.confidence > best.confidence ? device : best, null);
    const label = type === 'phone_detected' ? 'Phone Detected in Frame' : 'Unauthorized Electronic Device Detected';
    const description = strongest
      ? `${label}: ${strongest.label} (${Math.round(strongest.confidence * 100)}% confidence).`
      : `${label}.`;

    this.options.onStatusUpdate?.({
      calibrated: this.calibrated,
      faceDetected: true,
      facesDetected: undefined,
      stateLabel: description,
      isAlerting: true,
    });

    const cooldownPassed = now - this.lastDeviceWarningAt >= this.options.cooldownMs;
    if (cooldownPassed) {
      this.lastDeviceWarningAt = now;
      this.options.onViolation({
        violationType: type,
        detectedDevices: devices,
        description,
        snapshotDataUrl: this.video ? captureVideoSnapshot(this.video) : '',
      });
    }
  }

  private handleCandidateAnomaly(
    type: CameraViolationType,
    direction: CameraMonitorViolationEvent['movementDirection'],
    pose: HeadPoseAngles | undefined,
    description: string,
    now: number,
    facesDetected: number,
    isTechnicalFailure: boolean
  ) {
    if (this.activeAnomalyType !== type) {
      this.activeAnomalyType = type;
      this.anomalyStartedAt = now;
    }

    const elapsed = this.anomalyStartedAt ? now - this.anomalyStartedAt : 0;
    const requiredPersistence =
      type === 'face_absent' || type === 'camera_unavailable'
        ? this.options.faceAbsentPersistenceMs ?? Math.max(2500, this.options.persistenceMs)
        : type === 'multiple_faces'
        ? Math.max(1500, this.options.persistenceMs)
        : this.options.persistenceMs;

    this.options.onStatusUpdate?.({
      calibrated: this.calibrated,
      faceDetected: type !== 'face_absent' && type !== 'camera_unavailable',
      facesDetected,
      pose,
      stateLabel: description,
      isAlerting: true,
      isTechnicalFailure,
    });

    const cooldownPassed = now - this.lastWarningAt >= this.options.cooldownMs;
    if (elapsed >= requiredPersistence && cooldownPassed && !this.awaitingNeutralReset) {
      this.lastWarningAt = now;
      this.awaitingNeutralReset = type !== 'camera_unavailable';
      this.anomalyStartedAt = now;
      if (isTechnicalFailure) {
        this.options.onTechnicalFailure?.(description);
      }
      const snapshotDataUrl = this.video ? captureVideoSnapshot(this.video) : '';
      this.options.onViolation({
        violationType: type,
        movementDirection: direction,
        headPose: pose,
        facesDetected,
        isTechnicalFailure,
        description,
        snapshotDataUrl,
      });
    }
  }
}
