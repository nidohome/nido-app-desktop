import { t } from '@nido/ui/lang';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Star, LayoutGrid } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { roomAccent, roomIcon } from './roomIcons';
import { RoomEditor } from '../modals/RoomEditor';

/** Raum-Wechsler als Glas-Leiste: Alle · Favoriten · eigene Räume · + */
export const RoomSwitcher: React.FC<{ layoutId?: string; size?: 'md' | 'lg' }> = ({ layoutId = 'room-switch', size = 'md' }) => {
  const { rooms, devices, selectedRoomId, setSelectedRoomId } = useOSStore();
  const [adding, setAdding] = useState(false);
  const items = [
    { id: 'all', name: t('Alle'), icon: LayoutGrid, accent: '#ffb367', count: devices.length },
    { id: 'fav', name: t('Favoriten'), icon: Star, accent: '#ffd25e', count: devices.filter((d) => d.favorite).length },
    ...rooms.map((r, i) => ({
      id: r.id,
      name: r.name,
      icon: roomIcon(r.icon),
      accent: roomAccent(r.accent, i),
      count: devices.filter((d) => d.roomId === r.id).length
    }))
  ];
  const pad = size === 'lg' ? 'px-4 py-2.5 text-[13.5px]' : 'px-3.5 py-2 text-[12.5px]';

  return (
    <>
      <div className="nido-room-switcher flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 py-1">
        {items.map((it) => {
          const active = selectedRoomId === it.id;
          const Icon = it.icon;
          return (
            <button
              key={it.id}
              onClick={() => setSelectedRoomId(it.id)}
              className={`relative shrink-0 rounded-full ${pad} flex items-center gap-2 font-medium transition active:scale-95`}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full"
                  style={{
                    background: `linear-gradient(180deg, ${it.accent}40, ${it.accent}1c)`,
                    border: `1px solid ${it.accent}70`,
                    boxShadow: `inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 35%, transparent), 0 0 22px ${it.accent}38`
                  }}
                />
              )}
              <Icon className="relative w-4 h-4" style={{ color: active ? it.accent : 'color-mix(in srgb, var(--ink,#fff) 55%, transparent)' }} />
              <span className={`relative whitespace-nowrap ${active ? 'text-white' : 'text-white/60'}`}>{it.name}</span>
              {it.count > 0 && <span className={`relative text-[10.5px] tabular-nums ${active ? 'text-white/70' : 'text-white/35'}`}>{it.count}</span>}
            </button>
          );
        })}
        <button
          onClick={() => setAdding(true)}
          className={`shrink-0 rounded-full ${pad} flex items-center gap-1.5 text-white/55 hover:text-white border border-dashed border-white/20 hover:border-white/40 transition`}
        >
          <Plus className="w-3.5 h-3.5" />{t('Raum')}</button>
      </div>
      <AnimatePresence>
        {adding && <RoomEditor onClose={() => setAdding(false)} onSaved={(r) => setSelectedRoomId(r.id)} />}
      </AnimatePresence>
    </>
  );
};
