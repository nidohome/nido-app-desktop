import React, { useRef, useState } from 'react';

interface Props {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange?: (v: number) => void;
  size?: number;
  color?: string;
  color2?: string;
  label: string;
  display: React.ReactNode;
  sub?: React.ReactNode;
  disabled?: boolean;
  onCenterClick?: () => void;
}

const START = 135; // Grad, unten links
const SWEEP = 270;

function polar(cx: number, cy: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}
function arc(cx: number, cy: number, r: number, from: number, to: number) {
  const s = polar(cx, cy, r, from);
  const e = polar(cx, cy, r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}

/** Großer Drehregler (270°), mit Finger oder Maus ziehen */
export const RingDial: React.FC<Props> = ({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  size = 220,
  color = '#ffb367',
  color2 = '#ff7f5c',
  label,
  display,
  sub,
  disabled,
  onCenterClick
}) => {
  const ref = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const v = drag ?? value;
  const frac = Math.max(0, Math.min(1, (v - min) / (max - min)));
  const cx = 110;
  const cy = 110;
  const r = 92;
  const end = START + SWEEP * frac;
  const knob = polar(cx, cy, r, end);
  const gid = `dial-${label.replace(/\W/g, '')}`;

  const fromPointer = (clientX: number, clientY: number) => {
    const rect = ref.current!.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 220 - cx;
    const y = ((clientY - rect.top) / rect.height) * 220 - cy;
    let deg = (Math.atan2(y, x) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    let rel = deg - START;
    if (rel < 0) rel += 360;
    if (rel > SWEEP) rel = rel > SWEEP + (360 - SWEEP) / 2 ? 0 : SWEEP;
    const raw = min + (rel / SWEEP) * (max - min);
    return Math.max(min, Math.min(max, Math.round(raw / step) * step));
  };

  return (
    <div className="nido-ring-dial relative select-none" style={{ width: size, height: size }}>
      <svg
        ref={ref}
        viewBox="0 0 220 220"
        className={`absolute inset-0 w-full h-full touch-none ${disabled || !onChange ? '' : 'cursor-grab active:cursor-grabbing'}`}
        onPointerDown={(e) => {
          if (disabled || !onChange) return;
          const target = e.target as Element;
          if (!target.getAttribute('data-dial')) return;
          (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
          const nv = fromPointer(e.clientX, e.clientY);
          setDrag(nv);
          onChange(nv);
        }}
        onPointerMove={(e) => {
          if (drag === null || !onChange) return;
          const nv = fromPointer(e.clientX, e.clientY);
          if (nv !== drag) {
            setDrag(nv);
            onChange(nv);
          }
        }}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
        onLostPointerCapture={() => setDrag(null)}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={color2} />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        {/* Ticks */}
        {Array.from({ length: 46 }).map((_, i) => {
          const deg = START + (SWEEP * i) / 45;
          const a = polar(cx, cy, 108, deg);
          const b = polar(cx, cy, i % 5 === 0 ? 101 : 104, deg);
          const lit = i / 45 <= frac && !disabled;
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={lit ? color : 'color-mix(in srgb, var(--ink,#fff) 18%, transparent)'} strokeWidth={i % 5 === 0 ? 1.4 : 0.8} opacity={lit ? 0.9 : 1} />;
        })}
        <path data-dial="1" d={arc(cx, cy, r, START, START + SWEEP)} fill="none" stroke="color-mix(in srgb, var(--ink,#fff) 8%, transparent)" strokeWidth="16" strokeLinecap="round" />
        {frac > 0.001 && !disabled && (
          <path
            data-dial="1"
            d={arc(cx, cy, r, START, Math.max(START + 0.5, end))}
            fill="none"
            stroke={`url(#${gid})`}
            strokeWidth="16"
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 10px ${color}99)` }}
          />
        )}
        {!disabled && onChange && (
          <circle data-dial="1" cx={knob.x} cy={knob.y} r="11" fill="#fff" stroke={color} strokeWidth="3" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.45))' }} />
        )}
        {/* breite, unsichtbare Greiffläche */}
        <path data-dial="1" d={arc(cx, cy, r, START, START + SWEEP)} fill="none" stroke="transparent" strokeWidth="40" />
      </svg>
      <button
        onClick={onCenterClick}
        disabled={!onCenterClick}
        className="absolute rounded-full lg flex flex-col items-center justify-center text-center"
        style={{ inset: size * 0.2 }}
      >
        <span className="label-caps !text-[9.5px]">{label}</span>
        <span className="font-display leading-none text-white tabular-nums" style={{ fontSize: size * 0.19 }}>
          {display}
        </span>
        {sub && <span className="text-[10.5px] text-white/50 mt-0.5">{sub}</span>}
      </button>
    </div>
  );
};
