import { t } from '@nido/ui/lang';
import { androidBleWriter, httpRequest, sendUdpCommand } from './nativeBridge';
import { sendBleDeviceState } from './bleService';
import { updateHueLight } from './hueService';
import { sendMatterDeviceCommand, sendMatterDoorCommand } from './matterService';
import { isWebSocketUrl } from './matterServerClient';
import type { HueConfig, SmartDevice, SmartDoor } from '../types/os';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16) || 255,
    g: parseInt(clean.slice(2, 4), 16) || 255,
    b: parseInt(clean.slice(4, 6), 16) || 255
  };
}

function interpolateTemplate(
  raw: string,
  vars: { brightness: number; color: string; state: string; targetTemp: number; positionPct: number }
): string {
  return raw
    .replace(/\{brightness\}/g, String(vars.brightness))
    .replace(/\{color\}/g, encodeURIComponent(vars.color))
    .replace(/\{state\}/g, vars.state)
    .replace(/\{temp\}/g, String(vars.targetTemp))
    .replace(/\{position\}/g, String(vars.positionPct));
}

type CommandResult = { ok: boolean; error?: string };

const NOT_CONFIGURED = t('Keine Steuerung eingerichtet (IP, Token oder URL fehlt)');

// Basis-URL einer eigenen HTTP-Brücke (ws://-Adressen gehen vorher an den python-matter-server)
function matterBase(url?: string): string {
  return (url || '').trim().replace(/\/+$/, '');
}

function parseHeaders(raw?: string): Record<string, string> | undefined {
  if (!raw || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, string>;
  } catch {}
  return undefined;
}

export async function dispatchDeviceCommand(
  device: SmartDevice,
  nextState: {
    isOn?: boolean;
    brightness?: number;
    color?: string;
    colorTemp?: number;
    targetTemp?: number;
    positionPct?: number;
    volume?: number;
  },
  hue: HueConfig,
  matterControllerUrl?: string
): Promise<CommandResult> {
  const isOn = nextState.isOn ?? device.isOn;
  const brightness = nextState.brightness ?? device.brightness;
  const color = nextState.color ?? device.color;
  const positionPct = nextState.positionPct ?? device.positionPct ?? 100;

  if (device.protocol === 'hue') {
    if (!hue.connected || !hue.bridgeIp || !hue.username || !device.hueLightId) {
      return { ok: false, error: t('Hue Bridge nicht verbunden') };
    }
    return updateHueLight(hue.bridgeIp, hue.username, device.hueLightId, nextState);
  }

  if (device.protocol === 'matter' || device.matterNodeId) {
    // python-matter-server (ws://…/ws) direkt per WebSocket
    if (matterControllerUrl && isWebSocketUrl(matterControllerUrl)) {
      return sendMatterDeviceCommand(matterControllerUrl, device, { isOn, changed: nextState });
    }
    // sonst eigene HTTP-Brücke (http://…): POST /api/command
    const base = matterBase(matterControllerUrl);
    if (base.startsWith('http')) {
      return httpRequest({
        url: `${base}/api/command`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId: device.matterNodeId || device.id,
          on: isOn,
          brightness,
          color,
          targetTemp: nextState.targetTemp ?? device.targetTemp,
          positionPct
        }),
        timeoutMs: 3000
      });
    }
    return { ok: false, error: t('Kein Matter-Controller eingestellt') };
  }

  if (device.protocol === 'wiz-udp' && device.ip) {
    // WiZ kann Weißtöne direkt (temp 2200–6500 K), sonst RGB
    const useTemp = nextState.colorTemp !== undefined && !nextState.color;
    const rgb = hexToRgb(color);
    return sendUdpCommand(device.ip, 38899, {
      id: 1,
      method: 'setPilot',
      params: useTemp
        ? { state: isOn, dimming: Math.max(10, brightness), temp: Math.max(2200, Math.min(6500, nextState.colorTemp!)) }
        : { state: isOn, dimming: Math.max(10, brightness), r: rgb.r, g: rgb.g, b: rgb.b }
    });
  }

  if (device.protocol === 'govee-udp' && device.ip) {
    const turn = await sendUdpCommand(device.ip, 4003, {
      msg: { cmd: 'turn', data: { value: isOn ? 1 : 0 } }
    });
    if (!turn.ok || !isOn) return turn;
    const rgb = hexToRgb(color);
    const bri = await sendUdpCommand(device.ip, 4003, {
      msg: { cmd: 'brightness', data: { value: brightness } }
    });
    if (!bri.ok) return bri;
    const kelvin = nextState.colorTemp !== undefined && !nextState.color ? nextState.colorTemp : 0;
    return sendUdpCommand(device.ip, 4003, {
      msg: { cmd: 'colorwc', data: { color: kelvin ? { r: 255, g: 255, b: 255 } : rgb, colorTemInKelvin: kelvin } }
    });
  }

  if (device.protocol === 'nanoleaf' && device.ip && device.token) {
    return httpRequest({
      url: `http://${device.ip}:16021/api/v1/${device.token}/state`,
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ on: { value: isOn }, brightness: { value: brightness } }),
      timeoutMs: 3500
    });
  }

  if (device.protocol === 'shelly' && device.ip) {
    if (device.category === 'blinds') {
      return httpRequest({
        url: `http://${device.ip}/rpc/Cover.GoToPosition?id=0&pos=${positionPct}`,
        method: 'GET',
        timeoutMs: 3500
      });
    }
    return httpRequest({
      url: `http://${device.ip}/rpc/Switch.Set?id=0&on=${isOn ? 'true' : 'false'}`,
      method: 'GET',
      timeoutMs: 3500
    });
  }

  if (device.protocol === 'sonoff' && device.ip) {
    return httpRequest({
      url: `http://${device.ip}:8081/zeroconf/switch`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceid: '', data: { switch: isOn ? 'on' : 'off' } }),
      timeoutMs: 3500
    });
  }

  if (device.protocol === 'philips-tv' && device.ip) {
    return httpRequest({
      url: `http://${device.ip}:1925/6/powerstate`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ powerstate: isOn ? 'On' : t('Standby') }),
      timeoutMs: 3500
    });
  }

  if (device.protocol === 'http' && device.httpConfig) {
    const rawUrl = isOn
      ? device.httpConfig.onUrl || device.httpConfig.toggleUrl || ''
      : device.httpConfig.offUrl || device.httpConfig.toggleUrl || '';
    if (!rawUrl.trim()) return { ok: false, error: isOn ? t('Keine Einschalt-URL hinterlegt') : t('Keine Ausschalt-URL hinterlegt') };
    const vars = {
      brightness,
      color,
      state: isOn ? 'on' : 'off',
      targetTemp: nextState.targetTemp ?? device.targetTemp,
      positionPct
    };
    const url = interpolateTemplate(rawUrl.trim(), vars);
    const body = device.httpConfig.body ? interpolateTemplate(device.httpConfig.body, vars) : undefined;
    return httpRequest({
      url,
      method: device.httpConfig.method || 'GET',
      headers: parseHeaders(device.httpConfig.headers),
      body,
      timeoutMs: 4500
    });
  }

  if (device.protocol === 'bluetooth') {
    if (!device.bluetoothConfig?.deviceId) return { ok: false, error: t('Kein Bluetooth-Gerät gekoppelt') };
    return sendBleDeviceState(device.bluetoothConfig, { isOn, changed: nextState }, androidBleWriter());
  }

  // Früher stand hier `return { ok: true }`: Die Oberfläche zeigte dann „an“, obwohl nichts gesendet wurde.
  return { ok: false, error: NOT_CONFIGURED };
}

export async function dispatchDoorCommand(
  door: SmartDoor,
  action: 'unlock' | 'lock' | 'latch',
  matterControllerUrl?: string
): Promise<CommandResult> {
  if (door.protocol === 'nuki' && door.ip) {
    const code = action === 'latch' ? 3 : action === 'unlock' ? 1 : 2;
    const tokenPart = door.token ? `&token=${encodeURIComponent(door.token)}` : '';
    const idPart = door.lockId ? `&nukiId=${encodeURIComponent(door.lockId)}` : '';
    return httpRequest({
      url: `http://${door.ip}:8080/lockAction?action=${code}${idPart}${tokenPart}`,
      method: 'GET',
      timeoutMs: 5000
    });
  }

  if (door.protocol === 'tedee' && door.ip) {
    const op = action === 'latch' ? 'pull' : action === 'unlock' ? 'open' : 'close';
    return httpRequest({
      url: `http://${door.ip}/v1.0/lock/${op}`,
      method: 'POST',
      headers: door.token ? { Authorization: `Bearer ${door.token}` } : undefined,
      timeoutMs: 5000
    });
  }

  if (door.protocol === 'matter' || door.matterNodeId) {
    if (matterControllerUrl && isWebSocketUrl(matterControllerUrl)) {
      return sendMatterDoorCommand(matterControllerUrl, door, action);
    }
    const base = matterBase(matterControllerUrl);
    if (base.startsWith('http')) {
      return httpRequest({
        url: `${base}/api/lock`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId: door.matterNodeId || door.id, action }),
        timeoutMs: 4000
      });
    }
    return { ok: false, error: t('Kein Matter-Controller eingestellt') };
  }

  if (door.protocol === 'http') {
    const url =
      action === 'latch'
        ? door.latchUrl || door.unlockUrl
        : action === 'unlock'
          ? door.unlockUrl
          : door.lockUrl;
    if (!url || !url.trim()) return { ok: false, error: t('Für diese Aktion ist keine URL hinterlegt') };
    return httpRequest({
      url: url.trim(),
      method: door.method || 'POST',
      timeoutMs: 5000
    });
  }

  if (door.protocol === 'bluetooth') {
    // Früher wurden hier Texte wie „UNLOCK“ an eine unbekannte Characteristic geschickt, das versteht kein Schloss.
    // Echte Bluetooth-Schlösser (Nuki, tedee …) brauchen verschlüsselte, herstellerspezifische Protokolle.
    return { ok: false, error: t('Bluetooth-Schlösser werden noch nicht unterstützt – bitte Bridge/Matter/WLAN nutzen') };
  }

  // Gerade beim Schloss darf die App nie „offen“ anzeigen, wenn gar kein Befehl rausging.
  return { ok: false, error: NOT_CONFIGURED };
}
