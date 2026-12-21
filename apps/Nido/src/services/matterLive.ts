/**
 * Live-Status vom python-matter-server: Nach `start_listening` schickt der Server jede Änderung als Ereignis
 * (z. B. Lampe per Wandschalter aus, Schloss per Hand zu, Gerät offline). Hier wird das Abo verwaltet
 * (inkl. automatischem Wiederverbinden) und Matter-Attribute werden in App-Felder übersetzt.
 */
import { t } from '@nido/ui/lang';
import {
  CLUSTER,
  getCachedNode,
  getMatterServer,
  readAttribute,
  rememberNode,
  type MatterNode,
  type MatterServerEvent
} from './matterServerClient';
import type { SmartDevice, SmartDoor } from '../types/os';
import { kelvinToHex } from './colorUtils';

export interface MatterLiveHandlers {
  /** Ein Node hat sich geändert; `initial` = kam beim (Wieder-)Verbinden mit der vollständigen Liste */
  onNode: (node: MatterNode, initial: boolean) => void;
  /** Verbindungsstatus für die Anzeige */
  onStatus: (connected: boolean, message?: string) => void;
}

const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 60000;

export function subscribeMatterLive(serverUrl: string, handlers: MatterLiveHandlers): () => void {
  let stopped = false;
  let retryMs = RETRY_MIN_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let cleanup: Array<() => void> = [];

  const detach = () => {
    for (const fn of cleanup) fn();
    cleanup = [];
  };

  const schedule = () => {
    detach();
    if (stopped || timer) return;
    timer = setTimeout(() => {
      timer = null;
      start();
    }, retryMs);
    retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
  };

  const handleEvent = (ev: MatterServerEvent) => {
    if (ev.event === 'node_added' || ev.event === 'node_updated') {
      handlers.onNode(ev.data as MatterNode, false);
    } else if (ev.event === 'attribute_updated' && Array.isArray(ev.data)) {
      // Der Client hat den Zwischenspeicher schon aktualisiert, daraus den ganzen Node nehmen
      const node = getCachedNode(serverUrl, Number(ev.data[0]));
      if (node) handlers.onNode(node, false);
    } else if (ev.event === 'server_shutdown') {
      handlers.onStatus(false, t('Matter-Server wird heruntergefahren'));
    }
  };

  const start = async () => {
    if (stopped) return;
    const conn = getMatterServer(serverUrl);
    try {
      await conn.connect();
      if (stopped) return;
      cleanup.push(conn.onEvent(handleEvent));
      cleanup.push(
        conn.onClose((reason) => {
          if (stopped) return;
          handlers.onStatus(false, t('{0} – neuer Versuch läuft', reason));
          schedule();
        })
      );
      const nodes = await conn.send<MatterNode[]>('start_listening', {}, 30000);
      if (stopped) return;
      retryMs = RETRY_MIN_MS;
      handlers.onStatus(true);
      for (const node of nodes || []) {
        rememberNode(serverUrl, node);
        handlers.onNode(node, true);
      }
    } catch (err) {
      if (stopped) return;
      handlers.onStatus(false, err instanceof Error ? err.message : t('Matter-Server nicht erreichbar'));
      schedule();
    }
  };

  start();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
    detach();
  };
}

// ---- Matter-Attribute → App-Felder ---------------------------------------------

function hueSatToHex(hue: number, sat: number): string {
  // Matter: beide 0–254; Helligkeit (V) bleibt 1, die regelt die App separat
  const h = (hue / 254) * 6;
  const s = sat / 254;
  const i = Math.floor(h) % 6;
  const f = h - Math.floor(h);
  const p = 1 - s;
  const q = 1 - s * f;
  const it = 1 - s * (1 - f);
  const [r, g, b] = [
    [1, it, p],
    [q, 1, p],
    [p, 1, it],
    [p, q, 1],
    [it, p, 1],
    [1, p, q]
  ][i];
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Welche Felder eines Geräts sich aus dem aktuellen Node ergeben (nur was das Gerät auch meldet) */
export function deviceStateFromNode(node: MatterNode, device: SmartDevice): Partial<SmartDevice> {
  const attrs = node.attributes || {};
  const patch: Partial<SmartDevice> = { online: node.available };

  const onOff = readAttribute<boolean>(attrs, CLUSTER.ON_OFF, 0);
  if (typeof onOff === 'boolean') patch.isOn = onOff;

  const level = readAttribute<number | null>(attrs, CLUSTER.LEVEL_CONTROL, 0); // CurrentLevel 0–254
  if (typeof level === 'number') patch.brightness = Math.max(1, Math.round((level / 254) * 100));

  // ColorMode (0x0008) = 0 heißt Hue/Saturation aktiv
  const colorMode = readAttribute<number>(attrs, CLUSTER.COLOR_CONTROL, 8);
  const hue = readAttribute<number>(attrs, CLUSTER.COLOR_CONTROL, 0);
  const sat = readAttribute<number>(attrs, CLUSTER.COLOR_CONTROL, 1);
  if (colorMode === 0 && typeof hue === 'number' && typeof sat === 'number') {
    patch.color = hueSatToHex(hue, sat);
    patch.colorMode = 'color';
  }
  const mireds = readAttribute<number>(attrs, CLUSTER.COLOR_CONTROL, 7); // ColorTemperatureMireds
  if (colorMode === 2 && typeof mireds === 'number' && mireds > 0) {
    patch.colorTemp = Math.round(1000000 / mireds);
    patch.color = kelvinToHex(patch.colorTemp);
    patch.colorMode = 'temp';
  }

  // WindowCovering: CurrentPositionLiftPercent100ths (0x000E), Matter 0 = offen → App 100 = offen
  const lift = readAttribute<number | null>(attrs, CLUSTER.WINDOW_COVERING, 14);
  if (typeof lift === 'number') {
    patch.positionPct = Math.round(100 - lift / 100);
    if (device.category === 'blinds') patch.isOn = patch.positionPct > 0;
  }

  // Thermostat: LocalTemperature (0x0000) und OccupiedHeatingSetpoint (0x0012), beide in 1/100 °C
  const localTemp = readAttribute<number | null>(attrs, CLUSTER.THERMOSTAT, 0);
  if (typeof localTemp === 'number') patch.measuredTemp = localTemp / 100;
  const setpoint = readAttribute<number>(attrs, CLUSTER.THERMOSTAT, 18);
  if (typeof setpoint === 'number') patch.targetTemp = setpoint / 100;

  return patch;
}

/** LockState (0x0000): 1 = verriegelt, 2 = entriegelt, 3 = Falle gezogen; DoorState (0x0003): 0 = offen, 1 = zu */
export function doorStateFromNode(node: MatterNode): Partial<SmartDoor> {
  const attrs = node.attributes || {};
  const patch: Partial<SmartDoor> = { online: node.available };
  const lockState = readAttribute<number | null>(attrs, CLUSTER.DOOR_LOCK, 0);
  if (lockState === 1) {
    patch.locked = true;
    patch.latchOpen = false;
  } else if (lockState === 2) {
    patch.locked = false;
    patch.latchOpen = false;
  } else if (lockState === 3) {
    patch.locked = false;
    patch.latchOpen = true;
  }
  const doorState = readAttribute<number | null>(attrs, CLUSTER.DOOR_LOCK, 3);
  if (doorState === 0) patch.doorSensor = 'open';
  else if (doorState === 1) patch.doorSensor = 'closed';
  // PowerSource-Cluster (47) BatPercentRemaining (0x000C) in halben Prozent
  const battery = readAttribute<number | null>(attrs, 47, 12);
  if (typeof battery === 'number') patch.batteryPct = Math.round(battery / 2);
  return patch;
}
