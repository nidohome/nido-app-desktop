import { t } from '@nido/ui/lang';
import { day, clockParts } from '@nido/ui/format';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { ChevronUp, Lightbulb, Lock, LockOpen, Zap } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { useEnergyLive } from '../../hooks/useEnergyLive';
import { formatWatts } from '../../services/energyService';
import { useSlideshow } from '../../server/wall';
import { AnimatedWeatherIcon } from '../ui/AnimatedWeatherIcon';

/**
 * Ruhebildschirm über dem (abgedunkelten) echten Himmel.
 * Entsperren wie am Tablet: nach oben wischen – der Bildschirm folgt dem Finger, federt zurück,
 * wenn's nicht reicht, und gleitet sonst nach oben weg, während die Startseite heranzoomt.
 * Am PC: Klick, Mausrad oder eine Taste.
 */
export const AlwaysOnDisplay: React.FC = () => {
  const { settings, setAodActive, weather, devices, doors, ringEvent, server, isNightActive } = useOSStore();
  // Nachts bleibt es dunkel, dann ohne Fotos
  const photo = useSlideshow(Boolean(server) && settings.aodPhotos !== false && !isNightActive);
  const live = useEnergyLive();
  const [now, setNow] = useState(() => new Date());
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const leavingRef = useRef(false);
  const y = useMotionValue(0);
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  const progress = useTransform(y, [0, -h * 0.45], [0, 1], { clamp: true });
  const contentOpacity = useTransform(progress, [0, 1], [1, 0]);
  const contentScale = useTransform(progress, [0, 1], [1, 0.9]);
  const contentBlur = useTransform(progress, (p) => `blur(${p * 10}px)`);
  const veil = useTransform(progress, [0, 1], [1, 0.2]);
  const hintOpacity = useTransform(progress, [0, 0.3], [1, 0]);
  const startY = useRef<number | null>(null);
  const startT = useRef(0);

  useEffect(() => {
    const it = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(it);
  }, []);

  useEffect(() => {
    if (!settings.aodPixelShift) return;
    const s = setInterval(() => {
      setShift({ x: Math.round((Math.random() - 0.5) * 26), y: Math.round((Math.random() - 0.5) * 18) });
    }, 60000);
    return () => clearInterval(s);
  }, [settings.aodPixelShift]);

  const unlock = useCallback(
    (velocity = -1600) => {
      if (leavingRef.current) return;
      leavingRef.current = true;
      animate(y, -h * 1.05, { type: 'spring', velocity, stiffness: 210, damping: 30, restDelta: 2 });
      // Startseite zoomt schon heran, während der Ruhebildschirm noch nach oben gleitet
      setTimeout(() => setAodActive(false), 240);
    },
    [h, setAodActive, y]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['Escape', ' ', 'Enter', 'ArrowUp'].includes(e.key)) unlock();
    };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > 8) unlock();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
  }, [unlock]);

  // Wischen: eigener Pointer-Ablauf, damit ein kurzer Klick (PC) ebenfalls entsperrt
  const onDown = (e: React.PointerEvent) => {
    if (leavingRef.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    startY.current = e.clientY;
    startT.current = performance.now();
  };
  const onMove = (e: React.PointerEvent) => {
    if (startY.current === null) return;
    const dy = e.clientY - startY.current;
    // nach oben 1:1, nach unten nur ein Gummiband
    y.set(dy < 0 ? dy : dy * 0.18);
  };
  const onUp = (e: React.PointerEvent) => {
    if (startY.current === null) return;
    const dy = e.clientY - startY.current;
    const dt = Math.max(1, performance.now() - startT.current);
    const v = (dy / dt) * 1000;
    startY.current = null;
    const tap = Math.abs(dy) < 6 && dt < 350;
    if (tap || dy < -h * 0.18 || v < -650) {
      unlock(tap ? -1400 : Math.min(-600, v));
    } else {
      animate(y, 0, { type: 'spring', stiffness: 420, damping: 30 });
    }
  };

  const { h: hh, m: mm, s: ss, half } = clockParts(now);
  const dateStr = day(now, 'long');
  const lightsOn = devices.filter((d) => d.isOn && d.category === 'light').length;
  const unlocked = doors.filter((d) => !d.locked).length;
  const power = formatWatts(live.houseW);
  const dim = Math.max(0.6, Math.min(1, settings.aodBrightness / 100));
  const stacked = settings.aodClockStyle === 'stacked';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35 } }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="nido-always-on-display fixed inset-0 z-[100] select-none overflow-hidden touch-none cursor-grab active:cursor-grabbing electron-no-drag"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <AnimatePresence>
        {photo && (
          <motion.img
            key={photo}
            src={photo}
            alt=""
            draggable={false}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ opacity: { duration: 1.8 }, scale: { duration: 20, ease: 'linear' } }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
      </AnimatePresence>

      {/* Schleier über dem echten Himmel */}
      <motion.div
        className="absolute inset-0"
        style={{
          opacity: veil,
          background: settings.aodShowLiveBackground || photo
            ? 'radial-gradient(120% 90% at 50% 42%, color-mix(in srgb, var(--surface,rgb(4 5 9)) 30%, transparent) 0%, color-mix(in srgb, var(--surface,rgb(4 5 9)) 68%, transparent) 60%, color-mix(in srgb, var(--surface,rgb(2 3 6)) 90%, transparent) 100%)'
            : '#020306'
        }}
      />

      <motion.div style={{ y }} className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.div className="flex flex-col items-center" style={{ opacity: contentOpacity, scale: contentScale, filter: contentBlur }}>
          <div className="flex flex-col items-center" style={{ transform: `translate(${shift.x}px, ${shift.y}px)`, transition: 'transform 1.5s ease' }}>
            <motion.div
              initial={{ y: 24, opacity: 0, filter: 'blur(10px)' }}
              animate={{ y: 0, opacity: dim, filter: 'blur(0px)' }}
              transition={{ delay: 0.15, duration: 1, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center"
            >
              <div className="font-display italic text-[22px] sm:text-[26px] text-white/75">{dateStr}</div>
              {stacked ? (
                <div className="font-extralight leading-[0.84] tracking-[-0.04em] text-white tabular-nums text-[min(29vh,236px)] text-center mt-2">
                  <div>{hh}</div>
                  <div style={{ color: '#ffc78f' }}>{mm}</div>
                  {half && <div className="text-[min(5vh,34px)] leading-normal tracking-normal font-light text-white/40">{half}</div>}
                </div>
              ) : (
                <div className="flex items-start leading-none mt-1">
                  <span
                    className="font-extralight tracking-[-0.05em] tabular-nums text-[min(34vh,232px)] text-white"
                    style={{ textShadow: '0 0 70px rgba(255,190,130,0.22)' }}
                  >
                    {hh}
                    <span className="text-white/40 relative -top-[0.06em]">:</span>
                    {mm}
                  </span>
                  {(settings.aodShowSeconds || half) && <span className="text-[min(5vh,34px)] font-light text-white/40 tabular-nums mt-[0.9em] ml-2">{[settings.aodShowSeconds && ss, half].filter(Boolean).join(' ')}</span>}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {settings.aodShowWeather && (
                  <span className="lg rounded-full pl-2 pr-3.5 py-1.5 flex items-center gap-2 text-[13px] text-white/85">
                    <AnimatedWeatherIcon code={weather.conditionCode} isDay={weather.isDay} className="w-6 h-6" />
                    <span className="tabular-nums">{Math.round(weather.temp)}°</span>
                    <span className="text-white/50">{weather.description}</span>
                  </span>
                )}
                {settings.aodShowEnergy && (live.grid.connected || live.houseW > 0) && (
                  <span className="lg rounded-full px-3.5 py-1.5 flex items-center gap-1.5 text-[13px] text-white/85 tabular-nums">
                    <Zap className="w-3.5 h-3.5 text-accent" /> {power.value} {power.unit}
                  </span>
                )}
                {settings.aodShowStatus && (
                  <>
                    <span className="lg rounded-full px-3.5 py-1.5 flex items-center gap-1.5 text-[13px] text-white/85">
                      <Lightbulb className="w-3.5 h-3.5 text-solar" /> {lightsOn ? t('{0} an', lightsOn) : t('Lichter aus')}
                    </span>
                    {doors.length > 0 && (
                      <span className="lg rounded-full px-3.5 py-1.5 flex items-center gap-1.5 text-[13px] text-white/85">
                        {unlocked ? <LockOpen className="w-3.5 h-3.5 text-ember" /> : <Lock className="w-3.5 h-3.5 text-mint" />}
                        {unlocked ? t('{0} offen', unlocked) : t('verschlossen')}
                      </span>
                    )}
                  </>
                )}
              </div>

              {ringEvent && (
                <div className="mt-5 lg rounded-2xl px-4 py-2.5 text-[13px] text-white anim-soft-pulse">
                  {ringEvent.kind === 'ding' ? t('Es klingelt') : t('Bewegung')} · {ringEvent.cameraName}
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>

        {/* Griff + Hinweis */}
        <motion.div style={{ opacity: hintOpacity }} className="absolute bottom-7 left-0 right-0 flex flex-col items-center gap-2 pointer-events-none">
          <ChevronUp className="w-5 h-5 text-white/60 anim-hint" />
          <span className="text-[12px] tracking-wide text-white/50">{t('Nach oben wischen zum Entsperren')}</span>
          <span className="mt-1 w-32 h-[5px] rounded-full bg-white/55 shadow-[0_0_12px_color-mix(in_srgb,_var(--ink,#fff)_35%,_transparent)]" />
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
