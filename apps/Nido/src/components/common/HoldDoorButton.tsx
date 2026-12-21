import { t } from '@nido/ui/lang';
import React, { useEffect, useRef, useState } from 'react';
import { DoorOpen } from 'lucide-react';

interface HoldDoorButtonProps {
  label?: string;
  onTrigger: () => void;
  active?: boolean;
  compact?: boolean;
}

export const HoldDoorButton: React.FC<HoldDoorButtonProps> = ({
  label = t('Gedrückt halten zum Öffnen'),
  onTrigger,
  active = false,
  compact = false
}) => {
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const firedRef = useRef<boolean>(false);

  const stop = () => {
    if (timerRef.current !== null) {
      cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
    setProgress(0);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) cancelAnimationFrame(timerRef.current);
    };
  }, []);

  const start = () => {
    firedRef.current = false;
    startRef.current = performance.now();
    const duration = 1100;
    const step = (now: number) => {
      const pct = Math.min(100, ((now - startRef.current) / duration) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (!firedRef.current) {
          firedRef.current = true;
          onTrigger();
        }
        stop();
        return;
      }
      timerRef.current = requestAnimationFrame(step);
    };
    timerRef.current = requestAnimationFrame(step);
  };

  return (
    <button
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      className={`relative overflow-hidden rounded-2xl border transition active:scale-[0.98] touch-none select-none flex items-center justify-center gap-2 font-medium ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'w-full py-3.5 px-4 text-sm'
      } ${
        active
          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
          : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-300/35 text-sky-100'
      }`}
    >
      <div
        className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-400/45 to-emerald-400/45 pointer-events-none transition-none"
        style={{ width: `${progress}%` }}
      />
      <DoorOpen className="w-4 h-4 relative z-10 shrink-0" />
      <span className="relative z-10">{active ? t('Türfalle offen') : label}</span>
    </button>
  );
};
