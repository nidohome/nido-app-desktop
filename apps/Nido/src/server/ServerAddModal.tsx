import { t } from '@nido/ui/lang';
import React from 'react';
import { ExternalLink, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { nido } from '@nido/shared/client';
import { useOSStore } from '../store/useOSStore';
import { Portal } from '../components/ui/Portal';

export const openServerPage = (path: string) => {
  if (nido.sameOrigin) location.href = path;
  else window.open(nido.base + path, '_blank');
};

export const ServerAddModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { server } = useOSStore();
  const admin = server?.me?.role === 'admin';
  return (
    <Portal>
      <div className="nido-server-add-modal fixed inset-0 z-[80] bg-black/60 backdrop-blur-md flex items-center justify-center p-4" onClick={onClose}>
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="liquid-glass-strong w-full max-w-sm rounded-[30px] p-6 text-white"
          role="dialog"
          aria-label={t('Gerät hinzufügen')}
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-[32px] leading-none">{t('Gerät hinzufügen')}</h2>
            <button onClick={onClose} className="w-9 h-9 shrink-0 rounded-full glass-btn flex items-center justify-center" aria-label={t('Schließen')}>
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-3 text-[13.5px] leading-relaxed text-white/65">
            {admin
              ? t('Der Nido Server sucht und verbindet Geräte. Danach erscheinen sie auf jedem Tablet und Handy.')
              : t('Neue Geräte kann nur ein Admin verbinden, und zwar in der Nido Verwaltung.')}
          </p>
          {admin && (
            <button onClick={() => openServerPage('/admin/#devices')} className="liquid-btn-primary mt-5 w-full h-12 rounded-2xl text-[14px] font-semibold flex items-center justify-center gap-2">{t('Verwaltung öffnen')}{' '}<ExternalLink className="w-4 h-4" />
            </button>
          )}
        </motion.div>
      </div>
    </Portal>
  );
};
