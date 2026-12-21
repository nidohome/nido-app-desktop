import React, { useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Cpu,
  KeyRound,
  Lightbulb,
  Lock,
  LockOpen,
  Palette,
  Pencil,
  Plus,
  Radar,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wand2,
  Zap
} from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { HoldDoorButton } from '../common/HoldDoorButton';
import { AddDeviceModal } from '../modals/AddDeviceModal';
import { getMoodIconComponent, MoodsModal } from '../modals/MoodsModal';
import { PinModal } from '../modals/PinModal';
import { LiquidSlider, LiquidToggle } from '../ui/LiquidControls';
import { SmoothEnergyChart } from '../ui/SmoothEnergyChart';
import { MoonPhaseDisc } from '../ui/MoonPhaseDisc';
import { LightColorControl } from '../ui/LightColorControl';
import { AnimatedWeatherIcon } from '../ui/AnimatedWeatherIcon';
import { resolveActiveSeason, resolveActiveSky } from '../background/AtmosphericBackground';
import { getMoonInfo } from '../../services/moonService';
import type { Mood } from '../../types/os';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Guten Tag';
  if (h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}

const SKY_BADGE: Record<string, string> = {
  night: 'Nacht',
  sunrise: 'Sonnenaufgang',
  day: 'Tageslicht',
  sunset: 'Abenddämmerung'
};

const SEASON_BADGE: Record<string, string> = {
  winter: 'Winter',
  spring: 'Frühling',
  summer: 'Sommer',
  autumn: 'Herbst'
};

export const HomePage: React.FC = () => {
  const {
    devices,
    rooms,
    addRoom,
    doors,
    moods,
    activeMoodId,
    activateMood,
    toggleDevice,
    setDeviceBrightness,
    setDeviceColor,
    setDeviceColorTemp,
    setDeviceTemp,
    setDevicePosition,
    triggerDoorAction,
    navigate,
    settings,
    weather,
    discoveredHardware,
    runLiveDiscovery,
    scanningHardware,
    updateDevice
  } = useOSStore();

  const [now, setNow] = useState(() => new Date());
  const [showAdd, setShowAdd] = useState(false);
  const [colorOpenId, setColorOpenId] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<'device' | 'door'>('device');
  const [addTab, setAddTab] = useState<'matter' | 'scan' | 'catalog'>('matter');
  const [showMoods, setShowMoods] = useState(false);
  const [editingMood, setEditingMood] = useState<Mood | null>(null);
  const [pinDoorId, setPinDoorId] = useState<string | null>(null);
  const [addingRoom, setAddingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');

  const moonInfo = useMemo(() => getMoonInfo(), []);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const activeCount = devices.filter((d) => d.isOn).length;
  const lockedCount = doors.filter((d) => d.locked).length;
  const favorites = devices.filter((d) => d.favorite);
  const mainDoor = doors[0];
  const energyDevice = devices.find((d) => d.category === 'energy');
  const camDevice = devices.find((d) => d.category === 'camera');

  const activeSky = resolveActiveSky(settings.skyMode, weather.sunrise, weather.sunset);
  const activeSeason = resolveActiveSeason(settings.seasonMode);

  const handleMainDoorOpen = () => {
    if (!mainDoor) return;
    if (settings.doorPinEnabled || mainDoor.requirePin) {
      setPinDoorId(mainDoor.id);
    } else {
      triggerDoorAction(mainDoor.id, 'latch');
    }
  };

  const openModal = (mode: 'device' | 'door', tab: 'matter' | 'scan' | 'catalog') => {
    setAddMode(mode);
    setAddTab(tab);
    setShowAdd(true);
  };

  const isEmpty = devices.length === 0 && doors.length === 0;

  return (
    <div className="nido-home-page space-y-4 pb-3">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 liquid-glass liquid-specular rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="uppercase tracking-[0.2em] text-sky-200/90 font-medium">
                  {now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-400/18 border border-sky-300/35 text-sky-100">
                  {SKY_BADGE[activeSky]} · {SEASON_BADGE[activeSeason]}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold mt-1.5 tracking-tight text-white">
                {getGreeting()}
              </h1>
            </div>

            <div className="text-right tabular-nums">
              <div className="text-4xl sm:text-5xl font-extralight tracking-tight bg-gradient-to-b from-white via-sky-50 to-sky-200/80 bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(56,189,248,0.3)]">
                {now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                <span className="text-xl sm:text-2xl text-sky-300/90 ml-1">
                  :{String(now.getSeconds()).padStart(2, '0')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-5">
            {devices.length > 0 && (
              <button
                onClick={() => navigate('devices')}
                className="px-3.5 py-2 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 flex items-center gap-2 text-xs font-medium text-amber-100 transition"
              >
                <Lightbulb className="w-4 h-4 text-amber-300" />
                <span>{activeCount} / {devices.length} Geräte aktiv</span>
              </button>
            )}
            {doors.length > 0 && (
              <button
                onClick={() => navigate('doors')}
                className="px-3.5 py-2 rounded-2xl bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-300/35 flex items-center gap-2 text-xs font-medium text-emerald-100 transition"
              >
                {lockedCount === doors.length ? (
                  <Lock className="w-4 h-4 text-emerald-300" />
                ) : (
                  <LockOpen className="w-4 h-4 text-amber-300" />
                )}
                <span>{lockedCount}/{doors.length} Schlösser sicher</span>
              </button>
            )}
            <button
              onClick={() => openModal('device', 'scan')}
              className="px-3.5 py-2 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/18 flex items-center gap-2 text-xs font-medium text-sky-100 transition"
            >
              <Radar className={`w-4 h-4 text-cyan-300 ${scanningHardware ? 'animate-spin' : ''}`} />
              <span>{discoveredHardware.length} im Netzwerk erkannt</span>
            </button>
            <button
              onClick={() => openModal('device', 'matter')}
              className="ml-auto liquid-btn-primary px-4 py-2 rounded-2xl flex items-center gap-1.5 text-xs font-semibold active:scale-95"
            >
              <Plus className="w-4 h-4" /> Gerät / Matter koppeln
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 liquid-glass liquid-specular rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <MoonPhaseDisc phase={moonInfo.phase} size={44} />
              <div>
                <div className="text-[11px] uppercase tracking-wider text-sky-200/80 font-medium">Mondphase Live</div>
                <div className="text-base font-semibold text-white">{moonInfo.name}</div>
                <div className="text-xs text-white/60 tabular-nums">
                  {moonInfo.illuminationPct}% beleuchtet · Tag {moonInfo.ageDays}
                </div>
              </div>
            </div>
            <AnimatedWeatherIcon code={weather.conditionCode} isDay={weather.isDay} className="w-10 h-10" />
          </div>

          <div className="mt-4 pt-3 border-t border-white/12 flex items-center justify-between text-xs text-white/75 tabular-nums">
            <span className="flex items-center gap-1.5">
              <Sunrise className="w-4 h-4 text-amber-300" /> {weather.sunrise}
            </span>
            <span className="text-sky-200 font-medium">{weather.temp}°C · {weather.city}</span>
            <span className="flex items-center gap-1.5">
              <Sunset className="w-4 h-4 text-orange-300" /> {weather.sunset}
            </span>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <span className="text-xs uppercase tracking-widest text-sky-200/75 font-semibold">Deine Moods</span>
          <button
            onClick={() => {
              setEditingMood(null);
              setShowMoods(true);
            }}
            className="text-xs text-sky-200 hover:text-white flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-400/15 border border-sky-300/35 transition"
          >
            <Palette className="w-3.5 h-3.5" /> + Mood erstellen
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {moods.map((mood) => {
            const active = activeMoodId === mood.id;
            const Icon = getMoodIconComponent(mood.icon);
            return (
              <div
                key={mood.id}
                className="liquid-glass liquid-specular rounded-2xl p-3 flex items-center justify-between gap-2 transition"
                style={{
                  boxShadow: active ? `0 12px 30px -8px ${mood.accent}88` : undefined
                }}
              >
                <button
                  onClick={() => activateMood(mood.id)}
                  className="flex items-center gap-2.5 text-left min-w-0 flex-1 active:scale-95 transition"
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/25 shrink-0"
                    style={{ backgroundColor: `${mood.accent}33` }}
                  >
                    <Icon className="w-4 h-4" style={{ color: mood.accent }} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{mood.name}</div>
                    <div className="text-[10px] text-white/55">{mood.actions.length} Geräte</div>
                  </div>
                </button>
                <button
                  onClick={() => {
                    setEditingMood(mood);
                    setShowMoods(true);
                  }}
                  className="p-1.5 rounded-xl hover:bg-white/15 text-white/55 hover:text-white transition shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          <button
            onClick={() => {
              setEditingMood(null);
              setShowMoods(true);
            }}
            className="liquid-glass rounded-2xl p-3 flex items-center gap-3 text-left hover:bg-white/12 transition active:scale-95 border border-dashed border-sky-300/35"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400/25 to-purple-500/25 border border-sky-300/40 flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4 text-sky-200" />
            </div>
            <div>
              <div className="text-xs font-semibold text-white">Eigenen Mood</div>
              <div className="text-[10px] text-sky-200/75">Szene erstellen</div>
            </div>
          </button>
        </div>
      </div>

      {isEmpty ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => openModal('device', 'catalog')}
            className="liquid-glass liquid-specular rounded-3xl p-5 text-left space-y-3 transition active:scale-[0.99] group"
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400/30 to-cyan-400/20 border border-sky-300/45 flex items-center justify-center shadow-[0_0_22px_rgba(56,189,248,0.35)]">
              <Wand2 className="w-5 h-5 text-sky-200" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white group-hover:text-sky-100">IP Auto-Erkennung & Marken</div>
              <p className="text-xs text-white/60 mt-1 leading-relaxed">
                Hue, Nanoleaf, Govee, WiZ, Shelly, EcoFlow, HomeWizard, tado°, SwitchBot, Samsung/LG TV & mehr automatisch erkennen.
              </p>
            </div>
            <div className="text-xs font-semibold text-sky-300">Gerät hinzufügen →</div>
          </button>

          <button
            onClick={() => openModal('device', 'matter')}
            className="liquid-glass liquid-specular rounded-3xl p-5 text-left space-y-3 transition active:scale-[0.99] group"
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-400/30 to-purple-500/25 border border-indigo-300/45 flex items-center justify-center shadow-[0_0_22px_rgba(129,140,248,0.35)]">
              <Cpu className="w-5 h-5 text-indigo-200" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white group-hover:text-indigo-100">Universal Matter Pairing</div>
              <p className="text-xs text-white/60 mt-1 leading-relaxed">
                Verbinde Matter-over-Thread & Matter-over-Wi-Fi Geräte direkt per 11/21-stelligem Code oder MT-QR-Code.
              </p>
            </div>
            <div className="text-xs font-semibold text-indigo-300">Matter Code eingeben →</div>
          </button>

          <div className="liquid-glass liquid-specular rounded-3xl p-5 flex flex-col justify-between space-y-3">
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400/30 to-teal-400/20 border border-emerald-300/45 flex items-center justify-center shadow-[0_0_22px_rgba(52,211,153,0.35)]">
                <KeyRound className="w-5 h-5 text-emerald-200" />
              </div>
              <button
                onClick={() => runLiveDiscovery()}
                className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] text-sky-200 flex items-center gap-1"
              >
                <Radar className={`w-3.5 h-3.5 ${scanningHardware ? 'animate-spin' : ''}`} /> Scan
              </button>
            </div>

            <div>
              <div className="text-sm font-semibold text-white">Türen & Live-Netzwerk</div>
              <p className="text-xs text-white/60 mt-1 leading-relaxed">
                {discoveredHardware.length > 0
                  ? `${discoveredHardware.length} Geräte im WLAN/Bluetooth gefunden und sofort koppelbar.`
                  : 'Nuki, tedee, Aqara & Yale Smart Locks oder gefundene LAN-Geräte direkt einbinden.'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => openModal('door', 'catalog')}
                className="flex-1 py-2 rounded-xl bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-300/40 text-xs font-semibold text-emerald-100 transition"
              >
                Schloss koppeln
              </button>
              {discoveredHardware.length > 0 && (
                <button
                  onClick={() => openModal('device', 'scan')}
                  className="py-2 px-3 rounded-xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-300/40 text-xs font-semibold text-sky-100 transition"
                >
                  Scan ({discoveredHardware.length})
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {(energyDevice || camDevice || mainDoor) && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {energyDevice && (
                <div className="liquid-glass liquid-specular rounded-3xl p-5 flex flex-col justify-between">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                        {energyDevice.brand} · Live Energie
                      </div>
                      <div className="text-2xl font-semibold text-white mt-1 tabular-nums">
                        {energyDevice.powerWatts || 0} W
                      </div>
                    </div>
                    {energyDevice.batteryPct !== undefined && (
                      <div className="px-2.5 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-xs text-emerald-100 flex items-center gap-1 tabular-nums">
                        <BatteryCharging className="w-3.5 h-3.5" /> {energyDevice.batteryPct}%
                      </div>
                    )}
                  </div>

                  <div className="my-2">
                    <SmoothEnergyChart
                      values={energyDevice.powerHistory || [energyDevice.powerWatts || 0, energyDevice.powerWatts || 0]}
                      solarValues={
                        energyDevice.solarWatts !== undefined
                          ? [
                              Math.max(0, energyDevice.solarWatts - 35),
                              Math.max(0, energyDevice.solarWatts - 10),
                              energyDevice.solarWatts
                            ]
                          : undefined
                      }
                      height={76}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-white/75 tabular-nums">
                    {energyDevice.solarWatts !== undefined ? (
                      <span className="flex items-center gap-1 text-amber-200">
                        <Sun className="w-3.5 h-3.5" /> Solar: {energyDevice.solarWatts} W
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-sky-300" /> {energyDevice.energyKwh ?? 0} kWh
                    </span>
                  </div>
                </div>
              )}

              {camDevice && (
                <div className="liquid-glass liquid-specular rounded-3xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-sky-300" />
                      <span className="text-xs font-semibold text-white">
                        {camDevice.brand} {camDevice.name}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/40 text-[10px] text-rose-100">
                      LIVE
                    </span>
                  </div>

                  <div className="relative h-28 rounded-2xl overflow-hidden border border-white/15 bg-gradient-to-br from-slate-900 via-sky-950/50 to-slate-950 flex flex-col justify-between p-3">
                    {camDevice.streamUrl && (
                      <img src={camDevice.streamUrl} alt={camDevice.name} className="absolute inset-0 w-full h-full object-cover" />
                    )}
                    <div className="relative z-10 flex items-center justify-between text-[10px] text-white/75 tabular-nums">
                      <span>{camDevice.name}</span>
                      <span>{now.toLocaleTimeString('de-DE')}</span>
                    </div>
                    <div className="relative z-10 flex items-center justify-between">
                      <span className="text-[11px] text-sky-200">
                        {camDevice.streamUrl ? 'Stream aktiv' : 'Bereit'}
                      </span>
                      <button
                        onClick={() => updateDevice(camDevice.id, { spotlightOn: !camDevice.spotlightOn })}
                        className="px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-[10px] font-medium"
                      >
                        Spot
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {mainDoor && (
                <div className="liquid-glass liquid-specular rounded-3xl p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-sky-200/80">
                        {mainDoor.brand} · {mainDoor.location}
                      </div>
                      <div className="text-lg font-semibold text-white">{mainDoor.name}</div>
                    </div>
                    <div
                      className={`px-3 py-1 rounded-full text-xs font-medium border ${
                        mainDoor.latchOpen
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100'
                          : mainDoor.locked
                            ? 'bg-white/10 border-white/20 text-white/90'
                            : 'bg-amber-500/25 border-amber-400/50 text-amber-100'
                      }`}
                    >
                      {mainDoor.latchOpen ? 'Offen' : mainDoor.locked ? 'Verriegelt' : 'Entriegelt'}
                    </div>
                  </div>

                  {mainDoor.lastError && (
                    <div className="mt-3 rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-1.5 text-[11px] text-rose-200 truncate">
                      Befehl fehlgeschlagen: {mainDoor.lastError}
                    </div>
                  )}

                  <div className="mt-4 space-y-2">
                    <HoldDoorButton label="Tür öffnen" active={mainDoor.latchOpen} onTrigger={handleMainDoorOpen} />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => triggerDoorAction(mainDoor.id, mainDoor.locked ? 'unlock' : 'lock')}
                        className="py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs text-white/85 transition"
                      >
                        {mainDoor.locked ? 'Entriegeln' : 'Verriegeln'}
                      </button>
                      <button
                        onClick={() => navigate('doors')}
                        className="py-2 rounded-xl bg-sky-400/15 hover:bg-sky-400/25 border border-sky-300/35 text-xs text-sky-100 transition"
                      >
                        Alle Türen →
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {favorites.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2.5 px-1">
                <span className="text-xs uppercase tracking-widest text-sky-200/75 font-semibold">Favoriten</span>
                <button onClick={() => navigate('devices')} className="text-xs text-sky-300 hover:text-white transition">
                  Alle {devices.length} Geräte →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {favorites.map((dev) => (
                  <div
                    key={dev.id}
                    className="liquid-glass liquid-specular rounded-3xl p-4 transition-all"
                    style={{
                      boxShadow: dev.isOn ? `0 16px 38px -14px ${dev.color}77` : undefined
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] uppercase tracking-wider text-sky-200/70">
                          {dev.brand} · {rooms.find((r) => r.id === dev.roomId)?.name || 'Raum'}
                        </div>
                        <div className="text-sm font-semibold text-white truncate mt-0.5">{dev.name}</div>
                      </div>
                      <div className="shrink-0">
                        <LiquidToggle checked={dev.isOn} onChange={() => toggleDevice(dev.id)} />
                      </div>
                    </div>

                    {dev.category === 'heating' ? (
                      <div className="mt-4 flex items-center justify-between bg-white/8 rounded-2xl px-3 py-2 border border-white/12">
                        <div className="flex items-center gap-1.5 text-sky-100 tabular-nums">
                          <Thermometer className="w-4 h-4 text-orange-300" />
                          <span className="text-base font-semibold">{dev.targetTemp.toFixed(1)}°C</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setDeviceTemp(dev.id, dev.targetTemp - 0.5)}
                            className="w-8 h-8 rounded-xl bg-white/12 hover:bg-white/22 text-sm font-bold"
                          >
                            -
                          </button>
                          <button
                            onClick={() => setDeviceTemp(dev.id, dev.targetTemp + 0.5)}
                            className="w-8 h-8 rounded-xl bg-white/12 hover:bg-white/22 text-sm font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ) : dev.category === 'blinds' ? (
                      <div className="mt-3">
                        <LiquidSlider
                          label="Öffnung"
                          value={dev.positionPct ?? 50}
                          onChange={(v) => setDevicePosition(dev.id, v)}
                          accent={dev.color}
                        />
                      </div>
                    ) : dev.category === 'light' ? (
                      <div className="mt-3 space-y-3">
                        <div className="flex items-end gap-2">
                          <div className="flex-1 min-w-0">
                            <LiquidSlider
                              label="Helligkeit"
                              value={dev.brightness}
                              min={1}
                              max={100}
                              onChange={(v) => setDeviceBrightness(dev.id, v)}
                              accent={dev.color}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setColorOpenId((cur) => (cur === dev.id ? null : dev.id))}
                            aria-expanded={colorOpenId === dev.id}
                            className={`h-7 shrink-0 flex items-center gap-1.5 pl-1 pr-2.5 rounded-full border text-[11px] transition ${
                              colorOpenId === dev.id ? 'bg-white/18 border-white/40' : 'bg-white/8 border-white/16 hover:bg-white/14'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full border border-white/50" style={{ background: dev.color }} />
                            Farbe
                          </button>
                        </div>
                        {colorOpenId === dev.id && (
                          <LightColorControl
                            device={dev}
                            onColor={(c) => setDeviceColor(dev.id, c)}
                            onColorTemp={(k) => setDeviceColorTemp(dev.id, k)}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 text-xs text-white/70 tabular-nums flex items-center justify-between">
                        <span>{dev.isOn ? 'Aktiv' : 'Standby'}</span>
                        {dev.powerWatts !== undefined && <span>{dev.isOn ? `${dev.powerWatts} W` : '0 W'}</span>}
                      </div>
                    )}
                    {dev.lastError && (
                      <div className="mt-2 text-[11px] text-rose-300 line-clamp-2">Befehl fehlgeschlagen: {dev.lastError}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <span className="text-xs uppercase tracking-widest text-sky-200/75 font-semibold">Räume</span>
          <button
            onClick={() => setAddingRoom((v) => !v)}
            className="text-xs text-sky-200 hover:text-white flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Raum
          </button>
        </div>

        {addingRoom && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newRoomName.trim()) {
                addRoom(newRoomName.trim());
                setNewRoomName('');
                setAddingRoom(false);
              }
            }}
            className="mb-3 flex gap-2 max-w-sm"
          >
            <input
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="Neuer Raumname..."
              className="flex-1 rounded-2xl bg-black/35 border border-white/20 px-3.5 py-2 text-xs text-white outline-none focus:border-sky-300/60"
            />
            <button type="submit" className="liquid-btn-primary px-4 py-2 rounded-2xl text-xs font-semibold">
              Anlegen
            </button>
          </form>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {rooms.map((room) => {
            const roomDevices = devices.filter((d) => d.roomId === room.id);
            const onCount = roomDevices.filter((d) => d.isOn).length;
            return (
              <button
                key={room.id}
                onClick={() => navigate('devices', room.id)}
                className="liquid-glass liquid-specular rounded-2xl p-4 text-left transition active:scale-95 hover:bg-white/10"
              >
                <div className="text-sm font-semibold text-white truncate">{room.name}</div>
                <div className="text-xs text-sky-200/70 mt-1 tabular-nums">
                  {roomDevices.length === 0 ? 'Bereit' : `${onCount} / ${roomDevices.length} aktiv`}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {showAdd && <AddDeviceModal initialMode={addMode} initialTab={addTab} onClose={() => setShowAdd(false)} />}
      {showMoods && (
        <MoodsModal
          editMood={editingMood}
          onClose={() => {
            setShowMoods(false);
            setEditingMood(null);
          }}
        />
      )}
      {pinDoorId && (
        <PinModal
          expectedPin={settings.doorPin}
          title="Haustür PIN"
          onSuccess={() => {
            triggerDoorAction(pinDoorId, 'latch');
            setPinDoorId(null);
          }}
          onClose={() => setPinDoorId(null)}
        />
      )}
    </div>
  );
};
