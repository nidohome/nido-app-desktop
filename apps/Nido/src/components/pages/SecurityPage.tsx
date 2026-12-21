import { t } from '@nido/ui/lang';
import React, { useState } from 'react';
import { BellRing, Loader2, LogOut } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import * as bridge from '../../services/nativeBridge';
import { RingPanel } from '../ui/RingPanel';
import { DoorsPage } from './DoorsPage';

/** Ring-Anmeldung: E-Mail + Passwort, danach der Code aus SMS/App. Der Token bleibt verschlüsselt auf dem Gerät. */
const RingConnect: React.FC = () => {
  const { ring, setRing, server } = useOSStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!ring.available && server?.me?.role === 'wall') return null;
  if (!ring.available) {
    return (
      <div className="lg rounded-[26px] p-5 text-[13px] text-white/65">{t('Ring (Klingel & Kameras) läuft in der Desktop-App (EXE), weil Ring nur dort sicher angemeldet werden kann. Auf Android und im Browser siehst du hier später die Vorschau, sobald die Desktop-App im Heimnetz läuft.')}</div>
    );
  }

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    const res = await bridge.ringLogin(needsCode ? { code } : { email, password });
    setBusy(false);
    if (res.ok && res.status) {
      setRing(res.status);
      setPassword('');
      setCode('');
      setNeedsCode(false);
      return;
    }
    if (res.needsCode) setNeedsCode(true);
    setMsg(res.message || t('Anmeldung fehlgeschlagen'));
  };

  return (
    <div className="lg rounded-[26px] p-5">
      <div className="flex items-center gap-3 mb-4">
        <span className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-300/30 flex items-center justify-center">
          <BellRing className="w-5 h-5 text-accent" />
        </span>
        <div>
          <div className="text-[15px] font-semibold">{t('Ring verbinden')}</div>
          <div className="text-[11.5px] text-white/50">{t('Dein Ring-Konto – danach Vorschau, Klingel-Meldung und Licht hier im Tablet.')}</div>
        </div>
      </div>
      {!needsCode ? (
        <div className="grid sm:grid-cols-2 gap-2">
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-Mail" type="email" className="h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none" />
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={t('Passwort')}
            type="password"
            className="h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none"
          />
        </div>
      ) : (
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder={t('Bestätigungscode aus SMS / E-Mail / App')}
          inputMode="numeric"
          autoFocus
          className="w-full h-12 rounded-2xl bg-white/[0.06] border border-white/12 px-4 text-[16px] tracking-[0.3em] outline-none"
        />
      )}
      {msg && <div className="mt-2 text-[12px] text-white/70">{msg}</div>}
      <button
        onClick={submit}
        disabled={busy || (needsCode ? !code.trim() : !email.trim() || !password)}
        className="mt-3 w-full h-11 rounded-2xl liquid-btn-primary text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {needsCode ? t('Code bestätigen') : t('Anmelden')}
      </button>
    </div>
  );
};

export const SecurityPage: React.FC = () => {
  const { ring, setRing } = useOSStore();
  return (
    <div className="nido-security-page pb-4 space-y-4">
      <div className="pt-1 flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[48px] leading-none">{t('Sicherheit')}</h1>
          <p className="text-[13px] text-white/55 mt-1.5">{t('Türen, Klingel und Kameras an einem Ort.')}</p>
        </div>
        {ring.connected && (
          <button
            onClick={async () => setRing(await bridge.ringLogout())}
            className="glass-btn rounded-full px-3 py-1.5 text-[11.5px] flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />{' '}{t('Ring abmelden')}</button>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{ring.connected ? <RingPanel /> : <RingConnect />}</div>
      <DoorsPage />
    </div>
  );
};
