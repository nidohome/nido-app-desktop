import React, { useEffect, useRef } from 'react';

export function renderMoonToCanvas(canvas: HTMLCanvasElement, phase: number, dim = 240) {
  const half = dim / 2;
  const radius = half - 6;
  canvas.width = dim;
  canvas.height = dim;
  const octx = canvas.getContext('2d');
  if (!octx) return;

  const img = octx.createImageData(dim, dim);
  const data = img.data;

  const angle = phase * Math.PI * 2;
  const sunX = -Math.sin(angle);
  const sunZ = -Math.cos(angle);

  const maria = [
    { x: -0.3, y: -0.22, r: 0.35, depth: 0.3 },
    { x: 0.16, y: -0.26, r: 0.25, depth: 0.27 },
    { x: 0.35, y: -0.02, r: 0.27, depth: 0.29 },
    { x: -0.44, y: 0.12, r: 0.32, depth: 0.24 },
    { x: 0.02, y: 0.14, r: 0.21, depth: 0.2 },
    { x: 0.4, y: 0.28, r: 0.17, depth: 0.24 },
    { x: -0.12, y: 0.48, r: 0.13, depth: -0.14 }
  ];

  const craters = [
    { x: -0.12, y: 0.48, r: 0.08 },
    { x: -0.28, y: -0.08, r: 0.1 },
    { x: 0.22, y: 0.2, r: 0.09 },
    { x: 0.08, y: -0.38, r: 0.07 }
  ];

  for (let py = 0; py < dim; py++) {
    const ny = (py - half) / radius;
    for (let px = 0; px < dim; px++) {
      const nx = (px - half) / radius;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;

      const nz = Math.sqrt(Math.max(0, 1 - r2));
      const idx = (py * dim + px) * 4;

      let albedo = 0.88;
      for (const m of maria) {
        const dx = nx - m.x;
        const dy = ny - m.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < m.r) {
          const f = Math.cos((dist / m.r) * (Math.PI / 2));
          albedo -= m.depth * f * f;
        }
      }

      for (const c of craters) {
        const dx = nx - c.x;
        const dy = ny - c.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < c.r * 1.18 && dist > c.r * 0.78) {
          albedo += 0.09;
        } else if (dist <= c.r * 0.78) {
          albedo -= 0.05;
        }
      }

      const grain =
        Math.sin(nx * 31 + ny * 19) * 0.02 +
        Math.cos(nx * 53 - ny * 37) * 0.015 +
        Math.sin((nx + ny) * 79) * 0.01;
      albedo = Math.max(0.36, Math.min(1, albedo + grain));

      const dot = nx * sunX + nz * sunZ;
      const limb = Math.pow(nz, 0.25);
      const lit = Math.max(0, dot);
      const softTerm = lit > 0 ? Math.pow(lit, 0.54) : 0;
      const earthshine = 0.065 * limb;
      const shade = Math.min(1, earthshine + softTerm * limb * 1.08);

      const edgeAlpha = r2 > 0.95 ? Math.max(0, (1 - r2) / 0.05) : 1;

      data[idx] = Math.round(Math.min(255, 240 * albedo * shade + 14 * earthshine));
      data[idx + 1] = Math.round(Math.min(255, 244 * albedo * shade + 24 * earthshine));
      data[idx + 2] = Math.round(Math.min(255, 254 * albedo * shade + 40 * earthshine));
      data[idx + 3] = Math.round(edgeAlpha * 255);
    }
  }

  octx.putImageData(img, 0, 0);
}

export const MoonPhaseDisc: React.FC<{ phase: number; size?: number }> = ({ phase, size = 36 }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    renderMoonToCanvas(ref.current, phase, 120);
  }, [phase]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="nido-moon-phase-disc rounded-full drop-shadow-[0_0_10px_rgba(186,230,253,0.5)] shrink-0"
    />
  );
};
