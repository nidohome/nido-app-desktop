import React, { useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Cpu,
  Droplets,
  Flame,
  Play,
  Plus,
  Radar,
  Star,
  Thermometer,
  Trash2,
  Tv,
  Volume2,
  Zap
} from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { CATEGORIES_META } from '../../data/brandCatalog';
import { AddDeviceModal } from '../modals/AddDeviceModal';
import { LiquidSelect, LiquidSlider, LiquidToggle } from '../ui/LiquidControls';
import { LightColorControl } from '../ui/LightColorControl';
import { SmoothEnergyChart } from '../ui/SmoothEnergyChart';
import { canToggle, deviceStateText } from '../ui/DeviceTile';
import type { DeviceCategory } from '../../types/os';


export const DevicesPage: React.FC = () => {
  const {
    rooms,
    devices,
    selectedRoomId,
    selectedCategory,
    setSelectedRoomId,
    setSelectedCategory,
    toggleDevice,
    setDeviceBrightness,
    setDeviceColor,
    setDeviceColorTemp,
    setDeviceTemp,
    setDevicePosition,
    updateDevice,
    deleteDevice,
    server,
    canManage,
    runLiveDiscovery,
    scanningHardware
  } = useOSStore();

  const [showAdd, setShowAdd] = useState(false);

  const visibleDevices = devices.filter((d) => {
    const roomOk = selectedRoomId === 'all' || d.roomId === selectedRoomId;
    const catOk = selectedCategory === 'all' || d.category === selectedCategory;
    return roomOk && catOk;
  });

  const roomOptions = [
    { value: 'all', label: `Alle Räume (${devices.length})` },
    ...rooms.map((r) => ({ value: r.id, label: r.name }))
  ];

  return (
    <div className="nido-devices-page space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[48px] leading-none">Geräte</h1>
          <p className="text-[13px] text-white/55 mt-1.5">{devices.length === 1 ? '1 Gerät' : `${devices.length} Geräte`}, {devices.filter((d) => d.isOn).length} davon an</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-44">
            <LiquidSelect value={selectedRoomId} options={roomOptions} onChange={setSelectedRoomId} />
          </div>
          {!server && <button
            onClick={() => runLiveDiscovery()}
            className="px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/18 text-xs font-medium flex items-center gap-1.5 transition"
          >
            <Radar className={`w-4 h-4 text-sky-200 ${scanningHardware ? 'animate-spin' : ''}`} />
            <span>Live Scan</span>
          </button>}
          {canManage && <button
            onClick={() => setShowAdd(true)}
            className="liquid-btn-primary px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 active:scale-95"
          >
            <Plus className="w-4 h-4" /> Gerät / Matter
          </button>}
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3.5 py-2 rounded-full text-xs font-medium border shrink-0 transition ${
            selectedCategory === 'all'
              ? 'bg-gradient-to-r from-sky-400/35 to-indigo-400/35 border-sky-200/55 text-white shadow-[0_0_16px_rgba(56,189,248,0.35)]'
              : 'bg-white/8 border-white/12 text-white/70 hover:bg-white/14'
          }`}
        >
          Alle ({devices.length})
        </button>
        {CATEGORIES_META.filter((c) => c.id !== 'door').map((cat) => {
          const count = devices.filter((d) => d.category === cat.id).length;
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id as DeviceCategory)}
              className={`px-3.5 py-2 rounded-full text-xs font-medium border shrink-0 transition ${
                active
                  ? 'bg-gradient-to-r from-sky-400/35 to-indigo-400/35 border-sky-200/55 text-white shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                  : 'bg-white/8 border-white/12 text-white/70 hover:bg-white/14'
              }`}
            >
              {cat.shortLabel} ({count})
            </button>
          );
        })}
      </div>

      {visibleDevices.length === 0 ? (
        <div className="liquid-glass liquid-specular rounded-3xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 mx-auto flex items-center justify-center">
            <Cpu className="w-6 h-6 text-sky-200" />
          </div>
          <div className="text-base font-semibold text-white">Noch keine Geräte hinzugefügt</div>
          <p className="text-xs text-white/60 max-w-md mx-auto">
            Verbinde deine Geräte über Matter-Code, lokalen Netzwerk-Scan oder gib einfach eine IP ein. Marke und Kategorie erkennt Nido selbst.
          </p>
          <button
            onClick={() => setShowAdd(true)}
            className="liquid-btn-primary px-5 py-2.5 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95"
          >
            <Plus className="w-4 h-4" /> Erstes Gerät verbinden
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleDevices.map((dev) => (
            <div
              key={dev.id}
              className="liquid-glass liquid-specular rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all"
              style={{
                borderColor: dev.isOn ? `${dev.color}55` : undefined
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/14 text-white/90">
                        {dev.brand}
                      </span>
                      {dev.matterSupported && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/12 text-sky-200 flex items-center gap-1">
                          <Cpu className="w-2.5 h-2.5" /> Matter
                        </span>
                      )}
                      {dev.online === false && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 border border-rose-400/40 text-rose-200">
                          Offline
                        </span>
                      )}
                      <span className="text-[11px] text-white/55 truncate">
                        {rooms.find((r) => r.id === dev.roomId)?.name}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-white mt-1.5 truncate">{dev.name}</h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => updateDevice(dev.id, { favorite: !dev.favorite })}
                      className="p-2 rounded-xl bg-white/8 hover:bg-white/16 transition"
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          dev.favorite ? 'text-amber-300 fill-amber-300' : 'text-white/45'
                        }`}
                      />
                    </button>
                    {!server && (
                      <button
                        onClick={() => deleteDevice(dev.id)}
                        className="p-2 rounded-xl bg-white/8 hover:bg-rose-500/30 transition text-white/50 hover:text-rose-200"
                        aria-label="Gerät entfernen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(!server || canToggle(dev)) && <LiquidToggle checked={dev.isOn} onChange={() => toggleDevice(dev.id)} />}
                  </div>
                </div>

                {dev.category === 'light' && (
                  <div className="mt-4 space-y-3">
                    <LiquidSlider
                      label="Helligkeit"
                      value={dev.brightness}
                      min={1}
                      max={100}
                      onChange={(v) => setDeviceBrightness(dev.id, v)}
                      accent={dev.color}
                    />
                    <LightColorControl
                      device={dev}
                      onColor={(c) => setDeviceColor(dev.id, c)}
                      onColorTemp={(k) => setDeviceColorTemp(dev.id, k)}
                    />
                  </div>
                )}

                {dev.category === 'heating' && (
                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center justify-between rounded-2xl bg-white/8 border border-white/12 px-4 py-3">
                      <div>
                        <div className="text-[11px] text-white/55">
                          Ist: {dev.measuredTemp?.toFixed(1) || '--'}°C
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 tabular-nums">
                          <Thermometer className="w-5 h-5 text-orange-300" />
                          <span className="text-xl font-semibold">{dev.targetTemp.toFixed(1)}°C</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setDeviceTemp(dev.id, dev.targetTemp - 0.5)}
                          className="w-9 h-9 rounded-xl bg-white/12 hover:bg-white/22 font-bold"
                        >
                          -
                        </button>
                        <button
                          onClick={() => setDeviceTemp(dev.id, dev.targetTemp + 0.5)}
                          className="w-9 h-9 rounded-xl bg-white/12 hover:bg-white/22 font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {dev.category === 'blinds' && (
                  <div className="mt-4 space-y-2.5">
                    <LiquidSlider
                      label="Position"
                      value={dev.positionPct ?? 50}
                      onChange={(v) => setDevicePosition(dev.id, v)}
                      accent={dev.color}
                    />
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      {[
                        { label: 'Zu', val: 0 },
                        { label: '50%', val: 50 },
                        { label: 'Offen', val: 100 }
                      ].map((p) => (
                        <button
                          key={p.label}
                          onClick={() => setDevicePosition(dev.id, p.val)}
                          className="py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {dev.category === 'tv' && !server && (
                  <div className="mt-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between bg-white/8 rounded-2xl px-3.5 py-2.5 border border-white/12">
                      <span className="flex items-center gap-2">
                        <Tv className="w-4 h-4 text-sky-200" /> {dev.tvApp || 'Home'}
                      </span>
                      <span className="flex items-center gap-1 tabular-nums text-white/75">
                        <Volume2 className="w-3.5 h-3.5" /> {dev.volume ?? 25}%
                      </span>
                    </div>
                    <LiquidSlider
                      label="Lautstärke"
                      value={dev.volume ?? 25}
                      onChange={(v) => updateDevice(dev.id, { volume: v })}
                      accent="#93c5fd"
                    />
                  </div>
                )}

                {dev.category === 'camera' && !server && (
                  <div className="mt-4 space-y-2 text-xs">
                    <div className="h-24 rounded-2xl bg-black/40 border border-white/15 p-3 flex flex-col justify-between relative overflow-hidden">
                      {dev.streamUrl && (
                        <img src={dev.streamUrl} alt={dev.name} className="absolute inset-0 w-full h-full object-cover" />
                      )}
                      <div className="relative z-10 flex justify-between text-[10px] text-white/75">
                        <span className="flex items-center gap-1">
                          <Camera className="w-3 h-3 text-sky-200" /> LIVE
                        </span>
                      </div>
                      <div className="relative z-10 flex justify-between items-center">
                        <span className="text-[11px] text-white/75">
                          {dev.spotlightOn ? 'Spot aktiv' : 'Bereit'}
                        </span>
                        <button
                          onClick={() => updateDevice(dev.id, { spotlightOn: !dev.spotlightOn })}
                          className="px-2.5 py-1 rounded-lg bg-white/15 text-[10px]"
                        >
                          Flutlicht
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {dev.category === 'vacuum' && !server && (
                  <div className="mt-4 space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() =>
                          updateDevice(dev.id, {
                            isOn: true,
                            vacuumState: dev.vacuumState === 'cleaning' ? 'paused' : 'cleaning'
                          })
                        }
                        className="py-2 rounded-xl bg-white/15 border border-white/25 font-medium flex items-center justify-center gap-1"
                      >
                        <Play className="w-3.5 h-3.5" /> {dev.vacuumState === 'cleaning' ? 'Pause' : 'Starten'}
                      </button>
                      <button
                        onClick={() => updateDevice(dev.id, { isOn: false, vacuumState: 'docked' })}
                        className="py-2 rounded-xl bg-white/8 border border-white/15 font-medium"
                      >
                        Zur Station
                      </button>
                    </div>
                  </div>
                )}

                {(dev.category === 'appliance' || dev.category === 'garden') && (
                  <div className="mt-4 text-xs">
                    <div className="flex items-center justify-between bg-white/8 rounded-2xl px-3.5 py-2.5 border border-white/12">
                      <span className="flex items-center gap-1.5">
                        {dev.category === 'garden' ? (
                          <Droplets className="w-4 h-4 text-emerald-300" />
                        ) : (
                          <Flame className="w-4 h-4 text-teal-300" />
                        )}
                        {dev.applianceProgram || 'Bereit'}
                      </span>
                    </div>
                  </div>
                )}

                {dev.category === 'energy' && (
                  <div className="mt-4 space-y-2 text-xs tabular-nums">
                    <SmoothEnergyChart
                      values={dev.powerHistory || [dev.powerWatts || 0, dev.powerWatts || 0]}
                      height={62}
                    />
                    <div className="flex items-center justify-between bg-white/8 rounded-2xl px-3.5 py-2 border border-white/12">
                      <span className="flex items-center gap-1.5 text-emerald-200">
                        <Zap className="w-4 h-4" /> {dev.powerWatts || 0} W
                      </span>
                      {dev.batteryPct !== undefined && (
                        <span className="flex items-center gap-1 text-sky-200">
                          <BatteryCharging className="w-3.5 h-3.5" /> {dev.batteryPct}%
                        </span>
                      )}
                      <span>{dev.energyKwh ?? 0} kWh</span>
                    </div>
                  </div>
                )}

                {(dev.category === 'sensor' || dev.category === 'nas') && (
                  <div className="mt-4 bg-white/8 rounded-2xl px-3.5 py-2.5 border border-white/12 text-xs tabular-nums">{deviceStateText(dev)}</div>
                )}

                {(dev.category === 'plug' || dev.category === 'switch') && (
                  <div className="mt-4 flex items-center justify-between bg-white/8 rounded-2xl px-3.5 py-2.5 border border-white/12 text-xs tabular-nums">
                    <span>{dev.isOn ? 'Eingeschaltet' : 'Ausgeschaltet'}</span>
                    {dev.powerWatts !== undefined && (
                      <span className="text-emerald-200">{dev.isOn ? `${dev.powerWatts} W` : '0 W'}</span>
                    )}
                  </div>
                )}
              </div>

              {dev.lastError && <div className="mt-3 text-[11px] text-rose-300 truncate">{dev.lastError}</div>}
            </div>
          ))}
        </div>
      )}

      {showAdd && <AddDeviceModal onClose={() => setShowAdd(false)} />}
    </div>
  );
};
