import React, { useId } from 'react';

interface SmoothEnergyChartProps {
  values: number[];
  solarValues?: number[];
  height?: number;
  accent?: string;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export const SmoothEnergyChart: React.FC<SmoothEnergyChartProps> = ({
  values,
  solarValues,
  height = 76,
  accent = '#34d399'
}) => {
  const uid = useId().replace(/:/g, '');
  const w = 260;
  const h = height;
  const padY = 10;

  const series = values.length >= 2 ? values : [0, 0];
  const allVals = [...series, ...(solarValues || [])];
  const minVal = Math.min(...allVals, 0);
  const maxVal = Math.max(...allVals, 100);
  const span = Math.max(1, maxVal - minVal);

  const toPoints = (arr: number[]) =>
    arr.map((v, i) => ({
      x: (i / Math.max(1, arr.length - 1)) * w,
      y: h - padY - ((v - minVal) / span) * (h - padY * 2)
    }));

  const mainPts = toPoints(series);
  const mainLine = buildSmoothPath(mainPts);
  const mainArea = `${mainLine} L ${w} ${h} L 0 ${h} Z`;
  const lastMain = mainPts[mainPts.length - 1];

  const solarPts = solarValues && solarValues.length >= 2 ? toPoints(solarValues) : null;
  const solarLine = solarPts ? buildSmoothPath(solarPts) : '';
  const solarArea = solarLine ? `${solarLine} L ${w} ${h} L 0 ${h} Z` : '';

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="nido-smooth-energy-chart w-full overflow-visible" style={{ height }}>
      <defs>
        <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`solar-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </linearGradient>
        <filter id={`glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {[0.25, 0.55, 0.85].map((ratio, idx) => (
        <line
          key={idx}
          x1={0}
          y1={h * ratio}
          x2={w}
          y2={h * ratio}
          stroke="color-mix(in srgb, var(--ink,#fff) 6%, transparent)"
          strokeDasharray="3 4"
        />
      ))}

      {solarArea && <path d={solarArea} fill={`url(#solar-${uid})`} />}
      {solarLine && (
        <path
          d={solarLine}
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2"
          strokeLinecap="round"
          filter={`url(#glow-${uid})`}
        />
      )}

      <path d={mainArea} fill={`url(#area-${uid})`} />
      <path
        d={mainLine}
        fill="none"
        stroke={accent}
        strokeWidth="2.4"
        strokeLinecap="round"
        filter={`url(#glow-${uid})`}
      />

      {lastMain && (
        <g>
          <circle cx={lastMain.x} cy={lastMain.y} r="6.5" fill={accent} opacity="0.28" />
          <circle cx={lastMain.x} cy={lastMain.y} r="3" fill="#ffffff" stroke={accent} strokeWidth="1.8" />
        </g>
      )}
    </svg>
  );
};
