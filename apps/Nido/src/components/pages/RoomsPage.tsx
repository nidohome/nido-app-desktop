import { t } from '@nido/ui/lang';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lightbulb, Pencil, Plus, Power, Radar, Thermometer } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { roomAccent, roomIcon } from '../ui/roomIcons';
import { DeviceTile } from '../ui/DeviceTile';
import { RoomEditor } from '../modals/RoomEditor';
import type { Room } from '../../types/os';

export const RoomsPage: React.FC = () => {
  const { rooms, devices, selectedRoomId, setSelectedRoomId, toggleDevice, setScannerOpen, canManage } = useOSStore();
  const [editing, setEditing] = useState<Room | null | 'new'>(null);
  const current = rooms.find((r) => r.id === selectedRoomId) || null;
  const unassigned = devices.filter((d) => !d.roomId || !rooms.some((r) => r.id === d.roomId));
  const shown = current ? devices.filter((d) => d.roomId === current.id) : selectedRoomId === 'none' ? unassigned : [];

  return (
    <div className="nido-rooms-page pb-4 space-y-4">
      <div className="flex items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="font-display text-[48px] leading-none">{t('Räume')}</h1>
          <p className="text-[13px] text-white/55 mt-1.5">
            {rooms.length ? t('{0} {1} · {2} Geräte', rooms.length, rooms.length === 1 ? 'Raum' : 'Räume', devices.length) : t('Leg deine Räume so an, wie dein Zuhause wirklich ist.')}
          </p>
        </div>
        {canManage && <button onClick={() => setEditing('new')} className="liquid-btn-primary rounded-2xl px-4 py-2.5 text-[13px] font-semibold flex items-center gap-1.5">
          <Plus className="w-4 h-4" />{' '}{t('Raum anlegen')}</button>}
      </div>

      <motion.div layout className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {rooms.map((room, i) => {
          const Icon = roomIcon(room.icon);
          const accent = roomAccent(room.accent, i);
          const list = devices.filter((d) => d.roomId === room.id);
          const lights = list.filter((d) => d.category === 'light');
          const on = lights.filter((d) => d.isOn).length;
          const temp = list.find((d) => d.measuredTemp !== undefined)?.measuredTemp;
          const active = selectedRoomId === room.id;
          return (
            <motion.div
              layout
              key={room.id}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={() => setSelectedRoomId(room.id)}
              className="relative lg liquid-specular rounded-[28px] p-4 min-h-[150px] cursor-pointer flex flex-col justify-between overflow-hidden transition"
              style={{
                boxShadow: active ? `inset 0 1px 0.5px color-mix(in srgb, var(--ink,#fff) 50%, transparent), 0 0 0 1px ${accent}88, 0 20px 50px -20px ${accent}` : undefined
              }}
            >
              <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full blur-2xl" style={{ background: `${accent}${on ? '40' : '18'}` }} />
              <div className="relative flex items-start justify-between">
                <span className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: `${accent}2e`, border: `1px solid ${accent}55` }}>
                  <Icon className="w-6 h-6" style={{ color: accent }} />
                </span>
                <div className="flex gap-1">
                  {lights.length > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const target = on === 0;
                        lights.forEach((d) => d.isOn !== target && toggleDevice(d.id));
                      }}
                      className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"
                      data-active={on > 0}
                      aria-label={t('Licht im Raum')}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canManage && <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(room);
                    }}
                    className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"
                    aria-label={t('Bearbeiten')}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>}
                </div>
              </div>
              <div className="relative">
                <div className="text-[17px] font-semibold">{room.name}</div>
                <div className="flex items-center gap-3 text-[11.5px] text-white/55 mt-0.5">
                  <span>{list.length}{' '}{t('Geräte')}</span>
                  {lights.length > 0 && (
                    <span className="flex items-center gap-1">
                      <Lightbulb className="w-3 h-3" />
                      {on}/{lights.length}
                    </span>
                  )}
                  {temp !== undefined && (
                    <span className="flex items-center gap-1">
                      <Thermometer className="w-3 h-3" />
                      {temp.toFixed(1)}°
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
        {canManage && <button
          onClick={() => setEditing('new')}
          className="rounded-[28px] min-h-[150px] border border-dashed border-white/20 hover:border-white/45 text-white/55 hover:text-white flex flex-col items-center justify-center gap-2 transition"
        >
          <Plus className="w-6 h-6" />
          <span className="text-[13px]">{t('Neuer Raum')}</span>
        </button>}
        {unassigned.length > 0 && (
          <button
            onClick={() => setSelectedRoomId('none')}
            className="rounded-[28px] min-h-[150px] lg p-4 text-left flex flex-col justify-end"
            style={selectedRoomId === 'none' ? { boxShadow: '0 0 0 1px color-mix(in srgb, var(--ink,#fff) 50%, transparent)' } : undefined}
          >
            <div className="text-[15px] font-semibold">{t('Ohne Raum')}</div>
            <div className="text-[11.5px] text-white/55">{unassigned.length}{' '}{t('Geräte zuordnen')}</div>
          </button>
        )}
      </motion.div>

      <AnimatePresence mode="wait">
        {(current || selectedRoomId === 'none') && (
          <motion.section
            key={selectedRoomId}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="lg rounded-[30px] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="font-display text-3xl">{current ? current.name : t('Ohne Raum')}</div>
              {canManage && <button onClick={() => setScannerOpen(true)} className="glass-btn rounded-full px-3 py-1.5 text-[11.5px] flex items-center gap-1.5">
                <Radar className="w-3.5 h-3.5" />{' '}{t('Gerät hinzufügen')}</button>}
            </div>
            {shown.length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5">
                {shown.map((d) => (
                  <DeviceTile key={d.id} device={d} />
                ))}
              </div>
            ) : (
              <div className="text-[12.5px] text-white/55 py-6 text-center">{t('Noch keine Geräte. Über „Gerät hinzufügen“ suchen – oder bei einem Gerät unter ⋯ den Raum wählen.')}</div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editing && <RoomEditor room={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(r) => setSelectedRoomId(r.id)} />}
      </AnimatePresence>
    </div>
  );
};
