import { t } from '@nido/ui/lang';
export interface MoonInfo {
  phase: number;
  illuminationPct: number;
  ageDays: number;
  waxing: boolean;
  name: string;
}

export function getMoonInfo(date: Date = new Date()): MoonInfo {
  const synodicMonth = 29.530588853;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
  const diffDays = (date.getTime() - knownNewMoon) / 86400000;
  let cycle = diffDays / synodicMonth;
  cycle = cycle - Math.floor(cycle);
  if (cycle < 0) cycle += 1;

  const ageDays = Number((cycle * synodicMonth).toFixed(1));
  const illumination = (1 - Math.cos(cycle * Math.PI * 2)) / 2;
  const illuminationPct = Math.round(illumination * 100);
  const waxing = cycle <= 0.5;

  let name = t('Neumond');
  if (cycle < 0.03 || cycle >= 0.97) name = t('Neumond');
  else if (cycle < 0.22) name = t('Zunehmende Sichel');
  else if (cycle < 0.28) name = t('Erstes Viertel');
  else if (cycle < 0.47) name = t('Zunehmender Mond');
  else if (cycle < 0.53) name = t('Vollmond');
  else if (cycle < 0.72) name = t('Abnehmender Mond');
  else if (cycle < 0.78) name = t('Letztes Viertel');
  else name = t('Abnehmende Sichel');

  return {
    phase: cycle,
    illuminationPct,
    ageDays,
    waxing,
    name
  };
}
