import { t, locale } from '@nido/ui/lang';
import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Droplets, Gauge, Lightbulb, Network, ShieldCheck, Sparkles, Thermometer, X, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { useEnergyLive } from '../../hooks/useEnergyLive';
import { formatWatts, formatEuro } from '../../services/energyService';
import { RoomSwitcher } from '../ui/RoomSwitcher';
import { RingDial } from '../ui/RingDial';
import { getMoodIconComponent } from '../modals/MoodsModal';
import { greeting } from './OverviewPage';
import { Portal } from '../ui/Portal';
import { ViewModeToggle } from '../ui/ViewModeToggle';

/** Leuchtende Haus-Silhouette (eigene Zeichnung) */
const NeonHouse: React.FC<{ glow: number; children?: React.ReactNode }> = ({ glow, children }) => (
  <div className="relative w-[min(36vw,360px,46vh)] aspect-[44/36] [container-type:inline-size]">
    <svg viewBox="0 0 440 360" className="absolute inset-0 w-full h-full overflow-visible anim-neon">
      <defs>
        <linearGradient id="neonA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe0b8" />
          <stop offset="50%" stopColor="#ffb367" />
          <stop offset="100%" stopColor="#ff7f5c" />
        </linearGradient>
        <radialGradient id="houseFloor" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={`rgba(255,170,100,${0.22 + glow * 0.3})`} />
          <stop offset="100%" stopColor="rgba(255,170,100,0)" />
        </radialGradient>
        <linearGradient id="houseFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={`rgba(255,190,130,${0.05 + glow * 0.12})`} />
          <stop offset="100%" stopColor="rgba(255,190,130,0.01)" />
        </linearGradient>
      </defs>
      <ellipse cx="220" cy="334" rx="210" ry="24" fill="url(#houseFloor)" className="anim-breathe" style={{ transformOrigin: '220px 334px' }} />
      {/* Haus: Dach + Körper + Schornstein */}
      <path
        d="M40 176 L220 34 L400 176 M72 152 L72 318 L368 318 L368 152 M300 82 L300 46 L332 46 L332 108"
        fill="none"
        stroke="url(#neonA)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="neon-stroke"
      />
      <path d="M72 152 L220 52 L368 152 L368 318 L72 318 Z" fill="color-mix(in srgb, var(--surface,rgb(12 14 22)) 42%, transparent)" />
      <path d="M72 152 L220 52 L368 152 L368 318 L72 318 Z" fill="url(#houseFill)" />
      {/* Tür */}
      <path d="M198 318 L198 268 Q220 250 242 268 L242 318" fill="none" stroke="url(#neonA)" strokeWidth="3" strokeLinecap="round" opacity="0.85" className="neon-stroke" />
      {/* Fenster mit Licht-Status */}
      {[
        [104, 254],
        [286, 254]
      ].map(([x, y], i) => (
        <g key={i}>
          <rect x={x} y={y} width="50" height="38" rx="7" fill={`rgba(255,200,140,${0.06 + glow * 0.5})`} stroke="url(#neonA)" strokeWidth="2.5" opacity="0.9" />
          <line x1={x + 25} y1={y} x2={x + 25} y2={y + 38} stroke="url(#neonA)" strokeWidth="1.5" opacity="0.6" />
        </g>
      ))}
    </svg>
    {/* Ab 41 % Höhe sind die Wände voll breit, darüber schneidet das Dach in die Werte */}
    <div className="absolute inset-x-[18%] top-[41%] flex flex-col items-center whitespace-nowrap">{children}</div>
  </div>
);

const Orbit: React.FC<{ icon: LucideIcon; label: string; value?: string; active?: boolean; color?: string; onClick: () => void }> = ({
  icon: Icon,
  label,
  value,
  active,
  color = '#ffb367',
  onClick
}) => (
  <motion.button
    whileTap={{ scale: 0.92 }}
    onClick={onClick}
    className="flex flex-col items-center gap-1.5 w-[92px]"
  >
    <span
      style={{ animationDelay: `${(label.length % 5) * -1.1}s` }}
      className="anim-float"
    >
    <span
      className="lg w-[60px] h-[60px] rounded-full flex items-center justify-center transition-shadow"
      style={
        active
          ? { boxShadow: `inset 0 1px 0.5px color-mix(in srgb, var(--ink,#fff) 60%, transparent), 0 0 0 1px ${color}aa, 0 0 34px ${color}77`, background: `radial-gradient(circle at 50% 30%, ${color}55, ${color}18)` }
          : undefined
      }
    >
      <Icon className="w-6 h-6" style={{ color: active ? '#fff' : 'color-mix(in srgb, var(--ink,#fff) 80%, transparent)', filter: active ? `drop-shadow(0 0 8px ${color})` : undefined }} />
    </span>
    </span>
    <span className="text-[12.5px] font-medium text-white/90 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]">{label}</span>
    {value && <span className="text-[11px] text-white/70 -mt-1 tabular-nums [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]">{value}</span>}
  </motion.button>
);

export const SimpleHome: React.FC = () => {
  const {
    settings,
    devices,
    doors,
    selectedRoomId,
    rooms,
    setDeviceBrightness,
    toggleDevice,
    setDeviceTemp,
    navigate,
    moods,
    activateMood,
    activeMoodId,
    ring,
    netStats,
    weather
  } = useOSStore();
  const live = useEnergyLive();
  const [scenes, setScenes] = useState(false);

  const inRoom = useMemo(
    () => devices.filter((d) => (selectedRoomId === 'all' ? true : selectedRoomId === 'fav' ? d.favorite : d.roomId === selectedRoomId)),
    [devices, selectedRoomId]
  );
  const lights = inRoom.filter((d) => d.category === 'light' && d.online);
  const lightsOn = lights.filter((d) => d.isOn);
  const avgBri = lightsOn.length ? Math.round(lightsOn.reduce((a, d) => a + d.brightness, 0) / lightsOn.length) : 0;
  const heater = inRoom.find((d) => d.category === 'heating') || devices.find((d) => d.category === 'heating');
  const tempSource = inRoom.find((d) => d.measuredTemp !== undefined) || devices.find((d) => d.measuredTemp !== undefined);
  const humSource = inRoom.find((d) => d.humidityPct !== undefined) || devices.find((d) => d.humidityPct !== undefined);
  const indoor = tempSource?.measuredTemp;
  const unlocked = doors.filter((d) => !d.locked).length;
  const roomName = selectedRoomId === 'all' ? t('Ganzes Haus') : selectedRoomId === 'fav' ? t('Favoriten') : rooms.find((r) => r.id === selectedRoomId)?.name || '';
  const house = formatWatts(live.houseW);

  const setAllLights = (v: number) => {
    lights.forEach((d) => {
      if (v <= 0) {
        if (d.isOn) toggleDevice(d.id);
      } else {
        if (!d.isOn) toggleDevice(d.id);
        setDeviceBrightness(d.id, v);
      }
    });
  };

  return (
    <div className="nido-simple-home relative h-full min-h-[560px] flex flex-col items-center pb-2">
      <ViewModeToggle className="absolute right-0 top-0 z-10" />
      <div className="text-center">
        <div className="font-display text-[34px] leading-none text-white drop-shadow-[0_4px_30px_rgba(0,0,0,0.5)]">
          {greeting()}
          {settings.userName ? `, ${settings.userName}` : ''}
        </div>
      </div>
      <div className="mt-2 max-w-full">
        <RoomSwitcher size="lg" layoutId="simple-room" />
      </div>

      <div className="flex-1 w-full grid grid-cols-[1fr_auto_1fr] items-center gap-2 lg:gap-4 mt-2">
        {/* links: Licht-Dial */}
        <div className="flex justify-end">
          <RingDial
            label={t('Licht')}
            value={avgBri}
            onChange={lights.length ? setAllLights : undefined}
            disabled={!lights.length}
            display={lights.length ? (lightsOn.length ? `${avgBri}%` : t('Aus')) : '—'}
            sub={lights.length ? t('{0}/{1} an · {2}', lightsOn.length, lights.length, roomName) : t('keine Lampen')}
            onCenterClick={lights.length ? () => setAllLights(lightsOn.length ? 0 : 80) : undefined}
            size={228}
          />
        </div>

        {/* Mitte: Haus mit Werten + Ring aus Knöpfen */}
        <div className="relative flex flex-col items-center">
          <div className="flex items-end gap-2 lg:gap-4 mb-1">
            <Orbit icon={Lightbulb} label={t('Licht')} value={t('{0} an', lightsOn.length)} active={lightsOn.length > 0} onClick={() => setAllLights(lightsOn.length ? 0 : 80)} />
            <div className="-mb-6">
              <Orbit icon={Sparkles} label={t('Szenen')} value={activeMoodId ? moods.find((m) => m.id === activeMoodId)?.name : undefined} active={!!activeMoodId} color="#b9a4ff" onClick={() => setScenes(true)} />
            </div>
            <Orbit
              icon={ShieldCheck}
              label={t('Sicherheit')}
              value={doors.length ? (unlocked ? t('{0} offen', unlocked) : t('zu')) : undefined}
              active={doors.length > 0 && unlocked === 0}
              color="#6fe6cc"
              onClick={() => navigate('doors')}
            />
          </div>
          <NeonHouse glow={lights.length ? lightsOn.length / lights.length : 0}>
            <div className="flex items-center gap-[5cqw] text-white text-[7cqw] leading-none font-semibold tabular-nums">
              <div className="flex items-center gap-[1.2cqw]">
                <Thermometer className="w-[5.4cqw] h-[5.4cqw] shrink-0 text-accent" />
                <span>{indoor !== undefined ? `${indoor.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°` : `${Math.round(weather.temp)}°`}</span>
              </div>
              <div className="flex items-center gap-[1.2cqw]">
                <Droplets className="w-[5.4cqw] h-[5.4cqw] shrink-0 text-water" />
                <span>{Math.round(humSource?.humidityPct ?? weather.humidity)}%</span>
              </div>
            </div>
            <div className="text-[max(10px,3.2cqw)] leading-none text-white/60 mt-[1.6cqw]">{indoor !== undefined ? t('innen') : t('draußen')}</div>
            <div className="mt-[2.2cqw] px-[3cqw] py-[1.1cqw] rounded-full bg-black/30 border border-white/10 text-[max(10px,3.3cqw)] leading-none tabular-nums text-white/85 flex items-center gap-[1cqw]">
              <Zap className="w-[3.6cqw] h-[3.6cqw] shrink-0 text-accent" />
              {live.grid.connected || live.houseW > 0 ? `${house.value} ${house.unit} · ${formatEuro(live.euroPerHour)}/h` : t('Kein Stromzähler')}
            </div>
          </NeonHouse>
          <div className="flex items-start gap-2 lg:gap-4 -mt-1">
            <Orbit icon={Camera} label={t('Kamera')} value={ring.connected ? t('Ring') : t('nicht verbunden')} active={ring.connected} color="#ff7f5c" onClick={() => navigate('doors')} />
            <div className="mt-4">
              <Orbit icon={Gauge} label={t('Energie')} value={live.costs.costDay !== null ? formatEuro(live.costs.costDay) : undefined} active={live.grid.connected} onClick={() => navigate('energy')} />
            </div>
            <Orbit
              icon={Network}
              label={t('Netzwerk')}
              value={netStats.online ? `${netStats.downMbps < 10 ? netStats.downMbps.toFixed(1) : Math.round(netStats.downMbps)} Mbit/s` : 'offline'}
              active={netStats.online}
              color="#b9a4ff"
              onClick={() => navigate('connectivity')}
            />
          </div>
        </div>

        {/* rechts: Klima-Dial */}
        <div className="flex justify-start">
          {heater ? (
            <RingDial
              label={t('Heizung')}
              value={heater.targetTemp}
              min={5}
              max={30}
              step={0.5}
              color="#ff9a6b"
              color2="#ff5f3e"
              onChange={(v) => setDeviceTemp(heater.id, v)}
              display={`${heater.targetTemp.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°`}
              sub={heater.measuredTemp !== undefined ? t('jetzt {0}°', heater.measuredTemp.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })) : heater.name}
              size={228}
            />
          ) : (
            <RingDial
              label={t('Strom jetzt')}
              value={Math.min(100, (live.houseW / 3000) * 100)}
              display={live.grid.connected || live.houseW > 0 ? house.value : '—'}
              sub={live.grid.connected || live.houseW > 0 ? house.unit : t('nicht verbunden')}
              color="#ffd25e"
              color2="#ffb367"
              onCenterClick={() => navigate('energy')}
              size={228}
            />
          )}
        </div>
      </div>

      <AnimatePresence>
        {scenes && (
          <Portal>
          <motion.div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-4 bg-black/35 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setScenes(false)}>
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-[32px] p-5 w-full max-w-xl"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="font-display text-3xl">{t('Szenen')}</div>
                <button onClick={() => setScenes(false)} className="glass-btn w-9 h-9 rounded-full flex items-center justify-center" aria-label={t('Schließen')}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              {moods.length === 0 ? (
                <div className="text-sm text-white/55">{t('Noch keine Szenen. In der erweiterten Ansicht unter „Szene“ anlegen.')}</div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {moods.map((m) => {
                    const Icon = getMoodIconComponent(m.icon);
                    const active = m.id === activeMoodId;
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          activateMood(m.id);
                          setScenes(false);
                        }}
                        className="lg rounded-[24px] p-4 flex flex-col items-center gap-2"
                        style={active ? { boxShadow: `0 0 30px ${m.accent}77, inset 0 1px 0.5px color-mix(in srgb, var(--ink,#fff) 50%, transparent)` } : undefined}
                      >
                        <span className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: `${m.accent}44` }}>
                          <Icon className="w-6 h-6" style={{ color: m.accent }} />
                        </span>
                        <span className="text-[13px] font-medium">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </motion.div>
          </Portal>
        )}
      </AnimatePresence>
    </div>
  );
};
