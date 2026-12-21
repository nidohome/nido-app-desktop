import { t } from '@nido/ui/lang';
import { httpRequest } from './nativeBridge';
import {
  CLUSTER,
  MatterServerError,
  findEndpoint,
  getMatterServer,
  getNode,
  isWebSocketUrl,
  readAttribute,
  rememberNode,
  type MatterNode,
  type MatterServerInfo
} from './matterServerClient';
import type { DeviceCategory } from '../types/os';

export interface ParsedMatterCode {
  valid: boolean;
  mode: 'qr' | 'manual';
  formattedCode: string;
  /** Setup-Passcode (8-stellig), so wie er auch auf dem Gerät steht */
  pin: string;
  /** QR-Code: voller 12-Bit-Discriminator, Zahlencode: nur die oberen 4 Bit („short discriminator“) */
  discriminator: string;
  vendorId?: number;
  productId?: number;
  error?: string;
}

const BASE38 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-.';

// Matter-QR-Inhalt („MT:...“) ist Base38: je 5 Zeichen = 3 Byte, 4 Zeichen = 2 Byte, 2 Zeichen = 1 Byte
function base38Decode(text: string): number[] | null {
  const bytes: number[] = [];
  let i = 0;
  while (i < text.length) {
    const remaining = text.length - i;
    const chunkLen = remaining >= 5 ? 5 : remaining === 4 ? 4 : remaining === 2 ? 2 : -1;
    if (chunkLen < 0) return null;
    const byteCount = chunkLen === 5 ? 3 : chunkLen === 4 ? 2 : 1;
    let value = 0;
    for (let j = chunkLen - 1; j >= 0; j--) {
      const v = BASE38.indexOf(text[i + j]);
      if (v < 0) return null;
      value = value * 38 + v;
    }
    for (let b = 0; b < byteCount; b++) {
      bytes.push(value % 256);
      value = Math.floor(value / 256);
    }
    i += chunkLen;
  }
  return bytes;
}

function readBits(bytes: number[], offset: number, count: number): number {
  let out = 0;
  for (let k = 0; k < count; k++) {
    const bit = offset + k;
    const set = (bytes[bit >> 3] >> (bit & 7)) & 1;
    out += set * 2 ** k;
  }
  return out;
}

// Verhoeff-Prüfziffer, wie sie die letzte Stelle des Matter-Zahlencodes nutzt
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

function verhoeffValid(digits: string): boolean {
  let c = 0;
  const rev = digits.split('').reverse();
  for (let i = 0; i < rev.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][Number(rev[i])]];
  }
  return c === 0;
}

// Passcodes, die laut Matter-Spezifikation nicht erlaubt sind
const INVALID_PASSCODES = new Set([
  0, 11111111, 22222222, 33333333, 44444444, 55555555, 66666666, 77777777, 88888888, 99999999, 12345678, 87654321
]);

function invalid(mode: 'qr' | 'manual', formattedCode: string, error: string): ParsedMatterCode {
  return { valid: false, mode, formattedCode, pin: '', discriminator: '', error };
}

/**
 * Liest Matter-Kopplungscodes nach Matter-Spezifikation (Kap. 5.1) aus:
 * QR-Inhalt „MT:…“ sowie den 11- bzw. 21-stelligen Zahlencode inkl. Prüfziffer.
 */
export function parseMatterCode(raw: string): ParsedMatterCode {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, mode: 'manual', formattedCode: '', pin: '', discriminator: '' };
  }

  if (/^MT:/i.test(trimmed)) {
    // Mehrere Geräte in einem QR-Code sind mit „*“ getrennt, wir nehmen das erste
    const payload = trimmed.slice(3).toUpperCase().split('*')[0];
    const formattedCode = `MT:${payload}`;
    const bytes = base38Decode(payload);
    if (!bytes || bytes.length < 11) return invalid('qr', formattedCode, t('QR-Inhalt ist kein gültiger Matter-Code'));
    const version = readBits(bytes, 0, 3);
    const vendorId = readBits(bytes, 3, 16);
    const productId = readBits(bytes, 19, 16);
    const discriminator = readBits(bytes, 45, 12);
    const passcode = readBits(bytes, 57, 27);
    if (version !== 0) return invalid('qr', formattedCode, t('Unbekannte Matter-QR-Version'));
    if (passcode < 1 || passcode > 99999998 || INVALID_PASSCODES.has(passcode)) {
      return invalid('qr', formattedCode, t('QR-Code enthält keinen gültigen Passcode'));
    }
    return {
      valid: true,
      mode: 'qr',
      formattedCode,
      pin: String(passcode).padStart(8, '0'),
      discriminator: String(discriminator),
      vendorId,
      productId
    };
  }

  const digits = trimmed.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits) || (digits.length !== 11 && digits.length !== 21)) {
    return invalid('manual', trimmed, t('Erwartet: 11- oder 21-stelliger Zahlencode oder QR-Inhalt „MT:…“'));
  }
  const formattedCode =
    digits.length === 11
      ? `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7, 11)}`
      : `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7, 11)}-${digits.slice(11, 16)}-${digits.slice(16, 21)}`;
  if (!verhoeffValid(digits)) return invalid('manual', formattedCode, t('Prüfziffer stimmt nicht – bitte Code kontrollieren'));

  const chunk1 = Number(digits.slice(0, 1));
  const chunk2 = Number(digits.slice(1, 6));
  const chunk3 = Number(digits.slice(6, 10));
  const hasVidPid = (chunk1 & 0b100) !== 0;
  if (hasVidPid !== (digits.length === 21)) {
    return invalid('manual', formattedCode, t('Codelänge passt nicht zum Inhalt'));
  }
  const shortDiscriminator = ((chunk1 & 0b11) << 2) | (chunk2 >> 14);
  const passcode = (chunk2 & 0x3fff) + chunk3 * 2 ** 14;
  if (passcode < 1 || passcode > 99999998 || INVALID_PASSCODES.has(passcode)) {
    return invalid('manual', formattedCode, t('Code enthält keinen gültigen Passcode'));
  }
  return {
    valid: true,
    mode: 'manual',
    formattedCode,
    pin: String(passcode).padStart(8, '0'),
    discriminator: String(shortDiscriminator),
    vendorId: hasVidPid ? Number(digits.slice(10, 15)) : undefined,
    productId: hasVidPid ? Number(digits.slice(15, 20)) : undefined
  };
}

export interface CommissionResult {
  ok: boolean;
  nodeId: string;
  controllerConnected: boolean;
  message: string;
  /** Vom Gerät gemeldete Infos (nur beim python-matter-server) */
  productName?: string;
  vendorName?: string;
  isOn?: boolean;
  brightness?: number;
}

function httpBaseOf(url: string): string {
  return url
    .trim()
    .replace(/^ws:\/\//i, 'http://')
    .replace(/^wss:\/\//i, 'https://')
    .replace(/\/ws\/?$/i, '');
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** Verbindung testen und Server-Infos holen (für die Einstellungen) */
export async function testMatterController(
  controllerUrl: string
): Promise<{ ok: boolean; message: string; info?: MatterServerInfo }> {
  if (!isWebSocketUrl(controllerUrl)) {
    return { ok: false, message: t('Statusabfrage geht nur mit python-matter-server (ws://…/ws)') };
  }
  try {
    const info = await getMatterServer(controllerUrl).connect();
    return { ok: true, message: t('Verbunden · SDK {0} · Schema {1}', info.sdk_version, info.schema_version), info };
  } catch (err) {
    return { ok: false, message: errorText(err, t('Matter-Server nicht erreichbar')) };
  }
}

async function commissionViaMatterServer(controllerUrl: string, code: string, ip?: string): Promise<CommissionResult> {
  const server = getMatterServer(controllerUrl);
  let info: MatterServerInfo;
  try {
    info = await server.connect();
  } catch (err) {
    return { ok: false, nodeId: '', controllerConnected: false, message: errorText(err, t('Matter-Server nicht erreichbar')) };
  }

  // Ohne Bluetooth bzw. ohne WLAN-/Thread-Zugangsdaten auf dem Server kann er nur Geräte koppeln,
  // die schon im Netzwerk sind (z. B. bereits in Apple Home / Google Home und dort „mit weiterem Controller teilen“).
  const canUseBle = info.bluetooth_enabled && (info.wifi_credentials_set || info.thread_credentials_set);
  try {
    const node = await server.send<MatterNode>(
      ip ? 'commission_on_network' : 'commission_with_code',
      ip ? { setup_pin_code: Number(parseMatterCode(code).pin), ip_addr: ip } : { code, network_only: !canUseBle },
      180000
    );
    rememberNode(controllerUrl, node);
    const attrs = node.attributes || {};
    const productName =
      readAttribute<string>(attrs, CLUSTER.BASIC_INFORMATION, 5, 0) || // NodeLabel
      readAttribute<string>(attrs, CLUSTER.BASIC_INFORMATION, 3, 0); // ProductName
    const vendorName = readAttribute<string>(attrs, CLUSTER.BASIC_INFORMATION, 1, 0);
    const onOff = readAttribute<boolean>(attrs, CLUSTER.ON_OFF, 0);
    const level = readAttribute<number>(attrs, CLUSTER.LEVEL_CONTROL, 0); // CurrentLevel 0–254
    return {
      ok: true,
      nodeId: String(node.node_id),
      controllerConnected: true,
      message: t('Gekoppelt als Matter Node {0}{1}', node.node_id, productName ? ` (${productName})` : ''),
      productName: productName || undefined,
      vendorName: vendorName || undefined,
      isOn: typeof onOff === 'boolean' ? onOff : undefined,
      brightness: typeof level === 'number' ? Math.max(1, Math.round((level / 254) * 100)) : undefined
    };
  } catch (err) {
    let message = errorText(err, t('Kopplung fehlgeschlagen'));
    if (!canUseBle) {
      message += t(' · Hinweis: Der Server hat kein Bluetooth bzw. keine WLAN-/Thread-Daten, er kann nur Geräte koppeln, die schon im Netzwerk sind.');
    }
    return { ok: false, nodeId: '', controllerConnected: true, message };
  }
}

export async function commissionMatterDevice(opts: {
  code: string;
  controllerUrl: string;
  ip?: string;
  demoMode?: boolean;
}): Promise<CommissionResult> {
  const parsed = parseMatterCode(opts.code);
  if (!parsed.valid) {
    return { ok: false, nodeId: '', controllerConnected: false, message: parsed.error || t('Ungültiger Matter-Code') };
  }

  if (opts.demoMode) {
    return {
      ok: true,
      nodeId: `demo-${Date.now().toString(36)}`,
      controllerConnected: false,
      message: t('Demo: Gerät angelegt (Discriminator {0}), nicht wirklich gekoppelt', parsed.discriminator)
    };
  }

  if (isWebSocketUrl(opts.controllerUrl)) {
    // Zahlencodes nur als Ziffern schicken, QR-Inhalt unverändert
    const code = parsed.mode === 'manual' ? parsed.formattedCode.replace(/-/g, '') : parsed.formattedCode;
    return commissionViaMatterServer(opts.controllerUrl, code, opts.ip?.trim() || undefined);
  }

  // Eigene HTTP-Brücke (http://…): POST /api/commission
  const httpBase = httpBaseOf(opts.controllerUrl);
  if (!httpBase.startsWith('http')) {
    return {
      ok: false,
      nodeId: '',
      controllerConnected: false,
      message: t('Kein Matter-Controller eingestellt (Einstellungen → Matter, Hue & PIN)')
    };
  }

  // Koppeln dauert bei echten Geräten oft 30–90 s (Thread, Attestation), daher großzügiges Timeout
  const res = await httpRequest({
    url: `${httpBase}/api/commission`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: parsed.formattedCode, ip: opts.ip || undefined }),
    timeoutMs: 120000
  });
  if (!res.ok) {
    return {
      ok: false,
      nodeId: '',
      controllerConnected: res.status !== 0,
      message:
        res.status === 0
          ? t('Matter-Controller unter {0} nicht erreichbar', httpBase)
          : t('Controller hat die Kopplung abgelehnt (HTTP {0})', res.status)
    };
  }

  // Die echte Node-ID kommt vom Controller; ohne sie könnten wir das Gerät später nicht ansprechen
  const data = (res.data && typeof res.data === 'object' ? res.data : {}) as Record<string, unknown>;
  const rawNodeId = data.nodeId ?? data.node_id;
  if (rawNodeId === undefined || rawNodeId === null || rawNodeId === '') {
    return { ok: false, nodeId: '', controllerConnected: true, message: t('Controller hat keine Node-ID zurückgegeben') };
  }
  return {
    ok: true,
    nodeId: String(rawNodeId),
    controllerConnected: true,
    message: t('Gekoppelt als Matter Node {0}', String(rawNodeId))
  };
}

// ---- Befehle über den python-matter-server ------------------------------------

type CommandResult = { ok: boolean; error?: string };

const NO_TRANSITION = { transitionTime: 0, optionsMask: 0, optionsOverride: 0 };

function parseNodeId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

function hexToHueSat(hex: string): { hue: number; saturation: number } {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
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
  // Matter: Hue und Saturation jeweils 0–254
  return { hue: Math.round(h * 254), saturation: Math.round(s * 254) };
}

async function invoke(
  serverUrl: string,
  nodeId: number,
  endpointId: number,
  clusterId: number,
  commandName: string,
  payload: Record<string, unknown> = {},
  timedRequest = false
) {
  await getMatterServer(serverUrl).send(
    'device_command',
    {
      node_id: nodeId,
      endpoint_id: endpointId,
      cluster_id: clusterId,
      command_name: commandName,
      payload,
      ...(timedRequest ? { timed_request_timeout_ms: 10000 } : {})
    },
    20000
  );
}

function requireEndpoint(attrs: Record<string, unknown>, clusterId: number, what: string): number {
  const ep = findEndpoint(attrs, clusterId);
  if (ep === null) throw new MatterServerError(t('Gerät unterstützt kein {0}', what));
  return ep;
}

export async function sendMatterDeviceCommand(
  serverUrl: string,
  device: { matterNodeId?: string; category: DeviceCategory },
  state: {
    isOn: boolean;
    changed: { isOn?: boolean; brightness?: number; color?: string; colorTemp?: number; targetTemp?: number; positionPct?: number };
  }
): Promise<CommandResult> {
  const nodeId = parseNodeId(device.matterNodeId);
  if (nodeId === null) return { ok: false, error: t('Keine gültige Matter-Node-ID (Gerät neu koppeln)') };
  try {
    const node = await getNode(serverUrl, nodeId);
    if (!node.available) return { ok: false, error: t('Gerät ist laut Matter-Server offline') };
    const attrs = node.attributes || {};
    const c = { ...state.changed };
    // Rollos haben in Matter kein An/Aus: „an“ = öffnen, „aus“ = schließen
    if (device.category === 'blinds' && c.positionPct === undefined && c.isOn !== undefined) {
      c.positionPct = c.isOn ? 100 : 0;
    }

    if (c.positionPct !== undefined) {
      const ep = requireEndpoint(attrs, CLUSTER.WINDOW_COVERING, 'Rollo-Steuerung');
      // App: 100 = ganz offen. Matter: 0 % = ganz offen, 100 % = geschlossen (in 1/100 %)
      await invoke(serverUrl, nodeId, ep, CLUSTER.WINDOW_COVERING, 'GoToLiftPercentage', {
        liftPercent100thsValue: Math.round((100 - c.positionPct) * 100)
      });
      return { ok: true };
    }

    if (c.targetTemp !== undefined) {
      const ep = requireEndpoint(attrs, CLUSTER.THERMOSTAT, t('Thermostat'));
      // OccupiedHeatingSetpoint (0x0012) in 1/100 °C
      await getMatterServer(serverUrl).send('write_attribute', {
        node_id: nodeId,
        attribute_path: `${ep}/${CLUSTER.THERMOSTAT}/18`,
        value: Math.round(c.targetTemp * 100)
      });
      return { ok: true };
    }

    if (!state.isOn) {
      const ep = requireEndpoint(attrs, CLUSTER.ON_OFF, 'An/Aus');
      await invoke(serverUrl, nodeId, ep, CLUSTER.ON_OFF, 'Off');
      return { ok: true };
    }

    // Erst einschalten (Helligkeit setzen schaltet gleich mit ein), danach Farbe
    const levelEp = findEndpoint(attrs, CLUSTER.LEVEL_CONTROL);
    if (c.brightness !== undefined && levelEp !== null) {
      await invoke(serverUrl, nodeId, levelEp, CLUSTER.LEVEL_CONTROL, 'MoveToLevelWithOnOff', {
        level: Math.max(1, Math.min(254, Math.round((c.brightness / 100) * 254))),
        ...NO_TRANSITION
      });
    } else {
      const ep = requireEndpoint(attrs, CLUSTER.ON_OFF, 'An/Aus');
      await invoke(serverUrl, nodeId, ep, CLUSTER.ON_OFF, 'On');
    }

    const colorEp = findEndpoint(attrs, CLUSTER.COLOR_CONTROL);
    if (c.color && colorEp !== null) {
      await invoke(serverUrl, nodeId, colorEp, CLUSTER.COLOR_CONTROL, 'MoveToHueAndSaturation', {
        ...hexToHueSat(c.color),
        ...NO_TRANSITION
      });
    } else if (c.colorTemp && colorEp !== null) {
      await invoke(serverUrl, nodeId, colorEp, CLUSTER.COLOR_CONTROL, 'MoveToColorTemperature', {
        colorTemperatureMireds: Math.round(1000000 / Math.max(1000, c.colorTemp)),
        ...NO_TRANSITION
      });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorText(err, t('Matter-Befehl fehlgeschlagen')) };
  }
}

export async function sendMatterDoorCommand(
  serverUrl: string,
  door: { matterNodeId?: string },
  action: 'unlock' | 'lock' | 'latch'
): Promise<CommandResult> {
  const nodeId = parseNodeId(door.matterNodeId);
  if (nodeId === null) return { ok: false, error: t('Keine gültige Matter-Node-ID (Schloss neu koppeln)') };
  try {
    const node = await getNode(serverUrl, nodeId);
    if (!node.available) return { ok: false, error: t('Schloss ist laut Matter-Server offline') };
    const attrs = node.attributes || {};
    const ep = requireEndpoint(attrs, CLUSTER.DOOR_LOCK, t('Türschloss'));
    // FeatureMap (0xFFFC) Bit 12 = „Unbolting“: Dann zieht UnlockDoor die Falle, UnboltDoor öffnet nur den Riegel
    const featureMap = Number(attrs[`${ep}/${CLUSTER.DOOR_LOCK}/65532`] ?? 0);
    const supportsUnbolt = (featureMap & (1 << 12)) !== 0;
    const command =
      action === 'lock' ? 'LockDoor' : action === 'latch' ? 'UnlockDoor' : supportsUnbolt ? 'UnboltDoor' : 'UnlockDoor';
    // Schloss-Befehle verlangen in Matter eine „timed interaction“
    await invoke(serverUrl, nodeId, ep, CLUSTER.DOOR_LOCK, command, {}, true);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorText(err, t('Matter-Befehl fehlgeschlagen')) };
  }
}
