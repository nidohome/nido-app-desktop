import React, { useEffect, useRef } from 'react';
import { useOSStore } from '../../store/useOSStore';
import type { WeatherEffectMode } from '../../types/os';

type Fx = Exclude<WeatherEffectMode, 'auto'>;

interface Flake {
  x: number;
  y: number;
  z: number; // 0 = fern, 1 = nah
  vx: number;
  vy: number;
  phase: number;
}

/**
 * Niederschlag vor dem Himmel: Schnee (mit Tiefe und Wind), Regen (schräge Schlieren),
 * Gewitter (Blitz, der den ganzen Himmel kurz aufhellt). Läuft auf einer eigenen 2D-Fläche.
 */
export const WeatherLayer: React.FC<{ effect: Fx; aodMode?: boolean }> = ({ effect, aodMode = false }) => {
  const { settings, weather } = useOSStore();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const wind = Math.min(1.5, weather.windSpeed / 25);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !settings.showWeatherParticles) return;
    if (effect !== 'snow' && effect !== 'rain' && effect !== 'storm') {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = effect === 'snow' ? (aodMode ? 90 : 160) : aodMode ? 120 : 220;
    const parts: Flake[] = Array.from({ length: count }, () => {
      const z = Math.random();
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        z,
        vx: effect === 'snow' ? (Math.random() - 0.5) * 0.4 + wind * 0.6 : -1.5 - wind * 3,
        vy: effect === 'snow' ? 0.35 + z * 1.2 + Math.random() * 0.3 : 9 + z * 9,
        phase: Math.random() * Math.PI * 2
      };
    });

    let raf = 0;
    let flash = 0;
    let nextFlash = performance.now() + 3000 + Math.random() * 6000;
    let bolt: Array<[number, number]> | null = null;
    const dim = aodMode ? 0.55 : 1;

    const makeBolt = () => {
      const pts: Array<[number, number]> = [];
      let x = w * (0.2 + Math.random() * 0.6);
      let y = 0;
      while (y < h * (0.35 + Math.random() * 0.2)) {
        pts.push([x, y]);
        x += (Math.random() - 0.5) * 46;
        y += 18 + Math.random() * 26;
      }
      return pts;
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      ctx.clearRect(0, 0, w, h);
      const t = now / 1000;
      if (effect === 'snow') {
        for (const p of parts) {
          p.x += p.vx + Math.sin(t * 0.8 + p.phase) * (0.25 + p.z * 0.35);
          p.y += p.vy;
          if (p.y > h + 10) {
            p.y = -10;
            p.x = Math.random() * w;
          }
          if (p.x > w + 10) p.x = -10;
          if (p.x < -10) p.x = w + 10;
          const r = 0.7 + p.z * 2.4;
          ctx.globalAlpha = (0.25 + p.z * 0.6) * dim;
          // Nahe Flocken weich (Tiefenunschärfe)
          if (p.z > 0.75) {
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.8);
            g.addColorStop(0, 'rgba(255,255,255,0.95)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 1.8, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#f4f8ff';
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        ctx.lineCap = 'round';
        for (const p of parts) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > h + 20) {
            p.y = -20 - Math.random() * 40;
            p.x = Math.random() * (w + 200);
          }
          const len = 10 + p.z * 16;
          ctx.globalAlpha = (0.12 + p.z * 0.3) * dim;
          ctx.strokeStyle = '#d8e6f5';
          ctx.lineWidth = 0.6 + p.z * 0.9;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * (len / p.vy), p.y + len);
          ctx.stroke();
        }
        if (effect === 'storm') {
          if (now > nextFlash) {
            flash = 1;
            bolt = makeBolt();
            nextFlash = now + 5000 + Math.random() * 9000;
          }
          if (flash > 0.02) {
            ctx.globalAlpha = flash * 0.22 * dim;
            ctx.fillStyle = '#dfe9ff';
            ctx.fillRect(0, 0, w, h);
            if (bolt && flash > 0.4) {
              ctx.globalAlpha = flash * dim;
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 2;
              ctx.shadowColor = '#cfe0ff';
              ctx.shadowBlur = 18;
              ctx.beginPath();
              bolt.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
              ctx.stroke();
              ctx.shadowBlur = 0;
            }
            flash *= 0.88;
          }
        }
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [effect, aodMode, settings.showWeatherParticles, wind]);

  return <canvas ref={ref} className="nido-weather-layer fixed inset-0 z-[1] pointer-events-none" style={{ width: '100vw', height: '100vh' }} />;
};
