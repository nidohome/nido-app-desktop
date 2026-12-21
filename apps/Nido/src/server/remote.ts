import { t } from '@nido/ui/lang';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { DeviceCommand, DeviceType, NidoDevice, Scene } from '@nido/shared';
import { nido } from '@nido/shared/client';
import { attempt, control, lockCommand, toast, useNido } from '@nido/ui/store';
import { kelvinToHex } from '../services/colorUtils';
import type { DeviceCategory, DoorLogEntry, Mood, MoodAction, Room, SmartDevice, SmartDoor } from '../types/os';
import { useMode } from './mode';

const CATEGORY: Record<DeviceType, DeviceCategory> = {
  light: 'light', switch: 'switch', plug: 'plug', cover: 'blinds', lock: 'door', sensor: 'sensor', camera: 'camera',
  climate: 'heating', tv: 'tv', vacuum: 'vacuum', appliance: 'appliance', garden: 'garden', energy: 'energy', nas: 'nas'
};

function toDevice(d: NidoDevice): SmartDevice {
  const s = d.state;
  const warm = s.kelvin ? kelvinToHex(s.kelvin) : '#ffc27a';
  return {
    id: d.id,
    name: d.name,
    roomId: d.roomId,
    category: CATEGORY[d.type] ?? 'switch',
    brand: d.brand,
    protocol: 'local',
    isOn: d.type === 'cover' ? (s.position ?? 0) > 0 : d.type === 'nas' ? d.online : d.type === 'sensor' ? Boolean(s.open || s.motion || s.water) : Boolean(s.on),
    online: d.online,
    brightness: s.brightness ?? 100,
    color: s.colorMode === 'temp' ? warm : (s.color ?? warm),
    colorTemp: s.kelvin ?? 2700,
    colorMode: s.colorMode ?? (s.color ? 'color' : 'temp'),
    targetTemp: s.targetTemp ?? 20,
    measuredTemp: s.temperature,
    humidityPct: s.humidity,
    favorite: d.favorite,
    powerWatts: s.powerW,
    energyKwh: s.energyKwh,
    batteryPct: s.battery,
    positionPct: s.position,
    motionDetected: s.motion,
    doorOpen: s.open,
    water: s.water,
    storageUsedPct: s.storageUsed && s.storageTotal ? Math.round((s.storageUsed / s.storageTotal) * 100) : undefined,
    canWake: d.capabilities.includes('wake'),
    canToggle: d.capabilities.includes('on'),
    matterSupported: d.integration === 'matter',
    lastError: d.error
  };
}

function toDoor(d: NidoDevice, rooms: Room[], latched: boolean): SmartDoor {
  return {
    id: d.id,
    name: d.name,
    location: rooms.find((r) => r.id === d.roomId)?.name || t('Ohne Raum'),
    brand: d.brand as SmartDoor['brand'],
    locked: d.state.locked !== false,
    latchOpen: latched,
    doorSensor: d.state.open ? 'open' : 'closed',
    batteryPct: d.state.battery ?? -1,
    autoLock: false,
    online: d.online,
    lastChanged: d.updatedAt,
    protocol: 'local',
    // Ob eine PIN nötig ist, entscheidet der Server. Er fragt beim Öffnen selbst danach.
    requirePin: false,
    latchDurationSec: 4,
    matterSupported: d.integration === 'matter',
    lastError: d.error
  };
}

// ---- Stimmungen: Himmel und Display-Helligkeit gehören zu diesem Bildschirm, die Lampen zum Zuhause ----
type Look = Pick<Mood, 'skyOverride' | 'seasonOverride' | 'weatherOverride' | 'brightness'>;
const LOOKS = 'nido.sceneLooks';
const readLooks = (): Record<string, Look> => {
  try {
    return JSON.parse(localStorage.getItem(LOOKS) || '{}');
  } catch {
    return {};
  }
};

function toMood(s: Scene, look: Look | undefined): Mood {
  return {
    ...look,
    id: s.id,
    name: s.name,
    icon: s.icon,
    accent: s.accent,
    actions: s.actions.map(({ deviceId, command: c }): MoodAction => ({
      deviceId,
      isOn: c.on ?? (c.position === undefined || c.position > 0),
      brightness: c.brightness,
      color: c.color ?? (c.kelvin ? kelvinToHex(c.kelvin) : undefined),
      positionPct: c.position,
      targetTemp: c.targetTemp
    }))
  };
}
function toCommand(a: MoodAction, d: NidoDevice, before?: DeviceCommand): DeviceCommand | null {
  const can = (x: NidoDevice['capabilities'][number]) => d.capabilities.includes(x);
  const c: DeviceCommand = {};
  if (can('on')) c.on = a.isOn;
  if (a.isOn) {
    if (can('brightness') && a.brightness) c.brightness = Math.max(1, Math.round(a.brightness));
    if (a.color) {
      // Unveränderter Weißton bleibt ein Weißton
      const kelvin = before?.kelvin && kelvinToHex(before.kelvin) === a.color ? before.kelvin : d.state.colorMode === 'temp' && d.state.kelvin && kelvinToHex(d.state.kelvin) === a.color ? d.state.kelvin : 0;
      if (kelvin && can('kelvin')) c.kelvin = kelvin;
      else if (can('color')) c.color = a.color;
    }
  }
  if (can('position') && a.positionPct !== undefined) c.position = Math.round(a.positionPct);
  if (can('targetTemp') && a.targetTemp !== undefined) c.targetTemp = a.targetTemp;
  // Schlösser gehören nicht in eine Stimmung
  return d.type === 'lock' || !Object.keys(c).length ? null : c;
}

// ---- Tür-PIN: wird erst abgefragt, wenn der Server sie verlangt ----
export interface PinRequest { deviceId: string; name: string; action: 'unlock' | 'latch'; done: (ok: boolean) => void }
let pinRequest: PinRequest | null = null;
const pinListeners = new Set<() => void>();
const setPin = (p: PinRequest | null) => {
  pinRequest = p;
  pinListeners.forEach((f) => f());
};
export const usePinRequest = () =>
  useSyncExternalStore(
    (f) => {
      pinListeners.add(f);
      return () => {
        pinListeners.delete(f);
      };
    },
    () => pinRequest
  );
export const closePin = (ok: boolean) => {
  const p = pinRequest;
  setPin(null);
  p?.done(ok);
};

export function useRemote() {
  const mode = useMode();
  const { snap, status, online } = useNido();
  const server = mode === 'server';
  const [looks, setLooks] = useState(readLooks);
  const [names, setNames] = useState<Record<string, string>>({});
  const [latched, setLatched] = useState<Record<string, boolean>>({});
  const [log, setLog] = useState<DoorLogEntry[]>([]);
  const nameTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const snapRef = useRef(snap);
  snapRef.current = snap;

  const rooms = useMemo<Room[]>(() => (snap?.rooms ?? []).map((r) => ({ ...r })), [snap?.rooms]);
  const devices = useMemo(
    () => (snap?.devices ?? []).filter((d) => d.type !== 'lock').map((d) => { const x = toDevice(d); return names[d.id] === undefined ? x : { ...x, name: names[d.id] }; }),
    [snap?.devices, names]
  );
  const doors = useMemo(() => (snap?.devices ?? []).filter((d) => d.type === 'lock').map((d) => toDoor(d, rooms, Boolean(latched[d.id]))), [snap?.devices, rooms, latched]);
  const moods = useMemo(() => (snap?.scenes ?? []).map((s) => toMood(s, looks[s.id])), [snap?.scenes, looks]);

  // Verlauf der Schlösser, solange dieser Bildschirm läuft. Das vollständige Protokoll liegt auf dem Server.
  const lastLock = useRef<Record<string, boolean>>({});
  useEffect(() => {
    const now = Date.now();
    const next: DoorLogEntry[] = [];
    for (const d of doors) {
      const before = lastLock.current[d.id];
      if (before !== undefined && before !== d.locked) next.push({ id: `${d.id}-${now}`, doorId: d.id, doorName: d.name, action: d.locked ? 'lock' : 'unlock', timestamp: now });
      lastLock.current[d.id] = d.locked;
    }
    if (next.length) setLog((p) => [...next, ...p].slice(0, 40));
  }, [doors]);

  const saveLook = useCallback((id: string, m: Partial<Mood>) => {
    setLooks((prev) => {
      const next = { ...prev, [id]: { skyOverride: m.skyOverride, seasonOverride: m.seasonOverride, weatherOverride: m.weatherOverride, brightness: m.brightness } };
      try {
        localStorage.setItem(LOOKS, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const api = useMemo(() => {
    const find = (id: string) => snapRef.current?.devices.find((d) => d.id === id);
    const sceneBody = (m: Partial<Mood>, old?: Scene) => ({
      name: m.name ?? old?.name,
      icon: m.icon ?? old?.icon,
      accent: m.accent ?? old?.accent,
      actions: m.actions
        ? m.actions.flatMap((a) => {
            const d = find(a.deviceId);
            const c = d && toCommand(a, d, old?.actions.find((x) => x.deviceId === a.deviceId)?.command);
            return c ? [{ deviceId: a.deviceId, command: c }] : [];
          })
        : old?.actions
    });
    return {
      control: (id: string, c: DeviceCommand) => void control(id, c),
      toggle: (id: string) => {
        const d = find(id);
        if (!d) return;
        if (d.type === 'cover') void control(id, { position: (d.state.position ?? 0) > 0 ? 0 : 100 });
        else if (d.capabilities.includes('on')) void control(id, { on: !d.state.on });
        else if (d.capabilities.includes('wake') && !d.online) void attempt(() => nido.command(id, { wake: true }), t('„{0}“ wird geweckt', d.name));
      },
      addRoom: (r: Room) => void attempt(() => nido.post('/api/rooms', { name: r.name, icon: r.icon, accent: r.accent })),
      updateRoom: (id: string, p: Partial<Room>) => void attempt(() => nido.patch(`/api/rooms/${id}`, p)),
      deleteRoom: (id: string) => void attempt(() => nido.del(`/api/rooms/${id}`)),
      updateDevice: (id: string, p: Partial<SmartDevice>) => {
        const path = `/api/devices/${encodeURIComponent(id)}`;
        if (p.name !== undefined) {
          const name = p.name;
          setNames((n) => ({ ...n, [id]: name }));
          clearTimeout(nameTimers.current[id]);
          nameTimers.current[id] = setTimeout(async () => {
            if (name.trim()) await attempt(() => nido.patch(path, { name: name.trim() }));
            setNames(({ [id]: _drop, ...rest }) => rest);
          }, 700);
        }
        const body = { ...(p.roomId !== undefined ? { roomId: p.roomId } : {}), ...(p.favorite !== undefined ? { favorite: p.favorite } : {}) };
        if (Object.keys(body).length) void attempt(() => nido.patch(path, body));
        if (p.isOn !== undefined && find(id)?.capabilities.includes('on')) void control(id, { on: p.isOn });
      },
      door: async (id: string, action: 'unlock' | 'lock' | 'latch'): Promise<{ ok: boolean; error?: string }> => {
        const res = await lockCommand(id, action);
        if (res === 'pin' && action !== 'lock') {
          const ok = await new Promise<boolean>((done) => setPin({ deviceId: id, name: find(id)?.name || t('Tür'), action, done }));
          if (!ok) return { ok: false, error: t('Abgebrochen') };
        } else if (res !== 'ok') {
          toast(res, true);
          return { ok: false, error: res };
        }
        if (action === 'latch') {
          setLatched((p) => ({ ...p, [id]: true }));
          setTimeout(() => setLatched((p) => ({ ...p, [id]: false })), 4000);
        }
        return { ok: true };
      },
      runScene: (id: string) => void attempt(() => nido.scene(id)),
      addScene: (m: Omit<Mood, 'id'>) =>
        void attempt(async () => {
          const s = await nido.post<Scene>('/api/scenes', sceneBody(m));
          saveLook(s.id, m);
        }, t('Stimmung gespeichert')),
      updateScene: (id: string, m: Partial<Mood>) => {
        saveLook(id, m);
        void attempt(() => nido.patch(`/api/scenes/${id}`, sceneBody(m, snapRef.current?.scenes.find((s) => s.id === id))), t('Stimmung gespeichert'));
      },
      deleteScene: (id: string) => void attempt(() => nido.del(`/api/scenes/${id}`))
    };
  }, [saveLook]);

  const me = snap?.me ?? null;
  return useMemo(
    () => (server ? { rooms, devices, doors, moods, doorLogs: log, api, me, status, online, settings: snap?.settings ?? null } : null),
    [server, rooms, devices, doors, moods, log, api, me, status, online, snap?.settings]
  );
}
export type Remote = NonNullable<ReturnType<typeof useRemote>>;
