import { t } from '@nido/ui/lang';
import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Camera, Lightbulb, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import * as bridge from '../../services/nativeBridge';

/** Ring-Vorschau: Standbild auf Klick, alle 30 s neu, Licht schalten */
export const RingPanel: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { ring, navigate, ringEvent } = useOSStore();
  const [camId, setCamId] = useState<string | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lightOn, setLightOn] = useState(false);
  const cam = ring.cameras.find((c) => c.id === camId) || ring.cameras[0];

  const load = useCallback(async () => {
    if (!cam) return;
    setLoading(true);
    setErr(null);
    const res = await bridge.ringSnapshot(cam.id);
    setLoading(false);
    if (res.ok && res.dataUrl) setImg(res.dataUrl);
    else setErr(res.error || t('Kein Bild'));
  }, [cam]);

  useEffect(() => {
    if (!ring.connected || !cam) return;
    load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [ring.connected, cam, load]);

  // Klingeln/Bewegung: sofort neues Bild
  useEffect(() => {
    if (ringEvent && ring.connected) {
      setCamId(ringEvent.cameraId);
    }
  }, [ringEvent, ring.connected]);

  if (!ring.connected) {
    return (
      <button
        onClick={() => navigate('doors')}
        className={`nido-ring-panel lg liquid-specular rounded-[26px] w-full text-left p-4 flex items-center gap-3 ${compact ? '' : 'min-h-[120px]'}`}
      >
        <div className="w-11 h-11 rounded-2xl border border-dashed border-white/25 flex items-center justify-center">
          <BellRing className="w-5 h-5 text-white/45" />
        </div>
        <div className="min-w-0">
          <div className="label-caps">{t('Ring')}</div>
          <div className="text-sm font-medium text-white/80">{t('Nicht verbunden')}</div>
          <div className="text-[11px] text-white/45">
            {ring.available ? t('Tippen, um Klingel & Kameras zu verbinden') : t('Ring läuft in der Desktop-App (EXE)')}
          </div>
        </div>
      </button>
    );
  }

  return (
    <div className="lg liquid-specular rounded-[26px] p-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-mint" />
          <span className="label-caps">{t('Ring ·')}{' '}{cam?.name}</span>
        </div>
        <div className="flex gap-1">
          {cam?.hasLight && (
            <button
              onClick={async () => {
                const next = !lightOn;
                const r = await bridge.ringLight(cam.id, next);
                if (r.ok) setLightOn(next);
                else setErr(r.error || t('Licht ging nicht'));
              }}
              className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"
              data-active={lightOn}
              aria-label={t('Licht')}
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </button>
          )}
          <button onClick={load} className="glass-btn w-8 h-8 rounded-full flex items-center justify-center" aria-label={t('Neu laden')}>
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
      <button onClick={load} className="relative w-full aspect-video rounded-[18px] overflow-hidden bg-black/40 border border-white/10">
        {img ? (
          <img src={img} alt={cam?.name} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white/45 text-xs gap-1">
            <Camera className="w-6 h-6" />
            {err || t('Bild wird geladen …')}
          </div>
        )}
        {cam?.batteryLevel !== null && cam?.batteryLevel !== undefined && (
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] bg-black/50 text-white/80">{cam.batteryLevel} %</span>
        )}
      </button>
      {ring.cameras.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {ring.cameras.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setCamId(c.id);
                setImg(null);
              }}
              className="glass-btn rounded-full px-3 py-1 text-[11px] whitespace-nowrap"
              data-active={c.id === cam?.id}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
