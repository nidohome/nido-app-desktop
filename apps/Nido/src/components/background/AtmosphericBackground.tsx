import React, { useEffect, useMemo, useRef } from 'react';
import { useOSStore } from '../../store/useOSStore';
import { getMoonInfo } from '../../services/moonService';
import { renderMoonToCanvas } from '../ui/MoonPhaseDisc';
import type { SeasonMode, SkyMode, WeatherEffectMode } from '../../types/os';

interface Star {
  x: number;
  y: number;
  r: number;
  layer: number;
  alpha: number;
  phase: number;
  speed: number;
  tint: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  depth: number;
}

interface Cloud {
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  alpha: number;
}

type ActiveSky = Exclude<SkyMode, 'auto'>;

// Beleuchtete Oberseite und Schattenunterseite je nach Tageszeit
const CLOUD_TINTS: Record<ActiveSky, { top: string; bottom: string }> = {
  night: { top: 'rgb(196, 212, 238)', bottom: 'rgb(58, 72, 108)' },
  day: { top: 'rgb(255, 255, 255)', bottom: 'rgb(164, 184, 212)' },
  sunrise: { top: 'rgb(255, 214, 186)', bottom: 'rgb(116, 82, 124)' },
  sunset: { top: 'rgb(255, 196, 164)', bottom: 'rgb(104, 70, 112)' }
};

/**
 * Baut eine Kumuluswolke aus vielen weichen Puffs: in der Mitte höher, zu den Rändern flacher,
 * unten weich abgeschnitten und von oben nach unten schattiert. Wird einmal vorgerendert
 * und danach nur noch als Bild verschoben.
 */
function makeCloudSprite(w: number, h: number, sky: ActiveSky): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const g = canvas.getContext('2d');
  if (!g) return canvas;

  const baseY = h * 0.8;
  const puffCount = 9 + Math.floor(Math.random() * 6);

  const puff = (px: number, py: number, pr: number, strength: number) => {
    const grad = g.createRadialGradient(px, py, 0, px, py, pr);
    grad.addColorStop(0, `rgba(255,255,255,${strength})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${strength * 0.62})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(px, py, pr, 0, Math.PI * 2);
    g.fill();
  };

  // Hauptkörper: Puffs entlang der Basis, Mitte höher und größer
  for (let i = 0; i < puffCount; i++) {
    const u = i / (puffCount - 1);
    const px = w * (0.14 + 0.72 * u) + (Math.random() - 0.5) * w * 0.05;
    const d = Math.abs(u - 0.5) * 2;
    const pr = h * (0.17 + 0.25 * (1 - d * d)) * (0.85 + Math.random() * 0.3);
    const py = baseY - pr * 0.42 - (1 - d) * h * 0.06;
    puff(px, py, pr, 0.75);
  }

  // Aufquellende Türmchen oben
  const towers = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < towers; i++) {
    const px = w * (0.3 + Math.random() * 0.4);
    const pr = h * (0.18 + Math.random() * 0.12);
    puff(px, baseY - h * 0.32 - Math.random() * h * 0.08, pr, 0.6);
  }

  // Ausfransende Schleier an den Enden
  for (let i = 0; i < 4; i++) {
    const left = i % 2 === 0;
    const px = left ? w * (0.06 + Math.random() * 0.08) : w * (0.86 + Math.random() * 0.08);
    puff(px, baseY - h * 0.08, h * (0.09 + Math.random() * 0.06), 0.4);
  }

  // Flache, weiche Unterseite
  g.globalCompositeOperation = 'destination-out';
  const cut = g.createLinearGradient(0, baseY - h * 0.06, 0, baseY + h * 0.1);
  cut.addColorStop(0, 'rgba(0,0,0,0)');
  cut.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = cut;
  g.fillRect(0, baseY - h * 0.06, w, h);

  // Schattierung: oben angeleuchtet, unten dunkel
  g.globalCompositeOperation = 'source-atop';
  const tint = CLOUD_TINTS[sky];
  const shade = g.createLinearGradient(0, h * 0.1, 0, baseY);
  shade.addColorStop(0, tint.top);
  shade.addColorStop(0.55, tint.top);
  shade.addColorStop(1, tint.bottom);
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';

  return canvas;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

function parseMinutes(hhmm: string, fallback: number): number {
  const [h, m] = (hhmm || '').split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return h * 60 + m;
}

export function resolveActiveSky(skyMode: SkyMode, sunriseStr: string, sunsetStr: string): Exclude<SkyMode, 'auto'> {
  if (skyMode !== 'auto') return skyMode;
  const now = new Date();
  const min = now.getHours() * 60 + now.getMinutes();
  const rise = parseMinutes(sunriseStr, 460);
  const set = parseMinutes(sunsetStr, 1000);
  if (min >= rise - 35 && min <= rise + 55) return 'sunrise';
  if (min > rise + 55 && min < set - 55) return 'day';
  if (min >= set - 55 && min <= set + 35) return 'sunset';
  return 'night';
}

export function resolveActiveSeason(seasonMode: SeasonMode): Exclude<SeasonMode, 'auto'> {
  if (seasonMode !== 'auto') return seasonMode;
  const m = new Date().getMonth() + 1;
  if (m === 12 || m <= 2) return 'winter';
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  return 'autumn';
}

export function resolveWeatherEffect(
  mode: WeatherEffectMode,
  code: number,
  snowfall: number,
  cloudCover: number
): Exclude<WeatherEffectMode, 'auto'> {
  if (mode !== 'auto') return mode;
  if (snowfall > 0 || (code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code >= 2 || cloudCover >= 55) return 'clouds';
  return 'clear';
}

export const AtmosphericBackground: React.FC<{ aodMode?: boolean }> = ({ aodMode = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { settings, weather } = useOSStore();

  const activeSky = useMemo(
    () => resolveActiveSky(settings.skyMode, weather.sunrise, weather.sunset),
    [settings.skyMode, weather.sunrise, weather.sunset]
  );
  const activeSeason = useMemo(() => resolveActiveSeason(settings.seasonMode), [settings.seasonMode]);
  const activeEffect = useMemo(
    () => resolveWeatherEffect(settings.weatherEffectMode, weather.conditionCode, weather.snowfall, weather.cloudCover),
    [settings.weatherEffectMode, weather.conditionCode, weather.snowfall, weather.cloudCover]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const moonInfo = getMoonInfo();
    const moonCanvas = document.createElement('canvas');
    renderMoonToCanvas(moonCanvas, moonInfo.phase, 260);

    const glowFactor = Math.max(0.3, settings.glowIntensity / 100);
    const aodDim = aodMode ? 0.54 : 1;
    const starCount = Math.max(30, Math.round((settings.starfieldDensity / 100) * 210));
    const stars: Star[] = [];
    const particles: Particle[] = [];
    const clouds: Cloud[] = [];
    const tints = ['#ffffff', '#e0f2fe', '#c7d2fe', '#fef3c7', '#bae6fd'];

    let shooting: ShootingStar | null = null;
    let lastShooting = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const seed = () => {
      stars.length = 0;
      for (let i = 0; i < starCount; i++) {
        const layer = i % 3;
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height * 0.88,
          r: layer === 0 ? 0.65 : layer === 1 ? 1.1 : 1.65,
          layer,
          alpha: 0.3 + Math.random() * 0.7,
          phase: Math.random() * Math.PI * 2,
          speed: 0.5 + Math.random() * 1.35,
          tint: tints[i % tints.length]
        });
      }

      particles.length = 0;
      const pCount = activeEffect === 'snow' ? 130 : activeEffect === 'rain' || activeEffect === 'storm' ? 150 : 34;
      for (let i = 0; i < pCount; i++) {
        const depth = i % 3;
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx:
            activeEffect === 'snow'
              ? (Math.random() - 0.5) * 0.6
              : activeEffect === 'rain' || activeEffect === 'storm'
                ? -2.3
                : (Math.random() - 0.5) * 0.25,
          vy:
            activeEffect === 'snow'
              ? 0.55 + depth * 0.45 + Math.random() * 0.8
              : activeEffect === 'rain' || activeEffect === 'storm'
                ? 12 + Math.random() * 7
                : -0.22 - Math.random() * 0.25,
          size: activeEffect === 'snow' ? 1.2 + depth * 1.1 + Math.random() * 1.2 : 1.1 + Math.random() * 1.3,
          alpha: 0.25 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          depth
        });
      }

      // Zwei Ebenen: hinten klein, blass und langsam, vorne größer und deutlicher.
      // Anzahl und Deckkraft richten sich nach der echten Bewölkung.
      clouds.length = 0;
      const cover = Math.min(1, Math.max(0.3, weather.cloudCover / 100));
      const skyBright = activeSky === 'day' ? 0.75 : activeSky === 'night' ? 1 : 0.85;
      const cloudCount = 3 + Math.round(cover * 6);
      const scale = Math.min(1.25, Math.max(0.7, width / 1280));
      for (let i = 0; i < cloudCount; i++) {
        const far = i % 2 === 0;
        const w = (far ? 220 + Math.random() * 160 : 340 + Math.random() * 260) * scale;
        const h = w * (0.36 + Math.random() * 0.1);
        clouds.push({
          sprite: makeCloudSprite(w, h, activeSky),
          x: Math.random() * (width + w) - w,
          y: height * (far ? 0.04 + Math.random() * 0.22 : 0.12 + Math.random() * 0.32),
          w,
          h,
          speed: far ? 0.05 + Math.random() * 0.05 : 0.12 + Math.random() * 0.1,
          alpha: (far ? 0.1 + Math.random() * 0.06 : 0.17 + Math.random() * 0.09) * (0.55 + cover * 0.45) * skyBright
        });
      }
      // Hintere Wolken zuerst zeichnen
      clouds.sort((a, b) => a.speed - b.speed);
    };

    resize();
    seed();

    let nextFlash = performance.now() + 3800;
    let flashAlpha = 0;

    const drawSky = (t: number) => {
      if (settings.darkTheme === 'oled' && activeSky === 'night') {
        ctx.fillStyle = '#010308';
        ctx.fillRect(0, 0, width, height);
        return;
      }

      const grad = ctx.createLinearGradient(0, 0, 0, height);
      if (activeSky === 'sunrise') {
        grad.addColorStop(0, aodMode ? '#070b1a' : '#0f1738');
        grad.addColorStop(0.42, aodMode ? '#1a1430' : '#321f52');
        grad.addColorStop(0.76, aodMode ? '#371d2c' : '#8c3754');
        grad.addColorStop(1, aodMode ? '#4a2c1c' : '#e68a52');
      } else if (activeSky === 'day') {
        if (activeSeason === 'winter') {
          grad.addColorStop(0, aodMode ? '#081322' : '#0f284d');
          grad.addColorStop(0.55, aodMode ? '#0e2038' : '#1b4372');
          grad.addColorStop(1, aodMode ? '#152d47' : '#316596');
        } else {
          grad.addColorStop(0, aodMode ? '#081428' : '#0c2959');
          grad.addColorStop(0.55, aodMode ? '#0f2544' : '#184884');
          grad.addColorStop(1, aodMode ? '#183558' : '#286cb0');
        }
      } else if (activeSky === 'sunset') {
        grad.addColorStop(0, aodMode ? '#070a18' : '#0e1332');
        grad.addColorStop(0.48, aodMode ? '#1f122e' : '#41194d');
        grad.addColorStop(0.82, aodMode ? '#381621' : '#962b42');
        grad.addColorStop(1, aodMode ? '#472214' : '#d66b30');
      } else {
        if (activeSeason === 'winter') {
          grad.addColorStop(0, '#020510');
          grad.addColorStop(0.52, '#061024');
          grad.addColorStop(1, '#0b1c38');
        } else if (activeSeason === 'autumn') {
          grad.addColorStop(0, '#040511');
          grad.addColorStop(0.56, '#0b0e24');
          grad.addColorStop(1, '#18132c');
        } else if (activeSeason === 'spring') {
          grad.addColorStop(0, '#020612');
          grad.addColorStop(0.56, '#061326');
          grad.addColorStop(1, '#0a2236');
        } else {
          grad.addColorStop(0, '#030614');
          grad.addColorStop(0.56, '#08132c');
          grad.addColorStop(1, '#0e2040');
        }
      }

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const nebulaA = ctx.createRadialGradient(
        width * (0.24 + Math.sin(t * 0.12) * 0.04),
        height * 0.85,
        0,
        width * 0.24,
        height * 0.85,
        width * 0.62
      );
      if (activeSeason === 'winter') {
        nebulaA.addColorStop(0, `rgba(56, 189, 248, ${(0.17 * glowFactor * aodDim).toFixed(3)})`);
      } else if (activeSeason === 'spring') {
        nebulaA.addColorStop(0, `rgba(52, 211, 153, ${(0.14 * glowFactor * aodDim).toFixed(3)})`);
      } else if (activeSeason === 'summer') {
        nebulaA.addColorStop(0, `rgba(99, 102, 241, ${(0.16 * glowFactor * aodDim).toFixed(3)})`);
      } else {
        nebulaA.addColorStop(0, `rgba(251, 146, 60, ${(0.15 * glowFactor * aodDim).toFixed(3)})`);
      }
      nebulaA.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = nebulaA;
      ctx.fillRect(0, 0, width, height);

      const nebulaB = ctx.createRadialGradient(
        width * 0.78,
        height * (0.25 + Math.cos(t * 0.1) * 0.03),
        0,
        width * 0.78,
        height * 0.25,
        width * 0.5
      );
      nebulaB.addColorStop(0, `rgba(139, 92, 246, ${(0.13 * glowFactor * aodDim).toFixed(3)})`);
      nebulaB.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = nebulaB;
      ctx.fillRect(0, 0, width, height);
    };

    // In der normalen Oberfläche liegt der Inhalt über dem gesamten Himmel, eine Mondscheibe
    // würde dort Überschriften und Karten überdecken (und auf Home die Mondphasen-Karte doppeln).
    // Deshalb gibt es dort nur das Mondlicht aus der Ecke, die Scheibe selbst nur im AOD.
    const drawMoon = (t: number) => {
      if (!settings.showMoon || activeSky === 'day') return;
      const visibility = activeSky === 'night' ? 1 : 0.44;
      const showDisc = aodMode;
      const mx = showDisc ? width * 0.84 : width * 0.97;
      const my = showDisc ? height * (activeSky === 'night' ? 0.2 : 0.16) : height * 0.02;
      const r = Math.min(width, height) * 0.072;
      const pulse = 0.96 + 0.04 * Math.sin(t * 0.75);
      const illumScale = 0.4 + (moonInfo.illuminationPct / 100) * 0.6;

      ctx.save();
      ctx.globalAlpha = visibility * aodDim * (showDisc ? 1 : 0.8);

      const wideBloom = ctx.createRadialGradient(mx, my, r * 0.4, mx, my, r * 6.2 * pulse);
      wideBloom.addColorStop(0, `rgba(224, 242, 254, ${(0.38 * glowFactor * illumScale).toFixed(3)})`);
      wideBloom.addColorStop(0.24, `rgba(125, 211, 252, ${(0.18 * glowFactor * illumScale).toFixed(3)})`);
      wideBloom.addColorStop(0.58, `rgba(99, 102, 241, ${(0.07 * glowFactor * illumScale).toFixed(3)})`);
      wideBloom.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = wideBloom;
      ctx.beginPath();
      ctx.arc(mx, my, r * 6.2 * pulse, 0, Math.PI * 2);
      ctx.fill();

      if (showDisc) ctx.drawImage(moonCanvas, mx - r, my - r, r * 2, r * 2);
      ctx.restore();
    };

    const drawSun = (t: number) => {
      if (activeSky === 'night') return;
      // Wie beim Mond: Scheibe nur im AOD, in der Oberfläche nur das Licht aus der Ecke
      const showDisc = aodMode;
      const sx = showDisc
        ? activeSky === 'sunrise' ? width * 0.75 : activeSky === 'sunset' ? width * 0.25 : width * 0.78
        : activeSky === 'sunrise' ? width * 0.98 : activeSky === 'sunset' ? width * 0.02 : width * 0.97;
      const sy = showDisc
        ? activeSky === 'sunrise' ? height * 0.75 : activeSky === 'sunset' ? height * 0.77 : height * 0.21
        : activeSky === 'day' ? height * 0.02 : height * 0.98;
      const r = Math.min(width, height) * (activeSky === 'day' ? 0.058 : 0.074);
      const pulse = 0.95 + 0.05 * Math.sin(t * 1.0);

      ctx.save();
      ctx.globalAlpha = aodDim;

      const corona = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 7.2 * pulse);
      corona.addColorStop(0, `rgba(255, 251, 230, ${(0.92 * glowFactor).toFixed(3)})`);
      corona.addColorStop(0.22, `rgba(251, 191, 36, ${(0.48 * glowFactor).toFixed(3)})`);
      corona.addColorStop(0.54, `rgba(249, 115, 22, ${(0.20 * glowFactor).toFixed(3)})`);
      corona.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 7.2 * pulse, 0, Math.PI * 2);
      ctx.fill();

      if (!showDisc) {
        ctx.restore();
        return;
      }

      const disc = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      disc.addColorStop(0, '#ffffff');
      disc.addColorStop(0.58, '#fef08a');
      disc.addColorStop(1, '#fb923c');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const draw = (now: number) => {
      const t = now * 0.001;
      ctx.clearRect(0, 0, width, height);

      drawSky(t);

      if (settings.showStars && activeSky !== 'day') {
        const starVis = activeSky === 'night' ? 1 : 0.4;
        for (const s of stars) {
          s.x += (s.layer + 1) * 0.012;
          if (s.x > width + 4) s.x = -4;
          const twinkle = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
          ctx.globalAlpha = s.alpha * twinkle * starVis * aodDim;
          ctx.fillStyle = s.tint;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (activeSky === 'night' && !shooting && now - lastShooting > 11000) {
          lastShooting = now;
          shooting = {
            x: Math.random() * width * 0.6,
            y: Math.random() * height * 0.32,
            vx: 9 + Math.random() * 4,
            vy: 4 + Math.random() * 2,
            life: 0,
            maxLife: 34
          };
        }

        if (shooting) {
          shooting.x += shooting.vx;
          shooting.y += shooting.vy;
          shooting.life += 1;
          const prog = 1 - shooting.life / shooting.maxLife;
          ctx.globalAlpha = Math.max(0, prog * 0.85 * aodDim);
          const sg = ctx.createLinearGradient(
            shooting.x,
            shooting.y,
            shooting.x - shooting.vx * 10,
            shooting.y - shooting.vy * 10
          );
          sg.addColorStop(0, '#ffffff');
          sg.addColorStop(1, 'rgba(125,211,252,0)');
          ctx.strokeStyle = sg;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(shooting.x, shooting.y);
          ctx.lineTo(shooting.x - shooting.vx * 10, shooting.y - shooting.vy * 10);
          ctx.stroke();
          if (shooting.life >= shooting.maxLife) shooting = null;
        }
        ctx.globalAlpha = 1;
      }

      drawMoon(t);
      drawSun(t);

      if (settings.showClouds && (activeEffect === 'clouds' || activeEffect === 'rain' || activeEffect === 'snow' || activeEffect === 'storm')) {
        for (const c of clouds) {
          c.x += c.speed;
          if (c.x > width) c.x = -c.w - Math.random() * width * 0.3;
          ctx.globalAlpha = c.alpha * aodDim;
          ctx.drawImage(c.sprite, c.x, c.y, c.w, c.h);
        }
        ctx.globalAlpha = 1;
      }

      if (settings.showWeatherParticles) {
        if (activeEffect === 'snow') {
          for (const p of particles) {
            p.x += p.vx + Math.sin(t * 1.2 + p.phase) * 0.42;
            p.y += p.vy;
            if (p.y > height + 8) {
              p.y = -8;
              p.x = Math.random() * width;
            }
            if (p.x > width + 8) p.x = -8;
            if (p.x < -8) p.x = width + 8;
            ctx.globalAlpha = (p.depth === 2 ? p.alpha * 0.45 : p.alpha) * aodDim;
            ctx.fillStyle = p.depth === 2 ? '#e0f2fe' : '#ffffff';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else if (activeEffect === 'rain' || activeEffect === 'storm') {
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 1.25;
          for (const p of particles) {
            p.x += p.vx;
            p.y += p.vy;
            if (p.y > height + 16) {
              p.y = -16;
              p.x = Math.random() * (width + 120);
            }
            ctx.globalAlpha = p.alpha * 0.55 * aodDim;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - 3, p.y + 14);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;

          if (activeEffect === 'storm') {
            if (now > nextFlash) {
              flashAlpha = 0.26 * aodDim;
              nextFlash = now + 4500 + Math.random() * 5500;
            }
            if (flashAlpha > 0.01) {
              ctx.fillStyle = `rgba(224, 242, 254, ${flashAlpha.toFixed(3)})`;
              ctx.fillRect(0, 0, width, height);
              flashAlpha *= 0.86;
            }
          }
        } else if (activeSeason === 'summer' || activeSeason === 'spring') {
          for (const p of particles) {
            p.x += p.vx + Math.cos(t + p.phase) * 0.18;
            p.y += p.vy;
            if (p.y < -8) {
              p.y = height + 8;
              p.x = Math.random() * width;
            }
            ctx.globalAlpha = p.alpha * 0.42 * (0.5 + 0.5 * Math.sin(t * 2 + p.phase)) * aodDim;
            ctx.fillStyle = activeSeason === 'summer' ? '#fde68a' : '#a7f3d0';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      animId = requestAnimationFrame(draw);
    };

    const handleResize = () => {
      resize();
      seed();
    };

    window.addEventListener('resize', handleResize);
    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [
    aodMode,
    activeSky,
    activeSeason,
    activeEffect,
    settings.glowIntensity,
    settings.starfieldDensity,
    settings.darkTheme,
    settings.showMoon,
    settings.showStars,
    settings.showClouds,
    settings.showWeatherParticles,
    weather.cloudCover
  ]);

  return <canvas ref={canvasRef} className="fixed inset-0 z-0 pointer-events-none" />;
};
