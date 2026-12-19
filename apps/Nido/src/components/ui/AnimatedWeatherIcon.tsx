import React from 'react';

interface AnimatedWeatherIconProps {
  code: number;
  isDay?: boolean;
  className?: string;
}

export const AnimatedWeatherIcon: React.FC<AnimatedWeatherIconProps> = ({
  code,
  isDay = true,
  className = 'w-8 h-8'
}) => {
  const isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const isStorm = code >= 95;
  const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  const isClear = code === 0;

  if (isClear && isDay) {
    return (
      <svg viewBox="0 0 64 64" className={className}>
        <defs>
          <radialGradient id="sunGlowGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="1" />
            <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="24" fill="url(#sunGlowGrad)" className="anim-weather-glow" />
        <circle cx="32" cy="32" r="13" fill="#fde047" />
        <circle cx="32" cy="32" r="11" fill="#fef08a" opacity="0.7" />
      </svg>
    );
  }

  if (isClear && !isDay) {
    return (
      <svg viewBox="0 0 64 64" className={className}>
        <defs>
          <radialGradient id="moonAuraGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="22" fill="url(#moonAuraGrad)" className="anim-weather-glow" />
        <path
          d="M39 18 A15 15 0 1 0 48 41 A12 12 0 1 1 39 18 Z"
          fill="#e0f2fe"
        />
        <circle cx="48" cy="20" r="1.8" fill="#ffffff" className="anim-weather-glow" />
        <circle cx="52" cy="28" r="1.2" fill="#bae6fd" />
      </svg>
    );
  }

  if (isSnow) {
    return (
      <svg viewBox="0 0 64 64" className={className}>
        <g className="anim-weather-drift">
          <path
            d="M20 38 H45 A9 9 0 0 0 44 20 A13 13 0 0 0 19 22 A8 8 0 0 0 20 38 Z"
            fill="rgba(224,242,254,0.92)"
          />
        </g>
        <g className="anim-weather-fall">
          <circle cx="23" cy="45" r="2.2" fill="#ffffff" />
          <circle cx="33" cy="49" r="2.4" fill="#bae6fd" />
          <circle cx="42" cy="44" r="2.0" fill="#ffffff" />
        </g>
      </svg>
    );
  }

  if (isStorm) {
    return (
      <svg viewBox="0 0 64 64" className={className}>
        <g className="anim-weather-drift">
          <path
            d="M19 37 H46 A9 9 0 0 0 45 19 A13 13 0 0 0 19 21 A8 8 0 0 0 19 37 Z"
            fill="rgba(148,163,184,0.92)"
          />
        </g>
        <polygon points="34,37 26,49 32,49 29,58 40,45 34,45" fill="#fde047" className="anim-weather-bolt" />
      </svg>
    );
  }

  if (isRain) {
    return (
      <svg viewBox="0 0 64 64" className={className}>
        <g className="anim-weather-drift">
          <path
            d="M19 37 H45 A9 9 0 0 0 44 19 A13 13 0 0 0 19 21 A8 8 0 0 0 19 37 Z"
            fill="rgba(203,213,225,0.92)"
          />
        </g>
        <g className="anim-weather-fall" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round">
          <line x1="23" y1="42" x2="20" y2="50" />
          <line x1="33" y1="43" x2="30" y2="51" />
          <line x1="42" y1="41" x2="39" y2="49" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className={className}>
      {isDay ? (
        <circle cx="42" cy="23" r="10" fill="#fbbf24" className="anim-weather-glow" />
      ) : (
        <circle cx="42" cy="23" r="8" fill="#bae6fd" className="anim-weather-glow" />
      )}
      <g className="anim-weather-drift">
        <path
          d="M17 44 H45 A9 9 0 0 0 44 26 A13 13 0 0 0 18 28 A8 8 0 0 0 17 44 Z"
          fill="rgba(241,245,249,0.92)"
        />
      </g>
    </svg>
  );
};
