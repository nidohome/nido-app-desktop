import { t } from '@nido/ui/lang';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bluetooth, Lock, Plus, RefreshCw, Settings, Signal, Wifi, WifiOff, X } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import * as bridge from '../../services/nativeBridge';
import { AddDeviceModal } from '../modals/AddDeviceModal';
import { InternetCard } from '../ui/InternetCard';
import type { BluetoothDeviceInfo } from '../../types/os';

export const ConnectivityPage: React.FC = () => {
  const {
    wifiStatus,
    wifiNetworks,
    refreshWifi,
    bluetoothDevices,
    refreshBluetooth,
    addDiscoveredBleDevice
  } = useOSStore();

  const [scanningWifi, setScanningWifi] = useState(false);
  const [scanningBt, setScanningBt] = useState(false);
  const [connectTarget, setConnectTarget] = useState<string | null>(null);
  const [wifiPass, setWifiPass] = useState('');
  const [wifiMessage, setWifiMessage] = useState('');
  const [btPrefill, setBtPrefill] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    handleWifiScan();
    handleBtScan();
  }, []);

  const handleWifiScan = async () => {
    setScanningWifi(true);
    await refreshWifi();
    setScanningWifi(false);
  };

  const handleBtScan = async () => {
    setScanningBt(true);
    await refreshBluetooth();
    setScanningBt(false);
  };

  const handleBlePair = async () => {
    const dev = await bridge.scanBleWeb();
    if (dev) {
      addDiscoveredBleDevice(dev);
    }
  };

  const handleConnectWifi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectTarget) return;
    setWifiMessage('Verbinde...');
    const res = await bridge.connectWifi(connectTarget, wifiPass);
    setWifiMessage(res.message);
    if (res.ok) {
      setConnectTarget(null);
      setWifiPass('');
      await refreshWifi();
    }
  };

  return (
    <div className="nido-connectivity-page space-y-5 pb-6">
      <div>
        <h1 className="font-display text-[40px] leading-none text-white">{t('Netzwerk')}</h1>
        <p className="text-xs text-white/55 mt-1">{t('Internet, WLAN und Bluetooth')}</p>
      </div>

      <InternetCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="liquid-glass liquid-specular rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {wifiStatus.connected ? (
                <Wifi className="w-5 h-5 text-sky-300" />
              ) : (
                <WifiOff className="w-5 h-5 text-rose-400" />
              )}
              <div>
                <h2 className="text-base font-semibold text-white">WLAN</h2>
                <div className="text-xs text-white/60">
                  {wifiStatus.connected
                    ? t('Verbunden mit {0} ({1}%)', wifiStatus.ssid || 'Netzwerk', wifiStatus.signal)
                    : t('Nicht verbunden')}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {wifiStatus.connected && (
                <button
                  onClick={async () => {
                    await bridge.disconnectWifi();
                    await refreshWifi();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/35 text-xs text-rose-200"
                >{t('Trennen')}</button>
              )}
              <button
                onClick={handleWifiScan}
                className="p-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 transition"
              >
                <RefreshCw className={`w-4 h-4 ${scanningWifi ? 'animate-spin text-sky-300' : 'text-white/80'}`} />
              </button>
            </div>
          </div>

          {wifiMessage && (
            <div className="px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-300/30 text-xs text-sky-100">
              {wifiMessage}
            </div>
          )}

          <div className="space-y-2 max-h-80 overflow-y-auto no-scrollbar">
            {wifiNetworks.length === 0 ? (
              <div className="text-xs text-white/45 py-4 text-center">
                {scanningWifi ? t('Suche WLAN-Netzwerke...') : t('Keine WLAN-Netzwerke gefunden.')}
              </div>
            ) : (
              wifiNetworks.map((net) => {
                const isCurrent = wifiStatus.connected && wifiStatus.ssid === net.ssid;
                return (
                  <button
                    key={net.ssid}
                    onClick={() => setConnectTarget(net.ssid)}
                    className={`w-full rounded-2xl px-3.5 py-3 border flex items-center justify-between text-left transition ${
                      isCurrent
                        ? 'bg-sky-400/20 border-sky-300/45'
                        : 'bg-white/5 hover:bg-white/12 border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{net.ssid}</div>
                      <div className="text-[11px] text-white/50 flex items-center gap-2 mt-0.5">
                        <Lock className="w-3 h-3" />
                        <span>{net.security}</span>
                        {net.channel && <span>{t('· Kanal')}{' '}{net.channel}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-sky-200 shrink-0">
                      <Signal className="w-4 h-4" />
                      <span>{net.signal}%</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="liquid-glass liquid-specular rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Bluetooth className="w-5 h-5 text-indigo-300" />
              <div>
                <h2 className="text-base font-semibold text-white">{t('Bluetooth & BLE')}</h2>
                <div className="text-xs text-white/60">{t('Geräte koppeln oder direkt als Smart-Device hinzufügen')}</div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleBlePair}
                className="px-3 py-1.5 rounded-xl bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-300/40 text-xs font-medium text-indigo-100"
              >{t('BLE Scan')}</button>
              <button
                onClick={() => bridge.openBluetoothSettings()}
                className="p-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15"
              >
                <Settings className="w-4 h-4 text-white/80" />
              </button>
              <button
                onClick={handleBtScan}
                className="p-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15"
              >
                <RefreshCw className={`w-4 h-4 ${scanningBt ? 'animate-spin text-indigo-300' : 'text-white/80'}`} />
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto no-scrollbar">
            {bluetoothDevices.length === 0 ? (
              <div className="text-xs text-white/45 py-4 text-center">
                {scanningBt ? t('Scanne Bluetooth...') : t('Keine Bluetooth-Geräte gefunden.')}
              </div>
            ) : (
              bluetoothDevices.map((bt: BluetoothDeviceInfo) => (
                <div
                  key={bt.id}
                  className="rounded-2xl px-3.5 py-3 bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{bt.name}</div>
                    <div className="text-[11px] text-white/50 truncate">
                      {bt.status} · {bt.source.toUpperCase()}
                    </div>
                  </div>
                  <button
                    onClick={() => setBtPrefill({ id: bt.id, name: bt.name })}
                    className="px-3 py-1.5 rounded-xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-300/35 text-xs font-medium text-sky-100 flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />{' '}{t('Als Gerät')}</button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {connectTarget &&
        createPortal(
        <div className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleConnectWifi}
            className="liquid-glass-strong rounded-3xl p-5 w-full max-w-sm space-y-4 text-white"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{t('Mit {0} verbinden', connectTarget)}</span>
              <button
                type="button"
                onClick={() => setConnectTarget(null)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="password"
              value={wifiPass}
              onChange={(e) => setWifiPass(e.target.value)}
              placeholder={t('WLAN Passwort')}
              className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-300/60"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-400 to-indigo-500 text-xs font-semibold"
            >{t('Verbinden')}</button>
          </form>
        </div>,
          document.body
        )}

      {btPrefill && (
        <AddDeviceModal
          prefillBluetooth={btPrefill}
          onClose={() => setBtPrefill(null)}
        />
      )}
    </div>
  );
};
