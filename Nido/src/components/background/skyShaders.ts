/**
 * GLSL für den Himmel.
 *
 * Pass 1 (LUT): Physikalische Lichtstreuung der Atmosphäre (Rayleigh + Mie, Einfachstreuung nach Nishita)
 *   für den sichtbaren Himmelsausschnitt in eine kleine Textur. Der Himmel ist glatt, deshalb reicht das
 *   und kostet fast nichts – neu berechnet nur, wenn die Sonne weiterwandert.
 * Pass 2 (Wolken, halbe Auflösung): Volumen-Wolken, siehe CLOUD_FRAG.
 * Pass 3 (Bild): Himmel aus der Textur + Sonne + Mond (mit echter Phase) + Sterne und Milchstraße
 *   (an der richtigen Stelle des Himmels, drehen sich mit der Erde) + Wolkendecke + Landschaft.
 *
 * Koordinaten: Blickrichtung aus Himmelsrichtung (Azimut, 0 = Nord) und Höhe über dem Horizont.
 * x = Ost, y = oben, z = Nord.
 */

export const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const COMMON = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform float uViewAz;
uniform float uFovX;
uniform float uHorizon;
uniform float uElTop;
#define PI 3.14159265

vec3 dirFromAzEl(float az, float el) {
  return vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
}
void viewAngles(vec2 uv, out float az, out float el) {
  az = uViewAz + (uv.x - 0.5) * uFovX;
  el = (uv.y - uHorizon) / (1.0 - uHorizon) * uElTop;
}
`;

export const LUT_FRAG = `${COMMON}
uniform vec3 uSunDir;
uniform float uSunIntensity;
uniform float uLutScale;

vec2 rsi(vec3 r0, vec3 rd, float sr) {
  float a = dot(rd, rd);
  float b = 2.0 * dot(rd, r0);
  float c = dot(r0, r0) - (sr * sr);
  float d = (b * b) - 4.0 * a * c;
  if (d < 0.0) return vec2(1e5, -1e5);
  return vec2((-b - sqrt(d)) / (2.0 * a), (-b + sqrt(d)) / (2.0 * a));
}

vec3 atmosphere(vec3 r, vec3 r0, vec3 pSun, float iSun) {
  const float rPlanet = 6371e3;
  const float rAtmos = 6471e3;
  const vec3 kRlh = vec3(5.5e-6, 13.0e-6, 22.4e-6);
  const float kMie = 21e-6;
  const float shRlh = 8e3;
  const float shMie = 1.2e3;
  const float g = 0.758;
  const int iSteps = 16;
  const int jSteps = 8;

  vec2 p = rsi(r0, r, rAtmos);
  if (p.x > p.y) return vec3(0.0);
  p.y = min(p.y, rsi(r0, r, rPlanet).x);
  float iStepSize = (p.y - p.x) / float(iSteps);
  float iTime = 0.0;
  vec3 totalRlh = vec3(0.0);
  vec3 totalMie = vec3(0.0);
  float iOdRlh = 0.0;
  float iOdMie = 0.0;
  float mu = dot(r, pSun);
  float mumu = mu * mu;
  float gg = g * g;
  float pRlh = 3.0 / (16.0 * PI) * (1.0 + mumu);
  float pMie = 3.0 / (8.0 * PI) * ((1.0 - gg) * (mumu + 1.0)) / (pow(1.0 + gg - 2.0 * mu * g, 1.5) * (2.0 + gg));
  for (int i = 0; i < iSteps; i++) {
    vec3 iPos = r0 + r * (iTime + iStepSize * 0.5);
    float iHeight = length(iPos) - rPlanet;
    float odStepRlh = exp(-iHeight / shRlh) * iStepSize;
    float odStepMie = exp(-iHeight / shMie) * iStepSize;
    iOdRlh += odStepRlh;
    iOdMie += odStepMie;
    float jStepSize = rsi(iPos, pSun, rAtmos).y / float(jSteps);
    float jTime = 0.0;
    float jOdRlh = 0.0;
    float jOdMie = 0.0;
    for (int j = 0; j < jSteps; j++) {
      vec3 jPos = iPos + pSun * (jTime + jStepSize * 0.5);
      float jHeight = length(jPos) - rPlanet;
      jOdRlh += exp(-jHeight / shRlh) * jStepSize;
      jOdMie += exp(-jHeight / shMie) * jStepSize;
      jTime += jStepSize;
    }
    vec3 attn = exp(-(kMie * (iOdMie + jOdMie) + kRlh * (iOdRlh + jOdRlh)));
    totalRlh += odStepRlh * attn;
    totalMie += odStepMie * attn;
    iTime += iStepSize;
  }
  return iSun * (pRlh * kRlh * totalRlh + pMie * kMie * totalMie);
}

void main() {
  float az; float el;
  viewAngles(vUv, az, el);
  vec3 dir = dirFromAzEl(az, max(el, 0.004));
  vec3 col = atmosphere(dir, vec3(0.0, 6372e3, 0.0), uSunDir, uSunIntensity);
  // Werte können > 1 sein: komprimiert speichern, im Bild-Pass wieder ausgepackt
  col *= uLutScale;
  gl_FragColor = vec4(col / (1.0 + col), 1.0);
}
`;

const NOISE = `
uniform sampler2D uNoise;
// 3D-Rauschen aus einer 2D-Textur (eine Abfrage statt acht): Grün = Rot um (37,17) verschoben
float noise3(vec3 x) {
  vec3 p = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 uv = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy;
  vec2 rg = texture2D(uNoise, (uv + 0.5) / 256.0).yx;
  return mix(rg.x, rg.y, f.z);
}
`;

/**
 * Pass 3 (Wolken): echte Volumen-Wolken. Ein Strahl läuft durch die Wolkenschicht (1,2–3,6 km Höhe),
 * sammelt Dichte, und für jeden Punkt wird geschaut, wie viel Licht von Sonne/Mond noch durchkommt
 * (Selbstschatten, Silberrand gegen die Sonne, dunkle Bäuche). Läuft in halber Auflösung.
 * Die Wolken ziehen mit dem echten Wind (Richtung + Stärke vom Wetterdienst).
 */
export const CLOUD_FRAG = `${COMMON}
${NOISE}
uniform sampler2D uSkyLut;
uniform float uLutScale;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSunColor;
uniform float uTime;
uniform vec2 uWind;
uniform float uCover;
uniform float uOvercast;
uniform float uHaze;
uniform float uMoonUp;
uniform float uSteps;
uniform float uOutScale;
uniform vec2 uRes;

const float CB = 1.25;
const float CT = 3.6;

vec3 skyLut(vec2 uv) {
  vec3 c = texture2D(uSkyLut, vec2(uv.x, max(uv.y, uHorizon + 0.002))).rgb;
  return c / max(vec3(1.0) - c, vec3(0.002)) / uLutScale;
}

float fbmC(vec3 p) {
  float f = 0.5 * noise3(p); p = p * 2.02 + 0.13;
  f += 0.25 * noise3(p); p = p * 2.03 + 0.31;
  f += 0.125 * noise3(p); p = p * 2.01 + 0.17;
  f += 0.0625 * noise3(p);
  return f / 0.9375;
}
float fbmL(vec3 p) {
  float f = 0.5 * noise3(p); p = p * 2.02 + 0.13;
  f += 0.25 * noise3(p);
  return f / 0.75;
}

float heightShape(float h) {
  // flacher Boden, runde Köpfe; bei Bedeckung eher Schichtwolke
  float bottom = smoothstep(0.0, mix(0.1, 0.25, uOvercast), h);
  float top = smoothstep(1.0, mix(0.35, 0.75, uOvercast), h);
  return bottom * top;
}

float density(vec3 p, bool fine) {
  float h = (p.y - CB) / (CT - CB);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = (p - vec3(uWind.x, 0.0, uWind.y) * uTime) * vec3(0.42, 0.7, 0.42);
  float base = fine ? fbmC(q) : fbmL(q);
  float thr = mix(0.74, 0.30, uCover);
  float d = base - thr - (1.0 - heightShape(h)) * 0.32;
  if (fine && d > 0.0) {
    // feine Ränder (Erosion) mit schnellerem Rauschen
    d -= (noise3(q * 5.0 + uTime * 0.02) - 0.5) * 0.11 * (1.0 - h * 0.4) + (noise3(q * 13.0) - 0.5) * 0.04;
  }
  return max(d, 0.0);
}

float hg(float mu, float g) {
  float gg = g * g;
  return (1.0 - gg) / (4.0 * PI * pow(1.0 + gg - 2.0 * g * mu, 1.5));
}

void main() {
  float az; float el;
  viewAngles(vUv, az, el);
  if (el < 0.003 || uCover < 0.015) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec3 rd = dirFromAzEl(az, el);
  float t0 = CB / rd.y;
  float t1 = CT / rd.y;
  float maxDist = 70.0;
  if (t0 > maxDist) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  t1 = min(t1, t0 + 22.0);
  float steps = uSteps;
  float dt = (t1 - t0) / steps;
  // Bildschirmrauschen gegen Stufen (ohne Flimmern)
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float t = t0 + dt * jitter;

  float sunUp = smoothstep(-0.12, 0.02, uSunDir.y);
  vec3 L = sunUp > 0.01 ? uSunDir : (uMoonDir.y > 0.0 ? uMoonDir : vec3(0.0, 1.0, 0.0));
  float night = 1.0 - sunUp;
  float sunLum = dot(uSunColor, vec3(0.2126, 0.7152, 0.0722));
  vec3 lightCol = mix(uSunColor, vec3(sunLum) * vec3(0.96, 0.98, 1.0), clamp(0.15 + uOvercast * 1.1, 0.0, 0.85) * smoothstep(0.0, 0.25, uSunDir.y)) * 9.0 * sunUp + vec3(0.6, 0.7, 0.95) * 0.4 * uMoonUp * night;
  float mu = dot(rd, L);
  float phase = mix(hg(mu, 0.72), hg(mu, -0.2), 0.35) * 4.0 * PI;

  vec3 zen = skyLut(vec2(0.5, 0.985));
  vec3 hor = skyLut(vec2(vUv.x, uHorizon + 0.02));
  vec3 ambTop = mix(zen, vec3(dot(zen, vec3(0.33))), uOvercast * 0.7) * 1.3 + vec3(sunLum) * 0.55 * sunUp + vec3(0.03, 0.036, 0.055) * night * (0.6 + uMoonUp);
  vec3 grayAmb = vec3(dot(ambTop, vec3(0.3, 0.5, 0.2)));
  // dicke Decke: Licht kommt gestreut von oben durch → neutrales Grau statt Horizontfarbe
  vec3 ambBottom = mix(hor * 0.35, grayAmb * 0.5, clamp(uCover * 1.3 - 0.25, 0.0, 1.0)) + vec3(0.06, 0.042, 0.03) * night;
  float lightLum = dot(lightCol, vec3(0.2126, 0.7152, 0.0722)); // Stadtlicht von unten

  vec3 col = vec3(0.0);
  float T = 1.0;
  float K = 34.0; // Extinktion pro km je Dichte
  for (int i = 0; i < 36; i++) {
    if (float(i) >= steps || T < 0.015) break;
    vec3 p = rd * t;
    float d = density(p, true);
    if (d > 0.0) {
      float od = 0.0;
      for (int j = 1; j <= 4; j++) {
        float s = float(j) * float(j) * 0.09;
        od += density(p + L * s, false) * (0.09 * float(2 * j - 1));
      }
      float sigma = d * K;
      float beer = exp(-od * K * 1.4) * 0.8 + exp(-od * K * 0.35) * 0.2;
      float powder = 1.0 - exp(-sigma * 0.6);
      float h = clamp((p.y - CB) / (CT - CB), 0.0, 1.0);
      // Mehrfachstreuung grob genähert: tief in der Wolke weißes, weiches Licht
      vec3 msc = vec3(lightLum) * 0.05 * exp(-od * K * 0.12);
      vec3 S = lightCol * phase * beer * mix(0.55, 1.0, powder) + msc + mix(ambBottom, ambTop, h) * (0.6 + 0.4 * h);
      float e = exp(-sigma * dt);
      col += T * S * (1.0 - e);
      T *= e;
    }
    t += dt;
  }
  // Luftperspektive: ferne Wolken verschwimmen im Dunst
  float fog = 1.0 - exp(-t0 * (0.016 + uHaze * 0.05));
  col = mix(col, hor * (1.0 - T), fog);
  T = mix(T, 1.0, fog * 0.6);
  col *= uOutScale;
  gl_FragColor = vec4(col / (1.0 + col), T);
}
`;

export const MAIN_FRAG = `${COMMON}
${NOISE}
uniform sampler2D uSkyLut;
uniform sampler2D uClouds;
uniform float uCloudScale;
uniform float uLutScale;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSunColor;
uniform float uMoonR;
uniform float uSunR;
uniform float uCirrus;
uniform vec2 uWind;
uniform float uOvercast;
uniform float uHaze;
uniform float uExposure;
uniform float uDim;
uniform float uStars;
uniform float uLat;
uniform float uLst;
uniform float uSnowGround;
uniform float uShowMoon;
uniform float uShowClouds;
uniform float uSeed;
uniform float uHorizonStyle;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float noise(vec2 p) {
  return noise3(vec3(p, 0.37));
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
float fbm3(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
float ridged(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.1 + 3.7;
    a *= 0.48;
  }
  return v;
}

vec3 skyAt(vec2 uv) {
  vec3 c = texture2D(uSkyLut, vec2(uv.x, max(uv.y, uHorizon + 0.002))).rgb;
  return c / max(vec3(1.0) - c, vec3(0.002)) / uLutScale;
}

// Blickrichtung → Äquatorkoordinaten (Rektaszension, Deklination); dreht sich mit der Erde
vec3 toEquatorial(vec3 d) {
  float az = atan(d.x, d.z);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float lat = uLat;
  float sinDec = sin(lat) * sin(el) + cos(lat) * cos(el) * cos(az);
  float dec = asin(clamp(sinDec, -1.0, 1.0));
  float H = atan(-sin(az) * cos(el), cos(lat) * sin(el) - sin(lat) * cos(el) * cos(az));
  float ra = uLst - H;
  return vec3(cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec));
}

vec3 starField(vec3 dir, float pixAngle) {
  vec3 eq = toEquatorial(dir);
  float ra = atan(eq.y, eq.x);
  float dec = asin(clamp(eq.z, -1.0, 1.0));
  vec3 col = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float K = layer == 0 ? 520.0 : 150.0;
    vec2 g = vec2(ra / (2.0 * PI) * K, (eq.z * 0.5 + 0.5) * K * 0.5);
    vec2 cell = floor(g);
    vec2 f = fract(g);
    vec2 rnd = hash22(cell + float(layer) * 17.0 + uSeed);
    float bright = pow(hash12(cell * 1.7 + float(layer) * 3.1), layer == 0 ? 14.0 : 6.0);
    vec2 d = f - (0.2 + 0.6 * rnd);
    vec2 da = d * vec2(2.0 * PI / K * cos(dec), 2.0 / (K * max(cos(dec), 0.05)));
    float dist = length(da) / pixAngle;
    // Funkeln: tief am Horizont stärker (mehr Luft)
    float twAmt = mix(0.18, 0.5, smoothstep(0.6, 0.05, dir.y));
    float tw = 1.0 - twAmt + twAmt * sin(uTime * (1.3 + rnd.x * 3.5) + rnd.y * 40.0);
    float s = smoothstep(1.35, 0.0, dist) * bright * tw * (layer == 0 ? 0.8 : 2.4);
    float temp = hash12(cell + 9.0);
    vec3 tint = temp < 0.25 ? vec3(1.0, 0.82, 0.62) : temp > 0.85 ? vec3(0.72, 0.82, 1.0) : vec3(1.0, 0.97, 0.92);
    col += s * tint;
  }
  vec3 gp = vec3(-0.8676, -0.1981, 0.4560);
  vec3 gc = vec3(-0.0548, -0.8734, -0.4838);
  float b = asin(clamp(dot(eq, gp), -1.0, 1.0));
  float core = pow(max(dot(eq, gc), 0.0), 3.0);
  float band = exp(-b * b / (0.018 + core * 0.03));
  vec2 mwp = vec2(atan(dot(eq, cross(gp, gc)), dot(eq, gc)) * 3.0, b * 9.0);
  float dust = fbm(mwp * 2.2 + 3.0);
  float glow = band * (0.45 + 0.9 * fbm(mwp * 4.0)) * (0.55 + 0.9 * core);
  glow *= smoothstep(0.25, 0.75, dust + band * 0.3);
  col += glow * vec3(0.55, 0.6, 0.78) * 0.075;
  return col;
}

vec3 moonDisc(vec3 dir, vec3 sunDir, out float alpha, out float glow) {
  alpha = 0.0;
  glow = 0.0;
  vec3 md = uMoonDir;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), md));
  vec3 up = cross(md, right);
  vec2 local = vec2(dot(dir, right), dot(dir, up)) / uMoonR;
  float r2 = dot(local, local);
  float ang = acos(clamp(dot(dir, md), -1.0, 1.0));
  glow = exp(-ang / (uMoonR * 5.0)) * 0.5 + exp(-ang / (uMoonR * 22.0)) * 0.18;
  if (dot(dir, md) < 0.0 || r2 > 1.0) return vec3(0.0);
  vec3 n = vec3(local, sqrt(1.0 - r2));
  vec3 L = normalize(vec3(dot(sunDir, right), dot(sunDir, up), -dot(sunDir, md)));
  float lambert = max(dot(n, L), 0.0);
  float terminator = smoothstep(-0.02, 0.12, dot(n, L));
  float maria = fbm(local * 2.6 + 4.2);
  float craters = fbm(local * 11.0 + 1.3);
  float albedo = 0.62 + 0.26 * smoothstep(0.35, 0.65, maria) + 0.12 * craters;
  float limb = 0.82 + 0.18 * n.z;
  vec3 lit = vec3(1.0, 0.97, 0.9) * albedo * limb * mix(lambert, 1.0, 0.25) * terminator;
  vec3 earthshine = vec3(0.05, 0.06, 0.08) * albedo;
  alpha = smoothstep(1.0, 0.94, sqrt(r2));
  return lit * 1.7 + earthshine;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  float az; float el;
  viewAngles(vUv, az, el);
  vec3 dir = dirFromAzEl(az, el);
  float pixAngle = uFovX / uRes.x;

  float sunAlt = asin(clamp(uSunDir.y, -1.0, 1.0));
  float night = smoothstep(0.02, -0.2, sunAlt);
  float twilight = smoothstep(0.12, -0.02, sunAlt) * (1.0 - smoothstep(-0.05, -0.25, sunAlt));

  // ---- Himmel ----
  vec3 sky = skyAt(vUv);
  float moonUp = smoothstep(-0.05, 0.25, uMoonDir.y) * uShowMoon;
  vec3 nightBase = mix(vec3(0.020, 0.032, 0.066), vec3(0.005, 0.010, 0.028), clamp(el / 0.9, 0.0, 1.0));
  nightBase += vec3(0.030, 0.046, 0.085) * moonUp * (1.0 - clamp(el, 0.0, 1.0) * 0.5);
  float cityGlow = uHorizonStyle > 0.5 && uHorizonStyle < 1.5 ? 1.0 : 0.45;
  nightBase += vec3(0.06, 0.04, 0.03) * exp(-max(el, 0.0) * 8.0) * 0.5 * cityGlow;
  sky += nightBase * night;

  float gray = dot(sky, vec3(0.299, 0.587, 0.114));
  sky = mix(sky, vec3(gray) * vec3(0.9, 0.94, 1.0) * 0.85, uOvercast * 0.5 * (1.0 - night * 0.75));

  // ---- Sterne + Sternschnuppe ----
  float starVis = smoothstep(-0.06, -0.2, sunAlt) * uStars * (1.0 - uOvercast * 0.85) * smoothstep(-0.01, 0.12, el);
  if (starVis > 0.001) {
    sky += starField(dir, pixAngle) * starVis * (1.0 - moonUp * 0.35);
    // ab und zu eine Sternschnuppe (alle ~25–50 s, 0,7 s lang)
    float slot = floor(uTime / 31.0);
    float tIn = uTime - slot * 31.0 - hash12(vec2(slot, uSeed)) * 18.0;
    if (tIn > 0.0 && tIn < 0.75 && hash12(vec2(slot, 7.0)) > 0.25) {
      vec2 a = vec2(0.15 + 0.7 * hash12(vec2(slot, 1.0)), 0.6 + 0.3 * hash12(vec2(slot, 2.0)));
      vec2 dirS = normalize(vec2(hash12(vec2(slot, 3.0)) > 0.5 ? 1.0 : -1.0, -0.45));
      float prog = tIn / 0.75;
      vec2 head = a + dirS * prog * 0.22;
      vec2 asp = vec2(uRes.x / uRes.y, 1.0);
      vec2 rel = (vUv - head) * asp;
      float along = dot(rel, dirS * asp / length(dirS * asp));
      vec2 nrm = normalize(vec2(-dirS.y, dirS.x) * asp);
      float across = abs(dot(rel, nrm));
      float trail = smoothstep(-0.09, 0.0, along) * step(along, 0.0) * (1.0 + along / 0.09);
      float line = smoothstep(1.8 / uRes.y, 0.0, across) * trail;
      sky += vec3(0.9, 0.95, 1.0) * line * sin(prog * PI) * 3.0 * starVis;
    }
  }

  // ---- Sonne ----
  float cosSun = dot(dir, uSunDir);
  float sunAng = acos(clamp(cosSun, -1.0, 1.0));
  float sunVisible = smoothstep(-0.03, 0.0, uSunDir.y);
  float limbD = clamp(sunAng / uSunR, 0.0, 1.0);
  float disc = smoothstep(1.0, 0.93, limbD) * (1.0 - 0.4 * limbD * limbD);
  sky += uSunColor * disc * 16.0 * sunVisible * (1.0 - uOvercast * 0.9);
  sky += uSunColor * (exp(-sunAng / (uSunR * 2.2)) * 1.4 + exp(-sunAng / (uSunR * 14.0)) * 0.22) * sunVisible * (1.0 - uOvercast * 0.7);

  // ---- Mond ----
  if (uShowMoon > 0.5 && uMoonDir.y > -0.04) {
    float ma; float mg;
    vec3 moon = moonDisc(dir, uSunDir, ma, mg);
    float dayFade = mix(0.35, 1.0, night);
    float lowRed = smoothstep(0.35, 0.0, uMoonDir.y);
    vec3 tint = mix(vec3(1.0), vec3(1.0, 0.78, 0.55), lowRed);
    sky = mix(sky, sky * (1.0 - 0.6 * dayFade) + moon * tint * dayFade, ma * (1.0 - uOvercast * 0.8));
    sky += vec3(0.55, 0.62, 0.78) * mg * 0.12 * night * (1.0 - uOvercast * 0.6);
  }

  // ---- Federwolken (Zirren, ~9 km) ----
  if (uShowClouds > 0.5 && uCirrus > 0.02 && el > 0.0) {
    float tc = 9.0 / max(dir.y, 0.04);
    vec2 p = dir.xz * tc - uWind * uTime * 2.2;
    vec2 q = vec2(p.x * 0.05, p.y * 0.05);
    // in Windrichtung gestreckt
    vec2 wn = normalize(uWind + vec2(1e-4));
    vec2 qs = vec2(dot(q, wn) * 0.35, dot(q, vec2(-wn.y, wn.x)) * 1.6);
    float c = fbm(qs + fbm(qs * 1.7) * 0.8);
    float dens = smoothstep(mix(0.75, 0.45, uCirrus), 0.9, c) * smoothstep(0.0, 0.1, el) * exp(-tc * 0.006);
    vec3 cl = uSunColor * 2.6 * smoothstep(-0.1, 0.05, uSunDir.y) * (0.5 + pow(max(cosSun, 0.0), 6.0) * 1.5) + skyAt(vec2(0.5, 0.95)) * 0.8;
    cl = mix(cl, vec3(0.05, 0.06, 0.09) * (0.4 + moonUp), night);
    sky = mix(sky, cl, dens * 0.55);
  }

  // ---- Volumen-Wolken aus dem Wolken-Pass ----
  if (uShowClouds > 0.5) {
    vec4 cl = texture2D(uClouds, vUv);
    vec3 rad = cl.rgb / max(vec3(1.0) - cl.rgb, vec3(0.002)) / uCloudScale;
    sky = sky * cl.a + rad;
  }

  // ---- Landschaft ----
  float x = az / (2.0 * PI);
  vec2 uv = vUv;
  vec3 horizonCol = skyAt(vec2(uv.x, uHorizon + 0.01));
  float pxy = 1.0 / uRes.y;
  // Dunst über dem Horizont (Sichtweite vom Wetterdienst)
  float haze = exp(-max(uv.y - uHorizon, 0.0) * mix(40.0, 14.0, uHaze)) * (1.0 - night * 0.6);
  sky = mix(sky, horizonCol * 1.05, haze * (0.22 + uHaze * 0.45));
  vec3 col = sky;

  float style = uHorizonStyle; // 0 Hügel, 1 Stadt, 2 Berge, 3 Meer
  vec3 farCol = mix(horizonCol * 0.32, vec3(0.012, 0.016, 0.03), 0.42 + night * 0.38);
  farCol = mix(farCol, horizonCol * 0.9 + vec3(0.06), uSnowGround * (1.0 - night * 0.7) * 0.6);
  vec3 nearCol = horizonCol * 0.045 + vec3(0.005, 0.007, 0.011);
  nearCol = mix(nearCol, horizonCol * 0.38 + vec3(0.04), uSnowGround * (1.0 - night * 0.8) * 0.45);

  if (style > 2.5) {
    // Meer: Horizontlinie, Wasser spiegelt den Himmel, Glitzern unter Sonne/Mond
    float seaY = uHorizon + 0.01;
    if (uv.y < seaY) {
      float depth = (seaY - uv.y) / seaY;
      vec2 ruv = vec2(uv.x, seaY + (seaY - uv.y) * 0.6);
      vec3 refl = skyAt(ruv) + nightBase * night * 0.6;
      float waves = noise(vec2(uv.x * 220.0, uv.y * 900.0 / (0.05 + depth)) + vec2(uTime * 0.3, uTime * 0.8));
      float fres = mix(0.9, 0.35, depth);
      vec3 water = mix(vec3(0.01, 0.03, 0.045), refl * 0.9, fres);
      vec3 ld = uSunDir.y > 0.0 ? uSunDir : uMoonDir;
      vec3 lc = uSunDir.y > 0.0 ? uSunColor * 6.0 : vec3(0.6, 0.7, 0.9) * 0.25 * moonUp;
      float lx = 0.5 + atan(ld.x, ld.z) / uFovX - uViewAz / uFovX;
      float path = exp(-pow((uv.x - lx) * (6.0 + depth * 4.0), 2.0)) * smoothstep(0.55, 0.9, waves);
      water += lc * path * (1.0 - uOvercast * 0.8);
      col = mix(col, water, smoothstep(seaY + pxy, seaY - pxy, uv.y));
    }
  } else {
    float hFar;
    float rg = 0.0;
    float farAmp = style > 1.5 ? 0.2 : 0.07;
    if (style > 1.5) {
      rg = ridged(vec2(x * 7.0, 1.3));
      hFar = uHorizon - 0.01 + pow(rg, 1.6) * 0.24;
    } else {
      hFar = uHorizon + 0.018 + fbm3(vec2(x * 26.0 + 3.0, 2.1)) * farAmp - 0.02;
    }
    float farMask = smoothstep(hFar + pxy, hFar - pxy, uv.y);
    vec3 fc = farCol;
    if (style > 1.5) {
      // Berge: Schnee auf den Gipfeln, Sonnenseite heller, Dunst nach hinten
      // Hang zur Sonne heller (Neigung aus dem Höhenverlauf)
      float slope = (fbm3(vec2((x + 0.006) * 7.0, 1.3)) - fbm3(vec2((x - 0.006) * 7.0, 1.3))) / 0.012;
      float sunSide = clamp(0.5 + slope * sign(uSunDir.x + 1e-3) * 0.12, 0.0, 1.0);
      vec3 rock = vec3(0.05, 0.065, 0.09) * (0.5 + 0.9 * sunSide) * (1.0 - night * 0.75) * (0.6 + 0.4 * uSunColor);
      float snowLine = uHorizon + 0.1 + (fbm3(vec2(x * 80.0, uv.y * 25.0)) - 0.5) * 0.06;
      float snow = smoothstep(snowLine, snowLine + 0.02, uv.y) * (0.55 + 0.45 * sunSide);
      vec3 snowCol = (vec3(0.75, 0.8, 0.9) * (0.35 + 0.65 * sunSide) * (0.25 + uSunColor * 0.9)) * (1.0 - night * 0.85) + vec3(0.025, 0.03, 0.05) * night;
      fc = mix(rock, snowCol, snow);
      // Luftperspektive: ferne Berge bläulich im Dunst
      float distFade = smoothstep(hFar, uHorizon - 0.01, uv.y);
      fc = mix(fc, mix(horizonCol, vec3(dot(horizonCol, vec3(0.33))), 0.5) * 0.45, (0.22 + uHaze * 0.3) * (1.0 - distFade * 0.5));
    }
    col = mix(col, fc, farMask);

    if (style > 0.5 && style < 1.5) {
      // Stadt: Häuserkante mit Fenstern, die abends angehen
      float bw = 0.0045;
      float cx = floor(x / bw);
      float r = hash12(vec2(cx, 4.0));
      float tall = step(0.93, hash12(vec2(floor(x / (bw * 3.0)), 9.0)));
      float bh = uHorizon - 0.005 + (0.012 + r * 0.03 + tall * (0.03 + 0.04 * hash12(vec2(cx, 2.0)))) * (0.6 + 0.6 * fbm3(vec2(x * 6.0, 1.0)));
      float antenna = step(0.97, r) * step(abs(fract(x / bw) - 0.5), 0.06) * step(uv.y, bh + 0.012);
      float bmask = max(smoothstep(bh + pxy, bh - pxy, uv.y), antenna);
      vec3 bcol = horizonCol * 0.06 + vec3(0.006, 0.008, 0.013);
      // Fenster
      vec2 wg = vec2(x / bw * 7.0, uv.y * uRes.y / 4.0);
      vec2 wc = floor(wg);
      vec2 wf = fract(wg);
      float onP = mix(0.0, 0.32, smoothstep(0.1, 0.7, night + twilight * 0.4));
      float slowFlip = floor(uTime / 40.0 + hash12(wc) * 10.0);
      float lit = step(1.0 - onP, hash12(wc + slowFlip * 0.17)) * step(0.25, wf.x) * step(wf.x, 0.75) * step(0.3, wf.y) * step(wf.y, 0.8);
      lit *= step(uv.y, bh - 0.003) * step(uHorizon - 0.012, uv.y);
      vec3 wcol = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.85, 1.0), step(0.8, hash12(wc + 2.0)));
      bcol += wcol * lit * 0.55;
      // rote Warnlichter auf hohen Häusern
      float beacon = tall * step(abs(fract(x / bw) - 0.5), 0.18) * smoothstep(bh + 0.004, bh, uv.y) * step(bh - 0.002, uv.y);
      bcol += vec3(1.0, 0.12, 0.08) * beacon * step(0.5, fract(uTime * 0.5 + r)) * night * 2.0;
      col = mix(col, bcol, bmask);
    }
    if (style < 0.5 || style > 0.5) {
      // Hügel/Wald im Vordergrund, nachts ein paar Dorf-Lichter
      if (night > 0.2 && farMask > 0.5 && (style < 0.5 || style > 1.5)) {
        vec2 lg = vec2(x * 1400.0, uv.y * uRes.y * 0.5);
        vec2 cell = floor(lg);
        float has = step(0.985, hash12(cell + 3.0)) * step(uv.y, hFar - 0.004);
        vec2 f = fract(lg) - 0.5;
        float l = has * smoothstep(0.35, 0.0, length(f)) * (0.6 + 0.4 * sin(uTime * 0.5 + hash12(cell) * 30.0));
        col += vec3(1.0, 0.62, 0.3) * l * 0.9 * night;
      }
      float hNear = uHorizon - 0.03 + fbm3(vec2(x * 14.0 + 11.0, 7.7)) * (style > 0.5 && style < 1.5 ? 0.04 : 0.085) - 0.022;
      // Bäume, die sich leicht im Wind wiegen
      float sway = sin(uTime * 0.7 + x * 400.0) * 0.0008 * (1.0 + length(uWind) * 60.0);
      float trees = (fbm3(vec2(x * 900.0 + sway * 30.0, 1.0)) - 0.45) * 0.012 + (noise(vec2(x * 2600.0, 5.0)) - 0.5) * 0.006;
      hNear += max(trees, -0.002);
      float nearMask = smoothstep(hNear + pxy, hNear - pxy, uv.y);
      float rim = smoothstep(hNear - 0.006, hNear, uv.y) * nearMask;
      col = mix(col, nearCol, nearMask);
      col += uSunColor * rim * twilight * 0.25 * max(cosSun, 0.0);
    }
  }

  // ---- Belichtung (filmische Kurve) ----
  col = aces(col * uExposure * 0.95);
  vec2 vc = vUv - 0.5;
  col *= 1.0 - dot(vc, vc) * 0.5;
  col *= uDim;
  col += (hash12(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;
