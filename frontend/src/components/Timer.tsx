import React, { useState, useEffect } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';

interface TimerProps {
  deadlineIso: string;
  onExpire?: () => void;
}

export const Timer: React.FC<TimerProps> = ({ deadlineIso, onExpire }) => {
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);

  useEffect(() => {
    const calculateRemaining = () => {
      const deadline = new Date(deadlineIso).getTime();
      const now = Date.now();
      const diff = Math.max(0, Math.floor((deadline - now) / 1000));
      return diff;
    };

    setSecondsRemaining(calculateRemaining());

    const interval = setInterval(() => {
      const remaining = calculateRemaining();
      setSecondsRemaining(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        if (onExpire) onExpire();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [deadlineIso, onExpire]);

  const hours = Math.floor(secondsRemaining / 3600);
  const minutes = Math.floor((secondsRemaining % 3600) / 60);
  const seconds = secondsRemaining % 60;

  const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isUrgent = secondsRemaining < 600; // < 10 mins

  return (
    <div 
      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl font-mono font-bold text-xs sm:text-sm border transition-colors shadow-xs ${
        isUrgent ? 'animate-pulse' : ''
      }`}
      style={{
        backgroundColor: isUrgent ? 'rgba(225, 29, 72, 0.25)' : '#1A120E',
        borderColor: isUrgent ? 'rgba(225, 29, 72, 0.6)' : 'rgba(168, 132, 98, 0.4)',
        color: '#D5C4AE',
      }}
      role="timer"
      aria-label={`Time remaining: ${formatted}`}
    >
      {isUrgent ? (
        <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: '#D5C4AE' }} />
      ) : (
        <Clock className="w-4 h-4 shrink-0" style={{ color: '#D5C4AE' }} />
      )}
      <span style={{ color: '#D5C4AE' }}>{formatted}</span>
      {isUrgent && <span className="text-2xs font-sans font-bold" style={{ color: '#D5C4AE' }}>Ending soon</span>}
    </div>
  );
};
