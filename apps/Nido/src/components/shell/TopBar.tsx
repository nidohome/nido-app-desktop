import { t, locale } from '@nido/ui/lang';
import React, { useEffect, useState } from 'react';
import { Bluetooth, Mic, Plus, SlidersHorizontal, Wifi, WifiOff } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { ServerButtons } from '../../server/ServerLayer';

/** Schmale Oberleiste: links Zeit/Datum, rechts eine einzige Status-Kapsel → Kontrollzentrum */
export const TopBar: React.FC = () => {
  const { wifiStatus, netStats, bluetoothDevices, alexa, settings, setControlCenterOpen, controlCenterOpen, setScannerOpen, ringEvent, server } =
    useOSStore();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const date = now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const online = wifiStatus.connected || netStats.online;
  const btOn = bluetoothDevices.some((b) => b.connected);

  return (
    <header className="nido-top-bar h-12 w-full flex items-center justify-between gap-3 electron-drag px-1">
      <div className="flex items-baseline gap-3 min-w-0">
        <span className="text-[22px] font-semibold tracking-tight tabular-nums text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">{time}</span>
        <span className="text-[13px] text-white/60 truncate hidden sm:inline">{date}</span>
        {settings.demoMode && (
          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold tracking-[0.14em] bg-amber-300/20 border border-amber-200/35 text-amber-100">
            DEMO
          </span>
        )}
        {ringEvent && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-ember/25 border border-ember/40 text-white anim-soft-pulse">
            {ringEvent.kind === 'ding' ? t('Es klingelt') : t('Bewegung')} · {ringEvent.cameraName}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 electron-no-drag">
        {server && <ServerButtons />}
        {server?.me?.role !== 'wall' && <button
          onClick={() => setScannerOpen(true)}
          className="lg w-10 h-10 rounded-full flex items-center justify-center transition active:scale-90"
          aria-label={t('Gerät hinzufügen')}
          title={t('Geräte suchen & koppeln')}
        >
          <Plus className="w-[18px] h-[18px] text-white/90" />
        </button>}
        <button
          onClick={() => setControlCenterOpen(!controlCenterOpen)}
          className="lg liquid-specular h-10 rounded-full pl-3.5 pr-3 flex items-center gap-2.5 transition active:scale-95"
          aria-label={t('Kontrollzentrum')}
        >
          {online ? <Wifi className="w-4 h-4 text-white/90" /> : <WifiOff className="w-4 h-4 text-ember" />}
          {netStats.source !== 'none' && online && (
            <span className="text-[11px] tabular-nums text-white/70 hidden md:inline">
              {netStats.downMbps < 1 ? `${Math.round(netStats.downMbps * 1000)} kbit/s` : `${(netStats.downMbps < 10 ? netStats.downMbps.toFixed(1) : String(Math.round(netStats.downMbps))).replace('.', ',')} Mbit/s`}
            </span>
          )}
          {btOn && <Bluetooth className="w-3.5 h-3.5 text-white/70" />}
          {alexa.running && <Mic className="w-3.5 h-3.5 text-mint" />}
          <span className="w-px h-4 bg-white/15" />
          <SlidersHorizontal className="w-4 h-4 text-white/85" />
        </button>
      </div>
    </header>
  );
};
