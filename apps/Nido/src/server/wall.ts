import { useEffect, useState, useSyncExternalStore } from 'react';
import { nido } from '@nido/shared/client';
import { getNido, signIn, signOut } from '@nido/ui/store';

/**
 * Wand-Modus: Das Tablet meldet sich als eigenes „Wand-Gerät“ an, nicht als Person.
 * Einstellungen, Browser und Fenster sind zu, bis jemand die Admin-PIN eingibt. Nach fünf Minuten schließt es sich wieder.
 */
const OPEN_MS = 5 * 60000;
let openUntil = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
let timer: ReturnType<typeof setTimeout> | undefined;

export async function unlockWall(pin: string) {
  await nido.post('/api/wall/unlock', { pin });
  openUntil = Date.now() + OPEN_MS;
  clearTimeout(timer);
  timer = setTimeout(emit, OPEN_MS + 50);
  emit();
}
export function lockWall() {
  openUntil = 0;
  emit();
}
const open = () => Date.now() < openUntil;

/** true = Bildschirm ist ein gesperrtes Wand-Gerät */
export function useWallLocked(role: string | undefined) {
  const opened = useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    open
  );
  return role === 'wall' && !opened;
}

const ASKED = 'nido.wallAsked';
export const wallAsked = () => Boolean(localStorage.getItem(ASKED));
export const rememberAsked = () => localStorage.setItem(ASKED, '1');

/** Macht aus diesem Bildschirm ein Wand-Gerät. Die Anmeldung als Person wird dabei beendet. */
export async function becomeWall(name: string) {
  const rooms = getNido().snap?.rooms.map((r) => r.id) ?? [];
  const { code } = await nido.post<{ code: string }>('/api/pair', { wall: { name, roomIds: rooms } });
  localStorage.removeItem('nido.wallReady');
  rememberAsked();
  await nido.logout().catch(() => {});
  await signIn(() => nido.claim(code));
}
export async function leaveWall() {
  openUntil = 0;
  await signOut();
}

/** Fotos für den Ruhebildschirm: alle 20 Sekunden ein neues, das nächste ist schon geladen */
export function useSlideshow(active: boolean) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return setSrc(null);
    let stop = false;
    let ids: string[] = [];
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const next = async () => {
      try {
        if (i >= ids.length) {
          ids = await nido.get<string[]>('/api/photos/slideshow');
          i = 0;
        }
        const id = ids[i++];
        if (id) {
          await nido.ensureMediaKey();
          const url = nido.url(`/api/photos/${id}/preview`);
          const img = new Image();
          img.src = url;
          await img.decode();
          if (!stop) setSrc(url);
        }
      } catch {}
      if (!stop) t = setTimeout(next, ids.length ? 20000 : 300000);
    };
    next();
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [active]);
  return src;
}
