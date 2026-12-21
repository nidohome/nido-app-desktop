import { t } from '@nido/ui/lang';
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { ROOM_ACCENTS, ROOM_ICONS } from '../ui/roomIcons';
import type { Room } from '../../types/os';
import { Portal } from '../ui/Portal';

/** Raum anlegen oder bearbeiten: Name, Symbol, Akzentfarbe */
export const RoomEditor: React.FC<{ room?: Room | null; onClose: () => void; onSaved?: (room: Room) => void }> = ({ room = null, onClose, onSaved }) => {
  const { addRoom, updateRoom, deleteRoom, devices } = useOSStore();
  const [name, setName] = useState(room?.name || '');
  const [icon, setIcon] = useState(room?.icon && ROOM_ICONS[room.icon] ? room.icon : 'sofa');
  const [accent, setAccent] = useState(room?.accent || ROOM_ACCENTS[0]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const count = room ? devices.filter((d) => d.roomId === room.id).length : 0;

  const save = () => {
    const n = name.trim() || ROOM_ICONS[icon]?.label || t('Raum');
    if (room) {
      updateRoom(room.id, { name: n, icon, accent });
      onSaved?.({ ...room, name: n, icon, accent });
    } else {
      const r = addRoom(n, icon, accent);
      onSaved?.(r);
    }
    onClose();
  };

  return (
    <Portal>
    <motion.div
      className="nido-room-editor fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/40 backdrop-blur-[3px] electron-no-drag"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, scale: 0.94, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 30, scale: 0.96, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-strong rounded-[32px] w-full max-w-lg p-6"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="label-caps">{room ? t('Raum bearbeiten') : t('Neuer Raum')}</div>
            <div className="font-display text-3xl mt-0.5">{name.trim() || ROOM_ICONS[icon]?.label}</div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full glass-btn flex items-center justify-center" aria-label={t('Schließen')}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          placeholder={t('Name, z. B. {0}', ROOM_ICONS[icon]?.label)}
          className="mt-5 w-full h-12 rounded-2xl bg-white/[0.06] border border-white/12 px-4 text-[15px] outline-none focus:border-accent/60 placeholder:text-white/35"
        />

        <div className="label-caps mt-5 mb-2">{t('Symbol')}</div>
        <div className="grid grid-cols-10 gap-1.5">
          {Object.entries(ROOM_ICONS).map(([key, meta]) => {
            const Icon = meta.icon;
            const active = key === icon;
            return (
              <button
                key={key}
                title={meta.label}
                onClick={() => {
                  setIcon(key);
                  if (!name.trim()) setName('');
                }}
                className="aspect-square rounded-xl flex items-center justify-center transition"
                style={{
                  background: active ? accent : 'color-mix(in srgb, var(--ink,#fff) 6%, transparent)',
                  boxShadow: active ? `0 0 16px ${accent}88` : undefined,
                  border: '1px solid color-mix(in srgb, var(--ink,#fff) 10%, transparent)'
                }}
              >
                <Icon className="w-4 h-4" style={{ color: active ? '#2a1406' : 'color-mix(in srgb, var(--ink,#fff) 75%, transparent)' }} />
              </button>
            );
          })}
        </div>

        <div className="label-caps mt-5 mb-2">{t('Farbe')}</div>
        <div className="flex gap-2">
          {ROOM_ACCENTS.map((c) => (
            <button
              key={c}
              onClick={() => setAccent(c)}
              className="w-8 h-8 rounded-full transition"
              style={{
                background: c,
                boxShadow: accent === c ? `0 0 0 2px #0b0c10, 0 0 0 4px ${c}, 0 0 18px ${c}` : 'inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 50%, transparent)'
              }}
              aria-label={c}
            />
          ))}
        </div>

        <div className="mt-6 flex gap-2">
          {room && (
            <button
              onClick={() => {
                if (!confirmDelete) return setConfirmDelete(true);
                deleteRoom(room.id);
                onClose();
              }}
              className={`h-12 px-4 rounded-2xl flex items-center gap-2 text-sm transition ${
                confirmDelete ? 'bg-rose-500/80 text-white' : 'glass-btn text-rose-200'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {confirmDelete ? (count ? t('Löschen ({0} Geräte → ohne Raum)', count) : t('Wirklich löschen')) : t('Löschen')}
            </button>
          )}
          <button onClick={save} className="flex-1 h-12 rounded-2xl liquid-btn-primary text-sm font-semibold">
            {room ? t('Speichern') : t('Raum anlegen')}
          </button>
        </div>
      </motion.div>
    </motion.div>
    </Portal>
  );
};
