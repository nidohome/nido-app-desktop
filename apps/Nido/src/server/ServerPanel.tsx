import { t } from '@nido/ui/lang';
import React, { useState } from 'react';
import { signOut, useNido } from '@nido/ui/store';
import { nido } from '@nido/shared/client';
import { useOSStore } from '../store/useOSStore';
import { LiquidToggle } from '../components/ui/LiquidControls';
import { switchToLocal, switchToServer } from './mode';
import { leaveWall } from './wall';
import { WallDialog } from './ServerLayer';
import { openServerPage } from './ServerAddModal';

const ROLE = { admin: t('Admin'), member: t('Mitglied'), guest: t('Gast'), wall: t('Wand-Gerät') } as const;

/** Einstellungen → Nido Server */
export const ServerPanel: React.FC = () => {
  const { server, rooms, settings, updateSettings } = useOSStore();
  const { info } = useNido();
  const [wall, setWall] = useState(false);
  const card = 'liquid-glass rounded-3xl p-6';
  const btn = 'glass-btn h-11 px-5 rounded-2xl text-[13px] font-medium';

  if (!server)
    return (
      <div className={`nido-server-panel ${card} max-w-xl`}>
        <h2 className="text-[17px] font-semibold">{t('Nur auf diesem Gerät')}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-white/65">{t('Räume und Geräte sind hier gespeichert, Automationen laufen nicht weiter, wenn die App zu ist. Mit einem Nido Server zeigen alle Tablets und Handys dasselbe. Was du hier angelegt hast, bleibt erhalten.')}</p>
        <button className="liquid-btn-primary mt-5 h-11 px-5 rounded-2xl text-[13px] font-semibold" onClick={() => void switchToServer()}>{t('Mit Nido Server verbinden')}</button>
      </div>
    );

  const me = server.me;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={card}>
        <h2 className="text-[17px] font-semibold">{server.settings?.homeName || t('Nido Server')}</h2>
        <dl className="mt-4 text-[13.5px] divide-y divide-white/10">
          {[
            [t('Verbindung'), server.online ? 'verbunden' : 'getrennt'],
            [t('Adresse'), nido.base || location.origin],
            [t('Version'), info?.version || '–'],
            [t('Angemeldet als'), me ? `${me.name} (${ROLE[me.role]})` : '–']
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-white/55">{k}</dt>
              <dd className="text-right truncate">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {me?.role === 'admin' && (
            <button className={btn} onClick={() => openServerPage('/admin/')}>{t('Verwaltung')}</button>
          )}
          {me?.role !== 'wall' && (
            <button className={btn} onClick={() => void signOut()}>{t('Abmelden')}</button>
          )}
          <button className={btn} onClick={switchToLocal}>{t('Ohne Server nutzen')}</button>
        </div>
      </div>

      <div className={card}>
        <h2 className="text-[17px] font-semibold">Wand-Dashboard</h2>
        <p className="mt-2 mb-4 text-[13.5px] leading-relaxed text-white/65">
          {me?.role === 'wall'
            ? t('Dieses Gerät ist ein Wand-Dashboard. Nach fünf Minuten sperrt es sich von allein wieder.')
            : t('Für ein fest montiertes Tablet: Bildschirm bleibt an, Einstellungen sind mit der Admin-PIN geschützt.')}
        </p>
        <LiquidToggle checked={settings.aodPhotos !== false} onChange={(v) => updateSettings({ aodPhotos: v })} label={t('Fotos im Ruhebildschirm')} subtitle={me?.role === 'wall' ? t('Zeigt nur Alben, die du in Nido Photos mit diesem Gerät teilst') : t('Aus deiner Bibliothek in Nido Photos')} />
        <div className="mt-4">
          {me?.role === 'wall' ? (
            <button className={btn} onClick={() => void leaveWall()}>{t('Wand-Modus beenden')}</button>
          ) : me?.role === 'admin' ? (
            <button className={btn} onClick={() => setWall(true)}>{t('Als Wand-Dashboard einrichten')}</button>
          ) : (
            <p className="text-[12.5px] text-white/50">{t('Einrichten kann das nur ein Admin.')}</p>
          )}
        </div>
      </div>
      {wall && <WallDialog onClose={() => setWall(false)} rooms={rooms.length} />}
    </div>
  );
};
