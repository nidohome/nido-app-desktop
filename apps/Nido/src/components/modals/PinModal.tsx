import { t } from '@nido/ui/lang';
import React, { useEffect, useRef, useState } from 'react';
import { Check, Delete, ShieldCheck, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { Portal } from '../ui/Portal';

interface PinModalProps {
  /** Lokal gespeicherte PIN. Leer = es wurde noch keine festgelegt, dann geht nichts auf. */
  expectedPin?: string;
  /** Mit Server: prüft die PIN dort. Gibt einen Fehlertext zurück oder null, wenn sie stimmt. */
  verify?: (pin: string) => Promise<string | null>;
  title?: string;
  hint?: string;
  onSuccess: () => void;
  onClose: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({ expectedPin = '', verify, title = 'PIN eingeben', hint, onSuccess, onClose }) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const missing = !verify && !expectedPin;

  const submit = async (pin: string) => {
    if (!pin || busy) return;
    setBusy(true);
    const msg = verify ? await verify(pin) : pin === expectedPin ? null : t('Die PIN stimmt nicht');
    setBusy(false);
    if (msg === null) return onSuccess();
    setError(msg);
    setInput('');
  };
  const push = (digit: string) => {
    if (busy || missing || input.length >= 10) return;
    setError('');
    const next = input + digit;
    setInput(next);
    if (!verify && next.length >= expectedPin.length) void submit(next);
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (/^\d$/.test(e.key)) push(e.key);
    else if (e.key === 'Backspace') setInput((p) => p.slice(0, -1));
    else if (e.key === 'Enter') void submit(input);
    else if (e.key === 'Escape') onClose();
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  const key = 'h-14 rounded-2xl glass-btn font-semibold text-lg flex items-center justify-center disabled:opacity-40';
  return (
    <Portal>
      <div className="nido-pin-modal fixed inset-0 z-[110] bg-black/65 backdrop-blur-md flex items-center justify-center p-4 electron-no-drag">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1, x: error ? [0, -10, 10, -8, 8, 0] : 0 }}
          className="liquid-glass-strong w-full max-w-xs rounded-[30px] p-6 text-white"
          role="dialog"
          aria-label={title}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-5 h-5 text-accent shrink-0" />
              <span className="font-semibold text-[15px] truncate">{title}</span>
            </div>
            <button onClick={onClose} className="w-9 h-9 shrink-0 rounded-full glass-btn flex items-center justify-center" aria-label={t('Schließen')}>
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="h-16 flex flex-col items-center justify-center gap-2" aria-live="polite">
            {missing ? (
              <p className="text-center text-[12.5px] text-white/70">{t('Es gibt noch keine Tür-PIN. Lege sie in den Einstellungen unter „Matter, Hue & PIN“ fest.')}</p>
            ) : error ? (
              <p className="text-center text-[12.5px] text-rose-200">{error}</p>
            ) : input.length === 0 ? (
              <p className="text-center text-[12.5px] text-white/55">{hint || t('Deine PIN, bitte')}</p>
            ) : (
              <div className="flex gap-3">
                {Array.from({ length: input.length }, (_, i) => (
                  <span key={i} className="w-3.5 h-3.5 rounded-full bg-[#ffbe7a] shadow-[0_0_12px_rgba(255,170,100,0.8)]" />
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} onClick={() => push(d)} disabled={missing} className={key}>
                {d}
              </button>
            ))}
            <button onClick={() => setInput((p) => p.slice(0, -1))} disabled={missing} className={key} aria-label={t('Letzte Ziffer löschen')}>
              <Delete className="w-5 h-5 text-white/75" />
            </button>
            <button onClick={() => push('0')} disabled={missing} className={key}>
              0
            </button>
            {verify ? (
              <button onClick={() => submit(input)} disabled={busy || input.length < 4} className={key} data-active={input.length >= 4} aria-label={t('Bestätigen')}>
                <Check className="w-5 h-5" />
              </button>
            ) : (
              <span />
            )}
          </div>
        </motion.div>
      </div>
    </Portal>
  );
};
