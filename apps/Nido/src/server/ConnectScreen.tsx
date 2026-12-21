import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Search, WifiOff } from 'lucide-react';
import { findServer, forgetServer, isNative, signIn, useNido } from '@nido/ui/store';
import { nido } from '@nido/shared/client';
import { connectTo, switchToLocal } from './mode';
import { openServerPage } from './ServerAddModal';

const input = 'w-full h-12 rounded-2xl bg-black/30 border border-white/15 px-4 text-[15px] text-white outline-none focus:border-[#ffbe7a]/70 placeholder:text-white/35';
const primary = 'liquid-btn-primary w-full h-12 rounded-2xl text-[14.5px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60';
const quiet = 'w-full h-11 text-[13px] text-white/65 hover:text-white transition';

/** Verbinden, anmelden oder warten: alles, bevor das Zuhause auf dem Bildschirm steht */
export const ConnectScreen: React.FC = () => {
  const { status, info, note } = useNido();
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [withCode, setWithCode] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(what);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt');
    }
    setBusy('');
  };
  if (status === 'loading' || status === 'ready') return null;

  const search = () =>
    run('search', async () => {
      const [found] = await findServer();
      if (!found) throw new Error('Kein Nido Server gefunden. Ist das Tablet im selben WLAN? Sonst tippe die Adresse ein.');
      await connectTo(found);
    });

  return (
    <div className="nido-connect-screen absolute inset-0 z-20 overflow-y-auto flex p-5 electron-no-drag">
      <motion.div
        initial={{ opacity: 0, y: 20, filter: 'blur(10px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ type: 'spring', stiffness: 200, damping: 26 }}
        className="m-auto w-full max-w-[400px] liquid-glass-strong rounded-[34px] p-7 sm:p-8"
      >
        <h1 className="font-display text-[46px] leading-none">{status === 'login' ? info?.homeName || 'Nido' : 'Nido'}</h1>

        {status === 'server' && (
          <>
            <p className="mt-2 mb-6 text-[14px] text-white/65">Verbinde diesen Bildschirm mit deinem Zuhause.</p>
            <button className={primary} disabled={Boolean(busy)} onClick={search}>
              {busy === 'search' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {busy === 'search' ? 'Suche im WLAN …' : 'Server suchen'}
            </button>
            <form
              className="mt-5 space-y-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (address.trim()) void run('address', () => connectTo(address));
              }}
            >
              <label className="block text-[12.5px] text-white/60" htmlFor="srv">
                Adresse oder Kopplungs-Link
              </label>
              <div className="flex gap-2">
                <input id="srv" className={input} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="nido.local" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                <button className="glass-btn h-12 px-4 rounded-2xl text-[13.5px] font-medium" disabled={Boolean(busy)}>
                  {busy === 'address' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Weiter'}
                </button>
              </div>
            </form>
            <button className={`${quiet} mt-4`} onClick={switchToLocal}>
              Ohne Server nur auf diesem Gerät nutzen
            </button>
          </>
        )}

        {status === 'login' && (
          <>
            <p className="mt-2 mb-6 text-[14px] text-white/65">{withCode ? 'Den Code zeigt dir die Nido Verwaltung unter „Personen“.' : 'Melde dich an.'}</p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void run('login', () => (withCode ? connectTo(/#pair=/i.test(code) ? code : `${nido.base || location.origin}/#pair=${code.trim()}`) : signIn(() => nido.login(name.trim(), password))));
              }}
            >
              {withCode ? (
                <input className={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code" aria-label="Kopplungs-Code" autoCapitalize="characters" autoComplete="off" autoFocus />
              ) : (
                <>
                  <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" autoComplete="username" autoCapitalize="words" />
                  <input className={input} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Passwort" aria-label="Passwort" type="password" autoComplete="current-password" />
                </>
              )}
              <button className={primary} disabled={Boolean(busy) || (withCode ? !code.trim() : !name.trim() || !password)}>
                {busy === 'login' && <Loader2 className="w-4 h-4 animate-spin" />} Anmelden
              </button>
            </form>
            <button className={`${quiet} mt-3`} onClick={() => { setWithCode(!withCode); setError(''); }}>
              {withCode ? 'Mit Name und Passwort anmelden' : 'Mit Kopplungs-Code anmelden'}
            </button>
            {isNative() && (
              <button className={quiet} onClick={forgetServer}>
                Anderen Server wählen
              </button>
            )}
          </>
        )}

        {status === 'setup' && (
          <>
            <p className="mt-2 mb-6 text-[14px] text-white/65">Dieser Server ist neu. Richte zuerst dein Zuhause ein, das dauert zwei Minuten.</p>
            <button className={primary} onClick={() => openServerPage('/admin/')}>
              Zuhause einrichten
            </button>
          </>
        )}

        {status === 'offline' && (
          <>
            <p className="mt-3 text-[14px] text-white/70 flex gap-2.5">
              <WifiOff className="w-5 h-5 shrink-0 text-accent" /> Dein Nido Server antwortet gerade nicht. Ich versuche es alle paar Sekunden wieder.
            </p>
            {isNative() && (
              <button className={`${quiet} mt-4`} onClick={forgetServer}>
                Anderen Server wählen
              </button>
            )}
            <button className={quiet} onClick={switchToLocal}>
              Ohne Server weiter
            </button>
          </>
        )}

        {(error || note) && (
          <p role="alert" className="mt-4 rounded-2xl bg-rose-500/15 border border-rose-300/25 px-4 py-3 text-[13px] text-rose-100">
            {error || note}
          </p>
        )}
      </motion.div>
    </div>
  );
};
