import { t } from '@nido/ui/lang';
import React from 'react';
import { motion } from 'framer-motion';
import { LayoutGrid, Home } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import type { ViewMode } from '../../types/os';

const OPTIONS: { value: ViewMode; label: string; icon: React.ElementType }[] = [
  { value: 'simple', label: t('Einfach'), icon: Home },
  { value: 'advanced', label: t('Erweitert'), icon: LayoutGrid }
];

/** Umschalter Einfach / Erweitert direkt auf der Startseite */
export const ViewModeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { settings, updateSettings } = useOSStore();
  return (
    <div className={`nido-view-mode-toggle lg rounded-full p-1 flex items-center gap-0.5 ${className}`} role="tablist" aria-label={t('Ansicht')}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = settings.viewMode === value;
        return (
          <button
            key={value}
            role="tab"
            aria-selected={active}
            onClick={() => updateSettings({ viewMode: value })}
            className={`relative rounded-full px-3 py-1.5 text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
              active ? 'text-[#1b1006]' : 'text-white/65 hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId="view-mode-knob"
                className="absolute inset-0 rounded-full"
                style={{ background: 'linear-gradient(135deg,#ffd9ae,#f59e66)', boxShadow: '0 4px 18px rgba(245,158,102,0.45), inset 0 1px 0 color-mix(in srgb, var(--ink,#fff) 60%, transparent)' }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <Icon className="relative w-3.5 h-3.5" />
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
  );
};
