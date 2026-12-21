import React, { useRef, useState } from 'react';
import { Moon, Sun, SunDim } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';

export const LeftBrightnessRail: React.FC = () => {
  const { effectiveBrightness, setBrightness, isNightActive } = useOSStore();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / rect.height;
    const next = Math.max(8, Math.min(100, Math.round(ratio * 100)));
    setBrightness(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      setDragging(false);
    }
  };

  const Icon = effectiveBrightness >= 85 ? Sun : isNightActive ? Moon : SunDim;

  return (
    <div className="nido-left-brightness-rail flex flex-col items-center gap-2 electron-no-drag w-12">
      {dragging && (
        <div className="liquid-glass-pill px-2 py-0.5 rounded-full text-[11px] font-semibold text-sky-100 tabular-nums">
          {effectiveBrightness}%
        </div>
      )}

      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="liquid-glass-pill liquid-specular relative w-11 h-52 sm:h-64 rounded-full p-1.5 flex flex-col justify-end cursor-ns-resize touch-none transition-transform duration-150 active:scale-95"
      >
        <div className="relative w-full h-full rounded-full bg-black/25 overflow-hidden flex flex-col justify-end">
          <div
            className="w-full rounded-full transition-all duration-100"
            style={{
              height: `${effectiveBrightness}%`,
              background:
                isNightActive && effectiveBrightness < 68
                  ? 'linear-gradient(180deg, rgba(253, 224, 71, 0.92) 0%, rgba(245, 158, 11, 0.65) 100%)'
                  : 'linear-gradient(180deg, rgba(224, 242, 254, 0.96) 0%, rgba(56, 189, 248, 0.72) 100%)',
              boxShadow:
                isNightActive && effectiveBrightness < 68
                  ? 'inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 60%, transparent), 0 0 22px rgba(251, 191, 36, 0.6)'
                  : 'inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 70%, transparent), 0 0 22px rgba(56, 189, 248, 0.68)'
            }}
          />
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 pointer-events-none">
            <Icon className="w-4 h-4 text-white drop-shadow" />
          </div>
        </div>
      </div>

      <button
        onClick={() => setBrightness(effectiveBrightness >= 95 ? 30 : 100)}
        className="text-[10px] font-semibold text-sky-100/80 hover:text-white tracking-wider tabular-nums px-1.5 py-0.5 rounded-full hover:bg-white/10 transition"
      >
        {effectiveBrightness}%
      </button>
    </div>
  );
};
