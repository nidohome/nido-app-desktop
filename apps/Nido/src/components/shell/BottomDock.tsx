import { t } from '@nido/ui/lang';
import React from 'react';
import { DoorOpen, Gauge, Globe, LayoutGrid, Lightbulb, Settings, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { useOSStore } from '../../store/useOSStore';
import type { PageId } from '../../types/os';

const DOCK_ITEMS: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: t('Übersicht'), icon: LayoutGrid },
  { id: 'rooms', label: t('Räume'), icon: DoorOpen },
  { id: 'devices', label: t('Geräte'), icon: Lightbulb },
  { id: 'energy', label: t('Energie'), icon: Gauge },
  { id: 'doors', label: t('Sicherheit'), icon: ShieldCheck },
  { id: 'browser', label: t('Web'), icon: Globe },
  { id: 'settings', label: t('Einstellungen'), icon: Settings }
];

/** Schwebendes Glas-Dock der erweiterten Ansicht */
const SIMPLE_IDS: PageId[] = ['home', 'devices', 'energy', 'doors', 'settings'];

const WALL_HIDDEN: PageId[] = ['browser', 'connectivity', 'settings'];

export const BottomDock: React.FC<{ simple?: boolean; locked?: boolean }> = ({ simple = false, locked = false }) => {
  const { activePage, navigate } = useOSStore();
  const all = simple ? DOCK_ITEMS.filter((i) => SIMPLE_IDS.includes(i.id)).map((i) => (i.id === 'home' ? { ...i, label: t('Zuhause') } : i)) : DOCK_ITEMS;
  const items = locked ? all.filter((i) => !WALL_HIDDEN.includes(i.id)) : all;

  return (
    <nav className="nido-bottom-dock electron-no-drag">
      <div className="lg liquid-specular rounded-[26px] p-1.5 flex items-center gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`relative ${simple ? 'h-12 px-4' : 'h-11 px-3 sm:px-3.5'} rounded-[20px] flex items-center gap-2 text-[12.5px] font-medium transition active:scale-95`}
              aria-label={item.label}
            >
              {active && (
                <motion.div
                  layoutId="dock-active"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-[20px]"
                  style={{
                    background: 'linear-gradient(180deg, rgba(255,214,170,0.32), rgba(255,150,90,0.18))',
                    border: '1px solid rgba(255,220,185,0.45)',
                    boxShadow: 'inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 45%, transparent), 0 6px 24px -6px rgba(255,150,90,0.55)'
                  }}
                />
              )}
              <Icon className={`relative z-10 w-[18px] h-[18px] ${active ? 'text-white' : 'text-white/60'}`} />
              <span className={`relative z-10 ${active || simple ? 'inline' : 'hidden xl:inline'} ${active ? 'text-white' : 'text-white/60'}`}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
