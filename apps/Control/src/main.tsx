import './i18n';
import { t, locale } from '@nido/ui/lang';
import { useEffect, useMemo, useState } from 'react';
import { Armchair, Bath, BedDouble, Bell, BookOpen, Car, CookingPot, DoorOpen, Flame, Flower2, House, Lamp, LogOut, Moon, PartyPopper, Plus, ShieldCheck, Sofa, Sparkles, Sunrise, Trash2, Tv, UserRound, Warehouse, type LucideIcon } from 'lucide-react';
import type { DeviceCommand, NidoDevice, NidoSession, Scene } from '@nido/shared';
import { AppSwitch, Avatar, Button, Confirm, Empty, Field, Gate, Sheet, Toggle, TopBar, attempt, control, forgetServer, isNative, mount, nido, signOut, toast, useFetch, useNido, when } from '@nido/ui';
import { DeviceSheet, Tile, isActive, stateText, useLock } from './devices';
import { PhotoSync, stopSync } from './sync.tsx';
import './control.css';

const ROOM_ICONS: Record<string, LucideIcon> = { sofa: Sofa, living: Sofa, bed: BedDouble, bedroom: BedDouble, kitchen: CookingPot, bath: Bath, garden: Flower2, car: Car, garage: Car, office: BookOpen, entry: DoorOpen, door: DoorOpen, storage: Warehouse, chair: Armchair };
const SCENE_ICONS: Record<string, LucideIcon> = { moon: Moon, sunrise: Sunrise, sun: Sunrise, tv: Tv, film: Tv, party: PartyPopper, lamp: Lamp, flame: Flame, house: House, home: House, leave: LogOut, sparkles: Sparkles };
const SceneIcon = ({ s, n = 22 }: { s: Scene; n?: number }) => { const I = SCENE_ICONS[s.icon] || Sparkles; return <I size={n} strokeWidth={1.8} />; };
type Tab = 'home' | 'rooms' | 'scenes' | 'me';

function greeting() { const h = new Date().getHours(); return h < 5 ? t('Gute Nacht') : h < 11 ? t('Guten Morgen') : h < 18 ? t('Hallo') : h < 22 ? t('Guten Abend') : t('Gute Nacht'); }

function Grid({ list, open }: { list: NidoDevice[]; open: (id: string) => void }) {
  const lock = useLock();
  return <><div className="tiles">{list.map((d) => <Tile key={d.id} d={d} onOpen={() => open(d.id)} onLock={(a) => void lock.run(d, a)} />)}</div>{lock.sheet}</>;
}

function SceneRow({ onAll }: { onAll: () => void }) {
  const { snap } = useNido(); if (!snap?.scenes.length) return null;
  return <section><div className="sec"><h2>{t('Szenen')}</h2><button className="link" onClick={onAll}>{t('Alle')}</button></div><div className="chips">{snap.scenes.map((s) => <SceneButton key={s.id} s={s} />)}</div></section>;
}
function SceneButton({ s }: { s: Scene }) {
  const [ran, setRan] = useState(false);
  return <button className={`scene${ran ? ' ran' : ''}`} style={{ '--c': s.accent } as React.CSSProperties} onClick={() => { setRan(true); setTimeout(() => setRan(false), 900); void attempt(() => nido.scene(s.id), t('{0} läuft', s.name)); }}><SceneIcon s={s} />{s.name}</button>;
}

function HomeTab({ open, go }: { open: (id: string) => void; go: (it: Tab) => void }) {
  const snap = useNido().snap!, [notes, setNotes] = useState(false), devs = snap.devices;
  const lights = devs.filter((d) => d.type === 'light' && isActive(d)), openDoors = devs.filter((d) => (d.type === 'lock' && d.online && d.state.locked === false) || d.state.open), power = devs.reduce((a, d) => a + (d.type === 'energy' ? 0 : d.state.powerW || 0), 0), meter = devs.find((d) => d.type === 'energy' && d.state.powerW !== undefined);
  const temps = devs.filter((d) => d.online && d.state.temperature !== undefined), temp = temps.reduce((a, d) => a + d.state.temperature!, 0) / (temps.length || 1);
  const favs = devs.filter((d) => d.favorite), gone = devs.filter((d) => !d.online && d.type !== 'nas'), alarms = snap.notifications.filter((n) => n.level !== 'info').length, home = snap.users.filter((u) => u.home && u.role !== 'wall');
  // Ein Satz sagt, ob zu Hause alles gut ist
  const line = [lights.length ? (lights.length === 1 ? t('1 Licht brennt') : t('{0} Lichter brennen', lights.length)) : t('Alle Lichter sind aus'), openDoors.length ? (openDoors.length > 1 ? t('{0} und {1} sind offen', openDoors[0].name, openDoors[1].name) : t('{0} ist offen', openDoors[0].name)) : devs.some((d) => d.type === 'lock') ? t('alles ist zu') : ''].filter(Boolean).join(', ');
  return <>
    <header className="topbar"><h1>{greeting()}, {snap.me.name.split(' ')[0]}</h1><button className="icon-btn bell" aria-label={t('{0} Meldungen', snap.notifications.length)} onClick={() => setNotes(true)}><Bell size={20} />{alarms > 0 && <i>{alarms}</i>}</button><AppSwitch /></header>
    <p className="lead">{line}.</p>
    <div className="facts-row">
      {temps.length > 0 && <span><b className="num">{temp.toLocaleString(locale, { maximumFractionDigits: 1 })}°</b>{t('drinnen')}</span>}
      {(meter || power > 0) && <span><b className="num">{Math.round(meter?.state.powerW ?? power).toLocaleString(locale)} W</b>gerade</span>}
      {home.length > 0 && <span className="people">{home.slice(0, 4).map((u) => <Avatar key={u.id} user={u} size={28} />)}{t('zu Hause')}</span>}
    </div>
    {lights.length > 0 && <button className="btn wide" onClick={() => void attempt(async () => { await Promise.all(lights.map((d) => nido.command(d.id, { on: false }))); }, t('Alle Lichter sind aus'))}><Moon size={18} />{t('Alle Lichter aus')}</button>}
    <SceneRow onAll={() => go('scenes')} />
    <section><div className="sec"><h2>{favs.length ? t('Favoriten') : t('Geräte')}</h2><button className="link" onClick={() => go('rooms')}>{t('Nach Räumen')}</button></div>
      {devs.length ? <Grid list={favs.length ? favs : devs.slice(0, 8)} open={open} /> : <Empty icon={<Lamp size={40} />} title={t('Noch keine Geräte')} text={snap.me.role === 'admin' ? t('Öffne die Verwaltung und lass Nido nach Geräten suchen.') : t('Sobald Geräte eingerichtet sind, stehen sie hier.')}>{snap.me.role === 'admin' && <a className="btn primary" style={{ textDecoration: 'none' }} href={`${nido.sameOrigin ? '' : nido.base}/admin/#devices`}>{t('Geräte suchen')}</a>}</Empty>}</section>
    {gone.length > 0 && <p className="small dim" style={{ marginTop: 22 }}>{t('Nicht erreichbar:')}{' '}{gone.map((d) => d.name).join(', ')}</p>}
    {notes && <Sheet title={t('Meldungen')} onClose={() => setNotes(false)}>{snap.notifications.length ? <><div className="list">{snap.notifications.map((n) => <div key={n.id} className="row"><span className={`dot ${n.level}`} /><div className="grow"><p>{n.text}</p><p className="small dim">{when(n.at)}</p></div></div>)}</div>{snap.me.role !== 'guest' && <button className="btn wide" style={{ marginTop: 18 }} onClick={() => void attempt(() => nido.del('/api/notifications')).then(() => setNotes(false))}>{t('Alle löschen')}</button>}</> : <p className="dim">{t('Keine neuen Meldungen.')}</p>}</Sheet>}
  </>;
}

function RoomsTab({ open }: { open: (id: string) => void }) {
  const snap = useNido().snap!, loose = snap.devices.filter((d) => !snap.rooms.some((r) => r.id === d.roomId)), [sel, setSel] = useState('all');
  const groups = [...snap.rooms.map((r) => ({ ...r, list: snap.devices.filter((d) => d.roomId === r.id) })), ...(loose.length ? [{ id: '', name: t('Ohne Raum'), icon: '', list: loose }] : [])], shown = sel === 'all' ? groups : groups.filter((g) => g.id === sel);
  return <><TopBar title={t('Räume')} />
    {groups.length > 1 && <div className="chips" role="tablist" aria-label={t('Raum')}>{[{ id: 'all', name: t('Alle') }, ...groups].map((g) => <button key={g.id} className="chip" role="tab" aria-selected={sel === g.id} onClick={() => setSel(g.id)}>{g.name}</button>)}</div>}
    {shown.map((g) => { const Icon = ROOM_ICONS[g.icon] || House, lights = g.list.filter((d) => d.type === 'light'), on = lights.filter(isActive); return <section key={g.id}>
      <div className="sec"><h2><Icon size={18} />{g.name}</h2>{lights.length > 0 && <Toggle on={on.length > 0} label={t('Licht in {0}', g.name)} onChange={(v) => lights.forEach((d) => void control(d.id, { on: v }))} />}</div>
      {g.list.length ? <Grid list={g.list} open={open} /> : <p className="dim small">{t('Hier ist noch kein Gerät.')}</p>}
    </section>; })}
    {!groups.length && <Empty icon={<House size={40} />} title={t('Noch keine Räume')} text={t('Räume legst du in der Verwaltung an.')} />}
  </>;
}

const SCENE_PRESETS: Array<[string, string, string]> = [['moon', '#8f8cff', t('Nacht')], ['sunrise', '#ffb367', t('Morgen')], ['tv', '#6cc8ff', t('Film')], ['party', '#ff7fc0', t('Party')], ['lamp', '#ffd25e', t('Gemütlich')], ['leave', '#6fe6cc', t('Gehen')]];
function SceneEditor({ scene, onClose }: { scene: Scene | null; onClose: () => void }) {
  const snap = useNido().snap!, [name, setName] = useState(scene?.name || ''), [icon, setIcon] = useState(scene?.icon || 'lamp'), [accent, setAccent] = useState(scene?.accent || '#ffd25e'), [picked, setPicked] = useState<Set<string>>(new Set(scene?.actions.map((a) => a.deviceId)));
  const devs = snap.devices.filter((d) => d.capabilities.some((c) => ['on', 'position', 'targetTemp'].includes(c)));
  const now = (d: NidoDevice): DeviceCommand => { const s = d.state, c = d.capabilities, off = c.includes('on') && s.on === false; return { ...(c.includes('on') ? { on: Boolean(s.on) } : {}), ...(!off && c.includes('brightness') && s.brightness ? { brightness: s.brightness } : {}), ...(!off && s.colorMode === 'color' && s.color ? { color: s.color } : !off && c.includes('kelvin') && s.kelvin ? { kelvin: s.kelvin } : {}), ...(c.includes('position') && s.position !== undefined ? { position: s.position } : {}), ...(c.includes('targetTemp') && s.targetTemp !== undefined ? { targetTemp: s.targetTemp } : {}) }; };
  const save = () => attempt(async () => { const body = { name, icon, accent, actions: devs.filter((d) => picked.has(d.id)).map((d) => ({ deviceId: d.id, command: now(d) })) }; if (scene) await nido.patch(`/api/scenes/${scene.id}`, body); else await nido.post('/api/scenes', body); onClose(); }, t('Szene gespeichert'));
  return <Sheet title={scene ? t('Szene ändern') : t('Neue Szene')} onClose={onClose}><div className="stack">
    <p className="dim">{t('Stell die Geräte so ein, wie du sie haben willst. Die Szene merkt sich den Zustand, den sie jetzt gerade haben.')}</p>
    <Field label={t('Name')}><input className="input" value={name} maxLength={40} placeholder={t('Filmabend')} onChange={(e) => setName(e.target.value)} /></Field>
    <div className="row wrap">{SCENE_PRESETS.map(([i, c, label]) => { const I = SCENE_ICONS[i]; return <button key={i} className="icon-btn" aria-label={label} aria-pressed={icon === i} style={icon === i ? { background: c, color: '#1a1208' } : { color: c }} onClick={() => { setIcon(i); setAccent(c); if (!name) setName(label); }}><I size={20} /></button>; })}</div>
    <div className="list">{devs.map((d) => <label key={d.id} className="row check"><input type="checkbox" checked={picked.has(d.id)} onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(d.id); else n.delete(d.id); return n; })} /><span className="grow clip">{d.name}</span><span className="small dim">{stateText(d)}</span></label>)}</div>
    <Button className="primary wide" disabled={!name.trim() || !picked.size} onClick={save}>{t('Speichern')}</Button>
    {scene && <Button className="danger wide" onClick={() => attempt(async () => { await nido.del(`/api/scenes/${scene.id}`); onClose(); }, t('Szene gelöscht'))}><Trash2 size={17} />{t('Löschen')}</Button>}
  </div></Sheet>;
}
function ScenesTab() {
  const snap = useNido().snap!, edit = ['admin', 'member'].includes(snap.me.role), [ed, setEd] = useState<Scene | null | undefined>();
  return <><TopBar title={t('Szenen')}>{edit && <button className="icon-btn" aria-label={t('Neue Szene')} onClick={() => setEd(null)}><Plus size={20} /></button>}</TopBar>
    {snap.scenes.length ? <div className="scene-grid">{snap.scenes.map((s) => <div key={s.id} className="scene-card" style={{ '--c': s.accent } as React.CSSProperties}><button onClick={() => void attempt(() => nido.scene(s.id), t('{0} läuft', s.name))}><SceneIcon s={s} n={28} /><b>{s.name}</b><span>{s.actions.length} {s.actions.length === 1 ? t('Gerät') : t('Geräte')}</span></button>{edit && <button className="link" onClick={() => setEd(s)}>{t('Ändern')}</button>}</div>)}</div> : <Empty icon={<Sparkles size={40} />} title={t('Noch keine Szene')} text={t('Eine Szene stellt mehrere Geräte auf einmal ein, zum Beispiel für einen Filmabend.')}>{edit && <button className="btn primary" onClick={() => setEd(null)}>{t('Szene anlegen')}</button>}</Empty>}
    {snap.automations.length > 0 && <section><div className="sec"><h2>{t('Läuft von allein')}</h2></div><div className="card list">{snap.automations.map((a) => <div key={a.id} className="row"><div className="grow"><h3 className="clip">{a.name}</h3><p className="small dim">{a.lastRun ? t('Zuletzt {0}', when(a.lastRun)) : t('Noch nicht gelaufen')}</p></div><Toggle on={a.enabled} disabled={!edit} label={a.name} onChange={(v) => void attempt(() => nido.patch(`/api/automations/${a.id}`, { enabled: v }))} /></div>)}</div></section>}
    {ed !== undefined && <SceneEditor scene={ed} onClose={() => setEd(undefined)} />}
  </>;
}

function MeTab() {
  const snap = useNido().snap!, me = snap.me, full = ['admin', 'member'].includes(me.role), sessions = useFetch<NidoSession[]>(full ? '/api/sessions' : null), [pin, setPin] = useState(false), [pw, setPw] = useState(false), [pair, setPair] = useState<{ code: string; qr: string } | null>(null), [out, setOut] = useState<NidoSession | null>(null);
  const [f, setF] = useState({ oldPassword: '', password: '', pin: '' });
  const save = (body: Record<string, unknown>, done: string) => attempt(async () => { await nido.patch('/api/me', body); setPin(false); setPw(false); setF({ oldPassword: '', password: '', pin: '' }); }, done);
  return <><TopBar title={t('Ich')} />
    <div className="card row"><Avatar user={me} size={54} /><div className="grow"><h2>{me.name}</h2><p className="small dim">{{ admin: t('Verwaltet dieses Zuhause'), member: t('Mitglied'), guest: t('Gast'), wall: t('Wand-Gerät') }[me.role]}</p></div></div>
    {full && <section><div className="card list">
      <div className="row"><div className="grow"><h3>{t('Ich bin zu Hause')}</h3><p className="small dim">{t('Damit können Abläufe starten, wenn alle weg sind.')}</p></div><Toggle on={me.home} label={t('Ich bin zu Hause')} onChange={(home) => void attempt(() => nido.patch('/api/me', { home }))} /></div>
      {full && <div className="row"><div className="grow"><h3>{t('Tür-PIN')}</h3><p className="small dim">{me.hasPin ? t('Deine persönliche PIN ist gesetzt.') : t('Ohne PIN kannst du keine Tür öffnen.')}</p></div><button className="btn small" onClick={() => setPin(true)}>{me.hasPin ? t('Ändern') : t('Festlegen')}</button></div>}
      {full && <div className="row"><div className="grow"><h3>{t('Passwort')}</h3></div><button className="btn small" onClick={() => setPw(true)}>{t('Ändern')}</button></div>}
    </div></section>}
    {full && <PhotoSync />}
    {full && <section><div className="sec"><h2>{t('Angemeldete Geräte')}</h2><button className="link" onClick={() => void attempt(async () => setPair(await nido.post('/api/pair', {})))}>{t('Gerät koppeln')}</button></div><div className="card list">{sessions.data?.map((s) => <div key={s.id} className="row"><div className="grow"><h3 className="clip">{s.deviceName}</h3><p className="small dim">{s.current ? t('Dieses Gerät') : t('Zuletzt {0}', when(s.lastSeen))}</p></div>{!s.current && <button className="btn small danger" onClick={() => setOut(s)}>{t('Abmelden')}</button>}</div>) || <p className="dim">{sessions.error || t('Lädt …')}</p>}</div></section>}
    <section className="stack">{isNative() && <button className="btn wide" onClick={() => void stopSync().then(forgetServer)}>{t('Anderen Server wählen')}</button>}<button className="btn wide danger" onClick={() => void stopSync().then(signOut)}><LogOut size={18} />{t('Abmelden')}</button><p className="small faint" style={{ textAlign: 'center' }}><ShieldCheck size={13} style={{ verticalAlign: -2 }} />{' '}{t('Alles läuft auf eurem eigenen Server.')}</p></section>
    {pin && <Sheet title={t('Tür-PIN')} onClose={() => setPin(false)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void save({ oldPassword: f.oldPassword, pin: f.pin }, 'PIN gespeichert'); }}><Field label={t('Dein Passwort')}><input className="input" type="password" autoComplete="current-password" value={f.oldPassword} onChange={(e) => setF({ ...f, oldPassword: e.target.value })} /></Field><Field label={t('Neue PIN')} hint={t('4 bis 10 Ziffern, keine einfache Reihe')}><input className="input num" type="password" inputMode="numeric" autoComplete="off" value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 10) })} /></Field><button className="btn primary" disabled={f.pin.length < 4 || !f.oldPassword}>{t('Speichern')}</button>{me.hasPin && <button type="button" className="btn danger" disabled={!f.oldPassword} onClick={() => void save({ oldPassword: f.oldPassword, pin: null }, 'PIN entfernt')}>PIN entfernen</button>}</form></Sheet>}
    {pw && <Sheet title={t('Passwort ändern')} onClose={() => setPw(false)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void save({ oldPassword: f.oldPassword, password: f.password }, t('Passwort geändert')); }}><Field label={t('Altes Passwort')}><input className="input" type="password" autoComplete="current-password" value={f.oldPassword} onChange={(e) => setF({ ...f, oldPassword: e.target.value })} /></Field><Field label={t('Neues Passwort')} hint={t('Mindestens 8 Zeichen')}><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field><button className="btn primary" disabled={f.password.length < 8 || !f.oldPassword}>{t('Speichern')}</button></form></Sheet>}
    {pair && <Sheet title={t('Gerät koppeln')} onClose={() => { setPair(null); sessions.refresh(); }}><div className="stack" style={{ textAlign: 'center' }}><p className="dim">{t('Scanne den Code mit der Kamera deines anderen Handys oder gib ihn dort ein.')}</p><div className="qr" dangerouslySetInnerHTML={{ __html: pair.qr }} /><p className="num" style={{ fontSize: 30, letterSpacing: '.18em', fontWeight: 600 }}>{pair.code}</p></div></Sheet>}
    {out && <Confirm title={t('Gerät abmelden?')} text={t('{0} hat danach keinen Zugriff mehr und muss sich neu anmelden.', out.deviceName)} yes={t('Abmelden')} onClose={() => setOut(null)} onYes={() => void attempt(async () => { await nido.del(`/api/sessions/${out.id}`); sessions.refresh(); }, t('Gerät abgemeldet'))} />}
  </>;
}

const TABS: Array<[Tab, string, LucideIcon]> = [['home', t('Zuhause'), House], ['rooms', t('Räume'), Armchair], ['scenes', t('Szenen'), Sparkles], ['me', t('Ich'), UserRound]];
function App() {
  const [tab, setTab] = useState<Tab>(() => (TABS.find((it) => `#${it[0]}` === location.hash)?.[0] ?? 'home')), [dev, setDev] = useState<string | null>(null), { online, snap } = useNido(), offlineSince = useMemo(() => (online ? 0 : Date.now()), [online]);
  useEffect(() => { history.replaceState(null, '', `#${tab}`); window.scrollTo(0, 0); }, [tab]);
  useEffect(() => { if (online && offlineSince) toast(t('Wieder verbunden')); }, [online, offlineSince]);
  if (!snap) return null;
  return <><main className="page control" key={tab}>{tab === 'home' ? <HomeTab open={setDev} go={setTab} /> : tab === 'rooms' ? <RoomsTab open={setDev} /> : tab === 'scenes' ? <ScenesTab /> : <MeTab />}</main>
    <nav className="tabs glass" aria-label={t('Bereiche')}>{TABS.map(([id, label, Icon]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon size={22} strokeWidth={1.8} />{label}</button>)}</nav>
    {dev && <DeviceSheet id={dev} onClose={() => setDev(null)} />}</>;
}
mount(<Gate><App /></Gate>);
