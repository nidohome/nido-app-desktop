import { t } from '@nido/ui/lang';
/**
 * Echter Geschwindigkeitstest der Internetleitung gegen die Cloudflare-Messserver
 * (dieselben, die speed.cloudflare.com nutzt). Kein Konto, keine Daten außer den Testbytes.
 *
 * Ablauf: Ping (Minimum aus mehreren kleinen Anfragen) → Download (4 parallele Ströme, max. ~8 s)
 * → Upload (4 parallele Pakete, max. ~6 s). Ergebnis in Mbit/s.
 */

export interface SpeedResult {
  down: number;
  up: number;
  ping: number;
  at: number;
}

export type SpeedPhase = 'ping' | 'down' | 'up' | 'done';

const BASE = 'https://speed.cloudflare.com';

async function ping(): Promise<number> {
  const times: number[] = [];
  for (let i = 0; i < 6; i++) {
    const t0 = performance.now();
    try {
      const r = await fetch(`${BASE}/__down?bytes=0&r=${Math.random()}`, { cache: 'no-store' });
      await r.arrayBuffer();
      times.push(performance.now() - t0);
    } catch {}
  }
  if (!times.length) throw new Error(t('Keine Verbindung zum Messserver'));
  return Math.round(Math.min(...times));
}

async function downloadStream(bytes: number, deadline: number, onBytes: (n: number) => void, signal: AbortSignal) {
  const r = await fetch(`${BASE}/__down?bytes=${bytes}&r=${Math.random()}`, { cache: 'no-store', signal });
  const reader = r.body?.getReader();
  if (!reader) {
    // Ohne Stream (z. B. native HTTP auf Android): ganzes Paket zählen
    const buf = await r.arrayBuffer();
    onBytes(buf.byteLength);
    return;
  }
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    onBytes(value.byteLength);
    if (performance.now() > deadline) {
      reader.cancel().catch(() => {});
      break;
    }
  }
}

export async function runSpeedTest(onProgress?: (phase: SpeedPhase, mbps: number) => void): Promise<SpeedResult> {
  onProgress?.('ping', 0);
  const p = await ping();

  // ---- Download ----
  onProgress?.('down', 0);
  let got = 0;
  const t0 = performance.now();
  const deadline = t0 + 8000;
  const ctrl = new AbortController();
  const tick = setInterval(() => {
    const dt = (performance.now() - t0) / 1000;
    if (dt > 0.3) onProgress?.('down', (got * 8) / dt / 1e6);
  }, 200);
  const stream = async () => {
    while (performance.now() < deadline) {
      await downloadStream(25_000_000, deadline, (n) => (got += n), ctrl.signal);
    }
  };
  try {
    await Promise.all([stream(), stream(), stream(), stream()]);
  } catch {
    // abgebrochen oder Fehler: mit dem Gemessenen weiter
  } finally {
    clearInterval(tick);
    ctrl.abort();
  }
  const down = (got * 8) / ((performance.now() - t0) / 1000) / 1e6;

  // ---- Upload ----
  onProgress?.('up', 0);
  let sent = 0;
  const u0 = performance.now();
  const uDeadline = u0 + 6000;
  const chunk = new Uint8Array(4_000_000);
  const upTick = setInterval(() => {
    const dt = (performance.now() - u0) / 1000;
    if (dt > 0.3) onProgress?.('up', (sent * 8) / dt / 1e6);
  }, 200);
  const upStream = async () => {
    while (performance.now() < uDeadline) {
      await fetch(`${BASE}/__up?r=${Math.random()}`, { method: 'POST', body: chunk, cache: 'no-store' });
      sent += chunk.byteLength;
    }
  };
  try {
    await Promise.all([upStream(), upStream(), upStream(), upStream()]);
  } catch {
  } finally {
    clearInterval(upTick);
  }
  const up = (sent * 8) / ((performance.now() - u0) / 1000) / 1e6;

  const result = { down: Math.round(down * 10) / 10, up: Math.round(up * 10) / 10, ping: p, at: Date.now() };
  onProgress?.('done', result.down);
  return result;
}
