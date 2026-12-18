import React from 'react';
import { MonitoringEventItem } from '../types';
import { AlertCircle, UserX, Users, EyeOff, CameraOff } from 'lucide-react';

interface MonitoringTimelineProps {
  events: MonitoringEventItem[];
}

export const MonitoringTimeline: React.FC<MonitoringTimelineProps> = ({ events }) => {
  const getEventBadge = (type: string) => {
    switch (type) {
      case 'face_absent':
        return {
          icon: <UserX className="w-4 h-4" style={{ color: '#D5C4AE' }} />,
          label: 'Face Not Visible',
          borderColor: 'rgba(217, 119, 6, 0.5)',
        };
      case 'multiple_faces':
        return {
          icon: <Users className="w-4 h-4" style={{ color: '#D5C4AE' }} />,
          label: 'Multiple Faces Detected',
          borderColor: 'rgba(225, 29, 72, 0.5)',
        };
      case 'significant_movement':
        return {
          icon: <AlertCircle className="w-4 h-4" style={{ color: '#D5C4AE' }} />,
          label: 'Significant Head Rotation',
          borderColor: 'rgba(91, 192, 190, 0.5)',
        };
      case 'tab_hidden':
        return {
          icon: <EyeOff className="w-4 h-4" style={{ color: '#D5C4AE' }} />,
          label: 'Browser Window Unfocused',
          borderColor: 'rgba(168, 132, 98, 0.5)',
        };
      case 'camera_interrupted':
        return {
          icon: <CameraOff className="w-4 h-4" style={{ color: '#D5C4AE' }} />,
          label: 'Camera Interrupted / Stall',
          borderColor: 'rgba(225, 29, 72, 0.5)',
        };
      default:
        return {
          icon: <AlertCircle className="w-4 h-4" style={{ color: '#D5C4AE' }} />,
          label: type,
          borderColor: 'rgba(168, 132, 98, 0.35)',
        };
    }
  };

  if (!events || events.length === 0) {
    return (
      <div 
        className="p-6 text-center rounded-2xl border border-dashed text-xs"
        style={{
          backgroundColor: 'rgba(26, 18, 14, 0.6)',
          borderColor: 'rgba(168, 132, 98, 0.35)',
          color: '#D5C4AE',
        }}
      >
        No anomalous monitoring events detected. Complete candidate presence verified throughout session.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div 
        className="flex items-center justify-between text-xs pb-2 border-b font-medium"
        style={{ borderColor: 'rgba(168, 132, 98, 0.25)', color: '#D5C4AE' }}
      >
        <span>Timeline Sequence ({events.length} events logged)</span>
        <span className="text-2xs font-mono opacity-75">Neutral Event Metadata Only</span>
      </div>

      <div 
        className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5"
        style={{ color: '#D5C4AE' }}
      >
        {events.map((evt, idx) => {
          const badge = getEventBadge(evt.eventType);
          const timeFormatted = new Date(evt.clientTimestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });

          return (
            <div key={idx} className="relative flex items-start gap-3 text-xs">
              <span 
                className="absolute -left-6 top-1.5 w-3 h-3 rounded-full border-2"
                style={{
                  backgroundColor: '#3A2418',
                  borderColor: '#A88462',
                }}
              />
              <div 
                className="flex-1 p-3.5 rounded-xl border shadow-xs"
                style={{
                  backgroundColor: 'rgba(26, 18, 14, 0.75)',
                  borderColor: 'rgba(107, 74, 46, 0.6)',
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <span 
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-2xs border"
                    style={{
                      backgroundColor: 'rgba(58, 36, 24, 0.85)',
                      borderColor: badge.borderColor,
                      color: '#D5C4AE',
                    }}
                  >
                    {badge.icon} <span>{badge.label}</span>
                  </span>
                  <span className="font-mono text-2xs opacity-80" style={{ color: '#D5C4AE' }}>
                    {timeFormatted}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-2xs opacity-85" style={{ color: '#D5C4AE' }}>
                  <span>Duration: <strong className="font-mono" style={{ color: '#D5C4AE' }}>{evt.durationSeconds}s</strong></span>
                  {evt.confidence && (
                    <span>Confidence: <strong className="font-mono" style={{ color: '#D5C4AE' }}>{Math.round(evt.confidence * 100)}%</strong></span>
                  )}
                  {evt.metadata && 'reason' in evt.metadata && typeof evt.metadata.reason === 'string' && (
                    <span className="italic opacity-80">Context: {evt.metadata.reason}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
