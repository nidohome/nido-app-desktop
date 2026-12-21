/**
 * Echte Lichtbrechung für Glas-Flächen („Liquid Glass“).
 *
 * Jede Glasfläche bekommt einen eigenen SVG-Filter: Ein Verschiebungsbild (Displacement Map) beschreibt,
 * wie stark und in welche Richtung der Hintergrund an jeder Stelle versetzt wird. In der Mitte nichts,
 * zum Rand hin immer mehr – wie bei einer dicken, gewölbten Glaskante. Dazu ein Hauch Farbsaum
 * (Rot/Blau leicht verschieden), der echtes Glas ausmacht.
 *
 * Läuft nur in Chromium (Desktop-App, Android-WebView, Chrome/Edge). Anderswo bleibt die normale
 * Unschärfe, nichts geht kaputt.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const SELECTOR = '.lg, .liquid-glass, .liquid-glass-pill, .liquid-glass-strong';
const mapCache = new Map<string, string>();
let defs: SVGDefsElement | null = null;
let filterSeq = 0;

function ensureDefs(): SVGDefsElement {
  if (defs && defs.isConnected) return defs;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'fixed';
  svg.style.pointerEvents = 'none';
  svg.style.width = '0';
  svg.style.height = '0';
  defs = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(defs);
  document.body.appendChild(svg);
  return defs;
}

/** Verschiebungsbild für ein abgerundetes Rechteck (R = x-Versatz, G = y-Versatz, 128 = keiner) */
function buildMap(w: number, h: number, radius: number): string {
  const key = `${w}x${h}r${radius}`;
  const cached = mapCache.get(key);
  if (cached) return cached;

  // Halbe Auflösung reicht, der Filter skaliert weich hoch
  const s = 0.5;
  const cw = Math.max(2, Math.round(w * s));
  const ch = Math.max(2, Math.round(h * s));
  const r = Math.min(radius, w / 2, h / 2) * s;
  const bezel = Math.max(4, Math.min(22, Math.min(w, h) * 0.22)) * s;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(cw, ch);
  const data = img.data;

  const hw = cw / 2;
  const hh = ch / 2;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      // Abstand zum Rand eines abgerundeten Rechtecks (Signed Distance, innen negativ)
      const px = x + 0.5 - hw;
      const py = y + 0.5 - hh;
      const qx = Math.abs(px) - (hw - r);
      const qy = Math.abs(py) - (hh - r);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const dist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
      const inside = -dist; // 0 am Rand, wächst nach innen

      let dx = 0;
      let dy = 0;
      if (inside < bezel && inside > -1) {
        // Normale: Richtung zum nächsten Rand
        let nx: number;
        let ny: number;
        if (qx > 0 && qy > 0) {
          const len = Math.hypot(ox, oy) || 1;
          nx = (ox / len) * Math.sign(px);
          ny = (oy / len) * Math.sign(py);
        } else if (qx > qy) {
          nx = Math.sign(px);
          ny = 0;
        } else {
          nx = 0;
          ny = Math.sign(py);
        }
        // Gewölbte Kante: steil am Rand, weich auslaufend (Kreisprofil)
        const it = 1 - Math.max(0, inside) / bezel;
        const mag = 1 - Math.sqrt(1 - it * it);
        dx = -nx * mag;
        dy = -ny * mag;
      }
      const i = (y * cw + x) * 4;
      data[i] = Math.round(128 + dx * 127);
      data[i + 1] = Math.round(128 + dy * 127);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  if (mapCache.size > 80) mapCache.clear();
  mapCache.set(key, url);
  return url;
}

interface Attached {
  filterId: string;
  filter: SVGFilterElement;
  size: string;
}

const attached = new WeakMap<HTMLElement, Attached>();
let resizeObserver: ResizeObserver | null = null;
let mutationObserver: MutationObserver | null = null;
let enabled = false;

function blurFor(el: HTMLElement): string {
  return el.classList.contains('liquid-glass-strong') ? 'calc(var(--glass-blur) + 14px)' : 'var(--glass-blur)';
}

function updateElement(el: HTMLElement) {
  if (!enabled) return;
  // Layout-Größe (ohne Transform-Skalierung von Animationen)
  const w = Math.round(el.offsetWidth);
  const h = Math.round(el.offsetHeight);
  if (w < 24 || h < 16 || w > 2600 || h > 1800) return;
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  const size = `${w}x${h}r${Math.round(radius)}`;
  let a = attached.get(el);
  if (a && a.size === size) return;

  const map = buildMap(w, h, radius);
  if (!map) return;
  const strength = Math.min(46, Math.max(14, Math.min(w, h) * 0.32));

  if (!a) {
    const id = `lg-f${++filterSeq}`;
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', id);
    filter.setAttribute('filterUnits', 'userSpaceOnUse');
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    ensureDefs().appendChild(filter);
    a = { filterId: id, filter, size: '' };
    attached.set(el, a);
  }
  a.size = size;
  const f = a.filter;
  f.setAttribute('x', '0');
  f.setAttribute('y', '0');
  f.setAttribute('width', String(w));
  f.setAttribute('height', String(h));
  // Drei Kanäle leicht unterschiedlich stark versetzen = feiner Farbsaum an der Kante
  f.innerHTML = `
    <feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${strength * 1.08}" xChannelSelector="R" yChannelSelector="G" result="dR"/>
    <feColorMatrix in="dR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${strength}" xChannelSelector="R" yChannelSelector="G" result="dG"/>
    <feColorMatrix in="dG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${strength * 0.92}" xChannelSelector="R" yChannelSelector="G" result="dB"/>
    <feColorMatrix in="dB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
    <feBlend in="r" in2="g" mode="screen" result="rg"/>
    <feBlend in="rg" in2="b" mode="screen"/>`;

  const bf = `url(#${a.filterId}) blur(${blurFor(el)}) saturate(185%) brightness(1.04)`;
  el.style.backdropFilter = bf;
  el.style.setProperty('-webkit-backdrop-filter', bf);
}

function detach(el: HTMLElement) {
  const a = attached.get(el);
  if (!a) return;
  a.filter.remove();
  attached.delete(el);
  el.style.backdropFilter = '';
  el.style.removeProperty('-webkit-backdrop-filter');
}

function scan(root: ParentNode) {
  const list = root.querySelectorAll<HTMLElement>(SELECTOR);
  list.forEach((el) => {
    if (!attached.has(el)) {
      resizeObserver?.observe(el);
      updateElement(el);
    }
  });
}

/** Funktioniert die Lichtbrechung in diesem Browser? (nur Chromium kann SVG-Filter als backdrop-filter) */
export function refractionSupported(): boolean {
  if (typeof window === 'undefined' || !window.CSS?.supports) return false;
  const ua = navigator.userAgent;
  const chromium = /Chrome\/|Chromium\/|Electron\//.test(ua) && !/Firefox\//.test(ua);
  return chromium && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
}

export function setLiquidRefraction(on: boolean) {
  const want = on && refractionSupported();
  if (want === enabled) return;
  enabled = want;
  if (!enabled) {
    resizeObserver?.disconnect();
    mutationObserver?.disconnect();
    document.querySelectorAll<HTMLElement>(SELECTOR).forEach(detach);
    return;
  }
  resizeObserver = new ResizeObserver((entries) => {
    for (const e of entries) updateElement(e.target as HTMLElement);
  });
  let pending = false;
  mutationObserver = new MutationObserver((records) => {
    // Entfernte Elemente: Filter aufräumen
    for (const rec of records) {
      rec.removedNodes.forEach((n) => {
        if (n instanceof HTMLElement) {
          if (n.matches(SELECTOR)) detach(n);
          n.querySelectorAll?.<HTMLElement>(SELECTOR).forEach(detach);
        }
      });
    }
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      scan(document.body);
    });
  });
  mutationObserver.observe(document.body, { childList: true, subtree: true });
  scan(document.body);
}
