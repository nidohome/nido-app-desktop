import React, { useEffect, useRef } from 'react';
import { animate } from 'framer-motion';

/** Zahl, die weich zum neuen Wert hochzählt statt zu springen */
export const AnimatedNumber: React.FC<{
  value: number;
  format: (v: number) => string;
  duration?: number;
  className?: string;
}> = ({ value, format, duration = 0.9, className }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const current = useRef(value);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!Number.isFinite(value)) {
      el.textContent = formatRef.current(value);
      return;
    }
    const controls = animate(current.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        current.current = v;
        el.textContent = formatRef.current(v);
      }
    });
    return () => controls.stop();
  }, [value, duration]);

  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  );
};
