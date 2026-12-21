import { t, locale } from '@nido/ui/lang';
import React from 'react';
import { motion } from 'framer-motion';
import { Gauge, Play, RotateCw } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { formatNumberDe } from '../../hooks/useEnergyLive';
import { AnimatedNumber } from './AnimatedNumber';

/** Tacho-Skala 0 … 1000 Mbit/s, logarithmisch */
const frac = (mbps: number) => Math.min(1, Math.log10(1 + Math.max(0, mbps)) / Math.log10(1001));
const fmt = (v: number) => formatNumberDe(v, v < 10 ? 1 : 0);

function ago(ts: number) {
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return t('gerade eben');
  if (min < 60) return t('vor {0} Min.', min);
  const h = Math.round(min / 60);
  if (h < 24) return t('vor {0} Std.', h);
  return new Date(ts).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
}

export const InternetCard: React.FC = () => {
  const { netStats, speedTest, runSpeedTest, settings } = useOSStore();
  const last = settings.lastSpeedTest;
  const running = speedTest.running;
  const shown = running ? speedTest.liveMbps : last?.down ?? 0;

  // Halbkreis-Tacho
  const R = 78;
  const C = Math.PI * R;
  const f = frac(shown);
  const hist = netStats.history.slice(-50);
  const hmax = Math.max(1, ...hist);
  const spark = hist.length > 1 ? hist.map((v, i) => `${(i / (hist.length - 1)) * 200},${40 - (v / hmax) * 36}`).join(' ') : '';

  const phaseText =
    speedTest.phase === 'ping'
      ? t('Antwortzeit wird gemessen …')
      : speedTest.phase === 'down'
        ? t('Download wird gemessen …')
        : speedTest.phase === 'up'
          ? t('Upload wird gemessen …')
          : speedTest.phase === 'error'
            ? speedTest.error || t('Test fehlgeschlagen')
            : last
              ? t('Zuletzt gemessen {0}', ago(last.at))
              : t('Noch nicht gemessen');

  return (
    <section className="nido-internet-card lg liquid-specular rounded-[30px] p-5">
      <span className="sheen" aria-hidden />
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ background: '#b9a4ff26', border: '1px solid #b9a4ff55' }}>
            <Gauge className="w-4.5 h-4.5 text-[#b9a4ff]" />
          </span>
          <div>
            <div className="font-semibold text-white">Internet-Leitung</div>
            <div className={`text-xs ${speedTest.phase === 'error' ? 'text-rose-300' : 'text-white/55'}`}>{phaseText}</div>
          </div>
        </div>
        <motion.button
          whileTap={{ scale: 0.94 }}
          disabled={running}
          onClick={() => runSpeedTest()}
          className="liquid-btn-primary rounded-full px-4 py-2 text-[13px] font-semibold flex items-center gap-1.5 disabled:opacity-60"
        >
          {running ? <RotateCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {running ? t('Misst …') : last ? t('Neu messen') : t('Jetzt messen')}
        </motion.button>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-5 items-center">
        <div className="relative w-[220px] h-[128px] mx-auto">
          <svg viewBox="0 0 200 116" className="absolute inset-0 w-full h-full">
            <defs>
              <linearGradient id="speedGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#8fd3ff" />
                <stop offset="55%" stopColor="#b9a4ff" />
                <stop offset="100%" stopColor="#ff8fc8" />
              </linearGradient>
            </defs>
            <path d="M22 100 A78 78 0 0 1 178 100" fill="none" stroke="color-mix(in srgb, var(--ink,#fff) 8%, transparent)" strokeWidth="12" strokeLinecap="round" />
            <motion.path
              d="M22 100 A78 78 0 0 1 178 100"
              fill="none"
              stroke="url(#speedGrad)"
              strokeWidth="12"
              strokeLinecap="round"
              initial={false}
              animate={{ strokeDasharray: `${Math.max(0.001, C * f)} ${C}` }}
              transition={{ type: 'spring', stiffness: running ? 140 : 50, damping: running ? 22 : 16 }}
              style={{ filter: 'drop-shadow(0 0 8px rgba(185,164,255,0.6))' }}
            />
            {[1, 10, 100, 1000].map((m) => {
              const a = Math.PI * (1 - frac(m));
              return (
                <text key={m} x={100 + Math.cos(a) * 60} y={100 - Math.sin(a) * 60 + 3} textAnchor="middle" fontSize="8" fill="color-mix(in srgb, var(--ink,#fff) 40%, transparent)">
                  {m}
                </text>
              );
            })}
          </svg>
          <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
            <div className="flex items-baseline gap-1 tabular-nums">
              <AnimatedNumber value={shown} duration={running ? 0.25 : 0.9} format={fmt} className="font-display text-[40px] leading-none text-white" />
              <span className="text-xs text-white/55">Mbit/s</span>
            </div>
            <div className="text-[10.5px] text-white/45">{running ? (speedTest.phase === 'up' ? t('Upload') : t('Download')) : t('Download')}</div>
          </div>
        </div>

        <div className="space-y-3 min-w-0">
          <div className="grid grid-cols-3 gap-2">
            {[
              { k: t('Download'), v: last ? `${fmt(last.down)}` : '—', u: 'Mbit/s' },
              { k: t('Upload'), v: last ? `${fmt(last.up)}` : '—', u: 'Mbit/s' },
              { k: t('Ping'), v: last ? `${last.ping}` : netStats.latencyMs !== null ? `${netStats.latencyMs}` : '—', u: 'ms' }
            ].map((x) => (
              <div key={x.k} className="rounded-2xl bg-white/[0.05] border border-white/10 px-3 py-2">
                <div className="label-caps !text-[9px]">{x.k}</div>
                <div className="tabular-nums text-white">
                  <span className="text-lg font-semibold">{x.v}</span> <span className="text-[10.5px] text-white/50">{x.u}</span>
                </div>
              </div>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-white/50">
              <span>{t('Gerade genutzt')}{netStats.source === 'estimate' ? t(' (Schätzung)') : ''}</span>
              <span className="tabular-nums">
                ↓ {fmt(netStats.downMbps)} · ↑ {fmt(netStats.upMbps)} Mbit/s
              </span>
            </div>
            <svg viewBox="0 0 200 42" preserveAspectRatio="none" className="w-full h-10 mt-1">
              {spark ? (
                <>
                  <polyline points={`0,42 ${spark} 200,42`} fill="rgba(185,164,255,0.14)" stroke="none" />
                  <polyline points={spark} fill="none" stroke="#b9a4ff" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </>
              ) : (
                <line x1="0" y1="40" x2="200" y2="40" stroke="color-mix(in srgb, var(--ink,#fff) 15%, transparent)" strokeDasharray="3 4" />
              )}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
};
