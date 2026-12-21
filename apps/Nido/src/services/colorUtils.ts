import { t } from '@nido/ui/lang';
/** Farb-Hilfen für Lampen: Farbton/Sättigung ↔ Hex und Farbtemperatur (Kelvin) → Anzeigefarbe */

export function hsvToHex(h: number, s: number, v = 1): string {
  const hh = (((h % 360) + 360) % 360) / 60;
  const i = Math.floor(hh);
  const f = hh - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const it = v * (1 - s * (1 - f));
  const [r, g, b] = [
    [v, it, p],
    [q, v, p],
    [p, v, it],
    [p, q, v],
    [it, p, v],
    [v, p, q]
  ][i % 6];
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '').padEnd(6, '0');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h: (h + 360) % 360, s: max === 0 ? 0 : d / max, v: max };
}

/** Kelvin → ungefähre RGB-Farbe (Tanner-Helland-Näherung), nur für die Anzeige in der App */
export function kelvinToHex(kelvin: number): string {
  const it = Math.max(1000, Math.min(40000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (it <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(it) - 161.1195681661;
    b = it <= 19 ? 0 : 138.5177312231 * Math.log(it - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(it - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(it - 60, -0.0755148492);
    b = 255;
  }
  const hex = (x: number) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Verständlicher Name für einen Weißton */
export function kelvinName(kelvin: number): string {
  if (kelvin < 2500) return t('Kerzenlicht');
  if (kelvin < 3200) return t('Warmweiß');
  if (kelvin < 4500) return t('Neutralweiß');
  if (kelvin < 5500) return t('Kaltweiß');
  return t('Tageslicht');
}

/** Verständlicher Name für einen Farbton (0–360°) */
export function hueName(h: number): string {
  const names: Array<[number, string]> = [
    [15, t('Rot')],
    [40, t('Orange')],
    [65, t('Gelb')],
    [150, t('Grün')],
    [190, t('Türkis')],
    [250, t('Blau')],
    [285, t('Lila')],
    [335, t('Pink')],
    [360, t('Rot')]
  ];
  return names.find(([limit]) => h < limit)?.[1] ?? t('Rot');
}
