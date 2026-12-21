import React from 'react';
import { useOSStore } from '../../store/useOSStore';

export const NightOverlay: React.FC = () => {
  const { effectiveBrightness, isNightActive, settings } = useOSStore();
  const dimOpacity = effectiveBrightness >= 98 ? 0 : Math.max(0, Math.min(0.84, (100 - effectiveBrightness) * 0.0086));
  const warmthOpacity =
    isNightActive && effectiveBrightness < 82 ? (settings.nightWarmth / 100) * 0.16 : 0;

  return (
    <div
      className="nido-night-overlay fixed inset-0 z-[90] pointer-events-none transition-all duration-500 ease-out"
      style={{
        backgroundColor: `rgba(2, 4, 12, ${dimOpacity.toFixed(3)})`,
        boxShadow: warmthOpacity > 0 ? `inset 0 0 180px rgba(245, 158, 11, ${warmthOpacity.toFixed(3)})` : undefined
      }}
    />
  );
};
