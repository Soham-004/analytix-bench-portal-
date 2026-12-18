// ==============================================================================
// Theme Toggle Component: Light, Dark, System
// Project: Student Assessment Platform (DataSpace Academy)
// Palette: Midnight Navy & Amber Turquoise (#0B132B, #1C2541, #3A506B, #5BC0BE, #F4D6B0)
// ==============================================================================

import React from 'react';
import { Sun, Moon, Laptop } from 'lucide-react';
import { useTheme, ThemeMode } from '../context/ThemeContext';

export const ThemeToggle: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { theme, setTheme } = useTheme();

  const options: { mode: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[] = [
    { mode: 'light', label: 'Light', icon: Sun },
    { mode: 'system', label: 'System', icon: Laptop },
    { mode: 'dark', label: 'Dark', icon: Moon },
  ];

  return (
    <div className="flex items-center p-1 bg-[#0B132B]/80 backdrop-blur-md dark:bg-[#0B132B]/90 rounded-xl border border-[#3A506B]/60 text-xs shadow-xs">
      {options.map(({ mode, label, icon: Icon }) => {
        const isActive = theme === mode;
        return (
          <button
            key={mode}
            type="button"
            onClick={() => setTheme(mode)}
            title={`Set theme to ${label}`}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-2xs font-semibold transition cursor-pointer active:scale-90 ${
              isActive
                ? 'bg-[#3A506B] text-[#F4D6B0] border border-[#5BC0BE]/40 shadow-xs'
                : 'text-[#5BC0BE] hover:text-[#F4D6B0]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
};
