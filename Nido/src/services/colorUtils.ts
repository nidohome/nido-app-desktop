/** Farb-Hilfen für Lampen: Farbton/Sättigung ↔ Hex und Farbtemperatur (Kelvin) → Anzeigefarbe */

export function hsvToHex(h: number, s: number, v = 1): string {
  const hh = (((h % 360) + 360) % 360) / 60;
  const i = Math.floor(hh);
  const f = hh - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  const [r, g, b] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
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
  const t = Math.max(1000, Math.min(40000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const hex = (x: number) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Verständlicher Name für einen Weißton */
export function kelvinName(kelvin: number): string {
  if (kelvin < 2500) return 'Kerzenlicht';
  if (kelvin < 3200) return 'Warmweiß';
  if (kelvin < 4500) return 'Neutralweiß';
  if (kelvin < 5500) return 'Kaltweiß';
  return 'Tageslicht';
}

/** Verständlicher Name für einen Farbton (0–360°) */
export function hueName(h: number): string {
  const names: Array<[number, string]> = [
    [15, 'Rot'],
    [40, 'Orange'],
    [65, 'Gelb'],
    [150, 'Grün'],
    [190, 'Türkis'],
    [250, 'Blau'],
    [285, 'Lila'],
    [335, 'Pink'],
    [360, 'Rot']
  ];
  return names.find(([limit]) => h < limit)?.[1] ?? 'Rot';
}
