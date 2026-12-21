import { t } from '@nido/ui/lang';
import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bluetooth,
  FlaskConical,
  LayoutDashboard,
  LightbulbOff,
  Maximize2,
  Mic,
  Minimize2,
  Moon,
  MonitorOff,
  Settings,
  Sun,
  SunDim,
  Wifi,
  WifiOff,
  Rows3
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { isDesktopApp, windowAction } from '../../services/nativeBridge';

const VerticalSlider: React.FC<{ value: number; onChange: (v: number) => void; icon: LucideIcon; label: string; color: string }> = ({
  value,
  onChange,
  icon: Icon,
  label,
  color
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? value;
  const fromY = (y: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.max(5, Math.min(100, Math.round((1 - (y - r.top) / r.height) * 100)));
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        ref={ref}
        className="relative w-[72px] h-[188px] rounded-[26px] overflow-hidden bg-white/[0.07] border border-white/10 cursor-ns-resize touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const v = fromY(e.clientY);
          setDrag(v);
          onChange(v);
        }}
        onPointerMove={(e) => {
          if (drag === null) return;
          const v = fromY(e.clientY);
          setDrag(v);
          onChange(v);
        }}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
        onLostPointerCapture={() => setDrag(null)}
        role="slider"
        aria-label={label}
        aria-valuenow={shown}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') onChange(Math.min(100, value + 5));
          if (e.key === 'ArrowDown') onChange(Math.max(5, value - 5));
        }}
      >
        <div
          className="absolute left-0 right-0 bottom-0"
          style={{
            height: `${shown}%`,
            background: `linear-gradient(180deg, #fff 0%, ${color} 100%)`,
            boxShadow: `0 0 30px ${color}88`,
            transition: drag === null ? 'height 0.25s cubic-bezier(.22,1,.36,1)' : undefined
          }}
        />
        <Icon className="absolute bottom-3 left-1/2 -translate-x-1/2 w-6 h-6" style={{ color: shown > 18 ? '#2a1406' : '#fff' }} />
      </div>
      <div className="text-[11px] text-white/60 tabular-nums">
        {label} · {shown} %
      </div>
    </div>
  );
};

const Tile: React.FC<{ icon: LucideIcon; label: string; sub?: string; active?: boolean; onClick: () => void; wide?: boolean; color?: string }> = ({
  icon: Icon,
  label,
  sub,
  active,
  onClick,
  wide,
  color = '#ffb367'
}) => (
  <button
    onClick={onClick}
    className={`rounded-[22px] p-3 flex items-center gap-2.5 text-left transition active:scale-[0.97] border ${wide ? 'col-span-2' : ''}`}
    style={{
      background: active ? `linear-gradient(160deg, ${color}f0, ${color}b0)` : 'color-mix(in srgb, var(--ink,#fff) 7%, transparent)',
      borderColor: active ? `${color}` : 'color-mix(in srgb, var(--ink,#fff) 10%, transparent)',
      boxShadow: active ? `inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 60%, transparent), 0 10px 28px -10px ${color}` : 'inset 0 1px 0 color-mix(in srgb, var(--ink,#fff) 10%, transparent)'
    }}
  >
    <span
      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
      style={{ background: active ? 'color-mix(in srgb, var(--ink,#fff) 45%, transparent)' : 'color-mix(in srgb, var(--ink,#fff) 10%, transparent)' }}
    >
      <Icon className="w-[18px] h-[18px]" style={{ color: active ? '#2a1406' : '#fff' }} />
    </span>
    <span className="min-w-0">
      <span className={`block text-[12.5px] font-semibold truncate ${active ? 'text-[#2a1406]' : 'text-white'}`}>{label}</span>
      {sub && <span className={`block text-[10.5px] truncate ${active ? 'text-[#2a1406]/70' : 'text-white/50'}`}>{sub}</span>}
    </span>
  </button>
);

/** `locked`: gesperrtes Wand-Tablet, dann ohne Wege in Einstellungen und Fenster */
export const ControlCenter: React.FC<{ locked?: boolean }> = ({ locked = false }) => {
  const {
    setControlCenterOpen,
    effectiveBrightness,
    setBrightness,
    isNightActive,
    settings,
    updateSettings,
    wifiStatus,
    bluetoothDevices,
    alexa,
    setAlexaEnabled,
    setAodActive,
    navigate,
    devices,
    toggleDevice,
    server
  } = useOSStore();
  const desktop = isDesktopApp() && !locked;
  const close = () => setControlCenterOpen(false);
  const lightsOn = devices.filter((d) => d.category === 'light' && d.isOn);
  const btCount = bluetoothDevices.filter((b) => b.connected).length;

  return (
    <motion.div className="nido-control-center fixed inset-0 z-[70] electron-no-drag" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[6px]" onClick={close} />
      <motion.div
        initial={{ opacity: 0, y: -24, scale: 0.92, filter: 'blur(8px)' }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, y: -18, scale: 0.94, filter: 'blur(6px)' }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        style={{ transformOrigin: 'top right' }}
        className="absolute top-16 right-3 sm:right-4 w-[min(470px,calc(100vw-24px))] liquid-glass-strong rounded-[34px] p-4"
      >
        <div className="flex gap-3">
          <VerticalSlider
            value={effectiveBrightness}
            onChange={setBrightness}
            icon={effectiveBrightness > 70 ? Sun : SunDim}
            label={t('Display')}
            color={isNightActive ? '#ffb367' : '#ffe6c4'}
          />
          <div className="flex-1 grid grid-cols-2 gap-2 content-start">
            {!locked && <Tile
              icon={wifiStatus.connected ? Wifi : WifiOff}
              label="WLAN"
              sub={wifiStatus.connected ? wifiStatus.ssid || t('Verbunden') : t('Getrennt')}
              active={wifiStatus.connected}
              onClick={() => {
                navigate('connectivity');
                close();
              }}
            />}
            {!locked && <Tile
              icon={Bluetooth}
              label={t('Bluetooth')}
              sub={btCount ? `${btCount} verbunden` : t('Geräte')}
              active={btCount > 0}
              color="#b9a4ff"
              onClick={() => {
                navigate('connectivity');
                close();
              }}
            />}
            <Tile
              icon={Moon}
              label={t('Nachtmodus')}
              sub={settings.nightModeManual === null ? 'automatisch' : 'manuell'}
              active={isNightActive}
              onClick={() =>
                updateSettings({ nightModeManual: settings.nightModeManual === null ? !isNightActive : null })
              }
            />
            <Tile
              icon={Mic}
              label={t('Alexa')}
              sub={!alexa.available ? t('nur Desktop-App') : alexa.running ? t('{0} Geräte', alexa.lights) : 'aus'}
              active={alexa.running}
              color="#6fe6cc"
              onClick={() => setAlexaEnabled(!settings.alexaBridgeEnabled)}
            />
            <Tile
              icon={LightbulbOff}
              label={t('Alle Lichter aus')}
              sub={lightsOn.length ? t('{0} sind an', lightsOn.length) : t('alles aus')}
              onClick={() => lightsOn.forEach((d) => toggleDevice(d.id))}
              wide
            />
          </div>
        </div>

        <div className="mt-3 rounded-[22px] bg-white/[0.06] border border-white/10 p-1 flex">
          {([
            { v: 'simple', label: t('Einfach'), icon: Rows3 },
            { v: 'advanced', label: t('Erweitert'), icon: LayoutDashboard }
          ] as const).map((o) => {
            const active = settings.viewMode === o.v;
            return (
              <button
                key={o.v}
                onClick={() => updateSettings({ viewMode: o.v })}
                className="relative flex-1 h-10 rounded-[18px] flex items-center justify-center gap-2 text-[12.5px] font-medium"
              >
                {active && (
                  <motion.span
                    layoutId="cc-view"
                    className="absolute inset-0 rounded-[18px] bg-white/[0.16] border border-white/25 shadow-[inset_0_1px_1px_color-mix(in_srgb,_var(--ink,#fff)_40%,_transparent)]"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <o.icon className="relative w-4 h-4" />
                <span className="relative">{o.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-2 grid grid-cols-4 gap-2">
          <button
            onClick={() => {
              close();
              setTimeout(() => setAodActive(true), 180);
            }}
            className="glass-btn col-span-2 flex-1 h-12 rounded-[18px] flex items-center justify-center gap-2 text-[12.5px]"
          >
            <MonitorOff className="w-4 h-4" />{' '}{t('Ruhebildschirm')}</button>
          {!server && <button
            onClick={() => updateSettings({ demoMode: !settings.demoMode })}
            className="glass-btn h-12 rounded-[18px] flex items-center justify-center"
            data-active={settings.demoMode}
            title="Demo-Modus"
            aria-label="Demo-Modus"
          >
            <FlaskConical className="w-4 h-4" />
          </button>}
          {!locked && <button
            onClick={() => {
              navigate('settings');
              close();
            }}
            className="glass-btn h-12 rounded-[18px] flex items-center justify-center"
            aria-label={t('Einstellungen')}
          >
            <Settings className="w-4 h-4" />
          </button>}
          {desktop && (
            <>
              <button onClick={() => windowAction('minimize')} className="glass-btn col-span-2 h-10 rounded-[16px] flex items-center justify-center gap-2 text-[12px] text-white/75">
                <Minimize2 className="w-3.5 h-3.5" />{' '}{t('Minimieren')}</button>
              <button onClick={() => windowAction('fullscreen')} className="glass-btn col-span-2 h-10 rounded-[16px] flex items-center justify-center gap-2 text-[12px] text-white/75">
                <Maximize2 className="w-3.5 h-3.5" />{' '}{t('Vollbild')}</button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
