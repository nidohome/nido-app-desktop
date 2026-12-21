import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bluetooth, Check, Cpu, Loader2, Network, Plus, Radar, Sparkles, Wifi, X, Zap } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { getPlatform, scanBleNearby } from '../../services/nativeBridge';
import { ELK_MODEL_LABEL, detectElkModel, isWebBluetoothAvailable, looksLikeElk, pickBleDevice, sendBleDeviceState } from '../../services/bleService';
import { androidBleWriter } from '../../services/nativeBridge';
import { AddDeviceModal } from './AddDeviceModal';
import { Portal } from '../ui/Portal';
import type { DeviceCategory, DiscoveredHardwareDevice, SmartDevice } from '../../types/os';

type Tab = 'all' | 'ble' | 'matter';

interface BleFound {
  id: string;
  name: string;
  rssi?: number;
}

function hashAngle(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (h % 360) * (Math.PI / 180);
}

/** Radar mit allen gefundenen Geräten als Punkte */
const RadarView: React.FC<{ scanning: boolean; points: Array<{ id: string; label: string; color: string; dist: number }> }> = ({ scanning, points }) => (
  <div className="relative w-[230px] h-[230px] shrink-0">
    <div className="absolute inset-0 rounded-full border border-white/12" />
    <div className="absolute inset-[18%] rounded-full border border-white/10" />
    <div className="absolute inset-[36%] rounded-full border border-white/10" />
    <div className="absolute inset-[47%] rounded-full bg-accent shadow-[0_0_20px_#ffb367]" />
    {scanning && (
      <div
        className="absolute inset-0 rounded-full anim-radar"
        style={{ background: 'conic-gradient(from 0deg, rgba(255,179,103,0.0) 0deg, rgba(255,179,103,0.0) 290deg, rgba(255,179,103,0.38) 360deg)' }}
      />
    )}
    {points.map((p) => {
      const a = hashAngle(p.id);
      const r = 30 + p.dist * 80;
      return (
        <motion.div
          key={p.id}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full"
          style={{ left: 115 + Math.cos(a) * r, top: 115 + Math.sin(a) * r, background: p.color, boxShadow: `0 0 12px ${p.color}` }}
          title={p.label}
        />
      );
    })}
  </div>
);

export const ScannerModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { rooms, selectedRoomId, discoveredHardware, scanningHardware, runLiveDiscovery, addDevice, devices, commissionMatter, settings } = useOSStore();
  const [tab, setTab] = useState<Tab>('all');
  const [roomId, setRoomId] = useState(rooms.some((r) => r.id === selectedRoomId) ? selectedRoomId : rooms[0]?.id || '');
  const [ble, setBle] = useState<BleFound[]>([]);
  const [bleScanning, setBleScanning] = useState(false);
  const [bleMsg, setBleMsg] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [catalog, setCatalog] = useState(false);
  const [testState, setTestState] = useState<Record<string, string>>({});
  // Matter
  const [code, setCode] = useState('');
  const [mName, setMName] = useState('');
  const [mCat, setMCat] = useState<DeviceCategory>('light');
  const [mBusy, setMBusy] = useState(false);
  const [mMsg, setMMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const android = getPlatform() === 'android';
  const webBle = isWebBluetoothAvailable();

  useEffect(() => {
    runLiveDiscovery();
    if (android) void scanBle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scanBle = async () => {
    setBleMsg(null);
    if (android) {
      setBleScanning(true);
      const res = await scanBleNearby(6500);
      setBleScanning(false);
      if (!res.ok) setBleMsg(res.error || 'Suche fehlgeschlagen');
      setBle(
        res.devices
          .filter((d) => d.name)
          .sort((a, b) => Number(looksLikeElk(b.name)) - Number(looksLikeElk(a.name)) || b.rssi - a.rssi)
      );
      return;
    }
    if (!webBle) {
      setBleMsg('Dieser Browser kann kein Bluetooth. In der Desktop-App (EXE), Chrome/Edge oder auf Android geht es.');
      return;
    }
    // PC: Auswahl-Fenster (in der EXE zeigt die App die Liste live an)
    const res = await pickBleDevice(false);
    if (!res.ok) {
      if (!/abgebrochen|cancel/i.test(res.error)) setBleMsg(res.error);
      return;
    }
    setBle((prev) => [{ id: res.id, name: res.name }, ...prev.filter((p) => p.id !== res.id)]);
  };

  const already = (ip?: string, bleId?: string) =>
    devices.some((d) => (ip && d.ip === ip) || (bleId && d.bluetoothConfig?.deviceId === bleId));

  const baseDevice = (patch: Partial<SmartDevice> & Pick<SmartDevice, 'name' | 'category' | 'brand' | 'protocol'>): Omit<SmartDevice, 'id'> => ({
    roomId,
    isOn: false,
    online: true,
    brightness: 80,
    color: '#ffb367',
    colorTemp: 3000,
    targetTemp: 21,
    favorite: false,
    powerWatts: 0,
    ...patch
  });

  const addLan = (d: DiscoveredHardwareDevice) => {
    addDevice(
      baseDevice({
        name: d.name,
        category: d.category,
        brand: d.brand,
        protocol: d.protocol,
        ip: d.ip,
        matterSupported: d.matterReady
      })
    );
    setAdded((a) => ({ ...a, [d.id]: true }));
  };

  const addBle = (d: BleFound) => {
    const hue = /hue/i.test(d.name);
    const model = detectElkModel(d.name);
    addDevice(
      baseDevice({
        name: looksLikeElk(d.name) ? `LotusLamp ${d.name.replace(/^ELK-|^MELK-?/i, '')}`.trim() : d.name,
        category: 'light',
        brand: hue ? 'Philips Hue' : looksLikeElk(d.name) ? 'LotusLamp' : 'Bluetooth',
        protocol: 'bluetooth',
        bluetoothConfig: { deviceId: d.id, deviceName: d.name, profile: hue ? 'hue' : 'elk', model: hue ? undefined : model }
      })
    );
    setAdded((a) => ({ ...a, [d.id]: true }));
  };

  const testBle = async (d: BleFound) => {
    setTestState((t) => ({ ...t, [d.id]: 'läuft …' }));
    const cfg = { deviceId: d.id, deviceName: d.name, profile: 'elk' as const, model: detectElkModel(d.name) };
    const w = androidBleWriter();
    const on = await sendBleDeviceState(cfg, { isOn: true, changed: { isOn: true, color: '#ff8a3d' } }, w);
    if (!on.ok) return setTestState((t) => ({ ...t, [d.id]: on.error || 'Fehler' }));
    await new Promise((r) => setTimeout(r, 900));
    await sendBleDeviceState(cfg, { isOn: true, changed: { color: '#6cc8ff' } }, w);
    await new Promise((r) => setTimeout(r, 900));
    await sendBleDeviceState(cfg, { isOn: false, changed: { isOn: false } }, w);
    setTestState((t) => ({ ...t, [d.id]: 'Hat geblinkt? Dann hinzufügen.' }));
  };

  const points = useMemo(
    () => [
      ...discoveredHardware.map((d, i) => ({ id: d.id, label: d.name, color: '#ffb367', dist: 0.3 + ((i * 37) % 70) / 100 })),
      ...ble.map((d) => ({ id: d.id, label: d.name, color: '#b9a4ff', dist: d.rssi ? Math.min(1, Math.max(0.15, (-d.rssi - 40) / 55)) : 0.6 }))
    ],
    [discoveredHardware, ble]
  );

  const scanning = scanningHardware || bleScanning;

  return (
    <Portal>
      <motion.div className="nido-scanner-modal fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-6 electron-no-drag" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <div className="absolute inset-0 bg-black/45 backdrop-blur-[6px]" onClick={onClose} />
        <motion.div
          initial={{ y: 40, scale: 0.95, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: 30, scale: 0.96, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 340, damping: 30 }}
          className="relative liquid-glass-strong rounded-[36px] w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col"
        >
          <div className="flex items-center justify-between px-6 pt-5">
            <div>
              <div className="label-caps">Geräte koppeln</div>
              <div className="font-display text-[34px] leading-none mt-1">Was ist in der Nähe?</div>
            </div>
            <button onClick={onClose} className="glass-btn w-10 h-10 rounded-full flex items-center justify-center" aria-label="Schließen">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 mt-4 flex flex-wrap items-center gap-2">
            {([
              { id: 'all', label: 'WLAN & Netzwerk', icon: Wifi },
              { id: 'ble', label: 'Bluetooth', icon: Bluetooth },
              { id: 'matter', label: 'Matter', icon: Cpu }
            ] as const).map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} className="glass-btn rounded-full px-4 py-2 text-[12.5px] flex items-center gap-1.5" data-active={tab === t.id}>
                <t.icon className="w-4 h-4" /> {t.label}
              </button>
            ))}
            <div className="flex-1" />
            <span className="text-[11.5px] text-white/50">In Raum:</span>
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="h-9 rounded-full bg-white/[0.08] border border-white/15 px-3 text-[12.5px] outline-none"
            >
              <option value="" className="bg-[#15161b]">
                Ohne Raum
              </option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id} className="bg-[#15161b]">
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-6 pt-4 flex flex-col md:flex-row gap-6">
            <div className="flex md:flex-col items-center gap-4">
              <RadarView scanning={scanning} points={points} />
              <div className="text-center text-[12px] text-white/55 max-w-[230px]">
                {scanning ? 'Suche läuft …' : `${points.length} ${points.length === 1 ? 'Gerät' : 'Geräte'} gefunden`}
                {settings.demoMode && <div className="text-amber-200/80 mt-1">Demo-Modus: Befehle werden nur simuliert</div>}
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <AnimatePresence mode="wait">
                {tab === 'all' && (
                  <motion.div key="all" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-[12.5px] text-white/60">Shelly, Hue-Bridge, WiZ, Govee, Tapo, Nanoleaf, Fernseher, Matter-Geräte im WLAN …</div>
                      <button onClick={() => runLiveDiscovery()} className="glass-btn rounded-full px-3 py-1.5 text-[11.5px] flex items-center gap-1.5">
                        {scanningHardware ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radar className="w-3.5 h-3.5" />} Neu suchen
                      </button>
                    </div>
                    {discoveredHardware.filter((d) => d.source !== 'ble').length === 0 && !scanningHardware && (
                      <div className="rounded-[22px] border border-dashed border-white/15 p-5 text-[12.5px] text-white/55">
                        Nichts im Netzwerk gefunden.{' '}
                        {getPlatform() === 'web'
                          ? 'Im Browser darf die App das Netzwerk nicht durchsuchen – in der Desktop-App (EXE) oder auf Android geht es.'
                          : 'Ist das Gerät im selben WLAN und eingeschaltet?'}
                      </div>
                    )}
                    {discoveredHardware
                      .filter((d) => d.source !== 'ble')
                      .map((d) => {
                        const done = added[d.id] || already(d.ip);
                        return (
                          <div key={d.id} className="lg rounded-[22px] p-3 flex items-center gap-3">
                            <span className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center">
                              <Network className="w-4.5 h-4.5 text-accent" />
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="text-[13.5px] font-semibold truncate">{d.name}</div>
                              <div className="text-[11px] text-white/50 truncate">
                                {d.brand} · {d.model} · {d.ip} · {d.source.toUpperCase()}
                                {d.matterReady ? ' · Matter' : ''}
                              </div>
                            </div>
                            <button
                              disabled={done}
                              onClick={() => addLan(d)}
                              className={`rounded-full px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5 ${done ? 'glass-btn text-mint' : 'liquid-btn-primary'}`}
                            >
                              {done ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                              {done ? 'Drin' : 'Hinzufügen'}
                            </button>
                          </div>
                        );
                      })}
                    <button onClick={() => setCatalog(true)} className="w-full rounded-[22px] border border-dashed border-white/18 p-3.5 text-[12.5px] text-white/60 hover:text-white flex items-center justify-center gap-2">
                      <Sparkles className="w-4 h-4" /> Nicht dabei? Marke aus dem Katalog wählen oder per IP/URL einrichten
                    </button>
                  </motion.div>
                )}

                {tab === 'ble' && (
                  <motion.div key="ble" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-2">
                    <div className="rounded-[22px] bg-white/[0.05] border border-white/10 p-4 flex items-center gap-3">
                      <Zap className="w-5 h-5 text-accent shrink-0" />
                      <div className="text-[12.5px] text-white/70 flex-1">
                        <b className="text-white">LotusLamp & No-Name-LEDs</b> (ELK-BLEDOM, MELK, LEDBLE …) werden erkannt und direkt gesteuert – ohne die Hersteller-App.
                        Wichtig: Die LotusLamp-App am Handy vorher schließen, eine Lampe nimmt nur eine Verbindung an.
                      </div>
                      <button onClick={scanBle} className="liquid-btn-primary rounded-full px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5 shrink-0">
                        {bleScanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bluetooth className="w-3.5 h-3.5" />}
                        {android ? 'Suchen' : 'Bluetooth-Suche'}
                      </button>
                    </div>
                    {bleMsg && <div className="rounded-2xl px-3 py-2 text-[12px] bg-rose-500/12 border border-rose-300/20 text-rose-100">{bleMsg}</div>}
                    {ble.map((d) => {
                      const elk = looksLikeElk(d.name);
                      const done = added[d.id] || already(undefined, d.id);
                      return (
                        <div key={d.id} className="lg rounded-[22px] p-3 flex items-center gap-3">
                          <span className="w-10 h-10 rounded-2xl bg-net/15 border border-net/30 flex items-center justify-center">
                            <Bluetooth className="w-4.5 h-4.5 text-net" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-[13.5px] font-semibold truncate flex items-center gap-2">
                              {d.name || 'Unbenannt'}
                              {elk && <span className="px-1.5 py-0.5 rounded-full text-[9.5px] bg-amber-300/25 text-amber-100">LotusLamp erkannt</span>}
                            </div>
                            <div className="text-[11px] text-white/50 truncate">
                              {elk ? ELK_MODEL_LABEL[detectElkModel(d.name)] : /hue/i.test(d.name) ? 'Philips Hue (Bluetooth)' : 'Unbekanntes Profil – wird als ELK probiert'}
                              {d.rssi !== undefined ? ` · ${d.rssi} dBm` : ''}
                              {testState[d.id] ? ` · ${testState[d.id]}` : ''}
                            </div>
                          </div>
                          {!/hue/i.test(d.name) && (
                            <button onClick={() => testBle(d)} className="glass-btn rounded-full px-3 py-2 text-[12px]">
                              Blinken
                            </button>
                          )}
                          <button
                            disabled={done}
                            onClick={() => addBle(d)}
                            className={`rounded-full px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5 ${done ? 'glass-btn text-mint' : 'liquid-btn-primary'}`}
                          >
                            {done ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            {done ? 'Drin' : 'Hinzufügen'}
                          </button>
                        </div>
                      );
                    })}
                    {!ble.length && !bleScanning && (
                      <div className="text-[12px] text-white/45 px-1">
                        {android ? 'Noch nichts gefunden – Lampe einschalten und nah ans Tablet.' : 'Am PC öffnet „Bluetooth-Suche“ eine Liste mit allem, was gerade funkt.'}
                      </div>
                    )}
                  </motion.div>
                )}

                {tab === 'matter' && (
                  <motion.div key="matter" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
                    <div className="text-[12.5px] text-white/60">
                      Den 11-stelligen Code oder den QR-Text (MT:…) vom Gerät oder der Verpackung eingeben. Gekoppelt wird über den Matter-Controller aus den Einstellungen.
                    </div>
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="z. B. 3497-011-2332 oder MT:Y.K9042C00KA0648G00"
                      className="w-full h-12 rounded-2xl bg-white/[0.06] border border-white/12 px-4 text-[14px] tracking-wide outline-none focus:border-accent/60"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Name (optional)" className="h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none" />
                      <select value={mCat} onChange={(e) => setMCat(e.target.value as DeviceCategory)} className="h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3 text-[13px] outline-none">
                        {(
                          [
                            ['light', 'Licht'],
                            ['plug', 'Steckdose'],
                            ['switch', 'Schalter'],
                            ['blinds', 'Rollladen'],
                            ['heating', 'Heizung'],
                            ['door', 'Türschloss'],
                            ['energy', 'Energie']
                          ] as const
                        ).map(([v, l]) => (
                          <option key={v} value={v} className="bg-[#15161b]">
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>
                    {mMsg && (
                      <div className={`rounded-2xl px-3 py-2 text-[12px] ${mMsg.ok ? 'bg-emerald-400/12 text-emerald-100' : 'bg-rose-500/12 text-rose-100'}`}>{mMsg.text}</div>
                    )}
                    <button
                      disabled={!code.trim() || mBusy}
                      onClick={async () => {
                        setMBusy(true);
                        const res = await commissionMatter({ name: mName, category: mCat, roomId, code });
                        setMBusy(false);
                        setMMsg({ ok: res.ok, text: res.message });
                        if (res.ok) setCode('');
                      }}
                      className="w-full h-12 liquid-btn-primary rounded-2xl text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {mBusy && <Loader2 className="w-4 h-4 animate-spin" />} Mit Matter koppeln
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
        {catalog && <AddDeviceModal initialTab="catalog" onClose={() => setCatalog(false)} />}
      </motion.div>
    </Portal>
  );
};
