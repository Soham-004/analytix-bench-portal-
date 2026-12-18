import { describe, expect, it } from 'vitest';
import type { Detection, ObjectDetectorResult } from '@mediapipe/tasks-vision';
import {
  DeviceDetectionTracker,
  prioritizeCameraViolation,
} from './faceMonitorService';

function objectResult(label: string, score: number, width = 120, height = 220): ObjectDetectorResult {
  const detection: Detection = {
    categories: [{
      index: 0,
      score,
      categoryName: label,
      displayName: label,
    }],
    boundingBox: {
      originX: 300,
      originY: 400,
      width,
      height,
      angle: 0,
    },
    keypoints: [],
  };
  return { detections: [detection] };
}

function emptyResult(): ObjectDetectorResult {
  return { detections: [] };
}

describe('DeviceDetectionTracker', () => {
  it('does not trigger from a single noisy phone frame', () => {
    const tracker = new DeviceDetectionTracker('medium');
    const result = tracker.filterAndAddFrame(objectResult('cell phone', 0.49), 1280, 720);
    expect(result.activeType).toBeNull();
  });

  it('triggers phone detection after 4 valid hits in 6 frames', () => {
    const tracker = new DeviceDetectionTracker('medium');
    let activeType = null;
    for (let frame = 0; frame < 6; frame++) {
      activeType = tracker.filterAndAddFrame(
        frame < 4 ? objectResult('cell phone', 0.55) : emptyResult(),
        1280,
        720
      ).activeType;
    }
    expect(activeType).toBe('phone_detected');
  });

  it('filters oversized and tiny bounding boxes', () => {
    const tracker = new DeviceDetectionTracker('medium');
    expect(tracker.filterAndAddFrame(objectResult('cell phone', 0.80, 20, 20), 1280, 720).activeType).toBeNull();
    expect(tracker.filterAndAddFrame(objectResult('cell phone', 0.80, 700, 400), 1280, 720).activeType).toBeNull();
  });

  it('prioritizes a device violation over head movement', () => {
    expect(prioritizeCameraViolation('head_down', 'phone_detected')).toBe('phone_detected');
  });

  it('clears device anomaly after the device leaves the recent window', () => {
    const tracker = new DeviceDetectionTracker('medium');
    for (let frame = 0; frame < 6; frame++) {
      tracker.filterAndAddFrame(objectResult('cell phone', 0.60), 1280, 720);
    }
    expect(tracker.filterAndAddFrame(emptyResult(), 1280, 720).activeType).toBe('phone_detected');
    for (let frame = 0; frame < 5; frame++) {
      tracker.filterAndAddFrame(emptyResult(), 1280, 720);
    }
    expect(tracker.filterAndAddFrame(emptyResult(), 1280, 720).activeType).toBeNull();
  });
});
