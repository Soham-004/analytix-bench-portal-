// ==============================================================================
// Monitoring Engine: Real MediaPipe-Backed On-Device Event-Only Integrity Monitor
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// Constraints: Zero hardcoded placeholder detection; real MediaPipe vision + DOM events.
// ==============================================================================

import { MonitoringEventType, MonitoringEventItem } from '../types';
import { CameraProctorController } from './faceMonitorService';

export interface MonitoringConfig {
  yawThresholdDeg?: number;
  pitchThresholdDeg?: number;
  persistenceMs?: number;
  cooldownMs?: number;
  faceAbsentPersistenceMs?: number;
  deviceDetectionEnabled?: boolean;
  deviceSensitivity?: 'low' | 'medium' | 'high';
}

export type EventCallback = (event: Omit<MonitoringEventItem, 'id' | 'sequenceNumber'>) => void;

export class MonitoringEngine {
  private controller: CameraProctorController | null = null;
  private isRunning = false;
  private onEventDetected: EventCallback;
  private config: Required<MonitoringConfig>;
  private tabHiddenStart: number | null = null;

  constructor(onEvent: EventCallback, config?: MonitoringConfig) {
    this.onEventDetected = onEvent;
    this.config = {
      yawThresholdDeg: config?.yawThresholdDeg ?? 22,
      pitchThresholdDeg: config?.pitchThresholdDeg ?? 18,
      persistenceMs: config?.persistenceMs ?? 1800,
      cooldownMs: config?.cooldownMs ?? 7000,
      faceAbsentPersistenceMs: config?.faceAbsentPersistenceMs ?? 3000,
      deviceDetectionEnabled: config?.deviceDetectionEnabled ?? true,
      deviceSensitivity: config?.deviceSensitivity ?? 'medium',
    };
  }

  /**
   * Initializes real MediaPipe computer vision + visibility listeners
   */
  public async start(video: HTMLVideoElement, stream: MediaStream): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.controller = new CameraProctorController({
      yawThresholdDeg: this.config.yawThresholdDeg,
      pitchThresholdDeg: this.config.pitchThresholdDeg,
      persistenceMs: this.config.persistenceMs,
      cooldownMs: this.config.cooldownMs,
      faceAbsentPersistenceMs: this.config.faceAbsentPersistenceMs,
      deviceDetectionEnabled: this.config.deviceDetectionEnabled,
      deviceSensitivity: this.config.deviceSensitivity,
      onViolation: (ev) => {
        const mappedType: MonitoringEventType =
          ev.violationType === 'face_absent'
            ? 'face_absent'
            : ev.violationType === 'multiple_faces'
            ? 'multiple_faces'
            : ev.violationType === 'camera_unavailable'
            ? 'camera_interrupted'
            : 'significant_movement';

        this.emitEvent(mappedType, 0, ev.isTechnicalFailure ? 1.0 : 0.9, {
          violationType: ev.violationType,
          movementDirection: ev.movementDirection,
          headPose: ev.headPose,
          facesDetected: ev.facesDetected,
          technicalFailure: Boolean(ev.isTechnicalFailure),
          description: ev.description,
        });
      },
    });

    await this.controller.startMonitoring(video, stream);
  }

  /**
   * Stops sampling loop, releases camera stream, and unbinds DOM listeners
   */
  public stop(): void {
    this.isRunning = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.controller) {
      this.controller.stopMonitoring();
      this.controller = null;
    }
  }

  private handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      this.tabHiddenStart = Date.now();
    } else if (this.tabHiddenStart !== null) {
      const durationSec = (Date.now() - this.tabHiddenStart) / 1000;
      this.tabHiddenStart = null;
      if (durationSec >= 1.5) {
        this.emitEvent('tab_hidden', durationSec, 1.0, {
          reason: 'Browser window or tab unfocused',
        });
      }
    }
  };

  private emitEvent(
    eventType: MonitoringEventType,
    durationSeconds: number,
    confidence: number,
    metadata?: Record<string, unknown>
  ) {
    this.onEventDetected({
      attemptId: '',
      eventType,
      clientTimestamp: new Date().toISOString(),
      durationSeconds: Math.round(durationSeconds * 10) / 10,
      confidence,
      metadata,
    });
  }
}
