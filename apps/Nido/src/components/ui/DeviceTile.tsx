import { t } from '@nido/ui/lang';
import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Blinds,
  Camera,
  DoorClosed,
  Fan,
  Flower2,
  Gauge,
  HardDrive,
  Radio,
  Lightbulb,
  MoreHorizontal,
  Plug,
  Power,
  Thermometer,
  ToggleRight,
  Tv,
  WashingMachine,
  X
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DeviceCategory, SmartDevice } from '../../types/os';
import { useOSStore } from '../../store/useOSStore';
import { LiquidSlider } from './LiquidControls';
import { LightColorControl } from './LightColorControl';
import { Portal } from './Portal';

export const CATEGORY_ICON: Record<DeviceCategory, LucideIcon> = {
  light: Lightbulb,
  door: DoorClosed,
  camera: Camera,
  heating: Thermometer,
  switch: ToggleRight,
  plug: Plug,
  blinds: Blinds,
  tv: Tv,
  vacuum: Fan,
  appliance: WashingMachine,
  garden: Flower2,
  energy: Gauge,
  sensor: Radio,
  nas: HardDrive
};

const TOGGLEABLE: DeviceCategory[] = ['light', 'switch', 'plug', 'tv', 'appliance', 'garden', 'heating', 'vacuum'];

/** Lässt sich das Gerät schalten? Der Server weiß es genau, sonst entscheidet die Art des Geräts. */
export const canToggle = (d: SmartDevice) => d.canToggle ?? TOGGLEABLE.includes(d.category);

export function deviceStateText(d: SmartDevice): string {
  if (!d.online) return t('Offline');
  switch (d.category) {
    case 'light':
      return d.isOn ? `${d.brightness} %` : t('Aus');
    case 'heating':
      return `${d.measuredTemp !== undefined ? `${d.measuredTemp.toFixed(1)}° → ` : ''}${d.targetTemp.toFixed(1)}°`;
    case 'blinds':
      return t('{0} % offen', d.positionPct ?? 0);
    case 'plug':
    case 'switch':
      return d.isOn ? (d.powerWatts ? t('An · {0} W', Math.round(d.powerWatts)) : t('An')) : t('Aus');
    case 'sensor': {
      if (d.water) return t('Wasser!');
      const parts = [
        d.doorOpen !== undefined && (d.doorOpen ? t('Offen') : t('Geschlossen')),
        d.motionDetected !== undefined && (d.motionDetected ? t('Bewegung') : t('Ruhig')),
        d.measuredTemp !== undefined && `${d.measuredTemp.toFixed(1)}°`,
        d.humidityPct !== undefined && t('{0} % Feuchte', Math.round(d.humidityPct))
      ].filter(Boolean);
      return parts.join(' · ') || t('Bereit');
    }
    case 'nas':
      return d.storageUsedPct !== undefined ? t('{0} % belegt', d.storageUsedPct) : t('An');
    case 'energy':
      return d.powerWatts !== undefined ? `${Math.round(d.powerWatts)} W` : t('Bereit');
    case 'camera':
      return d.motionDetected ? t('Bewegung') : t('Bereit');
    default:
      return d.isOn ? t('An') : t('Aus');
  }
}

function glowColor(d: SmartDevice): string {
  if (d.category === 'light') {
    if (d.colorMode === 'temp') {
      const k = d.colorTemp || 3000;
      return k < 3200 ? '#ffc27a' : k < 4500 ? '#ffe2b8' : '#e8f1ff';
    }
    return d.color || '#ffc27a';
  }
  if (d.category === 'heating') return '#ff7f5c';
  return '#ffb367';
}

/** Kachel: Tippen schaltet, langes Drücken oder ⋯ öffnet alle Regler */
export const DeviceTile: React.FC<{ device: SmartDevice; size?: 'md' | 'lg' }> = ({ device, size = 'md' }) => {
  const { toggleDevice } = useOSStore();
  const [open, setOpen] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const Icon = CATEGORY_ICON[device.category] || Power;
  const on = device.isOn && device.online;
  const glow = glowColor(device);

  const startPress = () => {
    longPressed.current = false;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      setOpen(true);
    }, 480);
  };
  const endPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
  };
  const click = () => {
    if (longPressed.current) return;
    if (canToggle(device)) toggleDevice(device.id);
    else setOpen(true);
  };

  return (
    <>
      <motion.div
        layout
        whileTap={{ scale: 0.965 }}
        onPointerDown={startPress}
        onPointerUp={endPress}
        onPointerLeave={endPress}
        onPointerCancel={endPress}
        onClick={click}
        onContextMenu={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') click();
        }}
        className={`nido-device-tile relative lg liquid-specular rounded-[24px] cursor-pointer select-none overflow-hidden ${
          size === 'lg' ? 'p-4 min-h-[128px]' : 'p-3.5 min-h-[112px]'
        } flex flex-col justify-between`}
        style={
          on
            ? {
                background: `radial-gradient(120% 90% at 20% 0%, ${glow}38 0%, ${glow}12 45%, color-mix(in srgb, var(--surface,rgb(20 20 26)) 35%, transparent) 100%)`,
                boxShadow: `inset 0 1px 0.5px color-mix(in srgb, var(--ink,#fff) 50%, transparent), 0 18px 40px -20px ${glow}aa`
              }
            : undefined
        }
      >
        <div className="flex items-start justify-between">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center transition-colors"
            style={{
              background: on ? `${glow}` : 'color-mix(in srgb, var(--ink,#fff) 8%, transparent)',
              boxShadow: on ? `0 0 22px ${glow}99, inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 60%, transparent)` : 'inset 0 1px 0 color-mix(in srgb, var(--ink,#fff) 12%, transparent)'
            }}
          >
            <Icon className="w-5 h-5" style={{ color: on ? '#2a1406' : 'color-mix(in srgb, var(--ink,#fff) 70%, transparent)' }} />
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setOpen(true);
            }}
            className="w-7 h-7 -mr-1 -mt-1 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/10 transition"
            aria-label={t('Regler öffnen')}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
        <div className="min-w-0">
          <div className="text-[13.5px] font-semibold text-white truncate">{device.name}</div>
          <div className={`text-[11.5px] tabular-nums truncate ${on ? 'text-white/75' : 'text-white/45'}`}>{deviceStateText(device)}</div>
        </div>
        {device.category === 'light' && on && (
          <div className="absolute left-3.5 right-3.5 bottom-2 h-[3px] rounded-full bg-white/10 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${device.brightness}%`, background: glow, boxShadow: `0 0 8px ${glow}` }} />
          </div>
        )}
      </motion.div>
      <AnimatePresence>{open && <DeviceSheet device={device} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
};

/** Alle Regler eines Geräts als schwebendes Glas-Blatt */
export const DeviceSheet: React.FC<{ device: SmartDevice; onClose: () => void }> = ({ device: initial, onClose }) => {
  const { devices, rooms, toggleDevice, setDeviceBrightness, setDeviceColor, setDeviceColorTemp, setDeviceTemp, setDevicePosition, updateDevice } =
    useOSStore();
  const device = devices.find((d) => d.id === initial.id) || initial;
  const Icon = CATEGORY_ICON[device.category] || Power;
  const glow = glowColor(device);
  const on = device.isOn && device.online;

  return (
    <Portal>
    <motion.div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/35 backdrop-blur-[3px] electron-no-drag"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, scale: 0.94, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 30, scale: 0.96, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-strong rounded-[32px] w-full max-w-md p-6 max-h-[90vh] overflow-y-auto no-scrollbar"
      >
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{ background: on ? glow : 'color-mix(in srgb, var(--ink,#fff) 8%, transparent)', boxShadow: on ? `0 0 26px ${glow}` : undefined }}
          >
            <Icon className="w-6 h-6" style={{ color: on ? '#2a1406' : 'color-mix(in srgb, var(--ink,#fff) 75%, transparent)' }} />
          </div>
          <div className="min-w-0 flex-1">
            <input
              value={device.name}
              onChange={(e) => updateDevice(device.id, { name: e.target.value })}
              className="bg-transparent text-lg font-semibold text-white w-full outline-none focus:bg-white/5 rounded-lg px-1 -mx-1"
            />
            <div className="text-xs text-white/50">
              {device.brand} · {deviceStateText(device)}
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full glass-btn flex items-center justify-center" aria-label={t('Schließen')}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {device.lastError && (
          <div className="mt-3 text-xs rounded-xl px-3 py-2 bg-rose-500/15 border border-rose-300/25 text-rose-100">{device.lastError}</div>
        )}

        {device.canWake && !device.online && (
          <button onClick={() => toggleDevice(device.id)} className="mt-5 w-full h-14 rounded-2xl glass-btn flex items-center justify-center gap-2 text-sm font-semibold">
            <Power className="w-4 h-4" />{' '}{t('Aufwecken')}</button>
        )}

        {canToggle(device) && (
          <button
            onClick={() => toggleDevice(device.id)}
            className="mt-5 w-full h-14 rounded-2xl glass-btn flex items-center justify-center gap-2 text-sm font-semibold"
            data-active={on}
          >
            <Power className="w-4 h-4" />
            {on ? t('Ausschalten') : t('Einschalten')}
          </button>
        )}

        <div className="mt-5 space-y-5">
          {device.category === 'light' && (
            <>
              <LiquidSlider
                label={t('Helligkeit')}
                value={device.brightness}
                min={1}
                onChange={(v) => setDeviceBrightness(device.id, v)}
                accent={glow}
              />
              <LightColorControl
                device={device}
                onColor={(hex) => setDeviceColor(device.id, hex)}
                onColorTemp={(k) => setDeviceColorTemp(device.id, k)}
              />
            </>
          )}
          {device.category === 'heating' && (
            <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 p-3">
              <button className="w-12 h-12 rounded-2xl glass-btn text-xl" onClick={() => setDeviceTemp(device.id, device.targetTemp - 0.5)}>
                −
              </button>
              <div className="text-center">
                <div className="font-display text-5xl tabular-nums">{device.targetTemp.toFixed(1)}°</div>
                {device.measuredTemp !== undefined && <div className="text-xs text-white/50">{t('Raum {0}°', device.measuredTemp.toFixed(1))}</div>}
              </div>
              <button className="w-12 h-12 rounded-2xl glass-btn text-xl" onClick={() => setDeviceTemp(device.id, device.targetTemp + 0.5)}>
                +
              </button>
            </div>
          )}
          {device.category === 'blinds' && (
            <LiquidSlider label={t('Geöffnet')} value={device.positionPct ?? 0} onChange={(v) => setDevicePosition(device.id, v)} accent="#ffb367" />
          )}
          {(device.category === 'plug' || device.category === 'switch') && device.powerWatts !== undefined && (
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3 flex justify-between text-sm">
              <span className="text-white/60">{t('Leistung jetzt')}</span>
              <span className="tabular-nums font-semibold">{Math.round(device.powerWatts)} W</span>
            </div>
          )}

          <div>
            <div className="label-caps mb-2">{t('Raum')}</div>
            <div className="flex flex-wrap gap-1.5">
              <button className="glass-btn rounded-full px-3 py-1.5 text-xs" data-active={!device.roomId} onClick={() => updateDevice(device.id, { roomId: '' })}>{t('Ohne Raum')}</button>
              {rooms.map((r) => (
                <button
                  key={r.id}
                  className="glass-btn rounded-full px-3 py-1.5 text-xs"
                  data-active={device.roomId === r.id}
                  onClick={() => updateDevice(device.id, { roomId: r.id })}
                >
                  {r.name}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => updateDevice(device.id, { favorite: !device.favorite })}
            className="w-full rounded-2xl glass-btn py-2.5 text-xs"
            data-active={device.favorite}
          >
            {device.favorite ? t('★ Favorit') : t('☆ Als Favorit auf die Übersicht')}
          </button>
        </div>
      </motion.div>
    </motion.div>
    </Portal>
  );
};

