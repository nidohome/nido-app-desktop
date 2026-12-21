import { t } from '@nido/ui/lang';
import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Send, Trash2 } from 'lucide-react';
import type { Notification, PushDevice } from '@nido/shared';
import { nido } from '@nido/shared/client';
import { disablePush, enablePush, pushSupport } from '@nido/ui/push';
import { attempt } from '@nido/ui/store';

type Level = Notification['level'];
const LEVELS: Array<[Level, string]> = [['alarm', t('Alarm')], ['warn', t('Wichtig')], ['info', t('Alles andere')]];

/** Mitteilungen aufs Handy, auch wenn Nido zu ist. Gleiche Funktion wie in der Verwaltung, im Look des Dashboards. */
export const PushPanel: React.FC = () => {
  const [list, setList] = useState<PushDevice[] | null>(null), [busy, setBusy] = useState(false), sup = pushSupport(), mine = localStorage.getItem('nido.push') || '';
  const load = () => nido.get<{ devices: PushDevice[] }>('/api/push').then((r) => setList(r.devices), () => setList([]));
  useEffect(() => { void load(); }, []);
  const go = (fn: () => Promise<unknown>, done: string) => { setBusy(true); void attempt(fn, done).finally(() => { setBusy(false); void load(); }); };
  const here = list?.some((d) => d.id === mine);
  return (
    <div className="nido-push-panel liquid-glass rounded-3xl p-5 space-y-3 text-xs mb-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-white">
        <Bell className="w-4 h-4 text-amber-300" />{' '}{t('Mitteilungen')}<span className="flex-1" />
        {sup.ok && (here
          ? <button disabled={busy} onClick={() => go(() => disablePush(), t('Dieses Gerät bekommt keine Mitteilungen mehr'))} className="glass-btn rounded-full px-3 py-1.5 text-[11.5px] flex items-center gap-1.5"><BellOff className="w-3.5 h-3.5" />{' '}{t('Aus')}</button>
          : <button disabled={busy} onClick={() => go(() => enablePush(), t('Mitteilungen sind an'))} className="liquid-btn-primary rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold">{t('Auf diesem Gerät an')}</button>)}
      </div>
      <p className="text-white/55">{sup.ok ? t('Nido meldet sich auch, wenn es geschlossen ist, direkt über den Push-Dienst des Browsers, ohne Server von uns dazwischen. Der Inhalt ist verschlüsselt.') : sup.why}</p>
      {list?.map((d) => (
        <div key={d.id} className="rounded-2xl bg-white/[0.05] border border-white/10 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[13px] text-white">{d.name}{d.id === mine ? t(' (dieses Gerät)') : ''}</span>
            <button aria-label={t('Probe senden')} onClick={() => go(() => nido.post(`/api/push/${d.id}/test`, {}), t('Probe geschickt'))} className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"><Send className="w-3.5 h-3.5" /></button>
            <button aria-label={t('Entfernen')} onClick={() => go(() => disablePush(d.id), t('Entfernt'))} className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LEVELS.map(([l, name]) => {
              const on = d.levels.includes(l);
              return <button key={l} onClick={() => go(() => nido.patch(`/api/push/${d.id}`, { levels: on ? d.levels.filter((x) => x !== l) : [...d.levels, l] }), t('Gespeichert'))} className={`rounded-full px-3 py-1.5 text-[11.5px] border ${on ? 'bg-sky-400/20 border-sky-300/40 text-sky-100' : 'border-white/12 text-white/55'}`}>{name}</button>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
