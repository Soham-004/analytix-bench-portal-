// ==============================================================================
// Password Security Strength Indicator with Animated Visual Feedback
// Project: Student Assessment Platform (DataSpace Academy)
// Palette: Midnight Navy & Amber Turquoise (#0B132B, #1C2541, #3A506B, #5BC0BE, #F4D6B0, #D97706)
// ==============================================================================

import React from 'react';
import { Check, X, Shield, ShieldCheck, ShieldAlert } from 'lucide-react';

interface PasswordStrengthIndicatorProps {
  password: string;
}

export const PasswordStrengthIndicator: React.FC<PasswordStrengthIndicatorProps> = ({ password }) => {
  if (!password) return null;

  const hasLength = password.length >= 8;
  const hasMixedCase = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  const criteria = [
    { label: 'At least 8 characters', met: hasLength },
    { label: 'Uppercase & lowercase letters', met: hasMixedCase },
    { label: 'At least 1 numeric digit (0-9)', met: hasNumber },
    { label: 'At least 1 special symbol (!@#$...)', met: hasSpecial },
  ];

  const score = criteria.filter((c) => c.met).length;

  const getStrengthInfo = () => {
    switch (score) {
      case 0:
      case 1:
        return {
          label: 'Weak Security',
          color: 'text-[#ef4444]',
          barColor: 'bg-[#ef4444]',
          icon: ShieldAlert,
        };
      case 2:
        return {
          label: 'Fair Security',
          color: 'text-[#D97706]',
          barColor: 'bg-[#D97706]',
          icon: Shield,
        };
      case 3:
        return {
          label: 'Good Security',
          color: 'text-[#D5C4AE]',
          barColor: 'bg-[#F4D6B0]',
          icon: ShieldCheck,
        };
      case 4:
        return {
          label: 'Strong Security (Recommended)',
          color: 'text-[#D5C4AE]',
          barColor: 'bg-[#5BC0BE]',
          icon: ShieldCheck,
        };
      default:
        return {
          label: 'Weak',
          color: 'text-[#D5C4AE]/60',
          barColor: 'bg-[#3A506B]',
          icon: Shield,
        };
    }
  };

  const strength = getStrengthInfo();
  const Icon = strength.icon;

  return (
    <div className="space-y-2.5 p-3.5 bg-[#0B132B]/85 backdrop-blur-md rounded-2xl border border-[#3A506B]/50 text-xs animate-in fade-in slide-in-from-top-2 duration-300">
      {/* Header & Status Label */}
      <div className="flex items-center justify-between">
        <span className="text-2xs font-semibold text-[#D5C4AE] flex items-center gap-1.5">
          <Icon className="w-3.5 h-3.5" />
          <span>Password Strength:</span>
        </span>
        <span className={`text-2xs font-bold font-mono transition-colors duration-300 ${strength.color}`}>
          {strength.label}
        </span>
      </div>

      {/* 4-Segment Animated Progress Bar */}
      <div className="grid grid-cols-4 gap-1.5 h-1.5">
        {[0, 1, 2, 3].map((step) => {
          const isFilled = step < score;
          return (
            <div
              key={step}
              className="h-full rounded-full bg-[#1C2541] overflow-hidden border border-white/5"
            >
              <div
                className={`h-full transition-all duration-500 ease-out ${
                  isFilled ? strength.barColor : 'w-0'
                }`}
                style={{ width: isFilled ? '100%' : '0%' }}
              />
            </div>
          );
        })}
      </div>

      {/* Criteria Checklist with Animated Icons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
        {criteria.map((crit, idx) => (
          <div
            key={idx}
            className={`flex items-center gap-1.5 text-3xs font-medium transition-colors duration-200 ${
              crit.met
                ? 'text-[#D5C4AE] font-semibold'
                : 'text-[#D5C4AE]/50'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded-full flex items-center justify-center transition-all duration-300 ${
                crit.met
                  ? 'bg-[#3A506B] text-[#D5C4AE] scale-110 shadow-xs border border-[#5BC0BE]/50'
                  : 'bg-[#1C2541] text-[#D5C4AE]/40 border border-white/5'
              }`}
            >
              {crit.met ? <Check className="w-2.5 h-2.5" /> : <X className="w-2.5 h-2.5" />}
            </span>
            <span>{crit.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

