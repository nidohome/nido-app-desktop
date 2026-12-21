import { t } from '@nido/ui/lang';
import { httpRequest } from './nativeBridge';
import type { SmartDevice } from '../types/os';

export interface DiscoveredHueBridge {
  id: string;
  internalipaddress: string;
}

function hexToHueSat(hex: string): { hue: number; sat: number } {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return {
    hue: Math.round(h * 65535),
    sat: Math.round(s * 254)
  };
}

export async function discoverBridges(): Promise<DiscoveredHueBridge[]> {
  const res = await httpRequest({
    url: 'https://discovery.meethue.com/',
    method: 'GET',
    timeoutMs: 5000
  });
  if (!res.ok || !Array.isArray(res.data)) return [];
  return res.data.filter((item): item is DiscoveredHueBridge => Boolean(item && item.internalipaddress));
}

export async function pairBridge(ip: string): Promise<{ ok: boolean; username?: string; message: string }> {
  const cleanIp = ip.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!cleanIp) return { ok: false, message: t('Bitte Bridge IP angeben') };
  const res = await httpRequest({
    url: `http://${cleanIp}/api`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ devicetype: 'nido#tablet' }),
    timeoutMs: 5000
  });
  if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) {
    return { ok: false, message: res.error || t('Bridge nicht erreichbar') };
  }
  const entry = res.data[0] as { success?: { username: string }; error?: { type: number; description: string } };
  if (entry.success?.username) {
    return { ok: true, username: entry.success.username, message: t('Bridge gekoppelt') };
  }
  if (entry.error?.type === 101) {
    return { ok: false, message: t('Bitte Link-Taste auf der Hue Bridge drücken und erneut versuchen') };
  }
  return { ok: false, message: entry.error?.description || t('Kopplung fehlgeschlagen') };
}

export async function fetchHueLights(ip: string, username: string, defaultRoomId: string): Promise<SmartDevice[]> {
  const cleanIp = ip.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const res = await httpRequest({
    url: `http://${cleanIp}/api/${username}/lights`,
    method: 'GET',
    timeoutMs: 5000
  });
  if (!res.ok || !res.data || typeof res.data !== 'object' || Array.isArray(res.data)) {
    return [];
  }
  const lightsRecord = res.data as Record<
    string,
    {
      name?: string;
      type?: string;
      state?: {
        on?: boolean;
        bri?: number;
        ct?: number;
        hue?: number;
        sat?: number;
      };
    }
  >;
  return Object.entries(lightsRecord).map(([lightId, info]) => {
    const isColor = Boolean(info.type && info.type.toLowerCase().includes('color'));
    const bri = info.state?.bri ?? 200;
    return {
      id: `hue-${lightId}`,
      name: info.name || t('Hue Lampe {0}', lightId),
      roomId: defaultRoomId,
      category: 'light',
      brand: 'Philips Hue',
      protocol: 'hue',
      isOn: Boolean(info.state?.on),
      online: true,
      matterSupported: true,
      brightness: Math.max(1, Math.min(100, Math.round((bri / 254) * 100))),
      color: isColor ? '#ffba66' : '#ffe3b3',
      colorTemp: info.state?.ct ? Math.round(1000000 / info.state.ct) : 3200,
      targetTemp: 21,
      favorite: true,
      hueLightId: lightId
    };
  });
}

export async function updateHueLight(
  ip: string,
  username: string,
  lightId: string,
  patch: { isOn?: boolean; brightness?: number; color?: string; colorTemp?: number }
): Promise<{ ok: boolean; error?: string }> {
  const cleanIp = ip.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const payload: Record<string, unknown> = {};
  if (typeof patch.isOn === 'boolean') payload.on = patch.isOn;
  if (typeof patch.brightness === 'number') {
    payload.bri = Math.max(1, Math.min(254, Math.round((patch.brightness / 100) * 254)));
  }
  if (patch.color) {
    const { hue, sat } = hexToHueSat(patch.color);
    payload.hue = hue;
    payload.sat = sat;
  } else if (typeof patch.colorTemp === 'number') {
    payload.ct = Math.max(153, Math.min(500, Math.round(1000000 / Math.max(2000, patch.colorTemp))));
  }
  const res = await httpRequest({
    url: `http://${cleanIp}/api/${username}/lights/${lightId}/state`,
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    timeoutMs: 4000
  });
  return { ok: res.ok, error: res.error };
}
