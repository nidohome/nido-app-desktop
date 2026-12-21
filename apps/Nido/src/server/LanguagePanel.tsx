import React from 'react';
import { Languages } from 'lucide-react';
import { LANGS, isLang } from '@nido/shared/i18n';
import { deviceLang, lang, setDeviceLang, t } from '@nido/ui/lang';
import { useNido } from '@nido/ui/store';

/** Sprache dieses Geräts. Ohne eigene Wahl gilt die des Zuhauses, ohne Server die des Systems. */
export const LanguagePanel: React.FC = () => {
  const home = useNido().info?.lang, own = deviceLang(), name = (l: string) => LANGS.find((x) => x.id === l)?.name || l;
  return (
    <div className="nido-language-panel liquid-glass rounded-3xl p-5 space-y-3 text-xs">
      <div className="text-sm font-semibold text-white flex items-center gap-2"><Languages className="w-4 h-4 text-amber-300" />{t('Sprache')}</div>
      <select value={own || ''} onChange={(e) => setDeviceLang(isLang(e.target.value) ? e.target.value : null)} className="w-full rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 text-white text-sm outline-none">
        <option value="">{isLang(home) ? t('Wie das Zuhause ({0})', name(home)) : t('Wie das System ({0})', name(lang))}</option>
        {LANGS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </div>
  );
};
