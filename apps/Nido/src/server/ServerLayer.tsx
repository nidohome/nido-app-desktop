import { t } from '@nido/ui/lang';
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FolderOpen, Images, LayoutGrid, Lock, PlayCircle, Settings2, Smartphone, X } from 'lucide-react';
import { lockCommand, useNido } from '@nido/ui/store';
import { nido } from '@nido/shared/client';
import { useOSStore } from '../store/useOSStore';
import * as bridge from '../services/nativeBridge';
import { PinModal } from '../components/modals/PinModal';
import { Portal } from '../components/ui/Portal';
import { closePin, usePinRequest } from './remote';
import { becomeWall, lockWall, rememberAsked, unlockWall, useWallLocked, wallAsked } from './wall';
import { openServerPage } from './ServerAddModal';

const asText = (e: unknown) => (e instanceof Error ? e.message : t('Das hat nicht geklappt'));

/** Alles, was mit Nido Server über der Oberfläche liegt: Meldungen, Tür-PIN, Wand-Sperre und die Frage nach dem Wand-Dashboard */
export const ServerLayer: React.FC = () => {
  const { server, activePage, navigate, rooms } = useOSStore();
  const { toasts } = useNido();
  const pin = usePinRequest();
  const role = server?.me?.role;
  const locked = useWallLocked(role);
  const [ask, setAsk] = useState(false);

  // Gesperrt: Systemtasten aus (Android: angeheftete App, Windows/Mac: Kiosk-Vollbild)
  useEffect(() => {
    if (role) void bridge.setKiosk(locked);
  }, [locked, role]);
  useEffect(() => {
    if (locked && ['settings', 'browser', 'connectivity'].includes(activePage)) navigate('home');
  }, [locked, activePage, navigate]);

  // Nur auf Bildschirmen fragen, die an einer Wand hängen könnten, und nur einmal
  useEffect(() => {
    if (role === 'admin' && !wallAsked() && (bridge.getPlatform() === 'android' || matchMedia('(pointer: coarse) and (min-width: 700px)').matches)) setAsk(true);
  }, [role]);

  return (
    <Portal>
      <div className="nido-server-layer fixed z-[120] bottom-24 left-0 right-0 flex flex-col items-center gap-2 px-4 pointer-events-none" aria-live="polite">
        <AnimatePresence>
          {toasts.map((it) => (
            <motion.div
              key={it.id}
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6 }}
              className={`liquid-glass-strong rounded-full px-5 py-2.5 text-[13px] font-medium ${it.bad ? 'text-rose-100' : 'text-white'}`}
            >
              {it.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {pin && (
        <PinModal
          title={pin.name}
          hint={pin.action === 'latch' ? t('PIN zum Öffnen der Tür') : t('PIN zum Aufschließen')}
          verify={async (p) => {
            const r = await lockCommand(pin.deviceId, pin.action, p);
            return r === 'ok' ? null : r;
          }}
          onSuccess={() => closePin(true)}
          onClose={() => closePin(false)}
        />
      )}
      {ask && <WallDialog onClose={() => setAsk(false)} rooms={rooms.length} />}
    </Portal>
  );
};

export const WallDialog: React.FC<{ onClose: () => void; rooms: number }> = ({ onClose, rooms }) => {
  const [name, setName] = useState('Wand-Tablet');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Portal>
      <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
        <motion.form
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="liquid-glass-strong w-full max-w-md rounded-[32px] p-7 text-white"
          role="dialog"
          aria-label="Wand-Dashboard"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await becomeWall(name.trim() || 'Wand-Tablet');
              onClose();
            } catch (x) {
              setError(asText(x));
            }
            setBusy(false);
          }}
        >
          <h2 className="font-display text-[34px] leading-[1.05]">{t('Dieses Gerät als festes Wand-Dashboard nutzen?')}</h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-white/65">{t('Dann bleibt der Bildschirm an, zeigt in Ruhe Uhr, Wetter und Fotos, und in die Einstellungen kommt nur, wer die Admin-PIN kennt. Das Tablet sieht {0}; ändern kannst du das in der Verwaltung.', rooms === 1 ? 'deinen Raum' : `deine ${rooms} Räume`)}</p>
          <label className="block mt-5 text-[12.5px] text-white/60" htmlFor="wn">{t('Name')}</label>
          <input id="wn" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-1.5 w-full h-12 rounded-2xl bg-black/30 border border-white/15 px-4 text-[15px] outline-none focus:border-[#ffbe7a]/70" />
          {error && <p role="alert" className="mt-3 text-[13px] text-rose-200">{error}</p>}
          <div className="mt-6 grid grid-cols-2 gap-2.5">
            <button type="button" className="glass-btn h-12 rounded-2xl text-[14px]" onClick={() => { rememberAsked(); onClose(); }}>{t('Nein')}</button>
            <button className="liquid-btn-primary h-12 rounded-2xl text-[14px] font-semibold" disabled={busy}>{t('Als Wand-Dashboard')}</button>
          </div>
        </motion.form>
      </div>
    </Portal>
  );
};

const APPS = [
  { path: '/photos/', name: t('Photos'), icon: Images, who: ['admin', 'member'] },
  { path: '/files/', name: t('Files'), icon: FolderOpen, who: ['admin', 'member'] },
  { path: '/media/', name: t('Media'), icon: PlayCircle, who: ['admin', 'member'] },
  { path: '/control/', name: t('Steuerung'), icon: Smartphone, who: ['admin', 'member', 'guest'] },
  { path: '/admin/', name: t('Verwaltung'), icon: Settings2, who: ['admin'] }
];

/** Oberleiste: andere Nido Apps bzw. am Wand-Tablet das Schloss */
export const ServerButtons: React.FC = () => {
  const { server } = useOSStore();
  const { snap } = useNido();
  const locked = useWallLocked(server?.me?.role);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState(false);
  if (!server?.me) return null;
  const role = server.me.role;
  const btn = 'lg w-10 h-10 rounded-full flex items-center justify-center transition active:scale-90';
  return (
    <>
      {!server.online && <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-rose-500/25 border border-rose-300/40 text-rose-50">{t('Server nicht erreichbar')}</span>}
      {role === 'wall' ? (
        <button className={btn} aria-label={locked ? t('Entsperren') : t('Sperren')} onClick={() => (locked ? setPin(true) : lockWall())}>
          <Lock className={`w-4 h-4 ${locked ? 'text-white/60' : 'text-accent'}`} />
        </button>
      ) : (
        <button className={btn} aria-label={t('Nido Apps')} onClick={() => setOpen(true)}>
          <LayoutGrid className="w-4 h-4" />
        </button>
      )}
      {pin && (
        <PinModal
          title={t('Wand-Modus entsperren')}
          hint="Admin-PIN"
          verify={(p) => unlockWall(p).then(() => null, asText)}
          onSuccess={() => setPin(false)}
          onClose={() => setPin(false)}
        />
      )}
      {open && (
        <Portal>
          <div className="fixed inset-0 z-[80] bg-black/40 backdrop-blur-[6px]" onClick={() => setOpen(false)}>
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-16 right-3 sm:right-4 w-[min(340px,calc(100vw-24px))] liquid-glass-strong rounded-[30px] p-4 text-white"
            >
              <div className="flex items-center justify-between pl-2 pb-3">
                <span className="text-[14px] font-semibold truncate">{server.settings?.homeName || t('Nido')}</span>
                <button onClick={() => setOpen(false)} className="w-9 h-9 rounded-full glass-btn flex items-center justify-center" aria-label={t('Schließen')}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {APPS.filter((a) => a.who.includes(role) && (a.path === '/admin/' || snap?.web.includes(a.path)) && (!['/photos/', '/files/', '/media/'].includes(a.path) || snap?.services.includes('photos'))).map((a) => (
                  <button key={a.path} onClick={() => openServerPage(a.path)} className="glass-btn rounded-[20px] py-4 flex flex-col items-center gap-2 text-[12px]">
                    <a.icon className="w-6 h-6" strokeWidth={1.6} /> {a.name}
                  </button>
                ))}
              </div>
              {!nido.sameOrigin && <p className="mt-3 px-2 text-[11.5px] text-white/50">{t('Öffnet sich im Browser.')}</p>}
            </motion.div>
          </div>
        </Portal>
      )}
    </>
  );
};
