/**
 * Bluetooth-LE-Steuerung.
 *
 * - Desktop-App (Electron) und Browser (Chrome/Edge): Web Bluetooth (navigator.bluetooth), läuft direkt am Mac/PC.
 * - Android: über das eigene Capacitor-Plugin (NidoPlugin.writeBleCharacteristic).
 *
 * Für Philips-Hue-Lampen ohne Bridge gibt es ein fertiges Profil. Die UUIDs stammen aus Community-Projekten,
 * die das Hue-Bluetooth-Protokoll nachgebaut haben, nicht aus einer offiziellen Doku von Signify.
 * An/Aus und Helligkeit sind gut belegt, Farbe ist weniger sicher.
 */
import { t } from '@nido/ui/lang';
import type { BluetoothDeviceConfig } from '../types/os';

// ---- Minimale Typen für Web Bluetooth (TypeScript bringt sie nicht mit) ------------

interface BleCharacteristic {
  readValue(): Promise<DataView>;
  writeValueWithResponse?(value: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(value: Uint8Array): Promise<void>;
  writeValue(value: Uint8Array): Promise<void>;
  properties?: { write?: boolean; writeWithoutResponse?: boolean };
}

/** Mit Antwort schreiben, wenn die Characteristic das kann – No-Name-Lampen können oft nur „ohne Antwort“ */
async function writeChar(ch: BleCharacteristic, bytes: Uint8Array) {
  if (ch.properties && !ch.properties.write && ch.properties.writeWithoutResponse && ch.writeValueWithoutResponse) {
    await ch.writeValueWithoutResponse(bytes);
    return;
  }
  if (ch.writeValueWithResponse) await ch.writeValueWithResponse(bytes);
  else await ch.writeValue(bytes);
}
interface BleService {
  getCharacteristic(uuid: string): Promise<BleCharacteristic>;
}
interface BleGattServer {
  connected: boolean;
  connect(): Promise<BleGattServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BleService>;
}
interface BleDevice extends EventTarget {
  id: string;
  name?: string;
  gatt?: BleGattServer;
}
interface BleRequestOptions {
  filters?: Array<{ services?: Array<string | number>; namePrefix?: string }>;
  acceptAllDevices?: boolean;
  optionalServices?: Array<string | number>;
}
interface WebBluetooth {
  requestDevice(opts: BleRequestOptions): Promise<BleDevice>;
  getDevices?(): Promise<BleDevice[]>;
}

function webBluetooth(): WebBluetooth | null {
  const nav = navigator as Navigator & { bluetooth?: WebBluetooth };
  return nav.bluetooth ?? null;
}

export function isWebBluetoothAvailable(): boolean {
  return webBluetooth() !== null;
}

// ---- Hue-Profil ---------------------------------------------------------------------

export const HUE_BLE = {
  /** Wird von Hue-Lampen in der Werbung (Advertising) gesendet, damit findet die Suche sie */
  advertisedService: 0xfe0f,
  lightService: '932c32bd-0000-47a2-835a-a8d455b859dd',
  power: '932c32bd-0002-47a2-835a-a8d455b859dd', // 1 Byte: 0 = aus, 1 = an
  brightness: '932c32bd-0003-47a2-835a-a8d455b859dd', // 1 Byte: 1–254
  temperature: '932c32bd-0004-47a2-835a-a8d455b859dd', // uint16 LE Mired + 0x01
  color: '932c32bd-0005-47a2-835a-a8d455b859dd' // uint16 LE x, uint16 LE y (CIE 1931, skaliert auf 0–0xFFFF)
} as const;

/** RGB-Hex → CIE-xy, wie Philips es für Hue beschreibt (Gamma-Korrektur + Wide-Gamut-Matrix) */
export function hexToXy(hex: string): { x: number; y: number } {
  const clean = hex.replace('#', '');
  const lin = (v: number) => (v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92);
  const r = lin(parseInt(clean.slice(0, 2), 16) / 255);
  const g = lin(parseInt(clean.slice(2, 4), 16) / 255);
  const b = lin(parseInt(clean.slice(4, 6), 16) / 255);
  const X = r * 0.664511 + g * 0.154324 + b * 0.162028;
  const Y = r * 0.283881 + g * 0.668433 + b * 0.047685;
  const Z = r * 0.000088 + g * 0.07231 + b * 0.986039;
  const sum = X + Y + Z;
  if (sum === 0) return { x: 0.3127, y: 0.329 }; // Weißpunkt D65
  return { x: X / sum, y: Y / sum };
}

// ---- Befehle beschreiben ---------------------------------------------------------------

export interface BleWrite {
  service: string;
  characteristic: string;
  bytes: Uint8Array;
  /** Für Fehlermeldungen */
  label: string;
}

export interface BleState {
  isOn: boolean;
  changed: { isOn?: boolean; brightness?: number; color?: string; colorTemp?: number };
}

/** Payload-Text eigener Geräte in Bytes: „hex:01ff“ oder „0x01“ → Bytes, sonst als Text (UTF-8) */
export function payloadToBytes(payload: string): Uint8Array {
  const it = payload.trim();
  const hex = it.startsWith('hex:') ? it.slice(4) : /^0x[0-9a-f]+$/i.test(it) ? it.slice(2) : null;
  if (hex !== null) {
    const clean = hex.replace(/[\s:]/g, '');
    if (clean.length % 2 === 0 && /^[0-9a-f]*$/i.test(clean)) {
      const out = new Uint8Array(clean.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
      return out;
    }
  }
  return new TextEncoder().encode(it);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}


// ---- LotusLamp / ELK-BLEDOM (No-Name-LED-Streifen & -Lampen) ---------------------------
// Protokoll aus dem offenen Home-Assistant-Projekt „elkbledom“: 9-Byte-Pakete 0x7E … 0xEF
export const ELK_BLE = {
  service: '0000fff0-0000-1000-8000-00805f9b34fb',
  write: '0000fff3-0000-1000-8000-00805f9b34fb',
  altService: '0000ffe0-0000-1000-8000-00805f9b34fb',
  altWrite: '0000ffe1-0000-1000-8000-00805f9b34fb'
};

export type ElkModel = 'bledom' | 'bledob' | 'bleddm' | 'lampl' | 'melk' | 'ledble';

const ELK_PREFIXES = ['ELK-', 'MELK', 'LEDBLE', 'LED-', 'XSL-', 'ELK_', 'LEDNET', 'BLEDOM', t('Triones'), 'QHM-', 'LotusLamp', t('Lotus')];

/** Sieht der Bluetooth-Name nach LotusLamp/ELK aus? */
export function looksLikeElk(name: string | undefined): boolean {
  if (!name) return false;
  const n = name.trim().toUpperCase();
  return ELK_PREFIXES.some((p) => n.startsWith(p.toUpperCase()));
}

export function detectElkModel(name: string | undefined): ElkModel {
  const n = (name || '').toUpperCase();
  if (n.startsWith('ELK-BLEDOB') || n.startsWith('ELK-BLEDOM0E')) return 'bledob';
  if (n.startsWith('ELK-BLEDDM')) return 'bleddm';
  if (n.startsWith('ELK-LAMPL') || n.startsWith('ELK-BULB') || n.startsWith('LOTUS')) return 'lampl';
  if (n.startsWith('MELK')) return 'melk';
  if (n.startsWith('LEDBLE')) return 'ledble';
  return 'bledom';
}

export const ELK_MODEL_LABEL: Record<ElkModel, string> = {
  bledom: 'ELK-BLEDOM (LED-Streifen)',
  bledob: 'ELK-BLEDOB',
  bleddm: 'ELK-BLEDDM',
  lampl: t('ELK-LAMPL / Lotus Lamp X'),
  melk: 'MELK',
  ledble: 'LEDBLE'
};

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function kelvinToRgb(k: number): [number, number, number] {
  // Näherung nach Tanner Helland
  const it = k / 100;
  const r = it <= 66 ? 255 : 329.7 * Math.pow(it - 60, -0.1332);
  const g = it <= 66 ? 99.47 * Math.log(it) - 161.12 : 288.12 * Math.pow(it - 60, -0.0755);
  const b = it >= 66 ? 255 : it <= 19 ? 0 : 138.52 * Math.log(it - 10) - 305.04;
  const c = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
  return [c(r), c(g), c(b)];
}

export function planElkWrites(model: ElkModel, state: BleState): BleWrite[] {
  const svc = model === 'ledble' ? ELK_BLE.altService : ELK_BLE.service;
  const ch = model === 'ledble' ? ELK_BLE.altWrite : ELK_BLE.write;
  const w = (bytes: number[], label: string): BleWrite => ({ service: svc, characteristic: ch, bytes: new Uint8Array(bytes), label });
  const ON: Record<ElkModel, number[]> = {
    bledom: [126, 0, 4, 240, 0, 1, 255, 0, 239],
    bledob: [126, 7, 4, 255, 0, 1, 2, 1, 239],
    bleddm: [126, 4, 4, 240, 0, 1, 255, 0, 239],
    lampl: [126, 0, 4, 1, 0, 0, 0, 0, 239],
    melk: [126, 0, 4, 1, 0, 0, 0, 0, 239],
    ledble: [126, 0, 4, 1, 0, 0, 0, 0, 239]
  };
  const OFF: Record<ElkModel, number[]> = {
    bledom: [126, 0, 4, 0, 0, 0, 255, 0, 239],
    bledob: [126, 7, 4, 0, 0, 0, 2, 1, 239],
    bleddm: [126, 4, 4, 0, 0, 0, 255, 0, 239],
    lampl: [126, 0, 4, 0, 0, 0, 255, 0, 239],
    melk: [126, 0, 4, 0, 0, 0, 255, 0, 239],
    ledble: [126, 0, 4, 0, 0, 0, 255, 0, 239]
  };
  const color = (r: number, g: number, b: number) =>
    model === 'bledob' ? [126, 7, 5, 3, r, g, b, 10, 239] : [126, 0, 5, 3, r, g, b, 0, 239];
  const bri = (i: number) =>
    model === 'bledob'
      ? [126, 4, 1, i, 1, 255, 2, 1, 239]
      : model === 'bledom' || model === 'bleddm'
        ? [126, 0, 1, i, 255, 0, 255, 0, 239]
        : [126, 4, 1, i, 255, 0, 255, 0, 239];

  if (!state.isOn) return [w(OFF[model], t('Ausschalten'))];
  const out: BleWrite[] = [];
  if (model === 'melk') {
    out.push(w([126, 7, 131], t('Anmelden')), w([126, 4, 4], t('Anmelden')));
  }
  const c = state.changed;
  if (c.isOn !== undefined || out.length) out.push(w(ON[model], t('Einschalten')));
  if (c.color) {
    const [r, g, b] = hexToRgb(c.color);
    out.push(w(color(r, g, b), t('Farbe')));
  } else if (c.colorTemp) {
    if (model === 'bledom') {
      const warm = Math.round(Math.max(0, Math.min(1, (6500 - c.colorTemp) / 4300)) * 100);
      out.push(w([126, 0, 5, 2, warm, 100 - warm, 0, 0, 239], t('Farbtemperatur')));
    } else {
      const [r, g, b] = kelvinToRgb(c.colorTemp);
      out.push(w(color(r, g, b), t('Farbtemperatur')));
    }
  }
  if (c.brightness !== undefined) out.push(w(bri(Math.max(1, Math.min(100, Math.round(c.brightness)))), t('Helligkeit')));
  if (!out.length) out.push(w(ON[model], t('Einschalten')));
  return out;
}

/** Welche Characteristics mit welchen Bytes beschrieben werden müssen */
export function planBleWrites(config: BluetoothDeviceConfig, state: BleState): BleWrite[] | { error: string } {
  if (config.profile === 'elk') {
    return planElkWrites((config.model as ElkModel) || detectElkModel(config.deviceName), state);
  }
  if (config.profile === 'hue') {
    const c = state.changed;
    const writes: BleWrite[] = [];
    const svc = HUE_BLE.lightService;
    if (!state.isOn) {
      return [{ service: svc, characteristic: HUE_BLE.power, bytes: new Uint8Array([0]), label: t('Ausschalten') }];
    }
    writes.push({ service: svc, characteristic: HUE_BLE.power, bytes: new Uint8Array([1]), label: t('Einschalten') });
    if (c.brightness !== undefined) {
      const level = Math.max(1, Math.min(254, Math.round((c.brightness / 100) * 254)));
      writes.push({ service: svc, characteristic: HUE_BLE.brightness, bytes: new Uint8Array([level]), label: t('Helligkeit') });
    }
    if (c.color) {
      const { x, y } = hexToXy(c.color);
      const xi = Math.round(x * 0xffff);
      const yi = Math.round(y * 0xffff);
      writes.push({
        service: svc,
        characteristic: HUE_BLE.color,
        bytes: new Uint8Array([xi & 0xff, xi >> 8, yi & 0xff, yi >> 8]),
        label: t('Farbe')
      });
    } else if (c.colorTemp) {
      const mired = Math.max(153, Math.min(500, Math.round(1000000 / c.colorTemp)));
      writes.push({
        service: svc,
        characteristic: HUE_BLE.temperature,
        bytes: new Uint8Array([mired & 0xff, mired >> 8, 0x01]),
        label: t('Farbtemperatur')
      });
    }
    return writes;
  }

  // Eigenes Gerät: eine Characteristic, Payload für an bzw. aus
  if (!config.serviceUuid || !config.characteristicUuid) {
    return { error: t('Service- und Characteristic-UUID fehlen in der Bluetooth-Einrichtung') };
  }
  const payload = state.isOn ? config.onPayload || 'hex:01' : config.offPayload || 'hex:00';
  return [
    {
      service: config.serviceUuid.toLowerCase(),
      characteristic: config.characteristicUuid.toLowerCase(),
      bytes: payloadToBytes(payload),
      label: state.isOn ? t('Einschalten') : t('Ausschalten')
    }
  ];
}

// ---- Web Bluetooth: Geräte suchen, verbinden, schreiben ----------------------------

// Gefundene Geräte merken (die ID allein reicht dem Browser nicht, er braucht das Objekt)
const knownDevices = new Map<string, BleDevice>();

function errorText(err: unknown): string {
  const e = err as { name?: string; message?: string };
  switch (e?.name) {
    case 'NotFoundError':
      return t('Keine Lampe ausgewählt');
    case 'SecurityError':
      return t('Bluetooth ist hier nicht erlaubt (nur über https/localhost bzw. nach einem Klick)');
    case 'NetworkError':
      return t('Verbindung zur Lampe fehlgeschlagen – in Reichweite? Hue-App am Handy geschlossen?');
    case 'NotSupportedError':
      return t('Das Gerät kennt diesen Befehl nicht');
    case 'NotAllowedError':
      return t('Bluetooth-Zugriff wurde nicht erlaubt');
    default:
      return e?.message || 'Bluetooth-Fehler';
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const it = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => {
        clearTimeout(it);
        resolve(v);
      },
      (err) => {
        clearTimeout(it);
        reject(err);
      }
    );
  });
}

/**
 * Öffnet die Bluetooth-Auswahl. Muss direkt aus einem Klick heraus aufgerufen werden (Browser-Regel).
 * `hueOnly`: nur Geräte zeigen, die wie Hue-Lampen werben; sonst alle Geräte.
 */
export async function pickBleDevice(hueOnly: boolean): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  const bt = webBluetooth();
  if (!bt) return { ok: false, error: t('Dieser Browser kann kein Bluetooth – bitte Chrome/Edge oder die Desktop-App nutzen') };
  try {
    const device = await bt.requestDevice(
      hueOnly
        ? {
            filters: [{ services: [HUE_BLE.advertisedService] }, { namePrefix: t('Hue') }],
            optionalServices: [HUE_BLE.lightService, ELK_BLE.service, ELK_BLE.altService]
          }
        : { acceptAllDevices: true, optionalServices: [HUE_BLE.lightService, ELK_BLE.service, ELK_BLE.altService] }
    );
    knownDevices.set(device.id, device);
    return { ok: true, id: device.id, name: device.name || t('Bluetooth-Gerät') };
  } catch (err) {
    return { ok: false, error: errorText(err) };
  }
}

async function findDevice(id: string, services: string[]): Promise<BleDevice> {
  const cached = knownDevices.get(id);
  if (cached) return cached;
  const bt = webBluetooth();
  if (!bt) throw new Error(t('Kein Web Bluetooth verfügbar'));
  // Chrome/Electron können früher erlaubte Geräte ohne neue Auswahl zurückgeben
  if (bt.getDevices) {
    try {
      const found = (await bt.getDevices()).find((d) => d.id === id);
      if (found) {
        knownDevices.set(id, found);
        return found;
      }
    } catch {}
  }
  // Sonst erneut auswählen lassen (in der Desktop-App wählt Electron das gemerkte Gerät automatisch)
  await window.nidoNative?.preferBleDevice?.(id);
  const device = await bt.requestDevice({ acceptAllDevices: true, optionalServices: services });
  knownDevices.set(device.id, device);
  if (device.id !== id) {
    // Der Browser hat eine neue ID vergeben (passiert nach Neustart) – unter beiden IDs merken
    knownDevices.set(id, device);
  }
  return device;
}

async function ensureConnected(device: BleDevice): Promise<BleGattServer> {
  if (!device.gatt) throw new Error(t('Gerät unterstützt kein GATT'));
  if (device.gatt.connected) return device.gatt;
  return withTimeout(device.gatt.connect(), 12000, t('Lampe antwortet nicht (Zeitüberschreitung beim Verbinden)'));
}

async function writeViaWebBluetooth(deviceId: string, writes: BleWrite[]): Promise<{ ok: boolean; error?: string }> {
  try {
    const services = [...new Set(writes.map((w) => w.service))];
    const device = await findDevice(deviceId, services);
    let server = await ensureConnected(device);
    for (const w of writes) {
      try {
        const svc = await server.getPrimaryService(w.service);
        const ch = await svc.getCharacteristic(w.characteristic);
        // Mit Antwort schreiben, damit wir wissen, dass es angekommen ist
        await writeChar(ch, w.bytes);
      } catch (err) {
        // Einmal neu verbinden, falls die Lampe zwischendurch getrennt hat
        if (!server.connected) {
          server = await ensureConnected(device);
          const svc = await server.getPrimaryService(w.service);
          const ch = await svc.getCharacteristic(w.characteristic);
          await writeChar(ch, w.bytes);
          continue;
        }
        throw Object.assign(err instanceof Error ? err : new Error(String(err)), { step: w.label });
      }
    }
    return { ok: true };
  } catch (err) {
    const step = (err as { step?: string }).step;
    return { ok: false, error: step ? `${step}: ${errorText(err)}` : errorText(err) };
  }
}

/** Zustand einer Hue-Lampe lesen (nach dem Koppeln), Fehler werden ignoriert */
export async function readHueState(deviceId: string): Promise<{ isOn?: boolean; brightness?: number }> {
  try {
    const device = await findDevice(deviceId, [HUE_BLE.lightService]);
    const server = await ensureConnected(device);
    const svc = await server.getPrimaryService(HUE_BLE.lightService);
    const power = await (await svc.getCharacteristic(HUE_BLE.power)).readValue();
    const bri = await (await svc.getCharacteristic(HUE_BLE.brightness)).readValue();
    return {
      isOn: power.byteLength > 0 ? power.getUint8(0) === 1 : undefined,
      brightness: bri.byteLength > 0 ? Math.max(1, Math.round((bri.getUint8(0) / 254) * 100)) : undefined
    };
  } catch {
    return {};
  }
}

// ---- Einstiegspunkt für die Gerätesteuerung ------------------------------------------

export type AndroidBleWriter = (opts: {
  deviceId: string;
  serviceUuid: string;
  characteristicUuid: string;
  payloadHex: string;
}) => Promise<{ ok: boolean; message?: string }>;

type BleResult = { ok: boolean; error?: string };

// Bluetooth kann pro Gerät nur einen Befehl gleichzeitig. Beim Ziehen am Helligkeitsregler kommen aber
// viele Befehle schnell hintereinander. Deshalb: pro Gerät eine Warteschlange, in der immer nur der
// neueste wartende Befehl bleibt (ältere sind überholt und gelten als erledigt).
const queues = new Map<
  string,
  { running: boolean; next?: { run: () => Promise<BleResult>; resolve: (r: BleResult) => void } }
>();

function enqueue(deviceId: string, run: () => Promise<BleResult>): Promise<BleResult> {
  let q = queues.get(deviceId);
  if (!q) {
    q = { running: false };
    queues.set(deviceId, q);
  }
  const queue = q;
  return new Promise<BleResult>((resolve) => {
    if (queue.next) queue.next.resolve({ ok: true }); // überholt
    queue.next = { run, resolve };
    if (queue.running) return;
    queue.running = true;
    void (async () => {
      while (queue.next) {
        const job = queue.next;
        queue.next = undefined;
        job.resolve(await job.run().catch((err) => ({ ok: false, error: errorText(err) })));
      }
      queue.running = false;
    })();
  });
}

export function sendBleDeviceState(
  config: BluetoothDeviceConfig,
  state: BleState,
  android?: AndroidBleWriter
): Promise<BleResult> {
  return enqueue(config.deviceId, () => sendBleDeviceStateNow(config, state, android));
}

async function sendBleDeviceStateNow(
  config: BluetoothDeviceConfig,
  state: BleState,
  android?: AndroidBleWriter
): Promise<BleResult> {
  const plan = planBleWrites(config, state);
  if (!Array.isArray(plan)) return { ok: false, error: plan.error };

  if (android) {
    for (const w of plan) {
      const res = await android({
        deviceId: config.deviceId,
        serviceUuid: w.service,
        characteristicUuid: w.characteristic,
        payloadHex: bytesToHex(w.bytes)
      });
      if (!res.ok) return { ok: false, error: `${w.label}: ${res.message || 'Bluetooth-Fehler'}` };
    }
    return { ok: true };
  }

  if (!isWebBluetoothAvailable()) {
    return { ok: false, error: t('Bluetooth geht hier nicht – bitte Chrome/Edge, die Desktop-App oder Android nutzen') };
  }
  return writeViaWebBluetooth(config.deviceId, plan);
}
