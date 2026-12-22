import React from 'react';
import { Clock3 } from 'lucide-react';
import type { Clock, DateStyle } from '@nido/shared/format';
import { clockChoices, clockExample, dateChoices, dateExample, deviceFormat, homeFormat, setDeviceFormat } from '@nido/ui/format';
import { t } from '@nido/ui/lang';
import { useNido } from '@nido/ui/store';

const FIELD = 'w-full rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 text-white text-sm outline-none tabular-nums';

/** Uhrzeit und Datum auf diesem Gerät. Ohne eigene Wahl gilt die des Zuhauses, ohne Server die Schreibweise der Sprache. */
export const FormatPanel: React.FC = () => {
  const server = Boolean(useNido().info), own = deviceFormat(), home = homeFormat();
  const same = (example: string) => (server ? t('Wie das Zuhause ({0})', example) : t('Passend zur Sprache ({0})', example));
  return (
    <div className="nido-format-panel liquid-glass rounded-3xl p-5 space-y-3 text-xs">
      <div className="text-sm font-semibold text-white flex items-center gap-2"><Clock3 className="w-4 h-4 text-amber-300" />{t('Uhrzeit und Datum')}</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block"><span className="text-white/65 block mb-1.5">{t('Uhrzeit')}</span>
          <select value={own.clock} onChange={(e) => setDeviceFormat({ clock: e.target.value as Clock })} className={FIELD}>
            <option value="">{same(clockExample(home.clock))}</option>
            {clockChoices().map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        <label className="block"><span className="text-white/65 block mb-1.5">{t('Datum')}</span>
          <select value={own.date} onChange={(e) => setDeviceFormat({ date: e.target.value as DateStyle })} className={FIELD}>
            <option value="">{same(dateExample(home.date))}</option>
            {dateChoices().map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select></label>
      </div>
    </div>
  );
};
