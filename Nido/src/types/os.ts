export type PageId = 'home' | 'rooms' | 'devices' | 'energy' | 'doors' | 'browser' | 'connectivity' | 'settings';

export type ViewMode = 'simple' | 'advanced';
export type HorizonStyle = 'auto' | 'city' | 'hills' | 'mountains' | 'sea';
export type GlassQuality = 'ultra' | 'high' | 'lite';

export type PlatformKind = 'windows' | 'macos' | 'linux' | 'android' | 'web';

export type DeviceCategory =
  | 'light'
  | 'door'
  | 'camera'
  | 'heating'
  | 'switch'
  | 'plug'
  | 'blinds'
  | 'tv'
  | 'vacuum'
  | 'appliance'
  | 'garden'
  | 'energy'
  | 'sensor'
  | 'nas';

export type BrandProtocol =
  | 'matter'
  | 'hue'
  | 'nanoleaf'
  | 'govee-udp'
  | 'wiz-udp'
  | 'ikea'
  | 'lifx'
  | 'nuki'
  | 'aqara'
  | 'yale'
  | 'tedee'
  | 'reolink'
  | 'eufy'
  | 'arlo'
  | 'tado'
  | 'bosch-heat'
  | 'eve'
  | 'homematic'
  | 'shelly'
  | 'sonoff'
  | 'tapo'
  | 'meross'
  | 'switchbot'
  | 'somfy'
  | 'motionblinds'
  | 'samsung-tv'
  | 'lg-tv'
  | 'sony-tv'
  | 'philips-tv'
  | 'tcl-tv'
  | 'roborock'
  | 'dreame'
  | 'ecovacs'
  | 'homeconnect'
  | 'miele'
  | 'samsung-app'
  | 'lg-app'
  | 'gardena'
  | 'eve-aqua'
  | 'rainbird'
  | 'homewizard'
  | 'ecoflow'
  | 'http'
  | 'bluetooth'
  | 'local';

export type SkyMode = 'auto' | 'night' | 'sunrise' | 'day' | 'sunset';
export type SeasonMode = 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherEffectMode = 'auto' | 'clear' | 'snow' | 'rain' | 'clouds' | 'storm';
export type AODClockStyle = 'editorial' | 'stacked' | 'chronograph' | 'horizon';

export interface HttpDeviceConfig {
  onUrl: string;
  offUrl: string;
  toggleUrl?: string;
  method: 'GET' | 'POST' | 'PUT';
  headers?: string;
  body?: string;
}

export interface BluetoothDeviceConfig {
  /** Web Bluetooth: vom Browser vergebene ID · Android: MAC-Adresse */
  deviceId: string;
  deviceName: string;
  /** 'hue' = fertiges Profil für Philips-Hue-Lampen, sonst eigene UUIDs + Payloads */
  profile?: 'hue' | 'elk' | 'custom';
  /** Bei 'elk' (LotusLamp / ELK-BLEDOM-Streifen): Modell-Familie aus dem Bluetooth-Namen */
  model?: string;
  serviceUuid?: string;
  characteristicUuid?: string;
  onPayload?: string;
  offPayload?: string;
}

export interface SmartDevice {
  id: string;
  name: string;
  roomId: string;
  category: DeviceCategory;
  brand: string;
  protocol: BrandProtocol;
  isOn: boolean;
  online: boolean;
  brightness: number;
  color: string;
  colorTemp: number;
  /** Was gerade aktiv ist: bunte Farbe oder Weißton (Farbtemperatur). Fehlt bei alten Geräten = Farbe. */
  colorMode?: 'color' | 'temp';
  targetTemp: number;
  measuredTemp?: number;
  humidityPct?: number;
  heatingMode?: 'auto' | 'heat' | 'eco' | 'off';
  favorite: boolean;
  ip?: string;
  token?: string;
  hueLightId?: string;
  matterSupported?: boolean;
  matterNodeId?: string;
  matterPairingCode?: string;
  threadEnabled?: boolean;
  powerWatts?: number;
  energyKwh?: number;
  batteryPct?: number;
  positionPct?: number;
  tiltPct?: number;
  tvApp?: string;
  volume?: number;
  muted?: boolean;
  ambilight?: boolean;
  vacuumState?: 'cleaning' | 'docked' | 'paused' | 'returning';
  vacuumPower?: 'quiet' | 'standard' | 'turbo' | 'max';
  cleanAreaM2?: number;
  applianceProgram?: string;
  remainingMin?: number;
  wateringMin?: number;
  soilMoisturePct?: number;
  solarWatts?: number;
  gridWatts?: number;
  powerHistory?: number[];
  streamUrl?: string;
  motionDetected?: boolean;
  doorOpen?: boolean;
  water?: boolean;
  storageUsedPct?: number;
  /** Kann aufgeweckt werden (NAS) */
  canWake?: boolean;
  /** Vom Server gemeldet: lässt sich ein- und ausschalten. Fehlt ohne Server. */
  canToggle?: boolean;
  spotlightOn?: boolean;
  effectName?: string;
  httpConfig?: HttpDeviceConfig;
  bluetoothConfig?: BluetoothDeviceConfig;
  lastError?: string;
}

export interface Room {
  id: string;
  name: string;
  icon: string;
  /** Akzentfarbe des Raums (Hex) */
  accent?: string;
}

export interface SmartDoor {
  id: string;
  name: string;
  location: string;
  brand: 'Nuki' | 'Aqara' | 'Yale' | 'tedee' | 'Matter' | 'Custom';
  locked: boolean;
  latchOpen: boolean;
  doorSensor: 'closed' | 'open';
  batteryPct: number;
  autoLock: boolean;
  online: boolean;
  lastChanged: number;
  protocol: BrandProtocol;
  requirePin: boolean;
  ip?: string;
  token?: string;
  lockId?: string;
  matterSupported?: boolean;
  matterNodeId?: string;
  matterPairingCode?: string;
  threadEnabled?: boolean;
  unlockUrl?: string;
  lockUrl?: string;
  latchUrl?: string;
  method?: 'GET' | 'POST' | 'PUT';
  bluetoothDeviceId?: string;
  latchDurationSec: number;
  lastError?: string;
}

export interface DoorLogEntry {
  id: string;
  doorId: string;
  doorName: string;
  action: 'unlock' | 'lock' | 'latch';
  timestamp: number;
}

export interface MoodAction {
  deviceId: string;
  isOn: boolean;
  brightness?: number;
  color?: string;
  positionPct?: number;
  targetTemp?: number;
}

export interface Mood {
  id: string;
  name: string;
  icon: string;
  accent: string;
  skyOverride?: SkyMode;
  seasonOverride?: SeasonMode;
  weatherOverride?: WeatherEffectMode;
  brightness?: number;
  actions: MoodAction[];
}

export interface HueConfig {
  bridgeIp: string;
  username: string;
  connected: boolean;
  lastSync: number | null;
}

export interface HourlyWeather {
  time: string;
  temp: number;
  code: number;
}

export interface DailyWeather {
  day: string;
  high: number;
  low: number;
  code: number;
}

export interface WeatherData {
  temp: number;
  feelsLike: number;
  conditionCode: number;
  description: string;
  high: number;
  low: number;
  humidity: number;
  windSpeed: number;
  sunrise: string;
  sunset: string;
  isDay: boolean;
  snowfall: number;
  cloudCover: number;
  /** Woher der Wind weht (Grad, 0 = Nord) – die Wolken ziehen echt in diese Richtung */
  windDir?: number;
  cloudLow?: number;
  cloudMid?: number;
  cloudHigh?: number;
  /** Sichtweite in Metern (Dunst) */
  visibility?: number;
  /** Höhe des Ortes über dem Meer (m) */
  elevation?: number;
  city: string;
  hourly: HourlyWeather[];
  daily: DailyWeather[];
  updatedAt: number;
}

export interface WifiNetwork {
  ssid: string;
  signal: number;
  security: string;
  channel?: string;
}

export interface WifiStatus {
  connected: boolean;
  ssid: string;
  signal: number;
  state: string;
  radio?: string;
}

export interface BluetoothDeviceInfo {
  id: string;
  name: string;
  connected: boolean;
  status: string;
  source: 'system' | 'ble';
}

export interface DiscoveredHardwareDevice {
  id: string;
  name: string;
  ip: string;
  brand: string;
  category: DeviceCategory;
  protocol: BrandProtocol;
  model: string;
  source: 'ssdp' | 'mdns' | 'udp' | 'ble';
  matterReady?: boolean;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
  loading: boolean;
}

export interface Bookmark {
  id: string;
  title: string;
  url: string;
}

export interface OSSettings {
  brightness: number;
  glowIntensity: number;
  glassIntensity: number;
  starfieldDensity: number;
  nightModeEnabled: boolean;
  nightModeManual: boolean | null;
  nightStart: string;
  nightEnd: string;
  nightBrightness: number;
  nightWarmth: number;
  autoDimEnabled: boolean;
  autoDimTimeoutSec: number;
  autoDimBrightness: number;
  wakeOnTouchRestore: boolean;
  skyMode: SkyMode;
  seasonMode: SeasonMode;
  weatherEffectMode: WeatherEffectMode;
  showMoon: boolean;
  showStars: boolean;
  showWeatherParticles: boolean;
  showClouds: boolean;
  horizonStyle: HorizonStyle;
  /** Letzter echter Geschwindigkeitstest der Leitung */
  lastSpeedTest?: { down: number; up: number; ping: number; at: number };
  uiScale: 'auto' | 'compact' | 'comfortable' | 'large';
  darkTheme: 'cosmic' | 'oled' | 'nebula';
  aodEnabled: boolean;
  aodTimeoutMin: number;
  aodClockStyle: AODClockStyle;
  aodShowSeconds: boolean;
  aodShowLiveBackground: boolean;
  aodShowWeather: boolean;
  aodShowStatus: boolean;
  aodShowEnergy: boolean;
  aodBrightness: number;
  aodPixelShift: boolean;
  weatherCity: string;
  weatherLat: number;
  weatherLon: number;
  doorPin: string;
  doorPinEnabled: boolean;
  closeToAod: boolean;
  kioskPriorityEnabled: boolean;
  matterControllerUrl: string;
  /** Demo-Modus: Befehle werden nur in der Oberfläche simuliert, nichts wird an echte Geräte gesendet */
  demoMode: boolean;
  /** Einfache (große Kacheln) oder erweiterte Ansicht */
  viewMode: ViewMode;
  /** ultra = echte Lichtbrechung, high = Unschärfe + Glanz, lite = sparsam für schwache Tablets */
  glassQuality: GlassQuality;
  /** AOD schaltet sich nur dann von allein ein, wenn das ausdrücklich an ist */
  aodAutoEnabled: boolean;
  /** Fotos von Nido Photos im Ruhebildschirm (nur mit Server) */
  aodPhotos?: boolean;
  /** Name für die Begrüßung (leer = ohne Namen) */
  userName: string;
  /** Strompreis € pro kWh */
  energyPrice: number;
  /** Einspeisevergütung € pro kWh */
  feedInPrice: number;
  /** Wasserpreis € pro m³ (inkl. Abwasser) */
  waterPrice: number;
  /** Grundgebühr Strom € pro Monat */
  baseFeeMonthly: number;
  /** Alexa-Brücke im Heimnetz dauerhaft an */
  alexaBridgeEnabled: boolean;
  /** 3D-Himmel (WebGL) statt einfacher Verlauf */
  realisticSky: boolean;
}

// ---- Energie ---------------------------------------------------------------------------

export type MeterRole = 'grid' | 'solar' | 'water';
export type MeterKind = 'homewizard' | 'shelly' | 'tasmota' | 'http-json';

export interface MeterConfig {
  id: string;
  role: MeterRole;
  kind: MeterKind;
  name: string;
  ip: string;
  /** Nur bei http-json: komplette URL und Pfade zu den Werten, z. B. "data.power" */
  url?: string;
  powerPath?: string;
  totalPath?: string;
}

export interface MeterReading {
  ok: boolean;
  /** Leistung in W (Strom/Solar) bzw. l/min (Wasser) */
  value: number;
  /** Zählerstand gesamt: kWh bzw. m³ */
  total?: number;
  /** Nur Netz: eingespeist gesamt kWh */
  exportTotal?: number;
  error?: string;
  at: number;
}

export interface EnergySnapshot {
  importKwh?: number;
  exportKwh?: number;
  solarKwh?: number;
  waterM3?: number;
}

export interface EnergyLedger {
  dayKey: string;
  monthKey: string;
  dayStart: EnergySnapshot;
  monthStart: EnergySnapshot;
  /** Ohne Netz-Zähler: aufaddierte Energie aus Geräte-Messungen (Wh) */
  integratedWhDay: number;
  integratedWhMonth: number;
}

export interface SpeedTestState {
  running: boolean;
  phase: 'idle' | 'ping' | 'down' | 'up' | 'done' | 'error';
  liveMbps: number;
  error?: string;
}

export interface NetStats {
  /** 'system' = echte Bytes der Netzwerkkarte, 'estimate' = Schätzung des Browsers */
  source: 'system' | 'estimate' | 'none';
  downMbps: number;
  upMbps: number;
  latencyMs: number | null;
  online: boolean;
  history: number[];
}

// ---- Ring & Alexa ----------------------------------------------------------------------

export interface RingCamera {
  id: string;
  name: string;
  kind: string;
  isDoorbell: boolean;
  batteryLevel: number | null;
  hasLight: boolean;
}

export interface RingStatus {
  /** Nur die Desktop-App kann Ring */
  available: boolean;
  connected: boolean;
  cameras: RingCamera[];
  error?: string;
}

export interface RingEvent {
  cameraId: string;
  cameraName: string;
  kind: 'ding' | 'motion';
  at: number;
}

export interface AlexaStatus {
  available: boolean;
  running: boolean;
  port: number;
  ip: string;
  error?: string;
  lights: number;
  lastCommand?: string;
}

export interface ElectronBridge {
  isElectron: boolean;
  platform?: 'windows' | 'macos' | 'linux';
  windowAction: (action: string, payload?: Record<string, unknown>) => Promise<unknown>;
  setCloseToAod?: (enabled: boolean) => Promise<boolean>;
  forceQuit?: () => Promise<boolean>;
  onEnterAod?: (cb: () => void) => () => void;
  getSystemInfo: () => Promise<{
    platform: string;
    hostname: string;
    uptimeSec: number;
    width: number;
    height: number;
    isFullscreen: boolean;
    isAlwaysOnTop: boolean;
  }>;
  setBrightness: (value: number) => Promise<{ ok: boolean; level: number }>;
  getBrightness: () => Promise<{ ok: boolean; level: number | null }>;
  getWifiStatus: () => Promise<WifiStatus>;
  scanWifi: () => Promise<WifiNetwork[]>;
  connectWifi: (ssid: string, password?: string) => Promise<{ ok: boolean; message: string }>;
  disconnectWifi: () => Promise<{ ok: boolean }>;
  scanBluetooth: () => Promise<BluetoothDeviceInfo[]>;
  openBluetoothSettings: () => Promise<boolean>;
  discoverLan?: () => Promise<DiscoveredHardwareDevice[]>;
  probeIp?: (ip: string) => Promise<{
    brand: string;
    category: DeviceCategory;
    protocol: BrandProtocol;
    name: string;
    matterReady?: boolean;
  } | null>;
  sendUdp?: (opts: { host: string; port: number; payload: unknown }) => Promise<{ ok: boolean; error?: string }>;
  httpRequest: (req: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }) => Promise<{ ok: boolean; status: number; data?: unknown; error?: string }>;
  readStorage: () => Promise<string | null>;
  writeStorage: (jsonStr: string) => Promise<boolean>;
  /** Bluetooth-Auswahl: Electron meldet gefundene Geräte, die Oberfläche zeigt eine Liste */
  /** `null` = Auswahl beendet (gewählt, abgebrochen oder Zeit abgelaufen) */
  onBleDeviceList?: (cb: (devices: Array<{ deviceId: string; deviceName: string }> | null) => void) => () => void;
  chooseBleDevice?: (deviceId: string) => Promise<boolean>;
  preferBleDevice?: (deviceId: string) => Promise<boolean>;
  /** Bytes der Netzwerkkarte gesamt (für die Internet-Live-Anzeige) */
  netCounters?: () => Promise<{ ok: boolean; rx: number; tx: number; at: number }>;
  pingHost?: (host: string) => Promise<{ ok: boolean; ms: number | null }>;
  alexaStart?: () => Promise<AlexaStatus>;
  alexaStop?: () => Promise<AlexaStatus>;
  alexaStatus?: () => Promise<AlexaStatus>;
  alexaSync?: (lights: Array<{ id: string; name: string; on: boolean; bri: number }>) => Promise<boolean>;
  onAlexaCommand?: (cb: (cmd: { id: string; on?: boolean; bri?: number }) => void) => () => void;
  ringLogin?: (opts: { email?: string; password?: string; code?: string }) => Promise<{
    ok: boolean;
    needsCode?: boolean;
    message?: string;
    status?: RingStatus;
  }>;
  ringLogout?: () => Promise<RingStatus>;
  ringStatus?: () => Promise<RingStatus>;
  ringSnapshot?: (cameraId: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
  ringLight?: (cameraId: string, on: boolean) => Promise<{ ok: boolean; error?: string }>;
  onRingEvent?: (cb: (ev: RingEvent) => void) => () => void;
}

declare global {
  interface Window {
    nidoNative?: ElectronBridge;
  }
}

export {};
