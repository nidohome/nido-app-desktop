import { useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import type { Album, PhotoLink } from '@nido/shared';
import { Button, Confirm, Field, Sheet, Spinner, Toggle, attempt, nido, size, toast, useFetch } from '@nido/ui';

function copy(text: string) {
  // navigator.clipboard gibt es nur über HTTPS, im Heimnetz läuft Nido meist über HTTP
  const done = () => toast('Link kopiert'), old = () => { const t = document.createElement('textarea'); t.value = text; (document.querySelector('.sheet') || document.body).append(t); t.select(); if (document.execCommand('copy')) done(); else toast('Bitte von Hand kopieren', true); t.remove(); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, old); else old();
}
const until = (l: PhotoLink) => (l.expires ? `bis ${new Date(l.expires).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'ohne Ablauf');

/** Link auf ein Album oder ausgewählte Fotos, für Leute ohne Konto */
export function LinkSheet({ album, ids, name: first, onClose }: { album?: Album; ids?: string[]; name: string; onClose: () => void }) {
  const [name, setName] = useState(first), [pass, setPass] = useState(''), [hours, setHours] = useState(168), [download, setDownload] = useState(true), [may, setMay] = useState<'look' | 'both' | 'send'>('look'), [limit, setLimit] = useState(5), [link, setLink] = useState<PhotoLink | null>(null);
  if (link) return <Sheet title="Link ist fertig" onClose={onClose}><div className="stack">
    <input className="input" readOnly value={link.url} aria-label="Link" onFocus={(e) => e.target.select()} /><button className="btn primary" onClick={() => copy(link.url)}><Copy size={17} />Kopieren</button>
    {link.password && <p className="small dim">Schick das Passwort am besten auf einem anderen Weg als den Link.</p>}
    {link.local && <p className="small dim">Dieser Link geht nur in deinem WLAN. Für überall schaltet ein Admin in der Verwaltung unter „Von unterwegs“ die Foto-Links frei.</p>}</div></Sheet>;
  return <Sheet title="Link erstellen" onClose={onClose}><div className="stack">
    <p className="dim">{album ? (may === 'send' ? 'Wer den Link hat, kann ohne Konto Fotos und Videos in dieses Album legen, sieht aber nichts davon.' : 'Wer den Link hat, sieht dieses Album ohne Konto, auch Fotos, die später dazukommen. Fotos von anderen Nido-Nutzern im Album bleiben außen vor.') : 'Wer den Link hat, sieht diese Fotos ohne Konto, aber sonst nichts.'}</p>
    {album && <Field label="Gäste dürfen"><select className="input" value={may} onChange={(e) => setMay(e.target.value as typeof may)}><option value="look">Nur ansehen</option><option value="both">Ansehen und hochladen</option><option value="send">Nur hochladen</option></select></Field>}
    {may !== 'look' && <Field label="Platz für Uploads" hint="Was Gäste hochladen, liegt auch in deiner Mediathek."><select className="input" value={limit} onChange={(e) => setLimit(Number(e.target.value))}><option value={1}>1 GB</option><option value={5}>5 GB</option><option value={20}>20 GB</option><option value={50}>50 GB</option></select></Field>}
    <Field label="Name" hint="Den sehen deine Gäste."><input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></Field>
    <Field label="Passwort" hint="Mindestens 4 Zeichen. Leer lassen, wenn du keins willst."><input className="input" value={pass} maxLength={200} autoComplete="off" onChange={(e) => setPass(e.target.value)} /></Field>
    <Field label="Gültig"><select className="input" value={hours} onChange={(e) => setHours(Number(e.target.value))}><option value={24}>1 Tag</option><option value={168}>1 Woche</option><option value={720}>30 Tage</option><option value={0}>Bis ich ihn lösche</option></select></Field>
    {may !== 'send' && <div className="card list"><div className="row"><span className="grow">Herunterladen erlauben<span className="small dim" style={{ display: 'block' }}>{download ? 'Gäste bekommen die Originale. Darin steht oft auch der Aufnahmeort.' : 'Fotos gibt es nur als Vorschau. Ganz verhindern lässt sich Speichern nie, vor allem bei Videos.'}</span></span><Toggle on={download} label="Herunterladen erlauben" onChange={setDownload} /></div></div>}
    <Button className="primary" disabled={!name.trim() || (pass.length > 0 && pass.trim().length < 4)} onClick={() => attempt(async () => setLink(await nido.post<PhotoLink>('/api/photos/links', { name, password: pass, hours, download, ...(album ? { albumId: album.id, look: may !== 'send', upload: may !== 'look', limit: limit * 1e9 } : { ids }) })))}>Link erstellen</Button></div></Sheet>;
}

export function Links({ onClose }: { onClose: () => void }) {
  const { data, error, refresh } = useFetch<PhotoLink[]>('/api/photos/links'), [del, setDel] = useState<PhotoLink | null>(null);
  return <Sheet title="Geteilte Links" onClose={onClose}>{error && <p className="err">{error}</p>}{!data ? !error && <Spinner /> : !data.length ? <p className="dim">Du hast gerade nichts geteilt. Öffne ein Album oder wähle Fotos aus, um einen Link zu erstellen.</p> : <div className="card list">{data.map((l) => <div key={l.id} className="row"><div className="grow" style={{ minWidth: 0 }}><h3 className="clip">{l.name}</h3><p className="small dim">{[l.look ? `${l.count} ${l.count === 1 ? 'Aufnahme' : 'Aufnahmen'}` : 'nur hochladen', l.upload ? `${l.uploads} hochgeladen, ${size(l.used)} von ${size(l.limit)}` : '', until(l), l.password ? 'mit Passwort' : 'ohne Passwort', `${l.views}-mal geöffnet`].filter(Boolean).join(', ')}</p></div>
    <button className="icon-btn" aria-label={`Link zu ${l.name} kopieren`} onClick={() => copy(l.url)}><Copy size={18} /></button><button className="icon-btn" aria-label={`Link zu ${l.name} löschen`} onClick={() => setDel(l)}><Trash2 size={18} /></button></div>)}</div>}
    {del && <Confirm title="Link löschen?" text="Er geht dann sofort nicht mehr. Die Fotos bleiben." yes="Löschen" onClose={() => setDel(null)} onYes={() => void attempt(async () => { await nido.del(`/api/photos/links/${del.id}`); refresh(); }, 'Link gelöscht')} />}</Sheet>;
}
