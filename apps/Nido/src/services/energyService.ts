/**
 * Echte Zähler im Heimnetz auslesen (lokale APIs, keine Cloud):
 * - HomeWizard Wi-Fi P1 / kWh / Watermeter: GET http://<ip>/api/v1/data
 * - Shelly Gen2/Gen3 (Plus, Pro, EM): /rpc/Shelly.GetStatus, Gen1: /status
 * - Tasmota (Smart-Meter-Lesekopf oder Steckdose): /cm?cmnd=Status%2010
 * - Eigene JSON-Quelle: URL + Pfad zum Wert
 */
import { t, locale } from '@nido/ui/lang';
import { httpRequest } from './nativeBridge';
import type { EnergySnapshot, MeterConfig, MeterReading } from '../types/os';

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : undefined;
}

/** Wert an einem Pfad wie "ENERGY.Power" oder "emeters.0.power" */
export function pickPath(data: unknown, path?: string): unknown {
  if (!path) return undefined;
  let cur: unknown = data;
  for (const part of path.split('.').filter(Boolean)) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** Sucht das erste Feld mit einem dieser Namen, egal wie tief (Tasmota verschachtelt je nach Lesekopf) */
function deepFind(data: unknown, keys: string[], depth = 0): number | undefined {
  if (!data || typeof data !== 'object' || depth > 5) return undefined;
  const obj = data as Record<string, unknown>;
  for (const k of Object.keys(obj)) {
    if (keys.includes(k.toLowerCase())) {
      const v = num(obj[k]);
      if (v !== undefined) return v;
    }
  }
  for (const k of Object.keys(obj)) {
    const v = deepFind(obj[k], keys, depth + 1);
    if (v !== undefined) return v;
  }
  return undefined;
}

const fail = (error: string): MeterReading => ({ ok: false, value: 0, error, at: Date.now() });

export async function readMeter(meter: MeterConfig): Promise<MeterReading> {
  const ip = meter.ip.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const at = Date.now();

  if (meter.kind === 'homewizard') {
    if (!ip) return fail('IP fehlt');
    const res = await httpRequest({ url: `http://${ip}/api/v1/data`, timeoutMs: 2500 });
    if (!res.ok || !res.data || typeof res.data !== 'object') return fail(res.error || t('Keine Antwort'));
    const d = res.data as Record<string, unknown>;
    if (meter.role === 'water') {
      const lpm = num(d.active_liter_lpm);
      if (lpm === undefined) return fail(t('Kein Wasserzähler (lokale API in der HomeWizard-App aktiviert?)'));
      return { ok: true, value: lpm, total: num(d.total_liter_m3), at };
    }
    const w = num(d.active_power_w);
    if (w === undefined) return fail(t('Keine Leistung gemeldet (lokale API aktiviert?)'));
    if (meter.role === 'solar') {
      // kWh-Zähler am Wechselrichter: Erzeugung kommt je nach Einbaurichtung negativ oder positiv
      const produced = num(d.total_power_export_kwh) ?? num(d.total_power_export_t1_kwh);
      const consumed = num(d.total_power_import_kwh) ?? num(d.total_power_import_t1_kwh);
      const total = produced && produced > (consumed ?? 0) ? produced : consumed;
      return { ok: true, value: Math.abs(w), total, at };
    }
    return {
      ok: true,
      value: w,
      total: num(d.total_power_import_kwh) ?? num(d.total_power_import_t1_kwh),
      exportTotal: num(d.total_power_export_kwh) ?? num(d.total_power_export_t1_kwh),
      at
    };
  }

  if (meter.kind === 'shelly') {
    if (!ip) return fail('IP fehlt');
    // Gen2/3 zuerst, sonst Gen1
    const g2 = await httpRequest({ url: `http://${ip}/rpc/Shelly.GetStatus`, timeoutMs: 2500 });
    if (g2.ok && g2.data && typeof g2.data === 'object') {
      const d = g2.data as Record<string, Record<string, unknown>>;
      let power = 0;
      let totalWh = 0;
      let found = false;
      for (const [key, comp] of Object.entries(d)) {
        if (!comp || typeof comp !== 'object') continue;
        if (key.startsWith('em:')) {
          const p = num(comp.total_act_power);
          if (p !== undefined) {
            power += p;
            found = true;
          }
        } else if (key.startsWith('emdata:')) {
          totalWh += num(comp.total_act) ?? 0;
        } else if (key.startsWith('em1:') || key.startsWith('switch:') || key.startsWith('pm1:')) {
          const p = num(comp.act_power) ?? num(comp.apower);
          if (p !== undefined) {
            power += p;
            found = true;
          }
          const e = comp.aenergy as Record<string, unknown> | undefined;
          totalWh += num(e?.total) ?? 0;
        }
      }
      if (!found) return fail(t('Dieser Shelly misst keinen Strom'));
      return {
        ok: true,
        value: meter.role === 'solar' ? Math.abs(power) : power,
        total: totalWh > 0 ? totalWh / 1000 : undefined,
        at
      };
    }
    const g1 = await httpRequest({ url: `http://${ip}/status`, timeoutMs: 2500 });
    if (!g1.ok || !g1.data || typeof g1.data !== 'object') return fail(g2.error || g1.error || t('Keine Antwort'));
    const d = g1.data as Record<string, unknown>;
    const list = (Array.isArray(d.emeters) ? d.emeters : Array.isArray(d.meters) ? d.meters : []) as Array<Record<string, unknown>>;
    if (list.length === 0) return fail(t('Dieser Shelly misst keinen Strom'));
    const power = list.reduce((s, m) => s + (num(m.power) ?? 0), 0);
    // Gen1: total in Wattminuten (meters) bzw. Wh (emeters)
    const total = Array.isArray(d.emeters)
      ? list.reduce((s, m) => s + (num(m.total) ?? 0), 0) / 1000
      : list.reduce((s, m) => s + (num(m.total) ?? 0), 0) / 60000;
    return { ok: true, value: meter.role === 'solar' ? Math.abs(power) : power, total: total || undefined, at };
  }

  if (meter.kind === 'tasmota') {
    if (!ip) return fail('IP fehlt');
    const res = await httpRequest({ url: `http://${ip}/cm?cmnd=Status%2010`, timeoutMs: 2500 });
    if (!res.ok || !res.data || typeof res.data !== 'object') return fail(res.error || t('Keine Antwort'));
    const power = deepFind(res.data, ['power', 'power_curr', 'curr_w', 'p_in', 'power_in', '16_7_0', 'leistung']);
    if (power === undefined) return fail(t('Kein Leistungswert gefunden'));
    const total = deepFind(res.data, ['total', 'total_in', 'e_in', '1_8_0', 'energy_in', 'zaehlerstand']);
    return { ok: true, value: meter.role === 'solar' ? Math.abs(power) : power, total, at };
  }

  // Eigene JSON-Quelle
  const url = (meter.url || '').trim();
  if (!url) return fail('URL fehlt');
  const res = await httpRequest({ url, timeoutMs: 3000 });
  if (!res.ok) return fail(res.error || t('Keine Antwort'));
  const value = num(pickPath(res.data, meter.powerPath));
  if (value === undefined) return fail(t('Kein Zahlenwert unter „{0}“', meter.powerPath || '?'));
  return { ok: true, value, total: num(pickPath(res.data, meter.totalPath)), at };
}

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface CostSummary {
  /** Verbrauch aus dem Netz heute / diesen Monat in kWh */
  importDay: number | null;
  importMonth: number | null;
  exportDay: number | null;
  exportMonth: number | null;
  solarDay: number | null;
  solarMonth: number | null;
  waterDayM3: number | null;
  waterMonthM3: number | null;
  costDay: number | null;
  costMonth: number | null;
  /** Hochrechnung bis Monatsende inkl. Grundgebühr */
  forecastMonth: number | null;
  /** true = aus Geräte-Messungen aufaddiert statt Zählerstand */
  estimated: boolean;
}

function diff(now: number | undefined, start: number | undefined): number | null {
  if (now === undefined || start === undefined) return null;
  const d = now - start;
  return d >= 0 ? d : null;
}

export function summarizeCosts(
  now: EnergySnapshot,
  ledger: { dayStart: EnergySnapshot; monthStart: EnergySnapshot; integratedWhDay: number; integratedWhMonth: number },
  prices: { energyPrice: number; feedInPrice: number; waterPrice: number; baseFeeMonthly: number },
  date = new Date()
): CostSummary {
  let importDay = diff(now.importKwh, ledger.dayStart.importKwh);
  let importMonth = diff(now.importKwh, ledger.monthStart.importKwh);
  let estimated = false;
  if (importDay === null && ledger.integratedWhDay > 0) {
    importDay = ledger.integratedWhDay / 1000;
    importMonth = ledger.integratedWhMonth / 1000;
    estimated = true;
  }
  const exportDay = diff(now.exportKwh, ledger.dayStart.exportKwh);
  const exportMonth = diff(now.exportKwh, ledger.monthStart.exportKwh);
  const solarDay = diff(now.solarKwh, ledger.dayStart.solarKwh);
  const solarMonth = diff(now.solarKwh, ledger.monthStart.solarKwh);
  const waterDayM3 = diff(now.waterM3, ledger.dayStart.waterM3);
  const waterMonthM3 = diff(now.waterM3, ledger.monthStart.waterM3);

  const money = (kwh: number | null, exp: number | null, water: number | null) => {
    if (kwh === null && water === null) return null;
    return (kwh ?? 0) * prices.energyPrice - (exp ?? 0) * prices.feedInPrice + (water ?? 0) * prices.waterPrice;
  };
  const costDay = money(importDay, exportDay, waterDayM3);
  const costMonth = money(importMonth, exportMonth, waterMonthM3);

  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const elapsedDays = date.getDate() - 1 + (date.getHours() * 60 + date.getMinutes()) / 1440;
  const forecastMonth =
    costMonth !== null && elapsedDays > 0.25 ? (costMonth / elapsedDays) * daysInMonth + prices.baseFeeMonthly : null;

  return {
    importDay,
    importMonth,
    exportDay,
    exportMonth,
    solarDay,
    solarMonth,
    waterDayM3,
    waterMonthM3,
    costDay,
    costMonth,
    forecastMonth,
    estimated
  };
}

export function formatWatts(w: number): { value: string; unit: string } {
  const abs = Math.abs(w);
  if (abs >= 10000) return { value: (w / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), unit: 'kW' };
  if (abs >= 1000) return { value: (w / 1000).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unit: 'kW' };
  return { value: String(Math.round(w)), unit: 'W' };
}

export function formatEuro(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return v.toLocaleString(locale, { style: 'currency', currency: 'EUR' });
}
