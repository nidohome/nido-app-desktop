import { locale } from '@nido/ui/lang';
/**
 * Sonnen- und Mondstand für einen Ort und Zeitpunkt.
 * Formeln nach Jean Meeus („Astronomical Algorithms“) in der kompakten Form, wie sie auch suncalc nutzt.
 * Genauigkeit: ca. 1° – mehr als genug, um Sonne und Mond am richtigen Fleck am Himmel zu zeichnen.
 */

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

const toJulian = (date: Date) => date.valueOf() / DAY_MS - 0.5 + J1970;
const toDays = (date: Date) => toJulian(date) - J2000;

const rightAscension = (l: number, b: number) =>
  Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
const declination = (l: number, b: number) =>
  Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));

const azimuthOf = (H: number, phi: number, dec: number) =>
  Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitudeOf = (H: number, phi: number, dec: number) =>
  Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const siderealTime = (d: number, lw: number) => RAD * (280.16 + 360.9856235 * d) - lw;

function astroRefraction(h: number) {
  if (h < 0) h = 0;
  return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179));
}

const solarMeanAnomaly = (d: number) => RAD * (357.5291 + 0.98560028 * d);
function eclipticLongitude(M: number) {
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const P = RAD * 102.9372;
  return M + C + P + Math.PI;
}

function sunCoords(d: number) {
  const M = solarMeanAnomaly(d);
  const L = eclipticLongitude(M);
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

export interface SkyPosition {
  /** Höhe über dem Horizont in Grad (negativ = darunter) */
  altitude: number;
  /** Himmelsrichtung in Grad, 0 = Nord, 90 = Ost, 180 = Süd, 270 = West */
  azimuth: number;
}

export function getSunPosition(date: Date, lat: number, lon: number): SkyPosition {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = toDays(date);
  const c = sunCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  const az = azimuthOf(H, phi, c.dec);
  return {
    altitude: altitudeOf(H, phi, c.dec) / RAD,
    // suncalc misst ab Süden, hier ab Norden
    azimuth: ((az / RAD + 180) % 360 + 360) % 360
  };
}

function moonCoords(d: number) {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  const dt = 385001 - 20905 * Math.cos(M);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: dt };
}

export function getMoonPosition(date: Date, lat: number, lon: number): SkyPosition {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = toDays(date);
  const c = moonCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  let h = altitudeOf(H, phi, c.dec);
  h = h + astroRefraction(h);
  const az = azimuthOf(H, phi, c.dec);
  return { altitude: h / RAD, azimuth: ((az / RAD + 180) % 360 + 360) % 360 };
}

/** Beleuchteter Anteil (0–1) und Phase (0 = Neumond, 0.5 = Vollmond) */
export function getMoonIllumination(date: Date): { fraction: number; phase: number } {
  const d = toDays(date);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sdist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
  );
  return {
    fraction: (1 + Math.cos(inc)) / 2,
    phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI
  };
}

/** Sonnenauf- und -untergang (lokale Zeit) über eine einfache Suche, robust auch in Polnähe */
export function getSunTimes(date: Date, lat: number, lon: number): { sunrise: Date | null; sunset: Date | null; noon: Date } {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  let sunrise: Date | null = null;
  let sunset: Date | null = null;
  let noon = start;
  let best = -90;
  let prev = getSunPosition(start, lat, lon).altitude + 0.833;
  for (let m = 5; m <= 1440; m += 5) {
    const t = new Date(start.getTime() + m * 60000);
    const alt = getSunPosition(t, lat, lon).altitude;
    const val = alt + 0.833;
    if (alt > best) {
      best = alt;
      noon = t;
    }
    if (prev < 0 && val >= 0 && !sunrise) sunrise = new Date(t.getTime() - ((val / (val - prev)) * 5 * 60000));
    if (prev >= 0 && val < 0 && !sunset) sunset = new Date(t.getTime() - ((val / (val - prev)) * 5 * 60000));
    prev = val;
  }
  return { sunrise, sunset, noon };
}

const DIRS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
export function compassLabel(azimuth: number): string {
  return DIRS[Math.round((((azimuth % 360) + 360) % 360) / 45) % 8];
}

export function formatClock(d: Date | null): string {
  if (!d) return '—';
  return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}
