import React, { useState } from 'react';
import { ArrowUp, Check } from 'lucide-react';
import type { AiAnswer } from '@nido/shared';
import { nido } from '@nido/shared/client';
import { t } from '@nido/ui/lang';
import { attempt, useNido } from '@nido/ui/store';

/** „Frag Nido“: ein Satz rein, Nido AI schaltet oder schlägt einen Ablauf vor. Nur sichtbar, wenn Nido AI eingerichtet ist. */
export const AskBar: React.FC = () => {
  const { info, snap } = useNido(), [text, setText] = useState(''), [busy, setBusy] = useState(false), [a, setA] = useState<AiAnswer | null>(null);
  if (!info?.ai || !snap || !['admin', 'member'].includes(snap.me.role)) return null;
  const ask = () => { if (!text.trim() || busy) return; setBusy(true); setA(null); void attempt(async () => { setA(await nido.post<AiAnswer>('/api/ai/ask', { text })); setText(''); }).finally(() => setBusy(false)); };
  return (
    <div className="nido-ask mt-3 max-w-xl">
      <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="lg liquid-specular rounded-2xl flex items-center gap-2 pl-4 pr-1.5 py-1.5">
        <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder={busy ? t('Nido denkt nach …') : t('Frag Nido, zum Beispiel: Licht im Wohnzimmer gemütlich')} className="flex-1 bg-transparent outline-none text-[13.5px] text-white placeholder:text-white/45" />
        <button disabled={busy || !text.trim()} aria-label={t('Fragen')} className="liquid-btn-primary rounded-xl w-8 h-8 flex items-center justify-center disabled:opacity-40"><ArrowUp className="w-4 h-4" /></button>
      </form>
      {a && (
        <div className="mt-2 liquid-glass rounded-2xl px-4 py-3 text-[13px] text-white/85 space-y-2">
          <p>{a.text}</p>
          {a.done.length > 0 && <p className="text-white/55 flex items-center gap-1.5"><Check className="w-3.5 h-3.5" />{a.done.join(', ')}</p>}
          {a.draft && (
            <div className="flex items-center gap-2 pt-1">
              <span className="flex-1 text-white/70">{t('Vorschlag: Ablauf „{0}“', a.draft.name)}</span>
              <button className="liquid-btn-primary rounded-full px-3 py-1.5 text-[12px] font-semibold" onClick={() => void attempt(async () => { const { id: _id, ...rest } = a.draft!; await nido.post('/api/automations', rest); setA({ ...a, draft: undefined }); }, t('Ablauf gespeichert'))}>{t('Speichern')}</button>
              <button className="glass-btn rounded-full px-3 py-1.5 text-[12px]" onClick={() => setA({ ...a, draft: undefined })}>{t('Verwerfen')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
