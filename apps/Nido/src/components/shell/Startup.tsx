import React, { useEffect, useRef, useState } from 'react';
import { Play, Sunrise } from 'lucide-react';
import { type Chime, readyChime } from '@nido/ui/chime';
import { Entrance } from '@nido/ui/entrance';
import { t } from '@nido/ui/lang';
import { useMode } from '../../server/mode';
import { useOSStore } from '../../store/useOSStore';
import { LiquidToggle } from '../ui/LiquidControls';

/** Wie dieses Gerät startet: mit Auftritt und Klang, nur mit Auftritt oder ohne beides */
type Style = 'sound' | 'silent' | 'off';
const KEY = 'nido.start', SEEN = 'nido.started';
const saved = (): Style => { try { const v = localStorage.getItem(KEY); return v === 'silent' || v === 'off' ? v : 'sound'; } catch { return 'sound'; } };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Nur beim echten Start, nicht bei jedem Neuladen */
const fresh = (() => { try { return !sessionStorage.getItem(SEEN); } catch { return false; } })();
const seen = () => { try { sessionStorage.setItem(SEEN, '1'); } catch {} };

let replay: (() => void) | undefined;

/** Auftritt des Logos über dem Dashboard, das darunter schon lädt. Antippen überspringt ihn. */
export const Startup: React.FC = () => {
  const mode = useMode(), { isNightActive } = useOSStore();
  const [run, setRun] = useState(() => (fresh && saved() !== 'off' && !calm() ? 1 : 0)), [stage, setStage] = useState<'wait' | 'play' | 'out'>('wait');
  const night = useRef(isNightActive), skip = useRef(() => {});
  night.current = isNightActive;

  useEffect(() => { replay = () => { setStage('wait'); setRun((n) => Math.max(n, 1) + 1); }; return () => { replay = undefined; }; }, []);

  const ready = mode !== 'checking';
  useEffect(() => {
    if (!run || !ready) return;
    let chime: Chime | null = null, gone = false; const timers: Array<ReturnType<typeof setTimeout>> = [];
    const leave = () => { setStage('out'); timers.push(setTimeout(() => setRun(0), 600)); };
    skip.current = () => { skip.current = () => {}; timers.forEach(clearTimeout); chime?.stop(); leave(); };
    void (async () => {
      // Nachts startet ein Tablet nach einem Stromausfall lautlos. Wer selbst auf „Abspielen“ tippt, will es hören.
      const c = run > 1 || (saved() === 'sound' && !night.current) ? await readyChime() : null;
      if (gone) return c?.stop();
      chime = c; seen(); setStage('play'); chime?.start();
      timers.push(setTimeout(() => { skip.current = () => {}; leave(); }, 3100));
    })();
    return () => { gone = true; timers.forEach(clearTimeout); };
  }, [run, ready]);

  if (!run) return null;
  return (
    <div className={`nido-startup${stage === 'out' ? ' out' : ''}`} aria-hidden="true" onPointerDown={() => skip.current()}>
      {stage !== 'wait' && <Entrance still={calm()} />}
    </div>
  );
};

/** Karte in den Einstellungen */
export const StartupPanel: React.FC = () => {
  const [style, setStyle] = useState(saved);
  const set = (s: Style) => { try { localStorage.setItem(KEY, s); } catch {} setStyle(s); };
  return (
    <div className="nido-startup-panel liquid-glass rounded-3xl p-5 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-semibold text-white flex items-center gap-2"><Sunrise className="w-4 h-4 text-amber-300" />{t('Beim Start')}</div>
        <button onClick={() => replay?.()} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-white"><Play className="w-3.5 h-3.5" />{t('Abspielen')}</button>
      </div>
      <LiquidToggle checked={style !== 'off'} onChange={(v) => set(v ? 'sound' : 'off')} label={t('Auftritt zeigen')} subtitle={t('Das Logo erscheint kurz, wenn Nido startet. Antippen überspringt es.')} />
      {style !== 'off' && <LiquidToggle checked={style === 'sound'} onChange={(v) => set(v ? 'sound' : 'silent')} label={t('Mit Klang')} subtitle={t('Im Nachtmodus bleibt es still. Manche Browser erlauben den Ton erst, wenn du die Seite angetippt hast.')} />}
    </div>
  );
};
