import { useEffect, useState } from 'react';
import { Blinds, Car, Cctv, CircleGauge, DoorClosed, DoorOpen, Droplets, Fan, HardDrive, Lightbulb, Lock, LockOpen, Minus, PersonStanding, Plug, Plus, Power, Refrigerator, Sprout, Star, Thermometer, ToggleRight, Tv, Zap, type LucideIcon } from 'lucide-react';
import type { DeviceType, NidoDevice } from '@nido/shared';
import { hexToHs, hsToHex, kelvinToHex } from '@nido/shared/color';
import { PinSheet, Sheet, Slider, Toggle, attempt, control, lockCommand, nido, size, toast, useNido } from '@nido/ui';

const ICONS: Record<DeviceType, LucideIcon> = { light: Lightbulb, switch: ToggleRight, plug: Plug, cover: Blinds, lock: Lock, sensor: CircleGauge, camera: Cctv, climate: Thermometer, tv: Tv, vacuum: Fan, appliance: Refrigerator, garden: Sprout, energy: Zap, nas: HardDrive };
export const iconOf = (d: NidoDevice) => {
  if (d.type === 'lock') return d.state.locked === false ? LockOpen : Lock;
  if (d.type === 'sensor') return d.state.water !== undefined ? Droplets : d.state.motion !== undefined ? PersonStanding : d.state.open !== undefined ? (d.state.open ? DoorOpen : DoorClosed) : Thermometer;
  return ICONS[d.type] || Car;
};
const has = (d: NidoDevice, c: NidoDevice['capabilities'][number]) => d.capabilities.includes(c);
export const isActive = (d: NidoDevice) => d.online && (d.type === 'lock' ? d.state.locked === false : d.type === 'cover' ? (d.state.position ?? 0) > 0 : d.type === 'sensor' ? Boolean(d.state.open || d.state.motion || d.state.water) : Boolean(d.state.on));
const de = (n: number, digits = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });

export function stateText(d: NidoDevice): string {
  const s = d.state;
  if (!d.online) return d.type === 'nas' ? 'Schläft' : 'Nicht erreichbar';
  const out: string[] = [];
  if (d.type === 'lock') out.push(s.locked === undefined ? 'Unbekannt' : s.locked ? 'Verschlossen' : 'Offen');
  else if (d.type === 'cover') out.push(s.position === undefined ? 'Bereit' : s.position >= 100 ? 'Offen' : s.position <= 0 ? 'Geschlossen' : `${Math.round(s.position)} % offen`);
  else if (d.type === 'climate') { if (s.temperature !== undefined) out.push(`${de(s.temperature)}°`); if (s.targetTemp !== undefined) out.push(`Ziel ${de(s.targetTemp)}°`); }
  else if (d.type === 'nas') out.push(s.storageTotal ? `${size((s.storageTotal || 0) - (s.storageUsed || 0))} frei` : 'An');
  else {
    if (s.water !== undefined) out.push(s.water ? 'Wasser erkannt!' : 'Trocken');
    if (s.open !== undefined) out.push(s.open ? 'Offen' : 'Zu');
    if (s.motion !== undefined) out.push(s.motion ? 'Bewegung' : 'Ruhig');
    if (s.on !== undefined) out.push(s.on ? (s.brightness && has(d, 'brightness') ? `${Math.round(s.brightness)} %` : 'An') : 'Aus');
    if (s.temperature !== undefined) out.push(`${de(s.temperature)}°`);
    if (s.humidity !== undefined) out.push(`${de(s.humidity, 0)} %`);
  }
  if (s.powerW !== undefined && d.type !== 'light' && (s.on !== false || d.type === 'energy')) out.push(`${de(s.powerW, 0)} W`);
  return out.join(' · ') || 'Bereit';
}

/** Türbefehl mit PIN-Abfrage, sobald der Server sie verlangt */
export function useLock() {
  const [ask, setAsk] = useState<{ d: NidoDevice; a: 'lock' | 'unlock' | 'latch' } | null>(null);
  const words = { lock: 'ist abgeschlossen', unlock: 'ist aufgeschlossen', latch: 'ist offen' };
  const run = async (d: NidoDevice, a: 'lock' | 'unlock' | 'latch') => {
    const r = await lockCommand(d.id, a);
    if (r === 'ok') toast(`${d.name} ${words[a]}`); else if (r === 'pin') setAsk({ d, a }); else toast(r, true);
  };
  const sheet = ask && <PinSheet title={ask.d.name} onClose={() => setAsk(null)} onPin={async (pin) => { const r = await lockCommand(ask.d.id, ask.a, pin); if (r === 'ok') { toast(`${ask.d.name} ${words[ask.a]}`); return null; } return r; }} />;
  return { run, sheet };
}

export function Tile({ d, onOpen, onLock }: { d: NidoDevice; onOpen: () => void; onLock: (a: 'lock' | 'unlock') => void }) {
  const Icon = iconOf(d), on = isActive(d), s = d.state, alarm = Boolean(d.online && (s.water || (d.type === 'lock' && s.locked === false)));
  const can = has(d, 'on') || has(d, 'lock') || has(d, 'position') || (has(d, 'wake') && !d.online);
  const tint = d.type === 'light' && on ? s.color || (s.kelvin ? kelvinToHex(s.kelvin) : '#ffd3a4') : undefined;
  const act = () => {
    if (has(d, 'wake') && !d.online) void control(d.id, { wake: true }).then((ok) => ok && toast(`${d.name} wird geweckt`));
    else if (has(d, 'lock')) onLock(s.locked === false ? 'lock' : 'unlock');
    else if (has(d, 'position') && !has(d, 'on')) void control(d.id, { position: on ? 0 : 100 });
    else void control(d.id, { on: !s.on });
  };
  return (
    <article className={`tile${on ? ' on' : ''}${alarm ? ' alarm' : ''}${d.online || d.type === 'nas' ? '' : ' off'}`} style={tint ? ({ '--tint': tint } as React.CSSProperties) : undefined}>
      {can ? <button className="tile-icon" aria-pressed={on} aria-label={`${d.name} schalten`} onClick={act}><Icon size={22} strokeWidth={1.8} /></button> : <span className="tile-icon"><Icon size={22} strokeWidth={1.8} /></span>}
      <button className="tile-body" onClick={onOpen} aria-label={`${d.name}, ${stateText(d)}. Details öffnen`}><b>{d.name}</b><span className={d.error ? 'err' : ''}>{d.error || stateText(d)}</span></button>
    </article>
  );
}

const SWATCHES = ['#ff5a4f', '#ff9d3c', '#ffd75e', '#63e08c', '#4fd6e8', '#5c8dff', '#a06bff', '#ff6fc1'];
function LightControls({ d }: { d: NidoDevice }) {
  const s = d.state, toHs = (c: string) => { const x = hexToHs(c); return { h: Math.round(x.h * 360), s: Math.round(x.s * 100) }; }, hasColor = has(d, 'color'), [mode, setMode] = useState<'temp' | 'color'>(hasColor && s.colorMode === 'color' ? 'color' : 'temp'), hs = toHs(s.color || '#ffb367');
  const [hue, setHue] = useState(hs.h), [sat, setSat] = useState(hs.s);
  // Farbe von außen übernehmen, z. B. wenn jemand anders sie ändert
  useEffect(() => { if (s.colorMode === 'color' && s.color) { const n = toHs(s.color); if (n.s > 3) setHue(n.h); setSat(n.s); } }, [s.color, s.colorMode]);
  return <>
    {has(d, 'brightness') && <Slider label="Helligkeit" min={1} value={s.on ? s.brightness ?? 100 : 1} onChange={(v) => void control(d.id, { on: true, brightness: v })} />}
    {hasColor && has(d, 'kelvin') && <div className="seg" role="tablist"><button role="tab" aria-selected={mode === 'temp'} onClick={() => setMode('temp')}>Weiß</button><button role="tab" aria-selected={mode === 'color'} onClick={() => setMode('color')}>Farbe</button></div>}
    {has(d, 'kelvin') && mode === 'temp' && <Slider full label="Weißton" unit="K" min={2200} max={6500} step={50} value={s.kelvin ?? 3000} fill="linear-gradient(90deg,#ff9a3c,#ffd7a1,#fff3e4,#dfeaff)" onChange={(v) => void control(d.id, { on: true, kelvin: v })} />}
    {hasColor && (mode === 'color' || !has(d, 'kelvin')) && <>
      <Slider full label="Farbton" unit="" max={360} value={hue} fill="linear-gradient(90deg,#f44,#fd4,#4e6,#4df,#54f,#f4c,#f44)" onChange={(v) => { setHue(v); void control(d.id, { on: true, color: hsToHex(v / 360, Math.max(0.3, sat / 100)) }); }} />
      <Slider full label="Sättigung" value={sat} fill={`linear-gradient(90deg,#fff,${hsToHex(hue / 360, 1)})`} onChange={(v) => { setSat(v); void control(d.id, { on: true, color: hsToHex(hue / 360, v / 100) }); }} />
      <div className="swatches">{SWATCHES.map((c) => <button key={c} style={{ background: c }} aria-label={`Farbe ${c}`} onClick={() => void control(d.id, { on: true, color: c })} />)}</div>
    </>}
  </>;
}

export function DeviceSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { snap } = useNido(), d = snap?.devices.find((x) => x.id === id), lock = useLock();
  if (!d || !snap) return null;
  const s = d.state, room = snap.rooms.find((r) => r.id === d.roomId)?.name, edit = ['admin', 'member'].includes(snap.me.role);
  const facts = ([['Temperatur', s.temperature !== undefined && `${de(s.temperature)} °C`], ['Luftfeuchte', s.humidity !== undefined && `${de(s.humidity, 0)} %`], ['Leistung', s.powerW !== undefined && `${de(s.powerW, 0)} W`], ['Verbraucht', s.energyKwh !== undefined && `${de(s.energyKwh)} kWh`], ['Batterie', s.battery !== undefined && `${de(s.battery, 0)} %`], ['Speicher', s.storageTotal && `${size(s.storageUsed || 0)} von ${size(s.storageTotal)}`], ['Hersteller', [d.brand, d.model].filter(Boolean).join(' ')], ['Raum', room]] as Array<[string, string | false | 0 | undefined]>).filter((f) => f[1]);
  return (
    <Sheet title={d.name} onClose={onClose} action={edit && <button className={`icon-btn${d.favorite ? ' on' : ''}`} aria-pressed={d.favorite} aria-label="Favorit" onClick={() => void attempt(() => nido.patch(`/api/devices/${d.id}`, { favorite: !d.favorite }))}><Star size={19} fill={d.favorite ? 'currentColor' : 'none'} /></button>}>
      <div className="stack">
        {d.error && <p className="err" role="alert">{d.error}</p>}
        {has(d, 'on') && <div className="row card"><div className="grow"><h3>{s.on ? 'An' : 'Aus'}</h3>{s.on && <p className="small dim">{stateText(d)}</p>}</div><Toggle on={Boolean(s.on)} label={`${d.name} an oder aus`} onChange={(on) => void control(d.id, { on })} /></div>}
        {d.type === 'light' && <LightControls d={d} />}
        {has(d, 'position') && <><Slider label="Öffnung" value={s.position ?? 0} onChange={(v) => void control(d.id, { position: v })} /><div className="row"><button className="btn grow" onClick={() => void control(d.id, { position: 100 })}>Ganz auf</button><button className="btn grow" onClick={() => void control(d.id, { position: 0 })}>Ganz zu</button></div></>}
        {has(d, 'targetTemp') && <div className="card climate"><button className="icon-btn" aria-label="Kühler" onClick={() => void control(d.id, { targetTemp: Math.max(5, (s.targetTemp ?? 20) - 0.5) })}><Minus /></button><div><strong className="num">{de(s.targetTemp ?? 20)}°</strong><span className="dim small">{s.temperature !== undefined ? `gerade ${de(s.temperature)}°` : 'Zieltemperatur'}</span></div><button className="icon-btn" aria-label="Wärmer" onClick={() => void control(d.id, { targetTemp: Math.min(30, (s.targetTemp ?? 20) + 0.5) })}><Plus /></button></div>}
        {has(d, 'lock') && <div className="row wrap"><button className="btn grow" disabled={s.locked === true} onClick={() => void lock.run(d, 'lock')}><Lock size={18} />Abschließen</button><button className="btn grow" disabled={s.locked === false} onClick={() => void lock.run(d, 'unlock')}><LockOpen size={18} />Aufschließen</button>{has(d, 'latch') && <button className="btn primary wide" onClick={() => void lock.run(d, 'latch')}><DoorOpen size={18} />Tür öffnen</button>}</div>}
        {has(d, 'wake') && !d.online && <button className="btn primary wide" onClick={() => void control(d.id, { wake: true }).then((ok) => ok && toast('Aufwecken gesendet'))}><Power size={18} />Aufwecken</button>}
        {facts.length > 0 && <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>}
      </div>
      {lock.sheet}
    </Sheet>
  );
}
