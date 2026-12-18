// ==============================================================================
// Brand Logo & Identity Component
// Brand: AXIOM Assessment Suite (DataSpace Academy)
// Custom SVG Emblem + Full Typography
// ==============================================================================

import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showFullName?: boolean;
  inverted?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showFullName = true,
  className = '',
}) => {
  // Dimensions
  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
    xl: 'w-14 h-14',
  };

  const textSizes = {
    sm: 'text-sm',
    md: 'text-base sm:text-lg',
    lg: 'text-xl sm:text-2xl',
    xl: 'text-2xl sm:text-3xl',
  };

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      {/* Bespoke Geometric Emblem SVG */}
      <div
        className={`relative ${iconSizes[size]} shrink-0 rounded-2xl p-1.5 flex items-center justify-center shadow-lg transition-transform duration-200 active:scale-95 group`}
        style={{
          background: 'linear-gradient(135deg, #3A2418 0%, #1A120E 100%)',
          border: '1px solid rgba(168, 132, 98, 0.4)',
          boxShadow: '0 8px 24px -4px rgba(26, 18, 14, 0.7)',
        }}
      >
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-[0_2px_8px_rgba(168,132,98,0.5)] transition-transform duration-300 group-hover:scale-105"
        >
          <defs>
            <linearGradient id="axiomGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#D5C4AE" />
              <stop offset="50%" stopColor="#A88462" />
              <stop offset="100%" stopColor="#6B4A2E" />
            </linearGradient>
            <linearGradient id="axiomInnerGlow" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6B4A2E" />
              <stop offset="100%" stopColor="#D5C4AE" />
            </linearGradient>
            <filter id="subtleGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Outer Hexagonal Shield Outline */}
          <path
            d="M24 3L43 14V34L24 45L5 34V14L24 3Z"
            stroke="url(#axiomGoldGrad)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Inner Interlocking Dynamic Prism (The 'A' Axiom Mark) */}
          <path
            d="M24 10L36 32H29L24 22L19 32H12L24 10Z"
            fill="url(#axiomInnerGlow)"
            filter="url(#subtleGlow)"
          />

          {/* Central Analytics Crossbeam & Jewel */}
          <path
            d="M16.5 27H31.5"
            stroke="#D5C4AE"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          <circle cx="24" cy="27" r="2.5" fill="#D5C4AE" />
        </svg>

        {/* Ambient Halo Behind Icon */}
        <div 
          className="pointer-events-none absolute inset-0 rounded-2xl blur-md opacity-30 -z-10"
          style={{ background: 'radial-gradient(circle, #A88462 0%, transparent 70%)' }}
        />
      </div>

      {/* Typography: Brand Name + Tagline */}
      {showFullName && (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-black tracking-tight leading-none ${textSizes[size]}`}
              style={{ color: '#D5C4AE' }}
            >
              Analytix Bench
            </span>
          </div>
          <span
            className="text-[11px] font-medium tracking-wide mt-0.5 font-sans opacity-85"
            style={{ color: '#D5C4AE' }}
          >
            Portal
          </span>
        </div>
      )}
    </div>
  );
};
