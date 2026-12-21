import { t } from '@nido/ui/lang';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Droplets, Loader2, Pencil, Plug, Sun, Trash2, XCircle, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { useEnergyLive, formatNumberDe } from '../../hooks/useEnergyLive';
import { formatEuro } from '../../services/energyService';
import { EnergyCore } from '../ui/EnergyCore';
import { SmoothEnergyChart } from '../ui/SmoothEnergyChart';
import { LiquidSelect } from '../ui/LiquidControls';
import type { MeterConfig, MeterKind, MeterReading, MeterRole } from '../../types/os';

const ROLE_META: Record<MeterRole, { label: string; icon: LucideIcon; color: string; hint: string; unit: string }> = {
  grid: { label: t('Stromzähler (Netz)'), icon: Zap, color: '#ffb367', hint: t('z. B. HomeWizard P1, Shelly Pro 3EM, Tasmota-Lesekopf'), unit: 'W' },
  solar: { label: t('Solar / Balkonkraftwerk'), icon: Sun, color: '#ffd25e', hint: t('z. B. Shelly Plus PM, HomeWizard kWh-Zähler'), unit: 'W' },
  water: { label: t('Wasserzähler'), icon: Droplets, color: '#6cc8ff', hint: t('HomeWizard Watermeter oder eigene JSON-Quelle'), unit: 'l/min' }
};

const KIND_OPTIONS: { value: MeterKind; label: string; subtitle: string }[] = [
  { value: 'homewizard', label: 'HomeWizard', subtitle: t('P1-Meter, kWh-Zähler, Watermeter (lokale API an)') },
  { value: 'shelly', label: t('Shelly'), subtitle: t('Gen1, Plus/Pro (Gen2/3), EM, 3EM, PM') },
  { value: 'tasmota', label: t('Tasmota'), subtitle: t('IR-Lesekopf / SML am digitalen Zähler') },
  { value: 'http-json', label: t('Eigene Quelle (JSON)'), subtitle: t('Beliebige URL + Pfad zum Wert') }
];

const PriceField: React.FC<{ label: string; value: number; unit: string; step?: number; onChange: (v: number) => void }> = ({
  label,
  value,
  unit,
  step = 0.01,
  onChange
}) => (
  <label className="rounded-2xl bg-white/[0.05] border border-white/[0.08] px-3 py-2 flex flex-col">
    <span className="text-[10.5px] text-white/45">{label}</span>
    <span className="flex items-baseline gap-1">
      <input
        type="number"
        step={step}
        min={0}
        value={value}
        onChange={(e) => {
          const v = parseFloat(e.target.value.replace(',', '.'));
          if (Number.isFinite(v) && v >= 0) onChange(v);
        }}
        className="bg-transparent w-full text-[16px] font-semibold tabular-nums outline-none"
      />
      <span className="text-[11px] text-white/45 whitespace-nowrap">{unit}</span>
    </span>
  </label>
);

const MeterCard: React.FC<{ role: MeterRole }> = ({ role }) => {
  const { meters, meterReadings, addMeter, deleteMeter, testMeter } = useOSStore();
  const meta = ROLE_META[role];
  const meter = meters.find((m) => m.role === role);
  const reading = meter ? meterReadings[meter.id] : undefined;
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<MeterKind>(meter?.kind || (role === 'water' ? 'homewizard' : 'shelly'));
  const [ip, setIp] = useState(meter?.ip || '');
  const [url, setUrl] = useState(meter?.url || '');
  const [powerPath, setPowerPath] = useState(meter?.powerPath || '');
  const [totalPath, setTotalPath] = useState(meter?.totalPath || '');
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<MeterReading | null>(null);
  const Icon = meta.icon;

  const draft = (): MeterConfig => ({
    id: meter?.id || 'draft',
    role,
    kind,
    name: meta.label,
    ip: ip.trim(),
    url: url.trim() || undefined,
    powerPath: powerPath.trim() || undefined,
    totalPath: totalPath.trim() || undefined
  });

  return (
    <div className="lg rounded-[26px] p-4">
      <div className="flex items-center gap-3">
        <span
          className="w-11 h-11 rounded-2xl flex items-center justify-center"
          style={{
            background: reading?.ok ? `${meta.color}2a` : 'color-mix(in srgb, var(--ink,#fff) 5%, transparent)',
            border: reading?.ok ? `1px solid ${meta.color}66` : '1px dashed color-mix(in srgb, var(--ink,#fff) 25%, transparent)'
          }}
        >
          <Icon className="w-5 h-5" style={{ color: reading?.ok ? meta.color : 'color-mix(in srgb, var(--ink,#fff) 45%, transparent)' }} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-semibold">{meta.label}</div>
          <div className="text-[11.5px] text-white/50 truncate">
            {!meter
              ? t('Nicht verbunden')
              : reading?.ok
                ? `${KIND_OPTIONS.find((k) => k.value === meter.kind)?.label} · ${meter.ip || meter.url} · ${formatNumberDe(reading.value, role === 'water' ? 1 : 0)} ${meta.unit}${
                    reading.total !== undefined ? t(' · Stand {0} {1}', formatNumberDe(reading.total, 2), role === 'water' ? 'm³' : 'kWh') : ''
                  }`
                : t('Keine Antwort: {0}', reading?.error || 'wird geprüft …')}
          </div>
        </div>
        {meter && !editing && (
          <>
            <button onClick={() => setEditing(true)} className="glass-btn w-9 h-9 rounded-full flex items-center justify-center" aria-label={t('Bearbeiten')}>
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => deleteMeter(meter.id)} className="glass-btn w-9 h-9 rounded-full flex items-center justify-center text-rose-200" aria-label={t('Entfernen')}>
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        {!meter && !editing && (
          <button onClick={() => setEditing(true)} className="liquid-btn-primary rounded-full px-4 py-2 text-[12px] font-semibold">{t('Koppeln')}</button>
        )}
      </div>

      <AnimatePresence>
        {editing && (
          <motion.div
            initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
            animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
            exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
          >
            <div className="pt-4 space-y-2.5">
              <div className="text-[11.5px] text-white/50">{meta.hint}</div>
              <LiquidSelect value={kind} options={KIND_OPTIONS} onChange={setKind} />
              {kind === 'http-json' ? (
                <>
                  <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://192.168.178.50/api/status" className="w-full h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none" />
                  <div className="grid grid-cols-2 gap-2">
                    <input value={powerPath} onChange={(e) => setPowerPath(e.target.value)} placeholder={t('Pfad Leistung, z. B. data.power')} className="h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none" />
                    <input value={totalPath} onChange={(e) => setTotalPath(e.target.value)} placeholder={t('Pfad Zählerstand (optional)')} className="h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none" />
                  </div>
                </>
              ) : (
                <input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="IP-Adresse, z. B. 192.168.178.42" className="w-full h-11 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none" />
              )}
              {test && (
                <div className={`rounded-2xl px-3 py-2 text-[12px] flex items-center gap-2 ${test.ok ? 'bg-emerald-400/12 text-emerald-100' : 'bg-rose-500/12 text-rose-100'}`}>
                  {test.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  {test.ok
                    ? `Verbunden: ${formatNumberDe(test.value, role === 'water' ? 1 : 0)} ${meta.unit}${test.total !== undefined ? t(' · Stand {0}', formatNumberDe(test.total, 2)) : ''}`
                    : test.error}
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => setEditing(false)} className="glass-btn rounded-2xl px-4 h-11 text-[12.5px]">{t('Abbrechen')}</button>
                <button
                  onClick={async () => {
                    setTesting(true);
                    setTest(await testMeter(draft()));
                    setTesting(false);
                  }}
                  className="glass-btn rounded-2xl px-4 h-11 text-[12.5px] flex items-center gap-1.5"
                >
                  {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{' '}{t('Testen')}</button>
                <button
                  onClick={() => {
                    const { id: _id, ...rest } = draft();
                    addMeter(rest);
                    setEditing(false);
                  }}
                  className="flex-1 liquid-btn-primary rounded-2xl h-11 text-[12.5px] font-semibold"
                >{t('Speichern')}</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const EnergyPage: React.FC = () => {
  const { powerHistory, settings, updateSettings, devices } = useOSStore();
  const live = useEnergyLive();
  const c = live.costs;
  const consumers = devices.filter((d) => d.isOn && (d.powerWatts || 0) > 0).sort((a, b) => (b.powerWatts || 0) - (a.powerWatts || 0));

  const stat = (label: string, v: number | null, unit: string, digits = 2) => (
    <div className="rounded-2xl bg-white/[0.05] border border-white/[0.07] px-3 py-2.5">
      <div className="text-[10.5px] text-white/45">{label}</div>
      <div className="text-[16px] font-semibold tabular-nums">{v === null ? '—' : `${formatNumberDe(v, digits)} ${unit}`}</div>
    </div>
  );

  return (
    <div className="nido-energy-page pb-4 space-y-4">
      <div className="pt-1">
        <h1 className="font-display text-[48px] leading-none">{t('Energie')}</h1>
        <p className="text-[13px] text-white/55 mt-1.5">{t('Was dein Haus gerade verbraucht und was es kostet.')}</p>
      </div>

      <section className="lg liquid-specular rounded-[30px] p-5">
        <span className="sheen" aria-hidden style={{ ['--sheen-delay' as string]: '3s' }} />
        <EnergyCore />
        <div className="mt-4 rounded-[22px] bg-black/20 border border-white/[0.06] p-3">
          <div className="flex justify-between text-[11px] text-white/45 mb-1">
            <span>{t('Hausverbrauch, letzte 3 Minuten')}</span>
            <span className="tabular-nums">{live.houseFromDevices ? t('aus Geräten') : t('vom Zähler')}</span>
          </div>
          {powerHistory.length > 2 ? (
            <SmoothEnergyChart values={powerHistory} height={110} accent="#ffb367" />
          ) : (
            <div className="h-[110px] flex items-center justify-center text-[12px] text-white/40">{t('Noch keine Messwerte')}</div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="lg rounded-[30px] p-5">
          <div className="label-caps mb-3">{t('Kosten & Verbrauch')}</div>
          <div className="flex items-end gap-6">
            <div>
              <div className="text-[11px] text-white/45">{t('Heute')}</div>
              <div className="font-display text-[44px] leading-none tabular-nums">{formatEuro(c.costDay)}</div>
            </div>
            <div>
              <div className="text-[11px] text-white/45">{t('Monat bisher')}</div>
              <div className="font-display text-[30px] leading-none tabular-nums text-white/85">{formatEuro(c.costMonth)}</div>
            </div>
            <div>
              <div className="text-[11px] text-white/45">{t('Hochrechnung')}</div>
              <div className="font-display text-[30px] leading-none tabular-nums text-accent">{formatEuro(c.forecastMonth)}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4">
            {stat(t('Netz heute'), c.importDay, 'kWh')}
            {stat(t('Netz Monat'), c.importMonth, 'kWh', 1)}
            {stat(t('Eingespeist heute'), c.exportDay, 'kWh')}
            {stat(t('Solar heute'), c.solarDay, 'kWh')}
            {stat(t('Solar Monat'), c.solarMonth, 'kWh', 1)}
            {stat(t('Wasser heute'), c.waterDayM3 !== null ? c.waterDayM3 * 1000 : null, 'l', 0)}
          </div>
          {c.estimated && <div className="text-[11px] text-white/45 mt-2">{t('Ohne Stromzähler: aus den Messungen der Geräte aufaddiert (Schätzung).')}</div>}

          <div className="label-caps mt-5 mb-2">{t('Deine Preise')}</div>
          <div className="grid grid-cols-2 gap-2">
            <PriceField label={t('Strompreis')} value={settings.energyPrice} unit="€/kWh" onChange={(v) => updateSettings({ energyPrice: v })} />
            <PriceField label={t('Einspeisung')} value={settings.feedInPrice} unit="€/kWh" onChange={(v) => updateSettings({ feedInPrice: v })} />
            <PriceField label={t('Wasser + Abwasser')} value={settings.waterPrice} unit="€/m³" step={0.1} onChange={(v) => updateSettings({ waterPrice: v })} />
            <PriceField label={t('Grundgebühr Strom')} value={settings.baseFeeMonthly} unit="€/Monat" step={0.5} onChange={(v) => updateSettings({ baseFeeMonthly: v })} />
          </div>
        </section>

        <section className="space-y-3">
          <div className="label-caps px-1">{t('Zähler koppeln')}</div>
          <MeterCard role="grid" />
          <MeterCard role="solar" />
          <MeterCard role="water" />
          <div className="lg rounded-[26px] p-4">
            <div className="flex items-center gap-2 mb-2">
              <Plug className="w-4 h-4 text-white/60" />
              <span className="label-caps">{t('Größte Verbraucher jetzt')}</span>
            </div>
            {consumers.length ? (
              <div className="space-y-1.5">
                {consumers.slice(0, 6).map((d) => {
                  const w = d.powerWatts || 0;
                  const max = consumers[0].powerWatts || 1;
                  return (
                    <div key={d.id} className="flex items-center gap-3 text-[12.5px]">
                      <span className="w-32 truncate text-white/80">{d.name}</span>
                      <div className="flex-1 h-2 rounded-full bg-white/[0.07] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${(w / max) * 100}%`, background: 'linear-gradient(90deg,#ffb367,#ff7f5c)' }} />
                      </div>
                      <span className="w-20 text-right tabular-nums text-white/70">{Math.round(w)} W</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[12px] text-white/45">{t('Steckdosen mit Strommessung (Shelly, Tapo, …) erscheinen hier.')}</div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
