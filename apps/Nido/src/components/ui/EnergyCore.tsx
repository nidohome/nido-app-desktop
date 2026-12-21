import { t } from '@nido/ui/lang';
import React from 'react';
import { motion } from 'framer-motion';
import { Droplets, Globe, Sun, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { useEnergyLive, formatNumberDe } from '../../hooks/useEnergyLive';
import { formatEuro, formatWatts } from '../../services/energyService';
import { AnimatedNumber } from './AnimatedNumber';

/** Skala des Rings: 0 W … 6 kW, logarithmisch, damit auch 80 W sichtbar sind */
function ringFraction(w: number) {
  if (w <= 0) return 0;
  return Math.min(1, Math.log10(1 + w) / Math.log10(1 + 6000));
}

interface SatProps {
  icon: LucideIcon;
  label: string;
  color: string;
  connected: boolean;
  failing?: boolean;
  value?: React.ReactNode;
  unit?: string;
  flowing?: boolean;
  sub?: string;
  onClick: () => void;
  align: 'left' | 'right';
}

const Satellite: React.FC<SatProps> = ({ icon: Icon, label, color, connected, failing, value, unit, sub, onClick, align, flowing }) => (
  <div className="relative">
  {connected && flowing && (
    <svg
      className={`absolute top-1/2 -translate-y-1/2 w-4 h-2 pointer-events-none ${align === 'left' ? '-right-3.5' : '-left-3.5 rotate-180'}`}
      viewBox="0 0 16 8"
      aria-hidden
    >
      <line x1="0" y1="4" x2="16" y2="4" stroke={color} strokeWidth="2" strokeLinecap="round" strokeDasharray="2 4" className="anim-flow" style={{ filter: `drop-shadow(0 0 3px ${color})` }} />
    </svg>
  )}
  <button
    onClick={onClick}
    className={`group lg liquid-specular rounded-[22px] px-3.5 py-3 w-full text-left transition active:scale-[0.98] ${
      connected ? '' : 'opacity-80'
    }`}
    style={connected ? undefined : { background: 'color-mix(in srgb, var(--surface,rgb(10 11 15)) 28%, transparent)' }}
  >
    <div className={`flex items-center gap-2.5 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <div
        className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
        style={{
          background: connected ? `${color}26` : 'color-mix(in srgb, var(--ink,#fff) 5%, transparent)',
          boxShadow: connected ? `inset 0 1px 0 color-mix(in srgb, var(--ink,#fff) 25%, transparent), 0 0 18px ${color}40` : 'none',
          border: connected ? `1px solid ${color}55` : '1px dashed color-mix(in srgb, var(--ink,#fff) 22%, transparent)'
        }}
      >
        <Icon className="w-4.5 h-4.5" style={{ color: connected ? color : 'color-mix(in srgb, var(--ink,#fff) 40%, transparent)' }} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="label-caps !text-[9.5px]">{label}</div>
        {connected ? (
          <div className="flex items-baseline gap-1 tabular-nums leading-tight" style={{ justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
            <span className="text-[19px] font-semibold text-white">{value}</span>
            <span className="text-[11px] text-white/55">{unit}</span>
          </div>
        ) : (
          <div className="text-[12.5px] font-medium text-white/50 leading-tight mt-0.5">
            {failing ? t('Keine Antwort') : t('Nicht verbunden')}
          </div>
        )}
        <div className="text-[10.5px] text-white/40 truncate">{connected ? sub : t('Tippen zum Koppeln')}</div>
      </div>
    </div>
  </button>
  </div>
);

export const EnergyCore: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { navigate, netStats, powerHistory, settings, speedTest } = useOSStore();
  const line = settings.lastSpeedTest;
  const live = useEnergyLive();
  const house = formatWatts(live.houseW);
  const frac = ringFraction(live.houseW);
  const solarFrac = frac * live.solarShare;
  const R = 86;
  const C = 2 * Math.PI * R;
  const anyPower = live.grid.connected || live.houseW > 0;

  const gridVal = formatWatts(Math.abs(live.grid.value));
  const solarVal = formatWatts(live.solar.value);
  const netOk = netStats.source !== 'none' && netStats.online;
  const toEnergy = () => navigate('energy');

  const hist = powerHistory.slice(-40);
  const max = Math.max(50, ...hist);
  const spark = hist.length > 1 && hist.some((v) => v > 0)
    ? hist.map((v, i) => `${(i / (hist.length - 1)) * 120},${28 - (v / max) * 24}`).join(' ')
    : '';

  return (
    <div className={`nido-energy-core relative grid items-center gap-3 ${compact ? 'grid-cols-[1fr_auto_1fr]' : 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'}`}>
      {/* Linke Satelliten */}
      <div className="flex flex-col gap-3 min-w-0">
        <Satellite
          icon={Zap}
          label={live.exporting ? t('Einspeisung') : t('Netz')}
          color="#ffb367"
          connected={live.grid.connected}
          failing={live.grid.failing}
          value={<AnimatedNumber value={Math.abs(live.grid.value)} format={(v) => formatWatts(v).value} />}
          unit={gridVal.unit}
          flowing={Math.abs(live.grid.value) > 5}
          sub={live.exporting ? t('fließt ins Netz') : t('{0} pro Stunde', formatEuro(live.euroPerHour))}
          onClick={toEnergy}
          align="left"
        />
        <Satellite
          icon={Droplets}
          label={t('Wasser')}
          color="#6cc8ff"
          connected={live.water.connected}
          failing={live.water.failing}
          value={<AnimatedNumber value={live.water.value} format={(v) => formatNumberDe(v, 1)} />}
          flowing={live.water.value > 0.05}
          unit="l/min"
          sub={live.costs.waterDayM3 !== null ? t('heute {0} l', formatNumberDe(live.costs.waterDayM3 * 1000, 0)) : t('Durchfluss')}
          onClick={toEnergy}
          align="left"
        />
      </div>

      {/* Kern */}
      <div className="relative" style={{ width: compact ? 196 : 228, height: compact ? 196 : 228 }}>
        <svg viewBox="0 0 220 220" className="absolute inset-0 w-full h-full -rotate-90">
          <defs>
            <linearGradient id="coreGrid" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffd9a8" />
              <stop offset="55%" stopColor="#ffb367" />
              <stop offset="100%" stopColor="#ff7f5c" />
            </linearGradient>
            <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor="rgba(255,179,103,0)" />
              <stop offset="80%" stopColor="rgba(255,150,90,0.18)" />
              <stop offset="100%" stopColor="rgba(255,150,90,0)" />
            </radialGradient>
          </defs>
          <circle cx="110" cy="110" r="108" fill="url(#coreGlow)" className={anyPower ? 'anim-breathe' : ''} style={{ transformOrigin: '110px 110px' }} />
          {/* Skala, dreht sich ganz langsam */}
          <g style={{ transformOrigin: '110px 110px', animation: 'radarSweep 140s linear infinite' }}>
          {Array.from({ length: 60 }).map((_, i) => {
            const a = (i / 60) * Math.PI * 2;
            const r1 = 101;
            const r2 = i % 5 === 0 ? 95 : 98;
            return (
              <line
                key={i}
                x1={110 + Math.cos(a) * r1}
                y1={110 + Math.sin(a) * r1}
                x2={110 + Math.cos(a) * r2}
                y2={110 + Math.sin(a) * r2}
                stroke="color-mix(in srgb, var(--ink,#fff) 22%, transparent)"
                strokeWidth={i % 5 === 0 ? 1.2 : 0.6}
              />
            );
          })}
          </g>
          <circle cx="110" cy="110" r={R} fill="none" stroke="color-mix(in srgb, var(--ink,#fff) 7%, transparent)" strokeWidth="11" />
          {frac > 0.003 && (
          <motion.circle
            cx="110"
            cy="110"
            r={R}
            fill="none"
            stroke="url(#coreGrid)"
            strokeWidth="11"
            strokeLinecap="round"
            initial={false}
            animate={{ strokeDasharray: `${C * frac} ${C}` }}
            transition={{ type: 'spring', stiffness: 60, damping: 18 }}
            style={{ filter: 'drop-shadow(0 0 10px rgba(255,150,90,0.55))' }}
          />
          )}
          {solarFrac > 0.005 && (
            <motion.circle
              cx="110"
              cy="110"
              r={R}
              fill="none"
              stroke="#ffd25e"
              strokeWidth="11"
              strokeLinecap="round"
              initial={false}
              animate={{ strokeDasharray: `${C * solarFrac} ${C}` }}
              transition={{ type: 'spring', stiffness: 60, damping: 18 }}
              style={{ filter: 'drop-shadow(0 0 8px rgba(255,210,94,0.7))' }}
            />
          )}
        </svg>

        {/* Innere Glaslinse */}
        <div className="absolute inset-[26px] rounded-full lg flex flex-col items-center justify-center text-center">
          <div className="label-caps !text-[9px]">{t('Haus jetzt')}</div>
          {anyPower ? (
            <>
              <div className="flex items-baseline gap-1 tabular-nums mt-0.5">
                <AnimatedNumber value={live.houseW} format={(v) => formatWatts(v).value} className="font-display text-[46px] leading-none text-white" />
                <span className="text-sm text-white/60">{house.unit}</span>
              </div>
              <div className="text-[10.5px] text-white/45 mt-1">
                {live.houseFromDevices ? t('aus Geräte-Messung') : live.solarShare > 0.02 ? t('{0} % Solar', Math.round(live.solarShare * 100)) : t('vom Zähler')}
              </div>
            </>
          ) : (
            <>
              <div className="font-display text-[30px] leading-none text-white/70 mt-1">—</div>
              <button onClick={toEnergy} className="text-[10.5px] text-accent mt-1.5 hover:underline">{t('Stromzähler koppeln')}</button>
            </>
          )}
          {spark && (
            <svg viewBox="0 0 120 30" className="w-[70%] h-6 mt-1.5 opacity-80">
              <polyline points={spark} fill="none" stroke="rgba(255,190,130,0.85)" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
          )}
        </div>
      </div>

      {/* Rechte Satelliten */}
      <div className="flex flex-col gap-3 min-w-0">
        <Satellite
          icon={Sun}
          label={t('Solar')}
          color="#ffd25e"
          connected={live.solar.connected}
          failing={live.solar.failing}
          value={<AnimatedNumber value={live.solar.value} format={(v) => formatWatts(v).value} />}
          unit={solarVal.unit}
          flowing={live.solar.value > 5}
          sub={live.costs.solarDay !== null ? t('heute {0} kWh', formatNumberDe(live.costs.solarDay, 2)) : t('Erzeugung')}
          onClick={toEnergy}
          align="right"
        />
        <Satellite
          icon={Globe}
          label={t('Internet')}
          color="#b9a4ff"
          connected={netOk || Boolean(line)}
          value={
            speedTest.running && speedTest.phase !== 'ping' ? (
              <AnimatedNumber value={speedTest.liveMbps} duration={0.3} format={(v) => formatNumberDe(v, v < 10 ? 1 : 0)} />
            ) : line ? (
              <AnimatedNumber value={line.down} format={(v) => formatNumberDe(v, v < 10 ? 1 : 0)} />
            ) : (
              <AnimatedNumber value={netStats.downMbps} format={(v) => formatNumberDe(v, v < 10 ? 1 : 0)} />
            )
          }
          unit={speedTest.running ? (speedTest.phase === 'up' ? t('Mbit/s ↑') : t('Mbit/s ↓')) : 'Mbit/s'}
          sub={
            speedTest.running
              ? speedTest.phase === 'ping'
                ? t('Messe Antwortzeit …')
                : speedTest.phase === 'down'
                  ? t('Messe Download …')
                  : t('Messe Upload …')
              : t('jetzt ↓ {0} · ↑ {1}', formatNumberDe(netStats.downMbps, 1), formatNumberDe(netStats.upMbps, 1)) + (netStats.latencyMs !== null ? ` · ${netStats.latencyMs} ms` : '')
          }
          flowing={netStats.downMbps > 0.05 || speedTest.running}
          onClick={() => navigate('connectivity')}
          align="right"
        />
      </div>
    </div>
  );
};
