import { locale } from '@nido/ui/lang';
import { useMemo } from 'react';
import { useOSStore } from '../store/useOSStore';
import { summarizeCosts, type CostSummary } from '../services/energyService';
import type { MeterConfig, MeterReading, MeterRole } from '../types/os';

export interface MeterLive {
  meter: MeterConfig | null;
  reading: MeterReading | null;
  /** Zähler eingerichtet und letzte Abfrage erfolgreich */
  connected: boolean;
  /** Zähler eingerichtet, aber gerade nicht erreichbar */
  failing: boolean;
  value: number;
}

export interface EnergyLive {
  grid: MeterLive;
  solar: MeterLive;
  water: MeterLive;
  /** Hausverbrauch in W (Netz + Solar, sonst Summe der Geräte) */
  houseW: number;
  /** true = Hausverbrauch kommt aus Geräte-Messungen statt vom Zähler */
  houseFromDevices: boolean;
  /** Anteil Solar am Verbrauch 0..1 */
  solarShare: number;
  exporting: boolean;
  costs: CostSummary;
  /** Kosten pro Stunde beim aktuellen Verbrauch */
  euroPerHour: number;
}

export function useEnergyLive(): EnergyLive {
  const { meters, meterReadings, devices, energyNow, energyLedger, settings } = useOSStore();

  return useMemo(() => {
    const get = (role: MeterRole): MeterLive => {
      const meter = meters.find((m) => m.role === role) || null;
      const reading = meter ? meterReadings[meter.id] || null : null;
      const connected = !!reading?.ok;
      return { meter, reading, connected, failing: !!meter && !!reading && !reading.ok, value: connected ? reading!.value : 0 };
    };
    const grid = get('grid');
    const solar = get('solar');
    const water = get('water');
    const deviceWatts = devices.reduce((acc, d) => acc + (d.isOn ? d.powerWatts || 0 : 0), 0);
    const houseFromDevices = !grid.connected;
    const houseW = Math.max(0, grid.connected ? grid.value + solar.value : deviceWatts + 0);
    const solarShare = houseW > 0 && solar.connected ? Math.min(1, solar.value / houseW) : 0;
    const costs = summarizeCosts(energyNow, energyLedger, settings);
    const importW = grid.connected ? Math.max(0, grid.value) : deviceWatts;
    const euroPerHour = (importW / 1000) * settings.energyPrice;
    return {
      grid,
      solar,
      water,
      houseW,
      houseFromDevices,
      solarShare,
      exporting: grid.connected && grid.value < 0,
      costs,
      euroPerHour
    };
  }, [meters, meterReadings, devices, energyNow, energyLedger, settings]);
}

export function formatNumberDe(v: number, digits = 1): string {
  return v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
