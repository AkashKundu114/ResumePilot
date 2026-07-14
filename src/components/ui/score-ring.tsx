'use client';

import { useEffect, useRef, useState } from 'react';

interface ScoreRingProps {
  value: number; // 0-100
  label: string;
  size?: number;
  color?: string; // any valid CSS color, defaults to the scan-teal accent
  trackColor?: string;
  strokeWidth?: number;
}

/**
 * The one signature visual for ResumePilot: a circular readout that fills
 * like a scanner sweeping the resume, landing on a score. It's the same
 * motif used for the favicon and OG image — deliberately the single memorable
 * element (frontend-design skill: "spend your boldness in one place").
 *
 * Reduced-motion: the fill still happens (it's the primary way the value is
 * communicated, not decoration) but jumps directly to the final value instead
 * of easing, per prefers-reduced-motion.
 */
export function ScoreRing({
  value,
  label,
  size = 152,
  color = 'var(--scan)',
  trackColor = 'var(--line)',
  strokeWidth = 8,
}: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const [display, setDisplay] = useState(0);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion.current) {
      setDisplay(clamped);
      return;
    }
    const t = setTimeout(() => setDisplay(clamped), 50);
    return () => clearTimeout(t);
  }, [clamped]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (display / 100) * circumference;

  return (
    <div className="inline-flex flex-col items-center" style={{ width: size }} role="img" aria-label={`${label}: ${clamped}%`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{
              transition: reduceMotion.current ? 'none' : 'stroke-dashoffset 1.1s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="mono-score text-3xl" style={{ color }}>
            {display}%
          </span>
        </div>
      </div>
      <span className="mt-3 text-xs uppercase tracking-[0.15em] text-[color:var(--text-dim)]">{label}</span>
    </div>
  );
}
