import { t } from '@nido/ui/lang';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type {
  AlexaStatus,
  BluetoothDeviceInfo,
  DiscoveredHardwareDevice,
  PlatformKind,
  RingEvent,
  RingStatus,
  WifiNetwork,
  WifiStatus
} from '../types/os';

interface NidoAndroidPlugin {
  setKiosk(opts: { enabled: boolean }): Promise<{ ok: boolean }>;
  setBrightness(opts: { value: number }): Promise<{ ok: boolean }>;
  getWifiStatus(): Promise<WifiStatus>;
  scanWifi(): Promise<{ networks: WifiNetwork[] }>;
  connectWifi(opts: { ssid: string; password?: string }): Promise<{ ok: boolean; message: string }>;
  disconnectWifi(): Promise<{ ok: boolean }>;
  scanBluetooth(): Promise<{ devices: BluetoothDeviceInfo[] }>;
  scanBleDevices(opts: { durationMs?: number }): Promise<{ devices: Array<{ id: string; name: string; rssi: number }> }>;
  openBluetoothSettings(): Promise<{ ok: boolean }>;
  setOsEnabled(opts: { enabled: boolean }): Promise<{ ok: boolean; enabled: boolean }>;
  openHomeSettings(): Promise<{ ok: boolean }>;
  uninstallApp(): Promise<{ ok: boolean }>;
  getOsStatus(): Promise<{ osEnabled: boolean; isDefaultHome: boolean; manufacturer: string; model: string }>;
  writeBleCharacteristic(opts: {
    deviceId: string;
    serviceUuid: string;
    characteristicUuid: string;
    /** Bytes als Hex-String, z. B. "01" oder "a0ff" */
    payloadHex: string;
  }): Promise<{ ok: boolean; message?: string }>;
}

const AndroidNative = registerPlugin<NidoAndroidPlugin>(t('Nido'));

export function getPlatform(): PlatformKind {
  if (typeof window !== 'undefined' && window.nidoNative?.isElectron) {
    return window.nidoNative.platform || 'windows';
  }
  if (Capacitor.getPlatform() === 'android') {
    return 'android';
  }
  return 'web';
}

export function isDesktopApp(): boolean {
  const p = getPlatform();
  return p === 'windows' || p === 'macos' || p === 'linux';
}

export async function setBrightness(value: number): Promise<boolean> {
  const clamped = Math.max(5, Math.min(100, Math.round(value)));
  const platform = getPlatform();
  if (isDesktopApp() && window.nidoNative) {
    const res = await window.nidoNative.setBrightness(clamped);
    return res.ok;
  }
  if (platform === 'android') {
    try {
      const res = await AndroidNative.setBrightness({ value: clamped });
      return res.ok;
    } catch {
      return false;
    }
  }
  return true;
}

export async function getWifiStatus(): Promise<WifiStatus> {
  const platform = getPlatform();
  if (isDesktopApp() && window.nidoNative) {
    return window.nidoNative.getWifiStatus();
  }
  if (platform === 'android') {
    try {
      return await AndroidNative.getWifiStatus();
    } catch {
      return { connected: navigator.onLine, ssid: t('Android WLAN'), signal: 80, state: 'connected' };
    }
  }
  return {
    connected: typeof navigator !== 'undefined' ? navigator.onLine : true,
    ssid: navigator.onLine ? t('Lokales Netzwerk') : '',
    signal: navigator.onLine ? 85 : 0,
    state: navigator.onLine ? 'connected' : 'disconnected'
  };
}

export async function scanWifi(): Promise<WifiNetwork[]> {
  const platform = getPlatform();
  if (isDesktopApp() && window.nidoNative) {
    return window.nidoNative.scanWifi();
  }
  if (platform === 'android') {
    try {
      const res = await AndroidNative.scanWifi();
      return res.networks || [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function connectWifi(ssid: string, password?: string): Promise<{ ok: boolean; message: string }> {
  const platform = getPlatform();
  if (isDesktopApp() && window.nidoNative) {
    return window.nidoNative.connectWifi(ssid, password);
  }
  if (platform === 'android') {
    try {
      return await AndroidNative.connectWifi({ ssid, password });
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : t('WLAN Fehler') };
    }
  }
  return { ok: false, message: t('Im Browser nicht verfügbar') };
}

export async function disconnectWifi(): Promise<boolean> {
  const platform = getPlatform();
  if (isDesktopApp() && window.nidoNative) {
    const res = await window.nidoNative.disconnectWifi();
    return res.ok;
  }
  if (platform === 'android') {
    try {
      const res = await AndroidNative.disconnectWifi();
      return res.ok;
    } catch {
      return false;
    }
  }
  return false;
}

export async function scanBluetooth(): Promise<BluetoothDeviceInfo[]> {
  const platform = getPlatform();
  if (isDesktopApp() && window.nidoNative) {
    return window.nidoNative.scanBluetooth();
  }
  if (platform === 'android') {
    try {
      const res = await AndroidNative.scanBluetooth();
      return res.devices || [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function scanBleWeb(): Promise<BluetoothDeviceInfo | null> {
  try {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (opts: { acceptAllDevices: boolean; optionalServices?: string[] }) => Promise<{
          id: string;
          name?: string;
          gatt?: { connected: boolean; connect: () => Promise<unknown> };
        }>;
      };
    };
    if (!nav.bluetooth) return null;
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['0000ffe0-0000-1000-8000-00805f9b34fb', 'battery_service', 'generic_access']
    });
    if (device.gatt) {
      try {
        await device.gatt.connect();
      } catch {}
    }
    return {
      id: device.id,
      name: device.name || t('BLE Gerät'),
      connected: Boolean(device.gatt?.connected),
      status: device.gatt?.connected ? t('Verbunden') : t('Gefunden'),
      source: 'ble'
    };
  } catch {
    return null;
  }
}

/** Android: echte Bluetooth-LE-Suche in der Nähe (auch nicht gekoppelte Lampen) */
export async function scanBleNearby(durationMs = 6000): Promise<{ ok: boolean; devices: Array<{ id: string; name: string; rssi: number }>; error?: string }> {
  if (getPlatform() !== 'android') return { ok: false, devices: [], error: t('Nur auf Android') };
  try {
    const res = await AndroidNative.scanBleDevices({ durationMs });
    return { ok: true, devices: res.devices || [] };
  } catch (err) {
    return { ok: false, devices: [], error: err instanceof Error ? err.message : t('Bluetooth-Suche fehlgeschlagen') };
  }
}

export async function openBluetoothSettings(): Promise<void> {
  const platform = getPlatform();
  if (isDesktopApp() && window.nidoNative) {
    await window.nidoNative.openBluetoothSettings();
  } else if (platform === 'android') {
    try {
      await AndroidNative.openBluetoothSettings();
    } catch {}
  }
}

/**
 * Schreibweg für Bluetooth auf Android (eine Characteristic pro Aufruf).
 * Auf Desktop/Browser läuft Bluetooth über Web Bluetooth in bleService.ts, dort gibt es `undefined`.
 */
export function androidBleWriter():
  | ((opts: { deviceId: string; serviceUuid: string; characteristicUuid: string; payloadHex: string }) => Promise<{
      ok: boolean;
      message?: string;
    }>)
  | undefined {
  if (getPlatform() !== 'android') return undefined;
  return async (opts) => {
    try {
      return await AndroidNative.writeBleCharacteristic(opts);
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : t('BLE Fehler') };
    }
  };
}

export async function discoverLanDevices(): Promise<DiscoveredHardwareDevice[]> {
  if (typeof window !== 'undefined' && window.nidoNative?.discoverLan) {
    try {
      return await window.nidoNative.discoverLan();
    } catch {
      return [];
    }
  }
  return [];
}

export async function probeDeviceByIp(ip: string) {
  if (typeof window !== 'undefined' && window.nidoNative?.probeIp) {
    try {
      return await window.nidoNative.probeIp(ip);
    } catch {
      return null;
    }
  }
  return null;
}

export async function sendUdpCommand(host: string, port: number, payload: unknown): Promise<{ ok: boolean; error?: string }> {
  if (typeof window !== 'undefined' && window.nidoNative?.sendUdp) {
    return window.nidoNative.sendUdp({ host, port, payload });
  }
  // Nur die Desktop-App kann UDP senden (Browser und Android haben dafür keinen Weg)
  return { ok: false, error: t('UDP-Steuerung (WiZ, Govee) geht nur in der Desktop-App') };
}

export async function httpRequest(req: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}): Promise<{ ok: boolean; status: number; data?: unknown; error?: string }> {
  if (typeof window !== 'undefined' && window.nidoNative?.httpRequest) {
    return window.nidoNative.httpRequest(req);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), req.timeoutMs || 5000);
  try {
    const response = await fetch(req.url, {
      method: req.method || 'GET',
      headers: req.headers,
      body: req.method && req.method !== 'GET' && req.method !== 'HEAD' ? req.body : undefined,
      signal: controller.signal
    });
    const text = await response.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { ok: response.ok, status: response.status, data, error: response.ok ? undefined : t('Gerät meldet HTTP {0}', response.status) };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return { ok: false, status: 0, error: aborted ? t('Zeitüberschreitung – Gerät antwortet nicht') : t('Nicht erreichbar') };
  } finally {
    clearTimeout(timeout);
  }
}

export async function windowAction(action: string, payload?: Record<string, unknown>): Promise<unknown> {
  if (typeof window !== 'undefined' && window.nidoNative?.windowAction) {
    return window.nidoNative.windowAction(action, payload);
  }
  if (action === 'fullscreen' && document.documentElement.requestFullscreen) {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  }
  return false;
}

export async function setCloseToAod(enabled: boolean): Promise<void> {
  if (typeof window !== 'undefined' && window.nidoNative?.setCloseToAod) {
    await window.nidoNative.setCloseToAod(enabled);
  }
}

export async function forceQuitApp(): Promise<void> {
  if (typeof window !== 'undefined' && window.nidoNative?.forceQuit) {
    await window.nidoNative.forceQuit();
  }
}

export function subscribeEnterAod(cb: () => void): () => void {
  if (typeof window !== 'undefined' && window.nidoNative?.onEnterAod) {
    return window.nidoNative.onEnterAod(cb);
  }
  return () => {};
}

export async function getSystemInfo() {
  if (typeof window !== 'undefined' && window.nidoNative?.getSystemInfo) {
    return window.nidoNative.getSystemInfo();
  }
  return {
    platform: getPlatform(),
    hostname: t('Tablet'),
    uptimeSec: 0,
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
    isFullscreen: Boolean(typeof document !== 'undefined' && document.fullscreenElement),
    isAlwaysOnTop: false
  };
}

/** Wand-Modus: hält die App im Vordergrund. Im Browser gibt es dafür keine Möglichkeit. */
export async function setKiosk(enabled: boolean): Promise<void> {
  try {
    if (getPlatform() === 'android') await AndroidNative.setKiosk({ enabled });
    else if (isDesktopApp()) await windowAction('kiosk', { value: enabled });
  } catch {}
}

export async function setAndroidOsEnabled(enabled: boolean): Promise<{ ok: boolean; enabled: boolean }> {
  if (getPlatform() === 'android') {
    try {
      return await AndroidNative.setOsEnabled({ enabled });
    } catch {
      return { ok: false, enabled };
    }
  }
  return { ok: true, enabled };
}

export async function openAndroidHomeSettings(): Promise<boolean> {
  if (getPlatform() === 'android') {
    try {
      const res = await AndroidNative.openHomeSettings();
      return res.ok;
    } catch {
      return false;
    }
  }
  return false;
}

export async function uninstallAndroidApp(): Promise<boolean> {
  if (getPlatform() === 'android') {
    try {
      const res = await AndroidNative.uninstallApp();
      return res.ok;
    } catch {
      return false;
    }
  }
  return false;
}

export async function getAndroidOsStatus(): Promise<{
  osEnabled: boolean;
  isDefaultHome: boolean;
  manufacturer: string;
  model: string;
}> {
  if (getPlatform() === 'android') {
    try {
      return await AndroidNative.getOsStatus();
    } catch {}
  }
  const p = getPlatform();
  return {
    osEnabled: true,
    isDefaultHome: p !== 'web',
    manufacturer: p === 'macos' ? t('Apple Mac') : p === 'windows' ? t('Windows Desktop') : t('Tablet'),
    model: p === 'web' ? t('Web') : t('Nido Shell')
  };
}

export async function loadPersistedState(): Promise<string | null> {
  if (typeof window !== 'undefined' && window.nidoNative?.readStorage) {
    const raw = await window.nidoNative.readStorage();
    if (raw) return raw;
  }
  try {
    return localStorage.getItem('nido_state_v1');
  } catch {
    return null;
  }
}

export async function savePersistedState(jsonStr: string): Promise<void> {
  try {
    localStorage.setItem('nido_state_v1', jsonStr);
  } catch {}
  if (typeof window !== 'undefined' && window.nidoNative?.writeStorage) {
    await window.nidoNative.writeStorage(jsonStr);
  }
}

// ---- Internet live -------------------------------------------------------------------------

/** Gesamtzahl empfangener/gesendeter Bytes der Netzwerkkarte (nur Desktop-App) */
export async function readNetCounters(): Promise<{ ok: boolean; rx: number; tx: number; at: number } | null> {
  if (typeof window !== 'undefined' && window.nidoNative?.netCounters) {
    try {
      return await window.nidoNative.netCounters();
    } catch {
      return null;
    }
  }
  return null;
}

/** Antwortzeit ins Internet in ms (Desktop: TCP-Verbindung, sonst HTTP-Anfrage) */
export async function measureLatency(): Promise<number | null> {
  if (typeof window !== 'undefined' && window.nidoNative?.pingHost) {
    try {
      const r = await window.nidoNative.pingHost('1.1.1.1');
      return r.ok ? r.ms : null;
    } catch {
      return null;
    }
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  const t0 = performance.now();
  try {
    await fetch(`https://www.gstatic.com/generate_204?t=${Date.now()}`, { mode: 'no-cors', cache: 'no-store' });
    return Math.round(performance.now() - t0);
  } catch {
    return null;
  }
}

// ---- Alexa-Brücke (Desktop-App) -----------------------------------------------------------

const ALEXA_OFF: AlexaStatus = { available: false, running: false, port: 80, ip: '', lights: 0 };

export function alexaAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.nidoNative?.alexaStart);
}

export async function alexaStart(): Promise<AlexaStatus> {
  if (!window.nidoNative?.alexaStart) return ALEXA_OFF;
  return window.nidoNative.alexaStart();
}
export async function alexaStop(): Promise<AlexaStatus> {
  if (!window.nidoNative?.alexaStop) return ALEXA_OFF;
  return window.nidoNative.alexaStop();
}
export async function alexaStatus(): Promise<AlexaStatus> {
  if (!window.nidoNative?.alexaStatus) return ALEXA_OFF;
  return window.nidoNative.alexaStatus();
}
export async function alexaSync(lights: Array<{ id: string; name: string; on: boolean; bri: number }>): Promise<void> {
  if (window.nidoNative?.alexaSync) await window.nidoNative.alexaSync(lights);
}
export function onAlexaCommand(cb: (cmd: { id: string; on?: boolean; bri?: number }) => void): () => void {
  if (window.nidoNative?.onAlexaCommand) return window.nidoNative.onAlexaCommand(cb);
  return () => {};
}

// ---- Ring (Desktop-App) -------------------------------------------------------------------

export const RING_UNAVAILABLE: RingStatus = { available: false, connected: false, cameras: [] };

export async function ringStatus(): Promise<RingStatus> {
  if (!window.nidoNative?.ringStatus) return RING_UNAVAILABLE;
  try {
    return await window.nidoNative.ringStatus();
  } catch (err) {
    return { ...RING_UNAVAILABLE, available: true, error: err instanceof Error ? err.message : 'Ring-Fehler' };
  }
}
export async function ringLogin(opts: { email?: string; password?: string; code?: string }): Promise<{ ok: boolean; needsCode?: boolean; message?: string; status?: RingStatus }> {
  if (!window.nidoNative?.ringLogin) return { ok: false, message: t('Ring geht nur in der Desktop-App') };
  return window.nidoNative.ringLogin(opts);
}
export async function ringLogout(): Promise<RingStatus> {
  if (!window.nidoNative?.ringLogout) return RING_UNAVAILABLE;
  return window.nidoNative.ringLogout();
}
export async function ringSnapshot(cameraId: string): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  if (!window.nidoNative?.ringSnapshot) return { ok: false, error: t('Ring geht nur in der Desktop-App') };
  return window.nidoNative.ringSnapshot(cameraId);
}
export async function ringLight(cameraId: string, on: boolean): Promise<{ ok: boolean; error?: string }> {
  if (!window.nidoNative?.ringLight) return { ok: false, error: t('Ring geht nur in der Desktop-App') };
  return window.nidoNative.ringLight(cameraId, on);
}
export function onRingEvent(cb: (ev: RingEvent) => void): () => void {
  if (window.nidoNative?.onRingEvent) return window.nidoNative.onRingEvent(cb);
  return () => {};
}
