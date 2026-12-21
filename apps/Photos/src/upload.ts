import { t } from '@nido/ui/lang';
import { useCallback, useEffect, useRef, useState } from 'react';
import { nido, toast } from '@nido/ui';

export interface UploadState { total: number; done: number; dup: number; running: boolean; failed: Array<{ file: File; why: string }> }
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Sichert Fotos nacheinander. Was schon auf dem Server liegt, wird (wo der Browser es erlaubt) gar nicht erst geschickt. */
export function useUpload() {
  const [state, setState] = useState<UploadState | null>(null), queue = useRef<File[]>([]), running = useRef(false), abort = useRef<AbortController | null>(null), st = useRef<UploadState | null>(null);
  const put = (p: Partial<UploadState>) => { st.current = { ...(st.current || { total: 0, done: 0, dup: 0, running: false, failed: [] }), ...p }; setState(st.current); };
  const run = useCallback(async () => {
    if (running.current) return; running.current = true; put({ running: true });
    const lock = await (navigator as Navigator & { wakeLock?: { request(it: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').catch(() => null);
    while (queue.current.length) {
      const f = queue.current.shift()!; abort.current = new AbortController();
      try {
        // crypto.subtle gibt es nur über HTTPS; ohne sortiert der Server Doppelte selbst aus
        if (globalThis.crypto?.subtle && f.size < 200e6) {
          const h = hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()));
          if ((await nido.post<{ have: string[] }>('/api/photos/have', { hashes: [h] })).have.length) { put({ done: st.current!.done + 1, dup: st.current!.dup + 1 }); continue; }
        }
        const r = await nido.raw(`/api/photos?name=${encodeURIComponent(f.name)}&takenAt=${f.lastModified}`, { method: 'PUT', body: f, headers: { 'Content-Type': 'application/octet-stream' }, signal: abort.current.signal });
        const j = (await r.json()) as { duplicate?: boolean }; put({ done: st.current!.done + 1, dup: st.current!.dup + (j.duplicate ? 1 : 0) });
      } catch (e) { put({ done: st.current!.done + 1, failed: [...st.current!.failed, { file: f, why: (e as Error).message }] }); }
    }
    await lock?.release().catch(() => {}); running.current = false; put({ running: false });
  }, []);
  const add = useCallback((files: File[]) => {
    const ok = files.filter((f) => /^(image|video)\//.test(f.type) || /\.(heic|heif|dng|cr2|cr3|nef|arw|raf|mov)$/i.test(f.name));
    if (!ok.length) { if (files.length) toast(t('Das sind keine Fotos oder Videos'), true); return; }
    if (!running.current) st.current = null;
    queue.current.push(...ok); put({ total: (st.current?.total || 0) + ok.length }); void run();
  }, [run]);
  useEffect(() => { const f = (e: BeforeUnloadEvent) => { if (running.current) e.preventDefault(); }; window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, []);
  return { state, add, clear: () => { st.current = null; setState(null); }, stop: () => { const rest = queue.current.splice(0); put({ total: st.current!.total - rest.length }); }, retry: () => add(st.current?.failed.map((x) => x.file) || []) };
}
