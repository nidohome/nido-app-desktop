import { t } from '@nido/ui/lang';
import React, { useEffect, useState } from 'react';
import { Bluetooth, X } from 'lucide-react';
import { looksLikeElk } from '../../services/bleService';

/**
 * Bluetooth-Geräteauswahl für die Desktop-App. Chrome bringt dafür ein eigenes Fenster mit,
 * Electron nicht: Der Hauptprozess schickt hier die gefundenen Geräte (siehe select-bluetooth-device in main.cjs),
 * die Liste wächst, während gesucht wird.
 */
export const BlePickerOverlay: React.FC = () => {
  const [devices, setDevices] = useState<Array<{ deviceId: string; deviceName: string }> | null>(null);

  useEffect(() => {
    const bridge = window.nidoNative;
    if (!bridge?.onBleDeviceList) return;
    return bridge.onBleDeviceList((list) => setDevices(list));
  }, []);

  if (!devices) return null;

  const choose = (id: string) => {
    window.nidoNative?.chooseBleDevice?.(id);
    setDevices(null);
  };

  // Geräte ohne Namen nach hinten, Hue-Lampen nach vorne
  const sorted = [...devices].sort((a, b) => {
    const score = (d: { deviceName: string }) => (/hue/i.test(d.deviceName) || looksLikeElk(d.deviceName) ? 0 : d.deviceName ? 1 : 2);
    return score(a) - score(b);
  });

  return (
    <div className="nido-ble-picker-overlay fixed inset-0 z-[90] bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
      <div className="liquid-glass-strong rounded-3xl p-5 w-full max-w-md text-white space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold">
            <Bluetooth className="w-4 h-4 text-sky-300" />{' '}{t('Bluetooth-Gerät wählen')}</div>
          <button onClick={() => choose('')} className="p-1.5 rounded-xl bg-white/8 hover:bg-white/16">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="text-[11px] text-white/60">{t('Suche läuft … neue Geräte erscheinen automatisch.')}</div>
        <div className="max-h-72 overflow-y-auto no-scrollbar space-y-1.5">
          {sorted.length === 0 && <div className="text-xs text-white/50 py-4 text-center">{t('Noch nichts gefunden')}</div>}
          {sorted.map((d) => (
            <button
              key={d.deviceId}
              onClick={() => choose(d.deviceId)}
              className="w-full text-left px-3 py-2 rounded-xl bg-white/6 hover:bg-white/14 border border-white/10 text-xs"
            >
              <div className="font-medium flex items-center gap-2">
                {d.deviceName || t('Unbenanntes Gerät')}
                {looksLikeElk(d.deviceName) && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] bg-amber-300/25 text-amber-100">LotusLamp</span>
                )}
                {/hue/i.test(d.deviceName) && <span className="px-1.5 py-0.5 rounded-full text-[9px] bg-white/15">{t('Hue')}</span>}
              </div>
              <div className="text-[10px] text-white/40 truncate">{d.deviceId}</div>
            </button>
          ))}
        </div>
        <button onClick={() => choose('')} className="w-full py-2 rounded-xl bg-white/8 hover:bg-white/14 text-xs">{t('Abbrechen')}</button>
      </div>
    </div>
  );
};
