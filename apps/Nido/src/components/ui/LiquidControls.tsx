import { t } from '@nido/ui/lang';
import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  subtitle?: string;
}

interface LiquidSelectProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  className?: string;
}

export function LiquidSelect<T extends string = string>({
  value,
  options,
  onChange,
  placeholder = t('Auswählen'),
  className = ''
}: LiquidSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full liquid-glass-pill rounded-2xl px-3.5 py-2.5 text-xs font-medium text-white flex items-center justify-between gap-2 transition active:scale-[0.99]"
      >
        <span className="truncate">{current ? current.label : placeholder}</span>
        <ChevronDown
          className={`w-4 h-4 text-sky-200 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 6, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="absolute left-0 right-0 z-[95] liquid-glass-strong rounded-2xl p-1.5 shadow-2xl max-h-60 overflow-y-auto no-scrollbar"
          >
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition ${
                    selected
                      ? 'bg-gradient-to-r from-sky-400/30 to-indigo-400/25 text-white border border-sky-300/40'
                      : 'text-white/80 hover:bg-white/10 border border-transparent'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{opt.label}</div>
                    {opt.subtitle && <div className="text-[10px] text-white/50 truncate">{opt.subtitle}</div>}
                  </div>
                  {selected && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface LiquidToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  subtitle?: string;
}

export const LiquidToggle: React.FC<LiquidToggleProps> = ({ checked, onChange, label, subtitle }) => {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-1 text-left group"
    >
      {(label || subtitle) && (
        <div className="min-w-0">
          {label && <div className="text-xs font-medium text-white/95">{label}</div>}
          {subtitle && <div className="text-[11px] text-white/55">{subtitle}</div>}
        </div>
      )}
      <div
        className={`relative w-12 h-7 rounded-full p-1 transition-all duration-300 border shrink-0 ${
          checked
            ? 'bg-gradient-to-r from-sky-400/85 to-cyan-300/85 border-sky-100/65 shadow-[inset_0_1px_1px_color-mix(in_srgb,_var(--ink,#fff)_55%,_transparent),0_0_20px_rgba(56,189,248,0.55)]'
            : 'bg-white/10 border-white/20'
        }`}
      >
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
          className={`w-5 h-5 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.35)] ${checked ? 'ml-5' : 'ml-0'}`}
        />
      </div>
    </button>
  );
};

interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
}

export function LiquidSegmented<T extends string = string>({
  value,
  options,
  onChange,
  layoutId = 'seg-pill'
}: {
  value: T;
  options: SegmentedOption<T>[];
  onChange: (v: T) => void;
  layoutId?: string;
}) {
  return (
    <div className="liquid-glass-pill rounded-2xl p-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className="relative flex-1 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition"
          >
            {active && (
              <motion.div
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-sky-400/35 via-cyan-300/25 to-indigo-400/35 border border-sky-200/45 shadow-[inset_0_1px_1px_color-mix(in_srgb,_var(--ink,#fff)_42%,_transparent),0_0_18px_rgba(56,189,248,0.32)]"
              />
            )}
            <span className={`relative z-10 ${active ? 'text-white font-semibold' : 'text-white/65'}`}>
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface LiquidSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (val: number) => void;
  label?: string;
  suffix?: string;
  accent?: string;
  /** Eigener Hintergrund der Spur (z. B. Regenbogen oder Warm→Kalt). Dann wird keine Füllung gezeichnet. */
  trackBackground?: string;
  /** Text statt Zahl rechts oben, z. B. „Warmweiß · 2700 K“ */
  valueLabel?: (val: number) => string;
  /** Farbe des Knopfs (Standard: weiß) */
  thumbColor?: string;
}

// Wie oft beim Ziehen höchstens ein Wert gemeldet wird. Jeder Wert ist ein Befehl ans Gerät;
// ohne Bremse wurden Lampen/Bridges mit Dutzenden Befehlen pro Sekunde überflutet.
const SLIDER_EMIT_MS = 120;
const THUMB = 20; // Knopfdurchmesser in px

/**
 * Regler mit Maus, Touch und Tastatur.
 * Behobene Fehler gegenüber der alten Version:
 * - Ziehen blieb „hängen“, wenn der Pointer abgebrochen wurde (pointercancel / lostpointercapture) – danach
 *   änderte schon reines Überfahren mit der Maus den Wert.
 * - Knopf lag nicht unter dem Finger: Wert wurde über die ganze Breite inkl. Rand berechnet, der Knopf anders positioniert.
 * - Während des Ziehens sprang der Knopf zurück, wenn zwischendurch ein (älterer) Gerätestand ankam.
 * - Füllung war nie schmaler als 6 % und hinkte durch eine CSS-Animation hinterher.
 * - Jede Pixelbewegung löste einen Befehl aus; jetzt höchstens alle 120 ms, der Endwert immer.
 * - Keine Tastatur-Bedienung.
 */
export const LiquidSlider: React.FC<LiquidSliderProps> = ({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  label,
  suffix = '%',
  accent = '#38bdf8',
  trackBackground,
  valueLabel,
  thumbColor = '#ffffff'
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragValue, setDragValueState] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const setDragValue = (v: number | null) => {
    dragRef.current = v;
    setDragValueState(v);
  };
  const lastEmitted = useRef<number | null>(null);
  const lastEmitAt = useRef(0);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => () => {
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
  }, []);

  const shown = dragValue ?? value;
  const span = Math.max(step, max - min);
  const pct = Math.max(0, Math.min(100, ((shown - min) / span) * 100));

  const clampStep = (v: number) => {
    const stepped = Math.round((v - min) / step) * step + min;
    return Math.max(min, Math.min(max, Number(stepped.toFixed(4))));
  };

  const emit = (v: number, force: boolean) => {
    if (pendingTimer.current) {
      clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    }
    if (v === lastEmitted.current && !force) return;
    const wait = SLIDER_EMIT_MS - (Date.now() - lastEmitAt.current);
    if (force || wait <= 0) {
      if (v === lastEmitted.current) return;
      lastEmitted.current = v;
      lastEmitAt.current = Date.now();
      onChangeRef.current(v);
    } else {
      pendingTimer.current = setTimeout(() => emit(v, true), wait);
    }
  };

  const valueFromX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return shown;
    const rect = el.getBoundingClientRect();
    // Knopfmitte läuft von THUMB/2 bis Breite-THUMB/2: genauso wird er unten gezeichnet
    const usable = Math.max(1, rect.width - THUMB);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - THUMB / 2) / usable));
    return clampStep(min + ratio * (max - min));
  };

  const endDrag = (commit: boolean) => {
    const current = dragRef.current;
    if (current === null) return; // pointerup und lostpointercapture kommen beide, nur einmal beenden
    setDragValue(null);
    if (commit) emit(current, true);
  };

  const handleKey = (e: React.KeyboardEvent) => {
    const big = Math.max(step, (max - min) / 10);
    const map: Record<string, number> = {
      ArrowRight: shown + step,
      ArrowUp: shown + step,
      ArrowLeft: shown - step,
      ArrowDown: shown - step,
      PageUp: shown + big,
      PageDown: shown - big,
      Home: min,
      End: max
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    const next = clampStep(map[e.key]);
    lastEmitted.current = null;
    emit(next, true);
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex justify-between text-xs text-white/85">
          <span>{label}</span>
          <span className="font-semibold tabular-nums text-sky-100">
            {valueLabel ? valueLabel(shown) : `${shown}${suffix}`}
          </span>
        </div>
      )}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={shown}
        aria-valuetext={valueLabel ? valueLabel(shown) : `${shown}${suffix}`}
        onKeyDown={handleKey}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.focus({ preventScroll: true }); // sonst scrollt die Seite beim Anfassen
          lastEmitted.current = value;
          const v = valueFromX(e.clientX);
          setDragValue(v);
          emit(v, false);
        }}
        onPointerMove={(e) => {
          if (dragRef.current === null || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const v = valueFromX(e.clientX);
          if (v !== dragRef.current) {
            setDragValue(v);
            emit(v, false);
          }
        }}
        onPointerUp={(e) => {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {}
          endDrag(true);
        }}
        onPointerCancel={() => endDrag(true)}
        onLostPointerCapture={() => endDrag(true)}
        className="relative h-7 rounded-full bg-black/30 border border-white/16 cursor-ew-resize touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-sky-300/70"
      >
        <div
          className="absolute inset-[3px] rounded-full overflow-hidden"
          style={{ background: trackBackground ?? 'color-mix(in srgb, var(--ink,#fff) 6%, transparent)' }}
        >
          {!trackBackground && (
            <div
              className="h-full rounded-full"
              style={{
                // Füllung endet genau an der Knopfmitte
                width: `calc(${THUMB / 2 - 3}px + (100% - ${THUMB - 6}px) * ${pct / 100})`,
                background: `linear-gradient(90deg, ${accent}77 0%, ${accent} 100%)`,
                boxShadow: `inset 0 1px 1px color-mix(in srgb, var(--ink,#fff) 50%, transparent), 0 0 18px ${accent}88`
              }}
            />
          )}
        </div>
        <div
          className="absolute top-1/2 rounded-full border-2 border-white shadow-[0_2px_10px_rgba(0,0,0,0.45),0_0_12px_color-mix(in_srgb,_var(--ink,#fff)_45%,_transparent)] pointer-events-none"
          style={{
            width: THUMB,
            height: THUMB,
            background: thumbColor,
            left: `calc((100% - ${THUMB}px) * ${pct / 100})`,
            transform: `translateY(-50%) scale(${dragValue !== null ? 1.12 : 1})`,
            transition: 'transform 120ms ease'
          }}
        />
      </div>
    </div>
  );
};
