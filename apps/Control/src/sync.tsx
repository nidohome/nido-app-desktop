import { t } from '@nido/ui/lang';
import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { nido } from '@nido/shared/client';
import { Toggle, attempt, when } from '@nido/ui';

interface SyncStatus { enabled: boolean; wifiOnly: boolean; lastRun: number; uploaded: number; error: string }
const Sync = registerPlugin<{ status(): Promise<SyncStatus>; enable(o: { base: string; token: string; wifiOnly: boolean }): Promise<void>; disable(): Promise<void> }>('NidoSync');
const android = Capacitor.getPlatform() === 'android';
/** Vor dem Abmelden: nichts mehr hochladen, Zugangsschlüssel vergessen */
export const stopSync = async () => { if (android) await Sync.disable().catch(() => {}); };

/** Fotos automatisch sichern. Gibt es nur in der Android-App; ein Browser darf nicht im Hintergrund an die Fotos. */
export function PhotoSync() {
  const [s, setS] = useState<SyncStatus | null>(null), load = () => Sync.status().then(setS, () => {});
  useEffect(() => { if (android) void load(); }, []);
  if (!android || !s) return null;
  const set = (enabled: boolean, wifiOnly = s.wifiOnly) => void attempt(async () => { await (enabled ? Sync.enable({ base: nido.base, token: nido.token, wifiOnly }) : Sync.disable()); await load(); });
  return <section><div className="sec"><h2>{t('Fotos')}</h2></div><div className="card list">
    <div className="row"><div className="grow"><h3>{t('Automatisch sichern')}</h3><p className="small dim">{s.error || (s.lastRun ? t('Zuletzt {0}, {1} gesichert', when(s.lastRun), s.uploaded) : t('Neue Fotos landen einmal pro Stunde in Nido Photos.'))}</p></div><Toggle on={s.enabled} label={t('Fotos automatisch sichern')} onChange={(on) => set(on)} /></div>
    {s.enabled && <div className="row"><div className="grow"><h3>{t('Nur im WLAN')}</h3></div><Toggle on={s.wifiOnly} label={t('Nur im WLAN')} onChange={(w) => set(true, w)} /></div>}
  </div></section>;
}
