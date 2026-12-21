import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useOSStore } from '../../store/useOSStore';
import { getMoonIllumination, getMoonPosition, getSunPosition } from '../../services/astro';
import { getPlatform } from '../../services/nativeBridge';
import { AtmosphericBackground, resolveActiveSeason, resolveWeatherEffect } from './AtmosphericBackground';
import { CLOUD_FRAG, LUT_FRAG, MAIN_FRAG, VERT } from './skyShaders';
import type { HorizonStyle } from '../../types/os';
import { WeatherLayer } from './WeatherLayer';

const RAD = Math.PI / 180;

/** Uhrzeit für den Himmel. Zum Ausprobieren: ?skytime=2026-06-21T21:30 in der Adresse */
function skyClock(): Date {
  try {
    const q = new URLSearchParams(window.location.search).get('skytime');
    if (q) {
      const d = new Date(q);
      if (!Number.isNaN(d.getTime())) return d;
    }
  } catch {}
  return new Date();
}
/** Zum Ausprobieren: ?skycover=0.4 erzwingt die Wolkendecke */
const debugCover = (() => {
  try {
    const v = new URLSearchParams(window.location.search).get('skycover');
    return v === null ? null : Math.max(0, Math.min(1, Number(v)));
  } catch {
    return null;
  }
})();
const debugHorizon = (() => {
  try {
    return (new URLSearchParams(window.location.search).get('skyhorizon') as HorizonStyle | null) || null;
  } catch {
    return null;
  }
})();
const LUT_W = 192;
const LUT_H = 96;

/** Wie der Himmel auf den Bildschirm abgebildet wird (gleich wie im Shader) */
export interface SkyView {
  viewAz: number;
  fovX: number;
  horizon: number;
  elTop: number;
}

export function makeSkyView(width: number, height: number, lat: number): SkyView {
  const horizon = 0.17;
  const elTop = 52 * RAD;
  const perUv = elTop / (1 - horizon);
  const fovX = Math.min(170 * RAD, Math.max(60 * RAD, (width / Math.max(1, height)) * perUv));
  // Nordhalbkugel: Blick nach Süden (dort wandert die Sonne), Südhalbkugel nach Norden
  return { viewAz: lat >= 0 ? Math.PI : 0, fovX, horizon, elTop };
}

/** Position eines Himmelskörpers in Prozent vom Bildschirm (für Glanzlichter auf dem Glas) */
export function projectToScreen(view: SkyView, altitudeDeg: number, azimuthDeg: number) {
  let d = azimuthDeg * RAD - view.viewAz;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const x = 0.5 + d / view.fovX;
  const y = view.horizon + ((altitudeDeg * RAD) / view.elTop) * (1 - view.horizon);
  return { x, y: 1 - y };
}

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn('Himmel-Shader:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function program(gl: WebGLRenderingContext, frag: string): WebGLProgram | null {
  const v = compile(gl, gl.VERTEX_SHADER, VERT);
  const f = compile(gl, gl.FRAGMENT_SHADER, frag);
  if (!v || !f) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.warn('Himmel-Programm:', gl.getProgramInfoLog(p));
    return null;
  }
  return p;
}

function dirFromAltAz(altDeg: number, azDeg: number): [number, number, number] {
  const el = altDeg * RAD;
  const az = azDeg * RAD;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}

/** Farbe des direkten Sonnenlichts nach dem Weg durch die Luft (Kasten-Young-Luftmasse) */
function sunTransmittance(altDeg: number): [number, number, number] {
  const a = Math.max(altDeg, -2);
  const airmass = 1 / (Math.sin(Math.max(a, 0.1) * RAD) + 0.50572 * Math.pow(Math.max(a, 0) + 6.07995, -1.6364));
  const kR = [5.5e-6, 13.0e-6, 22.4e-6];
  const kM = 21e-6 * 1.1;
  const col = kR.map((k) => Math.exp(-(k * 8e3 + kM * 1.2e3) * airmass)) as [number, number, number];
  const fade = Math.max(0, Math.min(1, (altDeg + 2) / 3));
  return [col[0] * fade, col[1] * fade, col[2] * fade];
}

function localSiderealTime(date: Date, lonDeg: number): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545);
  return (((gmst + lonDeg) % 360) + 360) % 360 * RAD;
}

/** Dunkle Dämmerungs-Werte vor dem Speichern in die 8-Bit-Textur anheben (sonst gehen sie verloren) */
function lutScale(sunAltDeg: number): number {
  if (sunAltDeg > 6) return 1;
  const t = Math.max(0, Math.min(1, (6 - sunAltDeg) / 20));
  return Math.pow(10, t * 3);
}

/** Rauschtextur für das 3D-Rauschen: Grün = Rot an (x-37, y-17) */
function makeNoiseData(): Uint8Array {
  const n = 256;
  const r = new Uint8Array(n * n);
  let seed = 1337;
  for (let i = 0; i < r.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    r[i] = seed >>> 24;
  }
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      out[i] = r[y * n + x];
      out[i + 1] = r[((y - 17 + n) % n) * n + ((x - 37 + n) % n)];
      out[i + 2] = 0;
      out[i + 3] = 255;
    }
  }
  return out;
}

/** Welche Landschaft am Horizont: automatisch nach Ort (Berge ab 700 m Höhe, sonst Stadt) */
export function resolveHorizon(style: HorizonStyle, elevation?: number): number {
  const s = style === 'auto' ? ((elevation ?? 0) > 700 ? 'mountains' : 'city') : style;
  return { hills: 0, city: 1, mountains: 2, sea: 3 }[s];
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl'));
  } catch {
    return false;
  }
}

export const SkyScene: React.FC<{ aodMode?: boolean }> = ({ aodMode = false }) => {
  const { settings, weather } = useOSStore();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(() => !webglAvailable());

  const season = useMemo(() => resolveActiveSeason(settings.seasonMode), [settings.seasonMode]);
  const effect = useMemo(
    () => resolveWeatherEffect(settings.weatherEffectMode, weather.conditionCode, weather.snowfall, weather.cloudCover),
    [settings.weatherEffectMode, weather.conditionCode, weather.snowfall, weather.cloudCover]
  );

  // Alles, was der Zeichen-Loop braucht, ohne ihn neu zu starten
  const paramsRef = useRef({ settings, weather, effect, season, aodMode });
  paramsRef.current = { settings, weather, effect, season, aodMode };

  useEffect(() => {
    if (failed || !settings.realisticSky) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    if (!gl) {
      setFailed(true);
      return;
    }
    const lutProg = program(gl, LUT_FRAG);
    const mainProg = program(gl, MAIN_FRAG);
    const cloudProg = program(gl, CLOUD_FRAG);
    if (!lutProg || !mainProg || !cloudProg) {
      setFailed(true);
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const lutTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, lutTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LUT_W, LUT_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lutTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const noiseTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, noiseTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeNoiseData());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    // Wolken in halber Auflösung
    const cloudTex = gl.createTexture();
    const cloudFbo = gl.createFramebuffer();
    let cloudW = 2;
    let cloudH = 2;
    const sizeClouds = () => {
      gl.bindTexture(gl.TEXTURE_2D, cloudTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cloudW, cloudH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, cloudFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cloudTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    const U = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n);
    const android = getPlatform() === 'android';
    const seed = Math.random() * 100;

    let width = 0;
    let height = 0;
    let view = makeSkyView(window.innerWidth, window.innerHeight, paramsRef.current.settings.weatherLat);
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * (android ? 0.55 : paramsRef.current.aodMode ? 0.75 : 0.85);
      width = Math.max(2, Math.floor(window.innerWidth * scale));
      height = Math.max(2, Math.floor(window.innerHeight * scale));
      canvas.width = width;
      canvas.height = height;
      view = makeSkyView(window.innerWidth, window.innerHeight, paramsRef.current.settings.weatherLat);
      cloudW = Math.max(2, Math.floor(width * (android ? 0.5 : 0.55)));
      cloudH = Math.max(2, Math.floor(height * (android ? 0.5 : 0.55)));
      sizeClouds();
      lutDirty = true;
    };

    let astro = { sun: [0, 1, 0] as number[], moon: [0, 1, 0] as number[], sunAlt: 30, moonAlt: 0, sunColor: [1, 1, 1] as number[], lst: 0 };
    let lutDirty = true;
    let cloudsClear = false;
    let lastAstro = -Infinity;
    const updateAstro = () => {
      const { settings: s } = paramsRef.current;
      const now = skyClock();
      const lat = s.weatherLat;
      const lon = s.weatherLon;
      // Manuelle Himmels-Stimmung (Einstellungen/Moods) überschreibt die echte Uhrzeit
      let sunAlt: number;
      let sunAz: number;
      const real = getSunPosition(now, lat, lon);
      if (s.skyMode === 'auto') {
        sunAlt = real.altitude;
        sunAz = real.azimuth;
      } else {
        const preset = { night: [-22, 330], sunrise: [2, 115], day: [38, 170], sunset: [1.5, 245] }[s.skyMode];
        sunAlt = preset[0];
        sunAz = preset[1];
      }
      const moon = getMoonPosition(now, lat, lon);
      astro = {
        sun: dirFromAltAz(sunAlt, sunAz),
        moon: dirFromAltAz(moon.altitude, moon.azimuth),
        sunAlt,
        moonAlt: moon.altitude,
        sunColor: sunTransmittance(sunAlt),
        lst: localSiderealTime(now, lon)
      };
      // Glanzlicht der Glasflächen kommt aus Richtung Sonne (nachts: Mond)
      const light = sunAlt > -4 ? projectToScreen(view, sunAlt, sunAz) : projectToScreen(view, moon.altitude, moon.azimuth);
      const lx = Math.max(4, Math.min(96, light.x * 100));
      document.documentElement.style.setProperty('--light-x', `${lx.toFixed(1)}%`);
      document.documentElement.style.setProperty('--light-y', '0%');
      // Heller Himmel: abdunkeln, damit weiße Schrift lesbar bleibt
      document.documentElement.style.setProperty('--sky-scrim', String(0.42 * Math.max(0, Math.min(1, (sunAlt + 6) / 12))));
      lutDirty = true;
    };

    resize();
    updateAstro();
    window.addEventListener('resize', resize);

    let raf = 0;
    let lastFrame = 0;
    const start = performance.now();
    const frameMs = android ? 1000 / 24 : 1000 / 30;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      if (now - lastFrame < frameMs) return;
      lastFrame = now;
      if (now - lastAstro > 20000) {
        lastAstro = now;
        updateAstro();
      }
      const { settings: s, weather: w, effect: fx, season: se, aodMode: aod } = paramsRef.current;

      if (lutDirty) {
        lutDirty = false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.viewport(0, 0, LUT_W, LUT_H);
        gl.useProgram(lutProg);
        gl.uniform1f(U(lutProg, 'uViewAz'), view.viewAz);
        gl.uniform1f(U(lutProg, 'uFovX'), view.fovX);
        gl.uniform1f(U(lutProg, 'uHorizon'), view.horizon);
        gl.uniform1f(U(lutProg, 'uElTop'), view.elTop);
        gl.uniform3fv(U(lutProg, 'uSunDir'), astro.sun);
        gl.uniform1f(U(lutProg, 'uSunIntensity'), 22);
        gl.uniform1f(U(lutProg, 'uLutScale'), lutScale(astro.sunAlt));
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      const overcast = fx === 'rain' || fx === 'storm' ? 0.75 : fx === 'snow' ? 0.55 : Math.max(0, (w.cloudCover - 70) / 30) * 0.5;
      // Echte Wolkenschichten vom Wetterdienst (tief/mittel → Volumenwolken, hoch → Federwolken)
      const lowMid = w.cloudLow !== undefined || w.cloudMid !== undefined ? Math.max(w.cloudLow ?? 0, (w.cloudMid ?? 0) * 0.85) : w.cloudCover;
      let cover = Math.min(1, lowMid / 100);
      if (fx === 'rain' || fx === 'storm' || fx === 'snow') cover = Math.max(cover, 0.85);
      if (debugCover !== null) cover = debugCover;
      const cirrus = Math.min(1, (w.cloudHigh ?? (w.cloudCover > 30 ? w.cloudCover * 0.4 : 0)) / 100);
      // Wind: Richtung, aus der er weht → Wolken ziehen in Gegenrichtung; in Wolkenhöhe ~2,5× stärker
      const windFrom = ((w.windDir ?? 250) * Math.PI) / 180;
      const windKms = (Math.max(6, w.windSpeed || 10) * 2.5) / 3600;
      const wind: [number, number] = [-Math.sin(windFrom) * windKms * 1.6, -Math.cos(windFrom) * windKms * 1.6];
      const vis = w.visibility ?? 25000;
      const hazeAmt = Math.max(0, Math.min(1, (30000 - vis) / 26000));
      const moonUpAmt = s.showMoon ? Math.max(0, Math.min(1, (astro.moonAlt + 3) / 15)) : 0;
      const tSec = (now - start) / 1000;

      if (s.showClouds && cover > 0.015) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, cloudFbo);
        gl.viewport(0, 0, cloudW, cloudH);
        gl.useProgram(cloudProg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, lutTex);
        gl.uniform1i(U(cloudProg, 'uSkyLut'), 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, noiseTex);
        gl.uniform1i(U(cloudProg, 'uNoise'), 1);
        gl.uniform1f(U(cloudProg, 'uLutScale'), lutScale(astro.sunAlt));
        gl.uniform1f(U(cloudProg, 'uViewAz'), view.viewAz);
        gl.uniform1f(U(cloudProg, 'uFovX'), view.fovX);
        gl.uniform1f(U(cloudProg, 'uHorizon'), view.horizon);
        gl.uniform1f(U(cloudProg, 'uElTop'), view.elTop);
        gl.uniform3fv(U(cloudProg, 'uSunDir'), astro.sun);
        gl.uniform3fv(U(cloudProg, 'uMoonDir'), astro.moon);
        gl.uniform3fv(U(cloudProg, 'uSunColor'), astro.sunColor);
        gl.uniform1f(U(cloudProg, 'uTime'), tSec);
        gl.uniform2f(U(cloudProg, 'uWind'), wind[0], wind[1]);
        gl.uniform1f(U(cloudProg, 'uCover'), cover);
        gl.uniform1f(U(cloudProg, 'uOvercast'), overcast);
        gl.uniform1f(U(cloudProg, 'uHaze'), hazeAmt);
        gl.uniform1f(U(cloudProg, 'uMoonUp'), moonUpAmt);
        gl.uniform1f(U(cloudProg, 'uSteps'), android ? 16 : 32);
        gl.uniform1f(U(cloudProg, 'uOutScale'), Math.pow(lutScale(astro.sunAlt), 0.55));
        gl.uniform2f(U(cloudProg, 'uRes'), cloudW, cloudH);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        cloudsClear = false;
      } else if (!cloudsClear) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, cloudFbo);
        gl.viewport(0, 0, cloudW, cloudH);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        cloudsClear = true;
      }

      gl.viewport(0, 0, width, height);
      gl.useProgram(mainProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lutTex);
      gl.uniform1i(U(mainProg, 'uSkyLut'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, noiseTex);
      gl.uniform1i(U(mainProg, 'uNoise'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, cloudTex);
      gl.uniform1i(U(mainProg, 'uClouds'), 2);
      gl.uniform1f(U(mainProg, 'uCloudScale'), Math.pow(lutScale(astro.sunAlt), 0.55));
      gl.uniform1f(U(mainProg, 'uCirrus'), s.showClouds ? cirrus : 0);
      gl.uniform2f(U(mainProg, 'uWind'), wind[0], wind[1]);
      gl.uniform1f(U(mainProg, 'uHaze'), hazeAmt);
      gl.uniform1f(U(mainProg, 'uHorizonStyle'), resolveHorizon(debugHorizon ?? s.horizonStyle ?? 'auto', w.elevation));
      gl.uniform1f(U(mainProg, 'uLutScale'), lutScale(astro.sunAlt));
      gl.uniform1f(U(mainProg, 'uViewAz'), view.viewAz);
      gl.uniform1f(U(mainProg, 'uFovX'), view.fovX);
      gl.uniform1f(U(mainProg, 'uHorizon'), view.horizon);
      gl.uniform1f(U(mainProg, 'uElTop'), view.elTop);
      gl.uniform2f(U(mainProg, 'uRes'), width, height);
      gl.uniform1f(U(mainProg, 'uTime'), tSec);
      gl.uniform3fv(U(mainProg, 'uSunDir'), astro.sun);
      gl.uniform3fv(U(mainProg, 'uMoonDir'), astro.moon);
      gl.uniform3fv(U(mainProg, 'uSunColor'), astro.sunColor);
      gl.uniform1f(U(mainProg, 'uMoonR'), (aod ? 2.6 : 1.7) * RAD);
      gl.uniform1f(U(mainProg, 'uSunR'), (aod ? 1.2 : 0.9) * RAD);
      gl.uniform1f(U(mainProg, 'uOvercast'), overcast);
      // Das Auge passt sich an: in der Dämmerung heller belichten
      // Spitze in der blauen Stunde, in tiefer Nacht wieder dunkler (sonst wirkt die Nacht grau-blau)
      const tw = Math.max(0, Math.min(1, (4 - astro.sunAlt) / 12));
      const deep = Math.max(0, Math.min(1, (-8 - astro.sunAlt) / 10));
      const twilightBoost = 1 + 2.4 * tw - 1.9 * deep;
      gl.uniform1f(U(mainProg, 'uExposure'), (aod ? 1.15 : 1.0) * twilightBoost);
      gl.uniform1f(U(mainProg, 'uDim'), aod ? 0.62 : 0.94);
      gl.uniform1f(U(mainProg, 'uStars'), s.showStars ? 0.4 + (s.starfieldDensity / 100) * 0.9 : 0);
      gl.uniform1f(U(mainProg, 'uLat'), s.weatherLat * RAD);
      gl.uniform1f(U(mainProg, 'uLst'), astro.lst);
      gl.uniform1f(U(mainProg, 'uSnowGround'), se === 'winter' && (fx === 'snow' || w.snowfall > 0) ? 1 : 0);
      gl.uniform1f(U(mainProg, 'uShowMoon'), s.showMoon ? 1 : 0);
      gl.uniform1f(U(mainProg, 'uShowClouds'), s.showClouds ? 1 : 0);
      gl.uniform1f(U(mainProg, 'uSeed'), seed);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    raf = requestAnimationFrame(draw);

    // Ortswechsel oder Himmels-Stimmung: sofort neu rechnen
    const onSettings = () => {
      lastAstro = -Infinity;
    };
    window.addEventListener('nido:sky-refresh', onSettings);

    const lost = (e: Event) => {
      e.preventDefault();
      setFailed(true);
    };
    canvas.addEventListener('webglcontextlost', lost);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('nido:sky-refresh', onSettings);
      canvas.removeEventListener('webglcontextlost', lost);
      gl.deleteTexture(lutTex);
      gl.deleteTexture(noiseTex);
      gl.deleteTexture(cloudTex);
      gl.deleteFramebuffer(cloudFbo);
      gl.deleteProgram(cloudProg);
      gl.deleteFramebuffer(fbo);
      gl.deleteBuffer(buf);
      gl.deleteProgram(lutProg);
      gl.deleteProgram(mainProg);
    };
  }, [failed, settings.realisticSky, aodMode]);

  // Ort oder Stimmung geändert → Sonnenstand sofort neu
  useEffect(() => {
    window.dispatchEvent(new Event('nido:sky-refresh'));
  }, [settings.weatherLat, settings.weatherLon, settings.skyMode]);

  if (failed || !settings.realisticSky) return <AtmosphericBackground aodMode={aodMode} />;

  return (
    <>
      <canvas ref={canvasRef} className="nido-sky fixed inset-0 z-0 w-full h-full pointer-events-none" style={{ width: '100vw', height: '100vh' }} />
      {!aodMode && <div aria-hidden className="fixed inset-0 z-0 pointer-events-none bg-black" style={{ opacity: 'var(--sky-scrim, 0)' }} />}
      <WeatherLayer effect={effect} aodMode={aodMode} />
    </>
  );
};

/** Aktuelle Mondphase für Anzeigen (0 = Neumond, 0.5 = Vollmond) */
export function moonPhaseNow() {
  return getMoonIllumination(new Date());
}
