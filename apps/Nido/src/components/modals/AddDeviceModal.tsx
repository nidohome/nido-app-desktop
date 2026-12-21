import { t } from '@nido/ui/lang';
import React, { useMemo, useState } from 'react';
import { CheckCircle2, Cpu, Plus, QrCode, Radar, RefreshCw, Sparkles, Wand2, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useOSStore } from '../../store/useOSStore';
import { BRAND_CATALOG, CATEGORIES_META } from '../../data/brandCatalog';
import { LiquidSegmented, LiquidSelect, LiquidToggle } from '../ui/LiquidControls';
import { parseMatterCode } from '../../services/matterService';
import { isWebBluetoothAvailable, pickBleDevice, readHueState } from '../../services/bleService';
import { getPlatform } from '../../services/nativeBridge';
import * as bridge from '../../services/nativeBridge';
import { ServerAddModal } from '../../server/ServerAddModal';
import type { DeviceCategory, DiscoveredHardwareDevice } from '../../types/os';

interface AddDeviceModalProps {
  initialMode?: 'device' | 'door';
  initialTab?: 'matter' | 'scan' | 'catalog';
  prefillBluetooth?: { id: string; name: string };
  onClose: () => void;
}

/** Mit Nido Server werden Geräte in der Verwaltung hinzugefügt, damit sie auf allen Tablets und Handys erscheinen */
export const AddDeviceModal: React.FC<AddDeviceModalProps> = (props) => {
  const { server } = useOSStore();
  return server ? <ServerAddModal onClose={props.onClose} /> : <LocalAddDeviceModal {...props} />;
};

const LocalAddDeviceModal: React.FC<AddDeviceModalProps> = ({
  initialMode = 'device',
  initialTab,
  prefillBluetooth,
  onClose
}) => {
  const {
    rooms,
    addDevice,
    addDoor,
    discoveredHardware,
    scanningHardware,
    runLiveDiscovery,
    commissionMatter
  } = useOSStore();

  const [tab, setTab] = useState<'matter' | 'scan' | 'catalog'>(
    initialTab || (prefillBluetooth ? 'catalog' : 'matter')
  );

  const [matterCode, setMatterCode] = useState('');
  const [matterName, setMatterName] = useState('');
  const [matterBrand, setMatterBrand] = useState(t('Universal Matter'));
  const [matterCategory, setMatterCategory] = useState<DeviceCategory>(initialMode === 'door' ? 'door' : 'light');
  const [matterRoomId, setMatterRoomId] = useState(rooms[0]?.id || 'living');
  const [matterIp, setMatterIp] = useState('');
  const [matterStatus, setMatterStatus] = useState('');
  const [matterFailed, setMatterFailed] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<DeviceCategory>(
    initialMode === 'door' ? 'door' : 'light'
  );
  const [selectedBrandId, setSelectedBrandId] = useState(
    initialMode === 'door' ? 'nuki' : prefillBluetooth ? 'switchbot' : 'hue'
  );
  const [name, setName] = useState(prefillBluetooth?.name || '');
  const [roomId, setRoomId] = useState(rooms[0]?.id || 'living');
  const [ip, setIp] = useState('');
  const [token, setToken] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [btDeviceId, setBtDeviceId] = useState(prefillBluetooth?.id || '');
  const [favorite, setFavorite] = useState(true);
  const [requirePin, setRequirePin] = useState(false);
  const [detectingIp, setDetectingIp] = useState(false);
  const [detectMsg, setDetectMsg] = useState('');
  const [bleMsg, setBleMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bleState, setBleState] = useState<{ isOn?: boolean; brightness?: number }>({});

  const parsedMatter = useMemo(() => parseMatterCode(matterCode), [matterCode]);
  const brandsInCategory = useMemo(
    () => BRAND_CATALOG.filter((b) => b.category === selectedCategory || b.id === 'matter-universal'),
    [selectedCategory]
  );
  const activeBrand = useMemo(
    () => BRAND_CATALOG.find((b) => b.id === selectedBrandId) || brandsInCategory[0] || BRAND_CATALOG[0],
    [selectedBrandId, brandsInCategory]
  );

  const handleAutoDetectIp = async () => {
    if (!ip.trim()) return;
    setDetectingIp(true);
    setDetectMsg(t('Erkenne Gerät automatisch...'));
    const found = await bridge.probeDeviceByIp(ip.trim());
    setDetectingIp(false);
    if (found) {
      setSelectedCategory(found.category);
      const matchBrand = BRAND_CATALOG.find(
        (b) => b.category === found.category && b.brand.toLowerCase() === found.brand.toLowerCase()
      );
      if (matchBrand) setSelectedBrandId(matchBrand.id);
      if (!name.trim()) setName(found.name);
      setDetectMsg(t('Erkannt: {0} ({1})', found.brand, found.name));
    } else {
      setDetectMsg(t('Kein bekanntes Protokoll auf dieser IP geantwortet — manuell wählbar.'));
    }
  };

  const handleMatterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matterCode.trim()) return;
    setMatterFailed(false);
    setMatterStatus(t('Verbinde Matter-Node... (kann bis zu 2 Minuten dauern)'));
    const res = await commissionMatter({
      // Leer lassen: dann übernimmt die App den Produktnamen, den das Gerät selbst meldet
      name: matterName,
      category: matterCategory,
      roomId: matterRoomId,
      code: matterCode,
      ip: matterIp,
      brand: matterBrand
    });
    setMatterStatus(res.message);
    setMatterFailed(!res.ok);
    if (res.ok) {
      setTimeout(() => onClose(), 550);
    }
  };

  const adoptDiscovered = (item: DiscoveredHardwareDevice) => {
    if (item.category === 'door') {
      addDoor({
        name: item.name,
        location: rooms[0]?.name || t('Eingang'),
        brand:
          item.brand === 'Nuki' || item.brand === 'tedee' || item.brand === 'Aqara' || item.brand === 'Yale'
            ? item.brand
            : 'Matter',
        locked: true,
        doorSensor: 'closed',
        batteryPct: 100,
        autoLock: true,
        online: true,
        protocol: item.protocol,
        requirePin: false,
        ip: item.ip,
        matterSupported: item.matterReady,
        latchDurationSec: 4
      });
    } else {
      addDevice({
        name: item.name,
        roomId: rooms[0]?.id || 'living',
        category: item.category,
        brand: item.brand,
        protocol: item.protocol,
        isOn: true,
        online: true,
        brightness: 80,
        color: '#e0f2fe',
        colorTemp: 3400,
        targetTemp: 21,
        positionPct: 75,
        ip: item.ip,
        matterSupported: item.matterReady,
        favorite: true
      });
    }
    onClose();
  };

  const isHueBle = activeBrand.id === 'hue-ble';
  const bleAvailable = isWebBluetoothAvailable();
  // Android-WebView hat kein Web Bluetooth, dort wird die MAC-Adresse eingetragen (Plugin schreibt direkt)
  const bleViaAndroid = !bleAvailable && getPlatform() === 'android';

  // Muss direkt aus dem Klick kommen, sonst blockiert der Browser die Bluetooth-Auswahl
  const handlePickHue = async (hueOnly: boolean) => {
    setBleMsg({ ok: true, text: t('Bluetooth-Auswahl geöffnet…') });
    const res = await pickBleDevice(hueOnly);
    if (!res.ok) {
      setBleMsg({ ok: false, text: res.error });
      return;
    }
    setBtDeviceId(res.id);
    if (!name.trim()) setName(res.name);
    setBleMsg({ ok: true, text: t('Gefunden: {0} · verbinde…', res.name) });
    const state = await readHueState(res.id);
    setBleState(state);
    setBleMsg(
      state.isOn !== undefined
        ? { ok: true, text: t('Verbunden mit {0} · Lampe ist {1}{2}', res.name, state.isOn ? 'an' : 'aus', state.brightness ? ` (${state.brightness} %)` : '') }
        : {
            ok: false,
            text: t('{0} ausgewählt, aber Lesen klappte nicht. Ist die Lampe in der Hue-App „sichtbar“ und die Hue-App am Handy geschlossen? Du kannst sie trotzdem hinzufügen und schalten.', res.name)
          }
    );
  };

  const handleCatalogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isHueBle && !btDeviceId.trim()) {
      setBleMsg({ ok: false, text: t('Bitte zuerst „Lampe suchen“ und die Lampe auswählen') });
      return;
    }
    const finalName =
      name.trim() ||
      `${activeBrand.brand} ${CATEGORIES_META.find((c) => c.id === selectedCategory)?.shortLabel || t('Gerät')}`;
    if (selectedCategory === 'door') {
      const doorBrand =
        activeBrand.brand === 'Nuki' ||
        activeBrand.brand === 'Aqara' ||
        activeBrand.brand === 'Yale' ||
        activeBrand.brand === 'tedee'
          ? activeBrand.brand
          : 'Custom';
      addDoor({
        name: finalName,
        location: rooms.find((r) => r.id === roomId)?.name || t('Eingang'),
        brand: doorBrand,
        locked: true,
        doorSensor: 'closed',
        batteryPct: 100,
        autoLock: true,
        online: true,
        protocol: activeBrand.protocol,
        requirePin,
        ip: ip.trim() || undefined,
        token: token.trim() || undefined,
        bluetoothDeviceId: btDeviceId.trim() || undefined,
        matterSupported: activeBrand.matterSupported,
        latchDurationSec: 4
      });
      onClose();
      return;
    }

    addDevice({
      name: finalName,
      roomId,
      category: selectedCategory,
      brand: activeBrand.brand,
      protocol: activeBrand.protocol,
      isOn: bleState.isOn ?? false,
      online: true,
      brightness: bleState.brightness ?? 80,
      color: activeBrand.accent,
      colorTemp: 3400,
      targetTemp: 21,
      positionPct: 50,
      tvApp: t('Home'),
      volume: 25,
      vacuumState: 'docked',
      powerWatts: 0,
      energyKwh: 0,
      powerHistory: [0, 0],
      ip: ip.trim() || undefined,
      token: token.trim() || undefined,
      streamUrl: streamUrl.trim() || undefined,
      matterSupported: activeBrand.matterSupported,
      bluetoothConfig: btDeviceId.trim()
        ? { deviceId: btDeviceId.trim(), deviceName: finalName, profile: isHueBle ? 'hue' : 'custom' }
        : undefined,
      favorite
    });
    onClose();
  };

  const roomOptions = rooms.map((r) => ({ value: r.id, label: r.name }));
  const categoryOptions = CATEGORIES_META.map((c) => ({ value: c.id, label: c.label }));

  // Per Portal direkt in <body>: Die Seiten liegen in einem animierten (transformierten) Container mit overflow.
  // Darin wäre `fixed` nur relativ zur Seite, der Dialog wurde unten abgeschnitten und war nicht scrollbar.
  return createPortal(
    <div className="nido-add-device-modal fixed inset-0 z-[75] bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="liquid-glass-strong liquid-specular w-full max-w-2xl max-h-[90vh] overflow-y-auto no-scrollbar rounded-3xl p-5 sm:p-6 text-white space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-sky-200" />
            <h2 className="text-base font-semibold">{t('Geräte, Marken & Matter verbinden')}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20">
            <X className="w-4 h-4" />
          </button>
        </div>

        <LiquidSegmented
          value={tab}
          onChange={setTab}
          layoutId="add-modal-tabs"
          options={[
            { value: 'matter', label: t('Matter Link') },
            { value: 'scan', label: t('Live Scan ({0})', discoveredHardware.length) },
            { value: 'catalog', label: t('IP Auto-Erkennung & Marken') }
          ]}
        />

        {tab === 'matter' && (
          <form onSubmit={handleMatterSubmit} className="space-y-3.5 text-xs">
            <div className="rounded-2xl bg-white/8 border border-white/15 p-3.5 flex items-start gap-3">
              <QrCode className="w-5 h-5 text-sky-200 shrink-0 mt-0.5" />
              <div className="text-white/80 leading-relaxed">{t('Universelles Matter 1.3 Pairing über Setup-PIN (')}<span className="text-white font-medium">{t('11/21 Ziffern')}</span>){t(' oder QR-Payload (')}<span className="text-white font-medium">MT:...</span>).
              </div>
            </div>

            <div>
              <label className="text-white/65 block mb-1">{t('Matter Setup-Code oder QR String')}</label>
              <input
                value={matterCode}
                onChange={(e) => setMatterCode(e.target.value)}
                placeholder="z.B. 3497-011-2332 oder MT:Y.K9042C00KA0648G00"
                className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-sm text-white outline-none focus:border-white/40 tabular-nums"
                required
              />
              {matterCode.trim() && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${parsedMatter.valid ? 'text-emerald-300' : 'text-amber-300'}`} />
                  <span className={parsedMatter.valid ? 'text-emerald-200' : 'text-amber-200'}>
                    {parsedMatter.valid
                      ? t('{0} gültig · Discriminator {1} · PIN {2}', parsedMatter.mode.toUpperCase(), parsedMatter.discriminator, parsedMatter.pin)
                      : parsedMatter.error || t('Code unvollständig')}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-white/65 block mb-1">{t('Gerätename')}</label>
                <input
                  value={matterName}
                  onChange={(e) => setMatterName(e.target.value)}
                  placeholder={t('z.B. Wohnzimmer Lampe')}
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-white/65 block mb-1">{t('Marke (optional)')}</label>
                <input
                  value={matterBrand}
                  onChange={(e) => setMatterBrand(e.target.value)}
                  placeholder={t('Universal Matter, Aqara, Eve...')}
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-white/65 block mb-1">{t('Kategorie')}</label>
                <LiquidSelect value={matterCategory} options={categoryOptions} onChange={setMatterCategory} />
              </div>
              <div>
                <label className="text-white/65 block mb-1">{t('Raum')}</label>
                <LiquidSelect value={matterRoomId} options={roomOptions} onChange={setMatterRoomId} />
              </div>
              <div>
                <label className="text-white/65 block mb-1">{t('Lokale IP (optional)')}</label>
                <input
                  value={matterIp}
                  onChange={(e) => setMatterIp(e.target.value)}
                  placeholder="192.168.1.x"
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>

            {matterStatus && (
              <div
                className={`rounded-2xl px-3.5 py-2 border ${
                  matterFailed
                    ? 'bg-rose-500/15 border-rose-400/35 text-rose-100'
                    : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                }`}
              >
                {matterStatus}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-2xl bg-white/8 text-xs">{t('Abbrechen')}</button>
              <button
                type="submit"
                className="liquid-btn-primary px-5 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1.5 active:scale-95"
              >
                <Cpu className="w-4 h-4" />{' '}{t('Matter Node koppeln')}</button>
            </div>
          </form>
        )}

        {tab === 'scan' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-white/70">{t('SSDP, mDNS, Matter, WiZ/Govee UDP & Bluetooth')}</span>
              <button
                onClick={() => runLiveDiscovery()}
                className="px-3.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 flex items-center gap-1.5 text-white"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanningHardware ? 'animate-spin' : ''}`} />{' '}{t('Neu scannen')}</button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto no-scrollbar">
              {discoveredHardware.length === 0 ? (
                <div className="rounded-2xl bg-white/5 border border-white/10 p-6 text-center text-white/55 flex flex-col items-center gap-2">
                  <Radar className="w-6 h-6 text-sky-200/70" />
                  <span>{scanningHardware ? t('Suche im lokalen Netzwerk...') : t('Keine neuen LAN/BLE-Geräte gefunden.')}</span>
                </div>
              ) : (
                discoveredHardware.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white/6 border border-white/12 px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white truncate">{item.name}</span>
                        {item.matterReady && (
                          <span className="px-2 py-0.5 rounded-full bg-white/14 text-sky-200 text-[10px]">{t('Matter')}</span>
                        )}
                      </div>
                      <div className="text-[11px] text-white/55 truncate">
                        {item.model} · {item.source.toUpperCase()} · {item.ip}
                      </div>
                    </div>
                    <button
                      onClick={() => adoptDiscovered(item)}
                      className="px-3.5 py-1.5 rounded-xl bg-white/16 hover:bg-white/26 border border-white/28 font-medium shrink-0"
                    >{t('Übernehmen')}</button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'catalog' && (
          <form onSubmit={handleCatalogSubmit} className="space-y-3.5 text-xs">
            <div className="rounded-2xl bg-white/6 border border-white/14 p-3 space-y-2">
              <div className="text-white/80 font-medium">{t('IP eingeben — App erkennt Typ & Marke automatisch')}</div>
              <div className="flex gap-2">
                <input
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                  placeholder="z.B. 192.168.1.45"
                  className="flex-1 rounded-xl bg-black/35 border border-white/15 px-3 py-2 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  onClick={handleAutoDetectIp}
                  className="liquid-btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Wand2 className={`w-3.5 h-3.5 ${detectingIp ? 'animate-spin' : ''}`} />{' '}{t('Erkennen')}</button>
              </div>
              {detectMsg && <div className="text-[11px] text-sky-200">{detectMsg}</div>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-white/65 block mb-1">{t('Kategorie')}</label>
                <LiquidSelect
                  value={selectedCategory}
                  options={categoryOptions}
                  onChange={(cat) => {
                    setSelectedCategory(cat);
                    const first = BRAND_CATALOG.find((b) => b.category === cat);
                    if (first) setSelectedBrandId(first.id);
                  }}
                />
              </div>
              <div>
                <label className="text-white/65 block mb-1">{t('Raum')}</label>
                <LiquidSelect value={roomId} options={roomOptions} onChange={setRoomId} />
              </div>
            </div>

            <div>
              <label className="text-white/65 block mb-1.5">{t('Marke')}</label>
              <div className="flex flex-wrap gap-1.5">
                {brandsInCategory.map((b) => (
                  <button
                    type="button"
                    key={b.id}
                    onClick={() => setSelectedBrandId(b.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition ${
                      activeBrand.id === b.id
                        ? 'bg-gradient-to-r from-sky-400/30 to-indigo-400/30 border-sky-300/55 text-white'
                        : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/12'
                    }`}
                  >
                    <span>{b.brand}</span>
                    {b.matterSupported && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/15 text-sky-200">{t('Matter')}</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-white/60 mt-1.5">{activeBrand.hint}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-white/65 block mb-1">{t('Gerätename')}</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('z.B. {0} Wohnzimmer', activeBrand.brand)}
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-white/65 block mb-1">{t('API Token / Bridge Key (optional)')}</label>
                <input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder={t('Bridge Token / Auth Key')}
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>

            {selectedCategory === 'camera' ? (
              <div>
                <label className="text-white/65 block mb-1">{t('Snapshot / Stream URL (optional)')}</label>
                <input
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="http://192.168.1.x/cgi-bin/api.cgi?cmd=Snap"
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>
            ) : isHueBle ? (
              <div className="rounded-2xl bg-white/6 border border-white/14 p-3 space-y-2">
                <div className="text-white/80 font-medium">{t('Hue-Lampe per Bluetooth koppeln')}</div>
                <ol className="text-[11px] text-white/60 list-decimal pl-4 space-y-0.5">
                  <li>{t('Lampe einschalten, in der Nähe sein, Hue-App am Handy schließen.')}</li>
                  <li>{t('Falls sie nicht auftaucht: In der Hue-App die Lampe „sichtbar machen“ (Einstellungen → Sprachassistenten).')}</li>
                  <li>{t('Beim ersten Mal fragt macOS nach Bluetooth-Zugriff bzw. Koppeln: erlauben.')}</li>
                </ol>
                {bleAvailable ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handlePickHue(true)}
                      className="liquid-btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold"
                    >{t('Lampe suchen')}</button>
                    <button
                      type="button"
                      onClick={() => handlePickHue(false)}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs"
                    >{t('Alle Bluetooth-Geräte zeigen')}</button>
                  </div>
                ) : bleViaAndroid ? (
                  <input
                    value={btDeviceId}
                    onChange={(e) => setBtDeviceId(e.target.value)}
                    placeholder={t('MAC-Adresse der Lampe, z. B. AA:BB:CC:DD:EE:FF (siehe Funk → Bluetooth)')}
                    className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                ) : (
                  <div className="text-[11px] text-amber-200">{t('Dieser Browser kann kein Bluetooth. Bitte Chrome/Edge oder die Nido-Desktop-App nutzen.')}</div>
                )}
                {bleMsg && (
                  <div className={`text-[11px] ${bleMsg.ok ? 'text-emerald-200' : 'text-amber-200'}`}>{bleMsg.text}</div>
                )}
              </div>
            ) : (
              <div>
                <label className="text-white/65 block mb-1">{t('Bluetooth MAC / ID (optional)')}</label>
                <input
                  value={btDeviceId}
                  onChange={(e) => setBtDeviceId(e.target.value)}
                  placeholder="AA:BB:CC:DD:EE:FF"
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>
            )}

            {selectedCategory === 'door' ? (
              <LiquidToggle checked={requirePin} onChange={setRequirePin} label={t('PIN vor dem Öffnen abfragen')} />
            ) : (
              <LiquidToggle checked={favorite} onChange={setFavorite} label={t('Auf Home-Dashboard als Favorit anheften')} />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-2xl bg-white/8 text-xs">{t('Abbrechen')}</button>
              <button
                type="submit"
                className="liquid-btn-primary px-5 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1.5 active:scale-95"
              >
                <Plus className="w-4 h-4" />{' '}{t('Gerät hinzufügen')}</button>
            </div>
          </form>
        )}
      </motion.div>
    </div>,
    document.body
  );
};
