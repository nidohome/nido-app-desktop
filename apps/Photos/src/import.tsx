import { t, locale } from '@nido/ui/lang';
import { useEffect, useRef, useState } from 'react';
import { FileArchive, Trash2 } from 'lucide-react';
import type { PhotoImport } from '@nido/shared';
import { Button, FolderPick, Sheet, Spinner, Toggle, attempt, nido, size, toast, useFetch, useNido, when } from '@nido/ui';

const n = (x: number) => x.toLocaleString(locale);
interface Sending { name: string; i: number; of: number; sent: number; size: number }

/** Umzug aus Google Fotos: ZIP-Dateien hochladen oder Ordner auf dem Server wählen, den Rest macht der Server */
export function ImportSheet({ first, onClose }: { first: File[]; onClose: () => void }) {
  const { data: d, error, refresh } = useFetch<PhotoImport>('/api/photos/import', ['photos', 'albums']), admin = useNido().snap!.me.role === 'admin';
  const [send, setSend] = useState<Sending | null>(null), [skip, setSkip] = useState(true), [folder, setFolder] = useState<string | null>(null), abort = useRef<AbortController | null>(null), input = useRef<HTMLInputElement>(null), began = useRef(false), job = d?.job;
  useEffect(() => { if (!job) return; const it = setInterval(refresh, 1000); return () => clearInterval(it); }, [Boolean(job), refresh]);
  useEffect(() => { const f = (e: BeforeUnloadEvent) => { if (abort.current) e.preventDefault(); }; window.addEventListener('beforeunload', f); return () => { window.removeEventListener('beforeunload', f); abort.current?.abort(); }; }, []);
  const add = async (files: File[]) => {
    const zips = files.filter((f) => /\.zip$/i.test(f.name));
    if (!zips.length) { if (files.length) toast(t('Wähle die ZIP-Dateien aus dem Google-Export'), true); return; }
    const a = (abort.current = new AbortController());
    await attempt(async () => {
      for (const [i, f] of zips.entries()) {
        let last = 0; const show = (sent: number) => { if (Date.now() - last > 200) { last = Date.now(); setSend({ name: f.name, i: i + 1, of: zips.length, sent, size: f.size }); } };
        show(0); await nido.upload(`/api/photos/import/files?name=${encodeURIComponent(f.name)}`, f, show, a.signal); refresh();
      }
    });
    abort.current = null; setSend(null); refresh();
  };
  useEffect(() => { if (!began.current) { began.current = true; if (first.length) void add(first); } }, []);
  const start = (path?: string) => attempt(async () => { await nido.post('/api/photos/import', { skipSame: skip, ...(path ? { path } : {}) }); setFolder(null); refresh(); });
  const c = d?.count, facts = c ? ([[c.known, t('doppelt im Export oder schon da')], [c.better, t('gab es schon in besserer Fassung')], [c.trashed, t('lagen bei Google im Papierkorb')], [c.albums, c.albums === 1 ? t('Album angelegt') : t('Alben angelegt')], [c.unknown, t('in unbekanntem Format')], [c.failed, t('nicht übernommen')]] as Array<[number, string]>).filter((x) => x[0]) : [];
  return <Sheet title={t('Aus Google Fotos umziehen')} onClose={onClose}><div className="stack">
    {!d ? error ? <p className="err">{error}</p> : <Spinner /> : job ? <><h3 role="status">{job.reading ? t('Liest den Export …') : t('{0} von {1} übernommen', n(job.done), n(job.total))}</h3><div className="bar"><i style={{ width: `${job.total ? (job.done / job.total) * 100 : 0}%` }} /></div><p className="small dim">{t('Du kannst das Fenster schließen, dein Server macht allein weiter.')}</p>{!job.reading && <Button onClick={() => attempt(async () => { await nido.post('/api/photos/import/stop', {}); refresh(); })}>{t('Anhalten')}</Button>}</>
      : folder !== null ? <><p className="dim">{t('Wähle den Ordner mit den ZIP-Dateien oder den entpackten Ordner „Takeout“. Nido liest dort nur.')}</p><FolderPick value={folder} onPick={setFolder} /><div className="row wrap"><Button className="primary" disabled={!folder} busyText={t('Prüfe …')} onClick={() => start(folder)}>{t('Diesen Ordner übernehmen')}</Button><button className="btn" onClick={() => setFolder(null)}>{t('Zurück')}</button></div></> : <>
      {d.at > 0 && <div className="card stack tight"><h3>{d.text}</h3>{facts.length > 0 && <p className="small dim">{facts.map(([x, it]) => `${n(x)} ${it}`).join(', ')}.</p>}<p className="small dim">{when(d.at)}</p>{d.errors.length > 0 && <details><summary className="small">{t('Was fehlt?')}</summary><ul className="small import-errors">{d.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></details>}</div>}
      {!d.at && !d.files.length && <ol className="import-steps"><li>{t('Öffne')}{' '}<b>takeout.google.com</b>{' '}{t('und wähle dort nur „Google Fotos“ aus.')}</li><li>{t('Als Dateityp „.zip“ lassen, als Größe am besten 10 GB.')}</li><li>{t('Google schickt dir die Links per E-Mail, das kann Stunden dauern. Lade alle Dateien herunter und füge sie hier hinzu.')}</li></ol>}
      {d.files.length > 0 && <div className="card list">{d.files.map((f) => <div key={f.name} className="row"><FileArchive size={19} /><span className="grow clip">{f.name}</span><span className="small dim num">{size(f.size)}</span><button className="icon-btn" aria-label={`${f.name} entfernen`} onClick={() => void attempt(async () => { await nido.del(`/api/photos/import/files?name=${encodeURIComponent(f.name)}`); refresh(); })}><Trash2 size={17} /></button></div>)}</div>}
      {send ? <div className="stack tight"><p role="status">{t('Lädt')}{' '}{send.name}{send.of > 1 ? t(' ({0} von {1})', send.i, send.of) : ''}</p><div className="bar"><i style={{ width: `${send.size ? (send.sent / send.size) * 100 : 0}%` }} /></div><p className="small dim num">{t('{0} von {1}. Lass das Fenster so lange offen.', size(send.sent), size(send.size))}</p><button className="btn small" onClick={() => abort.current?.abort()}>{t('Abbrechen')}</button></div> : <>
        <div className="row wrap"><button className={`btn${d.files.length ? '' : ' primary'}`} onClick={() => input.current?.click()}>{t('ZIP-Dateien hinzufügen')}</button>{admin && <button className="btn" onClick={() => setFolder('')}>{t('Ordner auf dem Server')}</button>}</div>
        <div className="row"><div className="grow"><h3>{t('Doppelte vermeiden')}</h3><p className="small dim">{t('Liegt ein Foto schon in gleicher oder besserer Qualität auf dem Server, zum Beispiel vom iPhone, bleibt es bei dem.')}</p></div><Toggle on={skip} label={t('Doppelte vermeiden')} onChange={setSkip} /></div>
        {d.files.length > 0 && <><p className="small dim">{t('Füge zuerst alle Dateien des Exports hinzu. Angaben zu einem Foto können in einer anderen Datei stecken als das Foto.')}</p><Button className="primary wide" disabled={d.busy} busyText={t('Prüfe …')} onClick={() => start()}>{d.busy ? t('Gerade importiert jemand anderes') : d.paused ? t('Weitermachen') : t('Übernehmen')}</Button></>}</>}
      <p className="small dim">{t('Übernommen werden Originale, Alben, Favoriten, Datum, Ort und Beschreibungen. Bei Google ändert sich nichts.')}</p></>}
    <input ref={input} type="file" hidden multiple accept=".zip,application/zip" onChange={(e) => { void add([...(e.target.files || [])]); e.target.value = ''; }} />
  </div></Sheet>;
}
