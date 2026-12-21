import { t } from '@nido/ui/lang';
import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { SmartDevice } from '../../types/os';
import { LiquidSlider } from './LiquidControls';
import { hexToHsv, hsvToHex, hueName, kelvinName, kelvinToHex } from '../../services/colorUtils';

/**
 * Farbsteuerung für Lampen, aufgeteilt wie bei Hue/Apple Home:
 * - „Weiß“: Weißton von Kerzenlicht bis Tageslicht (Farbtemperatur), mit benannten Schnellwahlen
 * - „Farbe“: benannte Farbfelder + Regler für Farbton und Intensität
 * Ersetzt die alten namenlosen Farbpunkte und das winzige System-Farbfeld.
 */

const WHITE_PRESETS = [
  { kelvin: 2200, label: t('Kerze') },
  { kelvin: 2700, label: t('Warm') },
  { kelvin: 4000, label: t('Neutral') },
  { kelvin: 6500, label: t('Tag') }
];

const COLOR_PRESETS = [
  { h: 0, label: t('Rot') },
  { h: 28, label: t('Orange') },
  { h: 52, label: t('Gelb') },
  { h: 120, label: t('Grün') },
  { h: 178, label: t('Türkis') },
  { h: 220, label: t('Blau') },
  { h: 268, label: t('Lila') },
  { h: 318, label: t('Pink') }
];

const K_MIN = 2200;
const K_MAX = 6500;

const KELVIN_GRADIENT = `linear-gradient(90deg, ${[2200, 2700, 3400, 4000, 5000, 6500]
  .map((k) => kelvinToHex(k))
  .join(', ')})`;
const HUE_GRADIENT = `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map((h) => hsvToHex(h, 1)).join(', ')})`;

interface Props {
  device: SmartDevice;
  onColor: (hex: string) => void;
  onColorTemp: (kelvin: number) => void;
}

export const LightColorControl: React.FC<Props> = ({ device, onColor, onColorTemp }) => {
  const [mode, setMode] = useState<'temp' | 'color'>(device.colorMode === 'temp' ? 'temp' : 'color');

  // Farbton/Intensität lokal halten: Aus dem Hex-Wert lässt sich der Farbton bei Intensität 0 nicht zurückrechnen,
  // sonst spränge der Farbton-Regler auf Rot.
  const initial = hexToHsv(device.color || '#ffffff');
  const [hsv, setHsv] = useState({ h: Math.round(initial.h), s: Math.round(initial.s * 100) });
  const lastSent = useRef<string | null>(null);

  // Ändert sich die Farbe von außen (anderes Gerät, Live-Status, Mood), Regler nachziehen
  useEffect(() => {
    if (device.colorMode === 'temp') return;
    if (device.color && device.color.toLowerCase() !== lastSent.current) {
      const next = hexToHsv(device.color);
      setHsv((cur) => ({ h: next.s > 0.02 ? Math.round(next.h) : cur.h, s: Math.round(next.s * 100) }));
    }
  }, [device.color, device.colorMode]);

  useEffect(() => {
    if (device.colorMode) setMode(device.colorMode);
  }, [device.colorMode]);

  const sendHsv = (h: number, s: number) => {
    setHsv({ h, s });
    const hex = hsvToHex(h, s / 100);
    lastSent.current = hex;
    onColor(hex);
  };

  const kelvin = Math.max(K_MIN, Math.min(K_MAX, device.colorTemp || 2700));
  const activeColor = device.colorMode !== 'temp';

  return (
    <div className="nido-light-color-control space-y-3">
      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-black/30 border border-white/12 text-xs">
        {(
          [
            { id: 'temp', label: t('Weiß'), swatch: KELVIN_GRADIENT },
            { id: 'color', label: t('Farbe'), swatch: HUE_GRADIENT }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`flex items-center justify-center gap-2 py-1.5 rounded-xl transition ${
              mode === tab.id ? 'bg-white/18 text-white font-semibold' : 'text-white/60 hover:text-white'
            }`}
          >
            <span className="w-3 h-3 rounded-full border border-white/40" style={{ background: tab.swatch }} />
            {tab.label}
          </button>
        ))}
      </div>

      {mode === 'temp' ? (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {WHITE_PRESETS.map((p) => {
              const selected = !activeColor && Math.abs(kelvin - p.kelvin) < 150;
              return (
                <button
                  key={p.kelvin}
                  type="button"
                  onClick={() => onColorTemp(p.kelvin)}
                  aria-pressed={selected}
                  className={`flex flex-col items-center gap-1 py-1.5 rounded-xl border text-[11px] transition ${
                    selected ? 'border-white/70 bg-white/14 text-white' : 'border-white/12 bg-white/5 text-white/70 hover:bg-white/10'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border border-white/30" style={{ background: kelvinToHex(p.kelvin) }} />
                  {p.label}
                </button>
              );
            })}
          </div>
          <LiquidSlider
            label={t('Weißton')}
            value={kelvin}
            min={K_MIN}
            max={K_MAX}
            step={100}
            onChange={onColorTemp}
            trackBackground={KELVIN_GRADIENT}
            thumbColor={kelvinToHex(kelvin)}
            valueLabel={(k) => `${kelvinName(k)} · ${k} K`}
          />
        </>
      ) : (
        <>
          <div className="grid grid-cols-8 gap-1.5">
            {COLOR_PRESETS.map((p) => {
              const hex = hsvToHex(p.h, 1);
              const diff = Math.min(Math.abs(hsv.h - p.h), 360 - Math.abs(hsv.h - p.h));
              const selected = activeColor && hsv.s > 70 && diff < 12;
              return (
                <button
                  key={p.label}
                  type="button"
                  title={p.label}
                  aria-label={p.label}
                  aria-pressed={selected}
                  onClick={() => sendHsv(p.h, 100)}
                  className={`aspect-square rounded-full border-2 flex items-center justify-center transition ${
                    selected ? 'border-white scale-110' : 'border-white/20 hover:scale-105'
                  }`}
                  style={{ background: hex }}
                >
                  {selected && <Check className="w-3.5 h-3.5 text-black/70" />}
                </button>
              );
            })}
          </div>
          <LiquidSlider
            label={t('Farbton')}
            value={hsv.h}
            min={0}
            max={359}
            onChange={(h) => sendHsv(h, hsv.s < 10 ? 100 : hsv.s)}
            trackBackground={HUE_GRADIENT}
            thumbColor={hsvToHex(hsv.h, 1)}
            valueLabel={(h) => hueName(h)}
          />
          <LiquidSlider
            label={t('Intensität')}
            value={hsv.s}
            min={0}
            max={100}
            onChange={(s) => sendHsv(hsv.h, s)}
            trackBackground={`linear-gradient(90deg, #ffffff, ${hsvToHex(hsv.h, 1)})`}
            thumbColor={hsvToHex(hsv.h, hsv.s / 100)}
            valueLabel={(s) => (s < 15 ? t('fast Weiß · {0} %', s) : `${s} %`)}
          />
        </>
      )}
    </div>
  );
};
