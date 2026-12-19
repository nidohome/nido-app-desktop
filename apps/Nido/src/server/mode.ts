import { useSyncExternalStore } from 'react';
import { nido } from '@nido/shared/client';
import { boot, isNative, pickServer, signIn } from '@nido/ui/store';

/**
 * Woher kommen Räume und Geräte?
 * - server: vom eigenen Nido Server, alle Tablets und Handys zeigen dasselbe
 * - local:  nur auf diesem Gerät gespeichert (ohne Server oder zum Ausprobieren)
 */
export type Mode = 'checking' | 'server' | 'local';

const KEY = 'nido.mode';
let mode: Mode = 'checking';
const listeners = new Set<() => void>();
const set = (m: Mode) => {
  mode = m;
  listeners.forEach((f) => f());
};
const saved = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const save = (m: 'server' | 'local') => {
  try {
    localStorage.setItem(KEY, m);
  } catch {}
};

export async function startMode() {
  const pairing = /#pair=/i.test(location.hash);
  if (saved() === 'local' && !pairing) return set('local');
  if (!isNative() && nido.sameOrigin) {
    // Vom Nido Server ausgeliefert? Dann antwortet er unter derselben Adresse. Nur „kein JSON“ heißt: hier gibt es keinen.
    try {
      const res = await fetch('/api/info', { headers: { 'X-Nido': '1' } });
      if (!(res.headers.get('content-type') || '').includes('json') && saved() !== 'server') return set('local');
    } catch {
      if (saved() !== 'server') return set('local');
    }
  }
  // Das Dashboard ist für Tablets und PCs. Am Handy gibt es die Steuerung.
  if (!isNative() && nido.sameOrigin && !pairing && Math.min(screen.width, screen.height) < 500 && (await fetch('/control/', { method: 'HEAD' }).then((r) => r.ok, () => false))) return location.replace('/control/');
  set('server');
  boot();
}

export function switchToServer() {
  save('server');
  set('server');
  return boot();
}
export function switchToLocal() {
  save('local');
  nido.disconnect();
  set('local');
}

/** Nimmt eine Adresse oder den ganzen Text aus einem Kopplungs-QR-Code */
export async function connectTo(text: string) {
  const code = /#pair=([A-Z0-9]+)/i.exec(text)?.[1];
  const base = text.trim().replace(/#.*$/, '').replace(/^(https?:\/\/[^/]+).*$/i, '$1');
  if (isNative() || !nido.sameOrigin) await pickServer(base);
  save('server');
  if (code) await signIn(() => nido.claim(code));
}

export const useMode = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    () => mode
  );
