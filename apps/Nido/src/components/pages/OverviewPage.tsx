import { t, locale } from '@nido/ui/lang';
import { AskBar } from '../../server/AskBar';
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Lock, LockOpen, PiggyBank, Plus, Radar, Sparkles } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { useEnergyLive, formatNumberDe } from '../../hooks/useEnergyLive';
import { formatEuro } from '../../services/energyService';
import { EnergyCore } from '../ui/EnergyCore';
import { SunArcCard } from '../ui/SunArcCard';
import { DeviceTile } from '../ui/DeviceTile';
import { RoomSwitcher } from '../ui/RoomSwitcher';
import { RingPanel } from '../ui/RingPanel';
import { getMoodIconComponent, MoodsModal } from '../modals/MoodsModal';
import { RoomEditor } from '../modals/RoomEditor';
import { Portal } from '../ui/Portal';
import { ViewModeToggle } from '../ui/ViewModeToggle';

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return t('Gute Nacht');
  if (h < 11) return t('Guten Morgen');
  if (h < 17) return t('Hallo');
  if (h < 22) return t('Guten Abend');
  return t('Gute Nacht');
}

const stagger = {
  hidden: { opacity: 0, y: 14 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: 0.04 * i, type: 'spring' as const, stiffness: 260, damping: 26 } })
};

export const OverviewPage: React.FC = () => {
  const { settings, devices, doors, moods, activeMoodId, activateMood, selectedRoomId, rooms, navigate, setScannerOpen, canManage, server } = useOSStore();
  const live = useEnergyLive();
  const [now, setNow] = useState(() => new Date());
  const [moodOpen, setMoodOpen] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const lightsOn = devices.filter((d) => d.category === 'light' && d.isOn).length;
  const heating = devices.find((d) => d.category === 'heating' && d.measuredTemp !== undefined);
  const unlocked = doors.filter((d) => !d.locked).length;

  const visible = devices.filter((d) =>
    selectedRoomId === 'all' ? true : selectedRoomId === 'fav' ? d.favorite : d.roomId === selectedRoomId
  );

  const summary = [
    lightsOn ? (lightsOn === 1 ? t('1 Licht an') : t('{0} Lichter an', lightsOn)) : t('Alle Lichter aus'),
    heating ? t('{0}° innen', heating.measuredTemp!.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })) : null,
    doors.length ? (unlocked ? (unlocked === 1 ? t('1 Tür offen') : t('{0} Türen offen', unlocked)) : t('Alles verschlossen')) : null
  ].filter(Boolean);

  return (
    <div className="nido-overview-page pb-4 space-y-4">
      {/* Begrüßung + Szenen */}
      <motion.section custom={0} variants={stagger} initial="hidden" animate="show" className="nido-block-hero flex flex-wrap items-end justify-between gap-4 pt-1">
        <div className="min-w-0">
          <h1 className="font-display text-[44px] sm:text-[56px] leading-[0.95] text-white drop-shadow-[0_4px_30px_rgba(0,0,0,0.45)]">
            {greeting(now)}
            {settings.userName ? <span className="text-accent italic">, {settings.userName}</span> : null}
          </h1>
          <p className="mt-2 text-[13.5px] text-white/65">{summary.join('  ·  ')}</p>
          <ViewModeToggle className="mt-3 w-fit" />
          <AskBar />
        </div>
        <div className="nido-moods flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
          {moods.slice(0, 6).map((m) => {
            const Icon = getMoodIconComponent(m.icon);
            const active = activeMoodId === m.id;
            return (
              <button
                key={m.id}
                onClick={() => activateMood(m.id)}
                className="shrink-0 lg liquid-specular rounded-2xl pl-2 pr-3.5 py-2 flex items-center gap-2 text-[12.5px] font-medium transition active:scale-95"
                style={active ? { boxShadow: `inset 0 1px 0.5px color-mix(in srgb, var(--ink,#fff) 50%, transparent), 0 0 24px ${m.accent}66`, borderColor: m.accent } : undefined}
              >
                <span className="w-7 h-7 rounded-xl flex items-center justify-center" style={{ background: `${m.accent}${active ? 'ee' : '33'}` }}>
                  <Icon className="w-3.5 h-3.5" style={{ color: active ? '#1a0f06' : m.accent }} />
                </span>
                {m.name}
              </button>
            );
          })}
          {server?.me?.role !== 'wall' && server?.me?.role !== 'guest' && <button
            onClick={() => setMoodOpen(true)}
            className="shrink-0 rounded-2xl px-3.5 py-2.5 flex items-center gap-1.5 text-[12.5px] text-white/60 border border-dashed border-white/20 hover:text-white hover:border-white/40 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />{t('Szene')}</button>}
        </div>
      </motion.section>

      {/* Wetter + Energie-Zentrale */}
      <div className="nido-row nido-row-top grid grid-cols-1 lg:grid-cols-12 gap-4">
        <motion.div custom={1} variants={stagger} initial="hidden" animate="show" className="nido-block-weather lg:col-span-4">
          <SunArcCard className="h-full" />
        </motion.div>
        <motion.section custom={2} variants={stagger} initial="hidden" animate="show" className="nido-block-energy lg:col-span-8 lg liquid-specular rounded-[30px] p-5">
          <span className="sheen" aria-hidden style={{ ['--sheen-delay' as string]: '1.5s' }} />
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="label-caps">{t('Energie live')}</div>
              <div className="text-[12px] text-white/50 mt-0.5">{t('Strom · Solar · Wasser · Internet')}</div>
            </div>
            <button onClick={() => navigate('energy')} className="glass-btn rounded-full pl-3 pr-2 py-1.5 text-[11.5px] flex items-center gap-1">{t('Details')}{' '}<ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <EnergyCore />
        </motion.section>
      </div>

      {/* Räume & Geräte + Kosten/Sicherheit */}
      <div className="nido-row nido-row-bottom grid grid-cols-1 lg:grid-cols-12 gap-4">
        <motion.section custom={3} variants={stagger} initial="hidden" animate="show" className="nido-block-rooms lg:col-span-8 lg rounded-[30px] p-4 sm:p-5 min-w-0">
          <span className="sheen" aria-hidden style={{ ['--sheen-delay' as string]: '6s' }} />
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="label-caps">{t('Räume & Geräte')}</div>
            {canManage && <button onClick={() => setScannerOpen(true)} className="glass-btn rounded-full px-3 py-1.5 text-[11.5px] flex items-center gap-1.5">
              <Radar className="w-3.5 h-3.5" />{' '}{t('Geräte suchen')}</button>}
          </div>
          <RoomSwitcher layoutId="overview-room" />
          <div className="mt-3">
            {rooms.length === 0 && devices.length === 0 ? (
              <div className="rounded-[24px] border border-dashed border-white/18 p-6 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                <div className="flex-1">
                  <div className="font-display text-2xl text-white">{t('Dein Zuhause ist noch leer')}</div>
                  <div className="text-[12.5px] text-white/55 mt-1">{t('Lege zuerst deine Räume an und such dann nach Lampen, Steckdosen & Co. – per WLAN, Bluetooth oder Matter.')}</div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setRoomOpen(true)} className="glass-btn rounded-2xl px-4 py-2.5 text-[12.5px] flex items-center gap-1.5">
                    <Plus className="w-4 h-4" />{' '}{t('Raum')}</button>
                  <button onClick={() => setScannerOpen(true)} className="liquid-btn-primary rounded-2xl px-4 py-2.5 text-[12.5px] font-semibold flex items-center gap-1.5">
                    <Radar className="w-4 h-4" />{' '}{t('Geräte suchen')}</button>
                </div>
              </div>
            ) : visible.length === 0 ? (
              <div className="rounded-[24px] border border-dashed border-white/18 p-5 text-center text-[12.5px] text-white/55">
                {selectedRoomId === 'fav' ? t('Noch keine Favoriten – im Gerät auf ☆ tippen.') : t('In diesem Raum ist noch nichts.')}{' '}
                <button onClick={() => setScannerOpen(true)} className="text-accent hover:underline">{t('Gerät hinzufügen')}</button>
              </div>
            ) : (
              <motion.div layout className="nido-tiles grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                <AnimatePresence>
                  {visible.slice(0, 12).map((d) => (
                    <DeviceTile key={d.id} device={d} />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
            {visible.length > 12 && (
              <button onClick={() => navigate('devices')} className="mt-2.5 w-full text-[12px] text-white/55 hover:text-white">{t('Alle {0} Geräte zeigen →', visible.length)}</button>
            )}
          </div>
        </motion.section>

        <div className="nido-side lg:col-span-4 flex flex-col gap-4 min-w-0">
          <motion.section custom={4} variants={stagger} initial="hidden" animate="show" className="nido-block-costs lg liquid-specular rounded-[30px] p-5">
            <span className="sheen" aria-hidden style={{ ['--sheen-delay' as string]: '9.5s' }} />
            <div className="flex items-center justify-between">
              <div className="label-caps">{t('Kosten')}</div>
              <PiggyBank className="w-4 h-4 text-white/40" />
            </div>
            {live.costs.costDay !== null ? (
              <>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <span className="font-display text-[42px] leading-none tabular-nums">{formatEuro(live.costs.costDay)}</span>
                  <span className="text-[12px] text-white/50">heute</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
                  <div className="rounded-2xl bg-white/[0.05] border border-white/[0.07] px-3 py-2">
                    <div className="text-white/45">{t('Monat bisher')}</div>
                    <div className="tabular-nums text-white/90 text-[13px]">{formatEuro(live.costs.costMonth)}</div>
                  </div>
                  <div className="rounded-2xl bg-white/[0.05] border border-white/[0.07] px-3 py-2">
                    <div className="text-white/45">{t('Hochrechnung')}</div>
                    <div className="tabular-nums text-white/90 text-[13px]">{formatEuro(live.costs.forecastMonth)}</div>
                  </div>
                </div>
                <div className="mt-2 text-[11px] text-white/45">
                  {live.costs.importDay !== null && t('{0} kWh heute · ', formatNumberDe(live.costs.importDay, 2))}
                  {formatNumberDe(settings.energyPrice * 100, 1)} ct/kWh
                  {live.costs.estimated && t(' · geschätzt aus Geräten')}
                </div>
              </>
            ) : (
              <div className="mt-2">
                <div className="font-display text-[28px] text-white/60 leading-none">— €</div>
                <div className="text-[12px] text-white/50 mt-2">{t('Echte Kosten erscheinen, sobald ein Stromzähler (z. B. HomeWizard, Shelly) oder Steckdosen mit Strommessung verbunden sind.')}</div>
                <button onClick={() => navigate('energy')} className="mt-3 glass-btn rounded-full px-3 py-1.5 text-[11.5px]">{t('Zähler koppeln')}</button>
              </div>
            )}
          </motion.section>

          <motion.section custom={5} variants={stagger} initial="hidden" animate="show" className="nido-block-shortcuts flex flex-col gap-3">
            {doors.length > 0 && (
              <button onClick={() => navigate('doors')} className="lg liquid-specular rounded-[26px] p-4 flex items-center gap-3 text-left">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center"
                  style={{ background: unlocked ? 'rgba(255,127,92,0.22)' : 'rgba(111,230,204,0.18)' }}
                >
                  {unlocked ? <LockOpen className="w-5 h-5 text-ember" /> : <Lock className="w-5 h-5 text-mint" />}
                </div>
                <div className="min-w-0">
                  <div className="label-caps">{t('Türen')}</div>
                  <div className="text-sm font-medium text-white">{unlocked ? t('{0} offen', unlocked) : doors.length === 1 ? t('Verschlossen') : t('Alle {0} verschlossen', doors.length)}</div>
                </div>
              </button>
            )}
            <RingPanel compact />
          </motion.section>
        </div>
      </div>

      <AnimatePresence>
        {moodOpen && (
          <Portal>
            <MoodsModal onClose={() => setMoodOpen(false)} />
          </Portal>
        )}
        {roomOpen && <RoomEditor onClose={() => setRoomOpen(false)} />}
      </AnimatePresence>
    </div>
  );
};
