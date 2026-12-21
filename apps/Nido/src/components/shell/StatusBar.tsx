import { t, locale } from '@nido/ui/lang';
import React, { useEffect, useMemo, useState } from 'react';
import { Bluetooth, Maximize2, Minimize2, Monitor, Moon, Sun, Wifi, WifiOff } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { isDesktopApp, windowAction } from '../../services/nativeBridge';
import { getMoonInfo } from '../../services/moonService';
import { MoonPhaseDisc } from '../ui/MoonPhaseDisc';

export const StatusBar: React.FC = () => {
  const {
    wifiStatus,
    bluetoothDevices,
    isNightActive,
    powerSaveDimmed,
    settings,
    updateSettings,
    setAodActive,
    navigate
  } = useOSStore();
  const [now, setNow] = useState(() => new Date());
  const desktop = isDesktopApp();
  const moonInfo = useMemo(() => getMoonInfo(), []);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString(locale, { weekday: 'short', day: '2-digit', month: 'short' });
  const activeBt = bluetoothDevices.filter((b) => b.connected).length;

  const toggleNightManual = () => {
    if (settings.nightModeManual === null) {
      updateSettings({ nightModeManual: !isNightActive });
    } else {
      updateSettings({ nightModeManual: null });
    }
  };

  return (
    <header className="h-11 w-full liquid-glass-pill liquid-specular rounded-2xl px-4 flex items-center justify-between electron-drag">
      <div className="flex items-center gap-2.5 electron-no-drag">
        <span className="text-xs font-medium text-white/85 tracking-wide">{dateStr}</span>
        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/8 border border-white/12 text-[11px] text-sky-100/90">
          <MoonPhaseDisc phase={moonInfo.phase} size={14} />
          <span>{moonInfo.name}</span>
          <span className="text-white/50 tabular-nums">{moonInfo.illuminationPct}%</span>
        </div>
        {powerSaveDimmed && (
          <span className="hidden sm:inline px-2 py-0.5 rounded-full text-[10px] bg-amber-400/20 border border-amber-300/35 text-amber-100">{t('Stromspar')}</span>
        )}
        {settings.demoMode && (
          <button
            onClick={() => navigate('settings')}
            title={t('Demo-Modus aktiv: Befehle werden nur simuliert')}
            className="px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-amber-400/25 border border-amber-300/45 text-amber-100"
          >
            DEMO
          </button>
        )}
      </div>

      <div className="text-sm font-semibold tracking-widest text-white tabular-nums pointer-events-none">
        {timeStr}
      </div>

      <div className="flex items-center gap-1.5 electron-no-drag">
        <button
          onClick={() => navigate('connectivity')}
          className="px-2.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/16 border border-white/15 flex items-center gap-1.5 text-xs transition"
        >
          {wifiStatus.connected ? (
            <Wifi className="w-3.5 h-3.5 text-sky-300" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-rose-400" />
          )}
          <span className="hidden sm:inline max-w-[90px] truncate text-white/90">
            {wifiStatus.connected ? wifiStatus.ssid || 'WLAN' : t('Offline')}
          </span>
        </button>

        <button
          onClick={() => navigate('connectivity')}
          className="px-2 py-1.5 rounded-xl bg-white/8 hover:bg-white/16 border border-white/15 flex items-center gap-1 text-xs transition"
        >
          <Bluetooth className={`w-3.5 h-3.5 ${activeBt > 0 ? 'text-indigo-300' : 'text-white/65'}`} />
          {activeBt > 0 && <span className="text-[11px] text-indigo-200">{activeBt}</span>}
        </button>

        <button
          onClick={toggleNightManual}
          className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1 text-xs transition ${
            isNightActive
              ? 'bg-amber-500/25 border-amber-300/45 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.28)]'
              : 'bg-white/8 hover:bg-white/16 border-white/15 text-white/85'
          }`}
        >
          {isNightActive ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-200" />}
          <span className="hidden lg:inline">{isNightActive ? t('Nacht') : t('Tag')}</span>
        </button>

        <button
          onClick={() => setAodActive(true)}
          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-sky-400/28 to-indigo-400/28 hover:from-sky-400/40 hover:to-indigo-400/40 border border-sky-300/45 text-xs font-medium text-sky-50 transition flex items-center gap-1.5 shadow-[0_0_16px_rgba(56,189,248,0.28)]"
        >
          <Monitor className="w-3.5 h-3.5 text-cyan-200" />
          <span className="hidden sm:inline">AOD</span>
        </button>

        {desktop && (
          <div className="flex items-center gap-1 ml-0.5 pl-1.5 border-l border-white/15">
            <button
              onClick={() => windowAction('minimize')}
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-white/75 transition"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => windowAction('fullscreen')}
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-white/75 transition"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
