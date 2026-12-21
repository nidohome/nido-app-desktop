import './i18n';
import { t, locale } from '@nido/ui/lang';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Check, CloudUpload, Download, FileArchive, Heart, Images, Info, Library, Link2, Map as MapIcon, Play, Plus, RotateCcw, Search, Share2, Trash2, X } from 'lucide-react';
import type { Album, Photo } from '@nido/shared';
import { Button, Confirm, Empty, Field, Gate, Sheet, Spinner, Toggle, TopBar, attempt, mount, nido, onEvent, size, toast, useFetch, useNido } from '@nido/ui';
import { ImportSheet } from './import';
import { LinkSheet, Links } from './links';
import { PhotoMap } from './map';
import { useUpload } from './upload';
import './photos.css';

type View = { kind: 'all' | 'fav' | 'trash' } | { kind: 'album'; album: Album };
type Tab = 'photos' | 'albums' | 'map';
export const thumb = (id: string, s: 'thumb' | 'preview' | 'original' = 'thumb') => nido.url(`/api/photos/${id}/${s}`);
const dayOf = (it: number) => new Date(it).toDateString();
const dayName = (it: number) => { const d = new Date(it), n = new Date(), y = new Date(); y.setDate(y.getDate() - 1); return dayOf(it) === n.toDateString() ? t('Heute') : dayOf(it) === y.toDateString() ? t('Gestern') : d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() === n.getFullYear() ? {} : { year: 'numeric' }) }); };

/** Lädt seitenweise nach. Fotos mit gleicher Sekunde an der Seitengrenze gehen dabei nicht verloren. */
function usePhotos(view: View, q: string) {
  const [list, setList] = useState<Photo[] | null>(null), [end, setEnd] = useState(false), run = useRef(0), busy = useRef(false), PAGE = 200;
  const query = (view.kind === 'fav' ? '&favorites=1' : view.kind === 'trash' ? '&trash=1' : view.kind === 'album' ? `&album=${view.album.id}` : '') + (q ? `&q=${encodeURIComponent(q)}` : '');
  const load = useCallback(async () => { const n = ++run.current; busy.current = true; try { const l = await nido.get<Photo[]>(`/api/photos?limit=${PAGE}${query}`); if (n === run.current) { setList(l); setEnd(l.length < PAGE); } } catch (e) { toast((e as Error).message, true); if (n === run.current) setList([]); } busy.current = false; }, [query]);
  useEffect(() => { setList(null); void load(); }, [load]);
  useEffect(() => { let it: ReturnType<typeof setTimeout> | undefined; const off = onEvent((ev) => { if (ev.type === 'changed' && (ev.what === 'photos' || ev.what === 'albums')) { clearTimeout(it); it = setTimeout(() => void load(), 700); } }); return () => { off(); clearTimeout(it); }; }, [load]);
  const more = async () => {
    if (busy.current || end || !list?.length) return; busy.current = true; const n = run.current;
    try { const l = await nido.get<Photo[]>(`/api/photos?limit=${PAGE}&before=${list[list.length - 1].takenAt + 1}${query}`), have = new Set(list.map((p) => p.id)), add = l.filter((p) => !have.has(p.id)); if (n === run.current) { setList([...list, ...add]); setEnd(!add.length || l.length < PAGE); } } catch {}
    busy.current = false;
  };
  return { list, end, more, load, patch: (f: (p: Photo) => Photo | null) => setList((l) => l?.map(f).filter((p): p is Photo => p !== null) || null) };
}

function Viewer({ list, index, trash, onIndex, onClose, onFav, onTrash, show }: { list: Photo[]; index: number; trash: boolean; onIndex: (i: number) => void; onClose: () => void; onFav: (p: Photo) => void; onTrash: (p: Photo) => void; show: boolean }) {
  const p = list[index], [info, setInfo] = useState(false), [play, setPlay] = useState(show), [zoom, setZoom] = useState(false), [ui, setUi] = useState(true), start = useRef<{ x: number; y: number } | null>(null), ref = useRef<HTMLDivElement>(null);
  const go = useCallback((d: number) => { setZoom(false); onIndex(play ? (index + d + list.length) % list.length : Math.min(list.length - 1, Math.max(0, index + d))); }, [index, list.length, onIndex, play]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [go, onClose]);
  useEffect(() => { ref.current?.focus(); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; }; }, []);
  useEffect(() => { if (!play || p?.kind === 'video') return; setUi(false); const it = setTimeout(() => go(1), 6000); return () => clearTimeout(it); }, [play, p, go]);
  // Nachbarn vorladen, damit Wischen sofort reagiert
  useEffect(() => { for (const q of [list[index + 1], list[index - 1]]) if (q?.kind === 'photo') new Image().src = thumb(q.id, 'preview'); }, [list, index]);
  if (!p) return null;
  return <div className={`viewer${ui ? '' : ' bare'}`} role="dialog" aria-modal="true" aria-label={p.name} tabIndex={-1} ref={ref}
    onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button,a,video')) return; start.current = { x: e.clientX, y: e.clientY }; }}
    onPointerUp={(e) => { const s = start.current; start.current = null; if (!s || zoom) { if (s && zoom) setZoom(false); return; } const dx = e.clientX - s.x, dy = e.clientY - s.y; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1); else if (dy > 90) onClose(); else if (Math.abs(dx) < 6 && Math.abs(dy) < 6) setUi(!ui); }}
    onDoubleClick={() => setZoom(!zoom)}>
    {p.kind === 'video' ? <video key={p.id} src={thumb(p.id, 'original')} poster={p.hasThumb ? thumb(p.id, 'preview') : undefined} controls autoPlay playsInline onEnded={() => play && go(1)} /> : <img key={p.id} className={zoom ? 'zoom' : ''} src={thumb(p.id, p.hasThumb ? 'preview' : 'original')} alt={p.name} draggable={false} />}
    <header><button className="icon-btn" aria-label={t('Schließen')} onClick={onClose}><X /></button><div className="grow"><h3>{dayName(p.takenAt)}</h3><p className="small dim num">{new Date(p.takenAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</p></div>
      <button className={`icon-btn${play ? ' on' : ''}`} aria-label={t('Diashow')} aria-pressed={play} onClick={() => setPlay(!play)}><Play size={19} /></button></header>
    {index > 0 && <button className="icon-btn prev" aria-label={t('Vorheriges')} onClick={() => go(-1)}><ChevronLeft /></button>}{index < list.length - 1 && <button className="icon-btn next" aria-label={t('Nächstes')} onClick={() => go(1)}><ChevronRight /></button>}
    <footer>{trash ? <button className="btn" onClick={() => onTrash(p)}><RotateCcw size={18} />{t('Wiederherstellen')}</button> : <><button className="icon-btn" aria-pressed={p.favorite} aria-label={t('Favorit')} onClick={() => onFav(p)}><Heart size={20} fill={p.favorite ? 'currentColor' : 'none'} /></button><button className="icon-btn" aria-label={t('Angaben')} onClick={() => setInfo(true)}><Info size={20} /></button><a className="icon-btn" aria-label={t('Herunterladen')} href={`${thumb(p.id, 'original')}${nido.sameOrigin ? '?' : '&'}dl=1`} download={p.name}><Download size={20} /></a><button className="icon-btn" aria-label={t('In den Papierkorb')} onClick={() => onTrash(p)}><Trash2 size={20} /></button></>}</footer>
    {info && <Sheet title={t('Angaben')} onClose={() => setInfo(false)}><dl className="facts">{([[t('Beschreibung'), p.caption], [t('Datei'), p.name], [t('Aufgenommen'), new Date(p.takenAt).toLocaleString(locale)], [t('Größe'), `${p.width ? `${p.width} × ${p.height}, ` : ''}${size(p.size)}`], [t('Kamera'), p.camera], [t('Ort'), p.lat !== undefined && p.lon !== undefined ? `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}` : '']] as Array<[string, string | undefined]>).filter((x) => x[1]).map(([k, v]) => <div key={k}><dt className="dim">{k}</dt><dd>{v}</dd></div>)}</dl></Sheet>}
  </div>;
}

function AlbumPick({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const { data } = useFetch<Album[]>('/api/albums'), me = useNido().snap!.me.id, [name, setName] = useState(''), add = (id: string) => attempt(async () => { await nido.patch(`/api/albums/${id}`, { add: ids }); onClose(); }, t('Hinzugefügt'));
  return <Sheet title={t('Zu Album hinzufügen')} onClose={onClose}><div className="stack"><div className="list">{data?.filter((a) => a.ownerId === me).map((a) => <button key={a.id} className="row" style={{ textAlign: 'left' }} onClick={() => void add(a.id)}><span className="grow">{a.name}</span><span className="small dim">{a.count}</span></button>)}</div><form className="row" onSubmit={(e) => { e.preventDefault(); void attempt(async () => { const a = await nido.post<Album>('/api/albums', { name }); await add(a.id); }); }}><input className="input grow" aria-label={t('Neues Album')} placeholder={t('Neues Album')} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn primary" disabled={!name.trim()}>{t('Anlegen')}</button></form></div></Sheet>;
}

function Timeline({ view, q, head }: { view: View; q: string; head?: React.ReactNode }) {
  const { list, end, more, load, patch } = usePhotos(view, q), [open, setOpen] = useState<number | null>(null), [sel, setSel] = useState<Set<string>>(new Set()), [show, setShow] = useState(false), [pick, setPick] = useState(false), [purge, setPurge] = useState(false), [link, setLink] = useState(false), foot = useRef<HTMLDivElement>(null), moreRef = useRef(more), hold = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef(false), trash = view.kind === 'trash', me = useMe(); moreRef.current = more;
  useEffect(() => { const o = new IntersectionObserver((e) => { if (e[0].isIntersecting) void moreRef.current(); }, { rootMargin: '1500px' }); if (foot.current) o.observe(foot.current); return () => o.disconnect(); }, [list]);
  useEffect(() => setSel(new Set()), [view, q]);
  const days = useMemo(() => { const m: Array<{ key: string; t: number; items: Array<[Photo, number]> }> = []; list?.forEach((p, i) => { const k = dayOf(p.takenAt); if (m[m.length - 1]?.key !== k) m.push({ key: k, t: p.takenAt, items: [] }); m[m.length - 1].items.push([p, i]); }); return m; }, [list]);
  const flip = (ids: string[]) => setSel((s) => { const n = new Set(s), all = ids.every((i) => n.has(i)); ids.forEach((i) => (all ? n.delete(i) : n.add(i))); return n; });
  const ids = [...sel], fav = (l: string[], on: boolean) => attempt(async () => { await nido.post('/api/photos/favorite', { ids: l, on }); patch((p) => (l.includes(p.id) ? (view.kind === 'fav' && !on ? null : { ...p, favorite: on }) : p)); });
  const bin = (l: string[]) => attempt(async () => { await nido.post('/api/photos/trash', { ids: l, on: !trash }); patch((p) => (l.includes(p.id) ? null : p)); setSel(new Set()); }, trash ? t('Wiederhergestellt') : l.length === 1 ? t('Liegt 30 Tage im Papierkorb') : t('{0} liegen 30 Tage im Papierkorb', l.length));
  if (!list) return <div className="center" style={{ minHeight: 300 }}><Spinner /></div>;
  const mine = view.kind === 'album' && view.album.ownerId === me;
  return <>{head}
    {list.length > 1 && !trash && sel.size === 0 && view.kind !== 'all' && <button className="btn small" style={{ marginBottom: 14 }} onClick={() => { setShow(true); setOpen(0); }}><Play size={16} />{t('Diashow')}</button>}
    {!list.length && (q ? <Empty icon={<Search size={40} />} title={t('Nichts gefunden')} text={t('Suche nach Monat, Jahr, Dateiname oder Kamera, zum Beispiel „Juli 2024“.')} /> : trash ? <Empty icon={<Trash2 size={40} />} title={t('Der Papierkorb ist leer')} text={t('Gelöschte Fotos bleiben hier 30 Tage.')} /> : view.kind === 'fav' ? <Empty icon={<Heart size={40} />} title={t('Noch keine Favoriten')} text={t('Tippe bei einem Foto auf das Herz.')} /> : <Empty icon={<Images size={40} />} title={t('Noch keine Fotos')} text={t('Lade Fotos hoch oder wähle in der Verwaltung den Ordner auf deinem NAS.')} />)}
    {days.map((d) => <section key={d.key} className={`day${sel.size ? ' picking' : ''}`}><button className="day-name" onClick={() => flip(d.items.map((x) => x[0].id))}>{dayName(d.t)}{sel.size > 0 && <i className={d.items.every((x) => sel.has(x[0].id)) ? 'tick on' : 'tick'}><Check size={13} /></i>}</button>
      <div className="grid">{d.items.map(([p, i]) => <button key={p.id} className={`ph${sel.has(p.id) ? ' sel' : ''}`} style={{ '--r': Math.min(2.2, Math.max(0.6, p.width && p.height ? p.width / p.height : 1)) } as React.CSSProperties} aria-label={`${p.kind === 'video' ? t('Video') : t('Foto')}, ${dayName(p.takenAt)}`} aria-pressed={sel.size ? sel.has(p.id) : undefined}
        onPointerDown={() => { held.current = false; hold.current = setTimeout(() => { held.current = true; flip([p.id]); navigator.vibrate?.(12); }, 420); }} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)} onPointerCancel={() => clearTimeout(hold.current)} onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (held.current) { held.current = false; return; } if (sel.size) flip([p.id]); else { setShow(false); setOpen(i); } }}>
        {p.hasThumb ? <img loading="lazy" decoding="async" src={thumb(p.id)} alt="" draggable={false} /> : <span className="noimg">{p.name}</span>}{p.kind === 'video' && <Play className="vid" size={18} fill="currentColor" />}{p.favorite && <Heart className="fav" size={14} fill="currentColor" />}{sel.size > 0 && <i className={sel.has(p.id) ? 'tick on' : 'tick'}><Check size={13} /></i>}</button>)}</div></section>)}
    <div ref={foot} style={{ minHeight: 1 }}>{!end && list.length > 0 && <Spinner />}</div>
    {sel.size > 0 && <div className="selbar glass" role="toolbar" aria-label={t('Auswahl')}><button className="icon-btn" aria-label={t('Auswahl aufheben')} onClick={() => setSel(new Set())}><X size={19} /></button><b className="num grow">{sel.size}</b>{trash ? <><Button className="small" onClick={() => bin(ids)}>{t('Zurückholen')}</Button><button className="btn small danger" onClick={() => setPurge(true)}>{t('Endgültig löschen')}</button></> : <><button className="icon-btn" aria-label={t('Favorit')} onClick={() => void fav(ids, true).then(() => setSel(new Set()))}><Heart size={19} /></button><button className="icon-btn" aria-label={t('Zu Album')} onClick={() => setPick(true)}><Plus size={19} /></button><button className="icon-btn" aria-label={t('Link erstellen')} onClick={() => setLink(true)}><Link2 size={19} /></button>{mine && <Button className="small" onClick={() => attempt(async () => { await nido.patch(`/api/albums/${(view as { album: Album }).album.id}`, { remove: ids }); setSel(new Set()); await load(); }, t('Aus dem Album genommen'))}>{t('Aus Album')}</Button>}<button className="icon-btn" aria-label={t('In den Papierkorb')} onClick={() => void bin(ids)}><Trash2 size={19} /></button></>}</div>}
    {open !== null && <Viewer list={list} index={Math.min(open, list.length - 1)} trash={trash} show={show} onIndex={(i) => { setOpen(i); if (i > list.length - 20) void more(); }} onClose={() => setOpen(null)} onFav={(p) => void fav([p.id], !p.favorite)} onTrash={(p) => void bin([p.id]).then(() => { if (list.length <= 1) setOpen(null); })} />}
    {pick && <AlbumPick ids={ids} onClose={() => { setPick(false); setSel(new Set()); }} />}
    {link && <LinkSheet ids={ids} name={ids.length === 1 ? t('Ein Foto') : t('{0} Fotos', ids.length)} onClose={() => { setLink(false); setSel(new Set()); }} />}
    {purge && <Confirm title={t('{0} endgültig löschen?', sel.size)} text={t('Die Dateien werden vom Speicher gelöscht. Das lässt sich nicht rückgängig machen.')} yes={t('Löschen')} onClose={() => setPurge(false)} onYes={() => void attempt(async () => { await nido.post('/api/photos/purge', { ids }); patch((p) => (sel.has(p.id) ? null : p)); setSel(new Set()); }, t('Gelöscht'))} />}</>;
}
const useMe = () => useNido().snap!.me.id;

function ShareAlbum({ a, onClose, onGone }: { a: Album; onClose: () => void; onGone: () => void }) {
  const snap = useNido().snap!, [on, setOn] = useState(a.sharedWith), [name, setName] = useState(a.name), [del, setDel] = useState(false), [link, setLink] = useState(false);
  if (link) return <LinkSheet album={a} name={a.name} onClose={onClose} />;
  return <Sheet title={t('Album')} onClose={onClose}><div className="stack"><Field label={t('Name')}><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
    <div className="card list">{snap.users.filter((u) => u.id !== snap.me.id && u.role !== 'guest').map((u) => <div key={u.id} className="row"><span className="grow">{u.name}{u.role === 'wall' && <span className="small dim">{' '}{t('(Diashow am Wand-Tablet)')}</span>}</span><Toggle on={on.includes(u.id)} label={t('Mit {0} teilen', u.name)} onChange={(v) => setOn(v ? [...on, u.id] : on.filter((x) => x !== u.id))} /></div>)}{snap.users.length < 2 && <p className="dim small">{t('Lade in der Verwaltung jemanden ein, dann kannst du Alben teilen.')}</p>}</div>
    <Button className="primary" disabled={!name.trim()} onClick={() => attempt(async () => { await nido.patch(`/api/albums/${a.id}`, { name, sharedWith: on }); onClose(); }, t('Gespeichert'))}>{t('Speichern')}</Button><button className="btn" onClick={() => setLink(true)}><Link2 size={17} />{t('Link für Leute ohne Konto')}</button><button className="btn danger" onClick={() => setDel(true)}>{t('Album löschen')}</button>
    {del && <Confirm title={t('{0} löschen?', a.name)} text={t('Nur das Album verschwindet, die Fotos bleiben.')} yes={t('Löschen')} onClose={() => setDel(false)} onYes={() => void attempt(async () => { await nido.del(`/api/albums/${a.id}`); onClose(); onGone(); }, t('Album gelöscht'))} />}</div></Sheet>;
}
function Albums({ open, onImport }: { open: (v: View) => void; onImport: () => void }) {
  const { data, error } = useFetch<Album[]>('/api/albums', ['albums', 'photos']), [name, setName] = useState<string | null>(null), [links, setLinks] = useState(false), me = useMe();
  return <><div className="quick"><button onClick={() => open({ kind: 'fav' })}><Heart size={20} />{t('Favoriten')}</button><button onClick={() => open({ kind: 'trash' })}><Trash2 size={20} />{t('Papierkorb')}</button><button onClick={onImport}><FileArchive size={20} />{t('Aus Google Fotos')}</button><button onClick={() => setLinks(true)}><Link2 size={20} />{t('Geteilte Links')}</button></div>{links && <Links onClose={() => setLinks(false)} />}{error && <p className="err">{error}</p>}
    <div className="albums"><button className="album new" onClick={() => setName('')}><span><Plus size={30} /></span><b>{t('Neues Album')}</b></button>{data?.map((a) => <button key={a.id} className="album" onClick={() => open({ kind: 'album', album: a })}><span>{a.coverId ? <img loading="lazy" src={thumb(a.coverId)} alt="" /> : <Images size={30} />}</span><b className="clip">{a.name}</b><i>{a.count} {a.ownerId !== me ? `· von ${a.ownerName}` : a.sharedWith.length ? '· geteilt' : ''}</i></button>)}</div>
    {name !== null && <Sheet title={t('Neues Album')} onClose={() => setName(null)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void attempt(async () => { await nido.post('/api/albums', { name }); setName(null); }, t('Album angelegt')); }}><Field label={t('Name')}><input className="input" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></Field><button className="btn primary" disabled={!name.trim()}>{t('Anlegen')}</button></form></Sheet>}</>;
}

function App() {
  const [tab, setTab] = useState<Tab>('photos'), [view, setView] = useState<View | null>(null), [q, setQ] = useState(''), [term, setTerm] = useState(''), [find, setFind] = useState(false), [edit, setEdit] = useState(false), [scan, setScan] = useState<{ done: number; total: number } | null>(null), up = useUpload(), [move, setMove] = useState<File[] | null>(null), file = useRef<HTMLInputElement>(null), me = useMe(), all = useMemo<View>(() => ({ kind: 'all' }), []);
  useEffect(() => { const it = setTimeout(() => setTerm(q.trim()), 350); return () => clearTimeout(it); }, [q]);
  useEffect(() => onEvent((ev) => { if (ev.type === 'photo-progress') setScan(ev.done >= ev.total ? null : { done: ev.done, total: ev.total }); }), []);
  useEffect(() => { const stop = (e: DragEvent) => { e.preventDefault(); if (e.type !== 'drop' || !e.dataTransfer?.files.length) return; const l = [...e.dataTransfer.files], zips = l.filter((f) => /\.zip$/i.test(f.name)); if (zips.length) setMove((m) => m ?? zips); if (zips.length < l.length) up.add(l.filter((f) => !zips.includes(f))); }; window.addEventListener('dragover', stop); window.addEventListener('drop', stop); return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); }; }, [up]);
  const title = view ? (view.kind === 'album' ? view.album.name : view.kind === 'fav' ? t('Favoriten') : t('Papierkorb')) : { photos: t('Photos'), albums: t('Alben'), map: t('Orte') }[tab];
  return <main className="page photos">
    {view && <button className="back" onClick={() => setView(null)}><ChevronLeft size={18} />{t('Alben')}</button>}
    <TopBar title={title}>{view?.kind === 'album' && view.album.ownerId === me && <button className="icon-btn" aria-label={t('Album teilen')} onClick={() => setEdit(true)}><Share2 size={19} /></button>}{!view && tab === 'photos' && <button className={`icon-btn${find ? ' on' : ''}`} aria-label={t('Suchen')} aria-pressed={find} onClick={() => { setFind(!find); setQ(''); }}><Search size={20} /></button>}<button className="icon-btn" aria-label={t('Fotos hochladen')} onClick={() => file.current?.click()}><CloudUpload size={20} /></button></TopBar>
    <input ref={file} type="file" hidden multiple accept="image/*,video/*,.heic,.heif,.dng,.cr2,.cr3,.nef,.arw,.raf" onChange={(e) => { up.add([...(e.target.files || [])]); e.target.value = ''; }} />
    {move && <ImportSheet first={move} onClose={() => setMove(null)} />}
    {find && !view && tab === 'photos' && <input className="input" autoFocus type="search" aria-label={t('Fotos suchen')} placeholder={t('Juli 2024, iPhone, IMG_12 …')} value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 18 }} />}
    {up.state && <div className="card stack tight" style={{ marginBottom: 18 }}><div className="row"><span className="grow">{up.state.running ? t('Sichere {0} von {1}', up.state.done + 1, up.state.total) : up.state.failed.length ? t('{0} nicht gesichert: {1}', up.state.failed.length, up.state.failed[0].why) : (up.state.dup ? t('{0} gesichert, {1} waren schon da', up.state.total, up.state.dup) : t('{0} gesichert', up.state.total))}</span>{up.state.running ? <button className="btn small" onClick={up.stop}>{t('Anhalten')}</button> : <>{up.state.failed.length > 0 && <button className="btn small" onClick={up.retry}>{t('Nochmal')}</button>}<button className="icon-btn" aria-label={t('Schließen')} onClick={up.clear}><X size={17} /></button></>}</div><div className="bar"><i style={{ width: `${(up.state.done / up.state.total) * 100}%` }} /></div>{!up.state.running && !up.state.failed.length && <p className="small dim">{t('Diese Fotos liegen jetzt auf deinem Server. Auf dem Handy kannst du sie löschen, um Platz zu schaffen.')}</p>}</div>}
    {scan && <p className="small dim" style={{ marginBottom: 14 }} role="status">{t('Nido liest den Speicher ein: {0} von', scan.done)}{' '}{scan.total}</p>}
    {view ? <Timeline key={JSON.stringify(view)} view={view} q="" /> : tab === 'photos' ? <Timeline view={all} q={term} /> : tab === 'albums' ? <Albums open={setView} onImport={() => setMove([])} /> : <PhotoMap />}
    <nav className="tabs glass" aria-label={t('Bereiche')}>{([['photos', t('Fotos'), Images], ['albums', t('Alben'), Library], ['map', t('Orte'), MapIcon]] as const).map(([id, n, I]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setView(null); window.scrollTo(0, 0); }}><I size={22} strokeWidth={1.8} />{n}</button>)}</nav>
    {edit && view?.kind === 'album' && <ShareAlbum a={view.album} onClose={() => setEdit(false)} onGone={() => setView(null)} />}
  </main>;
}
mount(<Gate need="member"><App /></Gate>);
