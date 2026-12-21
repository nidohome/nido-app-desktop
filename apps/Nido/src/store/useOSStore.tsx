import { t } from '@nido/ui/lang';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BluetoothDeviceInfo,
  Bookmark,
  BrowserTab,
  DeviceCategory,
  DiscoveredHardwareDevice,
  AlexaStatus,
  DoorLogEntry,
  EnergyLedger,
  EnergySnapshot,
  HueConfig,
  MeterConfig,
  MeterReading,
  NetStats,
  SpeedTestState,
  RingEvent,
  RingStatus,
  Mood,
  OSSettings,
  PageId,
  Room,
  SmartDevice,
  SmartDoor,
  WeatherData,
  WifiNetwork,
  WifiStatus
} from '../types/os';
import { DEFAULT_DEVICES, DEFAULT_DOORS, DEFAULT_MOODS, DEFAULT_ROOMS } from '../data/defaultEcosystem';
import * as bridge from '../services/nativeBridge';
import * as hueService from '../services/hueService';
import * as deviceController from '../services/deviceController';
import * as weatherService from '../services/weatherService';
import * as matterService from '../services/matterService';
import * as matterLive from '../services/matterLive';
import { isWebSocketUrl } from '../services/matterServerClient';
import { kelvinToHex } from '../services/colorUtils';
import { dayKey, monthKey, readMeter } from '../services/energyService';
import { runSpeedTest as runSpeedTestService } from '../services/speedTest';
import { useRemote, type Remote } from '../server/remote';

/** Status des Live-Abos beim python-matter-server (null = nicht aktiv) */
export interface MatterLiveStatus {
  connected: boolean;
  message?: string;
}

// Nur übernehmen, wenn sich wirklich etwas ändert (spart unnötiges Neuzeichnen und Speichern)
function mergeIfChanged<T extends object>(item: T, patch: Partial<T>): T {
  for (const key of Object.keys(patch) as Array<keyof T>) {
    if (item[key] !== patch[key]) return { ...item, ...patch };
  }
  return item;
}

const PAGE_ORDER: PageId[] = ['home', 'rooms', 'devices', 'energy', 'doors', 'browser', 'connectivity', 'settings'];

const DEFAULT_SETTINGS: OSSettings = {
  brightness: 92,
  glowIntensity: 88,
  glassIntensity: 82,
  starfieldDensity: 78,
  nightModeEnabled: true,
  nightModeManual: null,
  nightStart: '22:00',
  nightEnd: '06:30',
  nightBrightness: 26,
  nightWarmth: 24,
  autoDimEnabled: true,
  autoDimTimeoutSec: 45,
  autoDimBrightness: 22,
  wakeOnTouchRestore: true,
  skyMode: 'auto',
  seasonMode: 'auto',
  weatherEffectMode: 'auto',
  showMoon: true,
  showStars: true,
  showWeatherParticles: true,
  showClouds: true,
  uiScale: 'auto',
  darkTheme: 'cosmic',
  aodEnabled: true,
  aodTimeoutMin: 4,
  aodClockStyle: 'editorial',
  aodShowSeconds: true,
  aodShowLiveBackground: true,
  aodShowWeather: true,
  aodShowStatus: true,
  aodShowEnergy: true,
  aodBrightness: 38,
  aodPixelShift: true,
  weatherCity: t('Berlin'),
  weatherLat: 52.52,
  weatherLon: 13.405,
  // Kein Standard-PIN: ohne eigene PIN lässt sich keine Tür mit PIN-Schutz öffnen
  doorPin: '',
  doorPinEnabled: false,
  closeToAod: true,
  kioskPriorityEnabled: true,
  matterControllerUrl: 'ws://localhost:5580/ws',
  demoMode: false,
  viewMode: 'advanced',
  glassQuality: 'ultra',
  aodAutoEnabled: false,
  userName: '',
  energyPrice: 0.35,
  feedInPrice: 0.08,
  waterPrice: 4.5,
  baseFeeMonthly: 12,
  alexaBridgeEnabled: false,
  horizonStyle: 'auto',
  realisticSky: true
};

// Diese Räume hat die App früher von selbst angelegt. Leere davon werden beim Start entfernt,
// Räume legt man jetzt selbst an.
const LEGACY_DEFAULT_ROOM_IDS = ['living', 'bedroom', 'kitchen', 'entry', 'office', 'garden'];

const EMPTY_NET: NetStats = { source: 'none', downMbps: 0, upMbps: 0, latencyMs: null, online: true, history: [] };

function freshLedger(): EnergyLedger {
  return { dayKey: dayKey(), monthKey: monthKey(), dayStart: {}, monthStart: {}, integratedWhDay: 0, integratedWhMonth: 0 };
}

const DEFAULT_BOOKMARKS: Bookmark[] = [
  { id: 'bm-1', title: t('Google'), url: 'https://www.google.com' },
  { id: 'bm-2', title: 'YouTube', url: 'https://www.youtube.com' },
  { id: 'bm-3', title: t('Wikipedia'), url: 'https://de.wikipedia.org' },
  { id: 'bm-4', title: t('Wetter'), url: 'https://www.wetteronline.de' }
];

const DEFAULT_TABS: BrowserTab[] = [
  { id: 'tab-1', title: t('Google'), url: 'https://www.google.com', loading: false }
];

const DEFAULT_WEATHER: WeatherData = {
  temp: 2,
  feelsLike: -1,
  conditionCode: 73,
  description: t('Leichter Schneefall'),
  high: 4,
  low: -2,
  humidity: 78,
  windSpeed: 14,
  sunrise: '08:12',
  sunset: '15:54',
  isDay: false,
  snowfall: 0.4,
  cloudCover: 65,
  city: t('Berlin'),
  hourly: [
    { time: t('Jetzt'), temp: 2, code: 73 },
    { time: '+1h', temp: 1, code: 73 },
    { time: '+2h', temp: 1, code: 71 },
    { time: '+3h', temp: 0, code: 3 },
    { time: '+4h', temp: -1, code: 1 },
    { time: '+5h', temp: -1, code: 0 }
  ],
  daily: [
    { day: t('Heute'), high: 4, low: -2, code: 73 },
    { day: t('Morgen'), high: 5, low: -1, code: 2 },
    { day: t('Überm.'), high: 3, low: -3, code: 71 }
  ],
  updatedAt: Date.now()
};

function isTimeInNightWindow(start: string, end: string): boolean {
  const now = new Date();
  const currentMin = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = start.split(':').map((n) => parseInt(n, 10) || 0);
  const [eh, em] = end.split(':').map((n) => parseInt(n, 10) || 0);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin <= endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}

interface OSContextValue {
  activePage: PageId;
  navDirection: number;
  selectedRoomId: string;
  selectedCategory: DeviceCategory | 'all';
  setSelectedRoomId: (roomId: string) => void;
  setSelectedCategory: (cat: DeviceCategory | 'all') => void;
  navigate: (page: PageId, roomId?: string) => void;
  rooms: Room[];
  addRoom: (name: string, icon?: string, accent?: string) => Room;
  updateRoom: (id: string, patch: Partial<Room>) => void;
  deleteRoom: (id: string) => void;
  meters: MeterConfig[];
  meterReadings: Record<string, MeterReading>;
  addMeter: (meter: Omit<MeterConfig, 'id'>) => void;
  updateMeter: (id: string, patch: Partial<MeterConfig>) => void;
  deleteMeter: (id: string) => void;
  testMeter: (meter: MeterConfig) => Promise<MeterReading>;
  energyLedger: EnergyLedger;
  energyNow: EnergySnapshot;
  /** Verlauf der Hausleistung (W) der letzten Minuten */
  powerHistory: number[];
  netStats: NetStats;
  alexa: AlexaStatus;
  setAlexaEnabled: (on: boolean) => Promise<void>;
  ring: RingStatus;
  refreshRing: () => Promise<void>;
  speedTest: SpeedTestState;
  runSpeedTest: () => Promise<void>;
  setRing: React.Dispatch<React.SetStateAction<RingStatus>>;
  ringEvent: RingEvent | null;
  dismissRingEvent: () => void;
  controlCenterOpen: boolean;
  setControlCenterOpen: (open: boolean) => void;
  scannerOpen: boolean;
  setScannerOpen: (open: boolean) => void;
  /** Verbindung zum Nido Server; null = Daten nur auf diesem Gerät */
  server: Remote | null;
  /** Räume und Geräte verwalten: ohne Server jeder, mit Server nur Admins */
  canManage: boolean;
  devices: SmartDevice[];
  addDevice: (device: Omit<SmartDevice, 'id'>) => void;
  updateDevice: (id: string, patch: Partial<SmartDevice>) => void;
  deleteDevice: (id: string) => void;
  toggleDevice: (id: string) => void;
  setDeviceBrightness: (id: string, brightness: number) => void;
  setDeviceColor: (id: string, color: string) => void;
  setDeviceColorTemp: (id: string, kelvin: number) => void;
  setDeviceTemp: (id: string, temp: number) => void;
  setDevicePosition: (id: string, positionPct: number) => void;
  doors: SmartDoor[];
  doorLogs: DoorLogEntry[];
  addDoor: (door: Omit<SmartDoor, 'id' | 'lastChanged' | 'latchOpen'>) => void;
  updateDoor: (id: string, patch: Partial<SmartDoor>) => void;
  deleteDoor: (id: string) => void;
  triggerDoorAction: (doorId: string, action: 'unlock' | 'lock' | 'latch') => Promise<{ ok: boolean; error?: string }>;
  moods: Mood[];
  activeMoodId: string | null;
  activateMood: (moodId: string) => void;
  addMood: (mood: Omit<Mood, 'id'>) => void;
  updateMood: (id: string, patch: Partial<Mood>) => void;
  deleteMood: (id: string) => void;
  hue: HueConfig;
  setHue: React.Dispatch<React.SetStateAction<HueConfig>>;
  syncHueLights: () => Promise<number>;
  weather: WeatherData;
  refreshWeather: (overrideLat?: number, overrideLon?: number, overrideCity?: string) => Promise<void>;
  wifiStatus: WifiStatus;
  wifiNetworks: WifiNetwork[];
  refreshWifi: () => Promise<void>;
  bluetoothDevices: BluetoothDeviceInfo[];
  refreshBluetooth: () => Promise<void>;
  addDiscoveredBleDevice: (bt: BluetoothDeviceInfo) => void;
  discoveredHardware: DiscoveredHardwareDevice[];
  scanningHardware: boolean;
  runLiveDiscovery: () => Promise<DiscoveredHardwareDevice[]>;
  commissionMatter: (opts: {
    name: string;
    category: DeviceCategory;
    roomId: string;
    code: string;
    ip?: string;
    brand?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  tabs: BrowserTab[];
  activeTabId: string;
  setActiveTabId: (id: string) => void;
  setTabs: React.Dispatch<React.SetStateAction<BrowserTab[]>>;
  bookmarks: Bookmark[];
  addBookmark: (title: string, url: string) => void;
  removeBookmark: (id: string) => void;
  settings: OSSettings;
  updateSettings: (patch: Partial<OSSettings>) => void;
  setBrightness: (val: number) => void;
  isNightActive: boolean;
  powerSaveDimmed: boolean;
  effectiveBrightness: number;
  aodActive: boolean;
  setAodActive: (active: boolean) => void;
  resetAllData: () => void;
  matterLiveStatus: MatterLiveStatus | null;
}

const OSContext = createContext<OSContextValue | null>(null);

export const OSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydrated, setHydrated] = useState(false);
  const [activePage, setActivePage] = useState<PageId>('home');
  const [navDirection, setNavDirection] = useState(1);
  const [selectedRoomId, setSelectedRoomId] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState<DeviceCategory | 'all'>('all');

  const [localRooms, setRooms] = useState<Room[]>(DEFAULT_ROOMS);
  const [localDevices, setDevices] = useState<SmartDevice[]>(DEFAULT_DEVICES);
  const [localDoors, setDoors] = useState<SmartDoor[]>(DEFAULT_DOORS);
  const [localDoorLogs, setDoorLogs] = useState<DoorLogEntry[]>([]);
  const [localMoods, setMoods] = useState<Mood[]>(DEFAULT_MOODS);
  // Mit Nido Server kommt alles von dort. Was nur auf diesem Gerät gespeichert ist, bleibt unangetastet liegen.
  const remote = useRemote();
  const server = Boolean(remote);
  const api = remote?.api;
  const rooms = remote ? remote.rooms : localRooms;
  const devices = remote ? remote.devices : localDevices;
  const doors = remote ? remote.doors : localDoors;
  const doorLogs = remote ? remote.doorLogs : localDoorLogs;
  const moods = remote ? remote.moods : localMoods;
  const [activeMoodId, setActiveMoodId] = useState<string | null>(null);
  const [hue, setHue] = useState<HueConfig>({ bridgeIp: '', username: '', connected: false, lastSync: null });
  const [weather, setWeather] = useState<WeatherData>(DEFAULT_WEATHER);
  const [wifiStatus, setWifiStatus] = useState<WifiStatus>({
    connected: true,
    ssid: t('Heimnetz'),
    signal: 92,
    state: 'connected'
  });
  const [wifiNetworks, setWifiNetworks] = useState<WifiNetwork[]>([]);
  const [bluetoothDevices, setBluetoothDevices] = useState<BluetoothDeviceInfo[]>([]);
  const [discoveredHardware, setDiscoveredHardware] = useState<DiscoveredHardwareDevice[]>([]);
  const [scanningHardware, setScanningHardware] = useState(false);
  const [tabs, setTabs] = useState<BrowserTab[]>(DEFAULT_TABS);
  const [activeTabId, setActiveTabId] = useState<string>('tab-1');
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(DEFAULT_BOOKMARKS);
  const [settings, setSettings] = useState<OSSettings>(DEFAULT_SETTINGS);
  const [aodActive, setAodActive] = useState(false);
  const [powerSaveDimmed, setPowerSaveDimmed] = useState(false);
  const [autoNightWindow, setAutoNightWindow] = useState(() =>
    isTimeInNightWindow(DEFAULT_SETTINGS.nightStart, DEFAULT_SETTINGS.nightEnd)
  );

  const [meters, setMeters] = useState<MeterConfig[]>([]);
  const [meterReadings, setMeterReadings] = useState<Record<string, MeterReading>>({});
  const [energyLedger, setEnergyLedger] = useState<EnergyLedger>(freshLedger);
  const [powerHistory, setPowerHistory] = useState<number[]>([]);
  const [energyNow, setEnergyNow] = useState<EnergySnapshot>({});
  const [netStats, setNetStats] = useState<NetStats>(EMPTY_NET);
  const [speedTest, setSpeedTest] = useState<SpeedTestState>({ running: false, phase: 'idle', liveMbps: 0 });
  const speedRunning = useRef(false);
  const runSpeedTest = useCallback(async () => {
    if (speedRunning.current) return;
    speedRunning.current = true;
    setSpeedTest({ running: true, phase: 'ping', liveMbps: 0 });
    try {
      const res = await runSpeedTestService((phase, mbps) => setSpeedTest({ running: phase !== 'done', phase, liveMbps: mbps }));
      setSettings((prev) => ({ ...prev, lastSpeedTest: res }));
      setSpeedTest({ running: false, phase: 'done', liveMbps: res.down });
    } catch (err) {
      setSpeedTest({ running: false, phase: 'error', liveMbps: 0, error: err instanceof Error ? err.message : t('Test fehlgeschlagen') });
    } finally {
      speedRunning.current = false;
    }
  }, []);

  // Leitung automatisch messen: beim ersten Start und dann alle 12 Stunden (kostet ~50 MB)
  const lastSpeedRef = useRef(settings.lastSpeedTest);
  lastSpeedRef.current = settings.lastSpeedTest;
  useEffect(() => {
    if (!hydrated) return;
    const check = () => {
      const last = lastSpeedRef.current;
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (online && (!last || Date.now() - last.at > 12 * 3600 * 1000)) runSpeedTest();
    };
    const first = setTimeout(check, 15000);
    const id = setInterval(check, 3600 * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [hydrated, runSpeedTest]);
  const [alexa, setAlexa] = useState<AlexaStatus>({ available: bridge.alexaAvailable(), running: false, port: 80, ip: '', lights: 0 });
  const [ring, setRing] = useState<RingStatus>(bridge.RING_UNAVAILABLE);
  const [ringEvent, setRingEvent] = useState<RingEvent | null>(null);
  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const lastInteractionRef = useRef<number>(Date.now());
  const prevAutoNightRef = useRef<boolean>(autoNightWindow);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const raw = await bridge.loadPersistedState();
      if (raw && mounted) {
        try {
          const parsed = JSON.parse(raw);
          const savedDevices: SmartDevice[] = Array.isArray(parsed.devices) ? parsed.devices : [];
          if (Array.isArray(parsed.rooms)) {
            // Früher automatisch angelegte, leere Standard-Räume entfernen
            const used = new Set(savedDevices.map((d) => d.roomId));
            setRooms(
              (parsed.rooms as Room[]).filter((r) => !(LEGACY_DEFAULT_ROOM_IDS.includes(r.id) && !used.has(r.id)))
            );
          }
          if (Array.isArray(parsed.devices)) setDevices(parsed.devices);
          if (Array.isArray(parsed.doors)) setDoors(parsed.doors);
          if (Array.isArray(parsed.meters)) setMeters(parsed.meters);
          if (parsed.energyLedger && typeof parsed.energyLedger === 'object') {
            setEnergyLedger({ ...freshLedger(), ...parsed.energyLedger });
          }
          if (Array.isArray(parsed.doorLogs)) setDoorLogs(parsed.doorLogs);
          if (Array.isArray(parsed.moods)) setMoods(parsed.moods);
          if (parsed.hue) setHue(parsed.hue);
          if (parsed.weather) setWeather({ ...DEFAULT_WEATHER, ...parsed.weather });
          if (Array.isArray(parsed.bookmarks)) setBookmarks(parsed.bookmarks);
          if (parsed.settings) {
            const s = { ...DEFAULT_SETTINGS, ...parsed.settings };
            // Frühere Versionen hatten „1234“ als Vorgabe. Die kennt jeder, also zählt sie nicht als PIN.
            if (s.doorPin === '1234') s.doorPin = '';
            setSettings(s);
          }
        } catch {}
      }
      if (mounted) setHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      const payload = JSON.stringify({
        rooms: localRooms,
        devices: localDevices,
        doors: localDoors,
        doorLogs: localDoorLogs.slice(0, 40),
        moods: localMoods,
        hue,
        weather,
        bookmarks,
        settings,
        meters,
        energyLedger
      });
      bridge.savePersistedState(payload);
    }, 400);
    return () => clearTimeout(timer);
  }, [hydrated, localRooms, localDevices, localDoors, localDoorLogs, localMoods, hue, weather, bookmarks, settings, meters, energyLedger]);

  useEffect(() => {
    bridge.setCloseToAod(settings.closeToAod);
  }, [settings.closeToAod]);

  useEffect(() => {
    const unsub = bridge.subscribeEnterAod(() => {
      setAodActive(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const check = () => {
      setAutoNightWindow(isTimeInNightWindow(settings.nightStart, settings.nightEnd));
    };
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, [settings.nightStart, settings.nightEnd]);

  useEffect(() => {
    if (prevAutoNightRef.current !== autoNightWindow) {
      prevAutoNightRef.current = autoNightWindow;
      if (settings.nightModeEnabled && settings.nightModeManual === null) {
        setSettings((prev) => ({
          ...prev,
          brightness: autoNightWindow ? prev.nightBrightness : 92
        }));
      }
    }
  }, [autoNightWindow, settings.nightModeEnabled, settings.nightModeManual]);

  const isNightActive = useMemo(() => {
    if (settings.nightModeManual !== null) return settings.nightModeManual;
    return settings.nightModeEnabled && autoNightWindow;
  }, [settings.nightModeManual, settings.nightModeEnabled, autoNightWindow]);

  const effectiveBrightness = useMemo(() => {
    if (powerSaveDimmed) {
      const targetDim = isNightActive ? settings.nightBrightness : settings.autoDimBrightness;
      return Math.min(settings.brightness, targetDim);
    }
    return settings.brightness;
  }, [powerSaveDimmed, isNightActive, settings.brightness, settings.nightBrightness, settings.autoDimBrightness]);

  useEffect(() => {
    const bump = () => {
      lastInteractionRef.current = Date.now();
      if (settings.wakeOnTouchRestore) {
        setPowerSaveDimmed(false);
      }
    };
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('keydown', bump, { passive: true });
    const interval = setInterval(() => {
      const idleMs = Date.now() - lastInteractionRef.current;
      if (settings.autoDimEnabled && settings.autoDimTimeoutSec > 0 && !aodActive) {
        if (idleMs >= settings.autoDimTimeoutSec * 1000) {
          setPowerSaveDimmed(true);
        }
      }
      // AOD nur von allein, wenn das ausdrücklich eingeschaltet ist (sonst nur über das Kontrollzentrum)
      if (settings.aodEnabled && settings.aodAutoEnabled && settings.aodTimeoutMin > 0 && !aodActive) {
        if (idleMs >= settings.aodTimeoutMin * 60000) {
          setAodActive(true);
        }
      }
    }, 2000);
    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
      clearInterval(interval);
    };
  }, [
    settings.autoDimEnabled,
    settings.autoDimTimeoutSec,
    settings.wakeOnTouchRestore,
    settings.aodEnabled,
    settings.aodAutoEnabled,
    settings.aodTimeoutMin,
    aodActive
  ]);

  // ---- Energie: echte Zähler alle 3 s lesen -------------------------------------------------
  const metersRef = useRef(meters);
  metersRef.current = meters;
  const devicesRef = useRef(devices);
  devicesRef.current = devices;
  const lastIntegrateRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!hydrated) return;
    let stopped = false;
    const tick = async () => {
      const list = metersRef.current;
      const results = await Promise.all(list.map(async (m) => [m.id, await readMeter(m)] as const));
      if (stopped) return;
      const map: Record<string, MeterReading> = {};
      for (const [id, r] of results) map[id] = r;
      setMeterReadings(map);

      const grid = list.find((m) => m.role === 'grid' && map[m.id]?.ok);
      const solar = list.find((m) => m.role === 'solar' && map[m.id]?.ok);
      const water = list.find((m) => m.role === 'water' && map[m.id]?.ok);
      const snap: EnergySnapshot = {
        importKwh: grid ? map[grid.id].total : undefined,
        exportKwh: grid ? map[grid.id].exportTotal : undefined,
        solarKwh: solar ? map[solar.id].total : undefined,
        waterM3: water ? map[water.id].total : undefined
      };

      // Hausverbrauch: Netz + Solar (wenn Netz gemessen wird), sonst Summe der Geräte-Messungen
      const deviceWatts = devicesRef.current.reduce((acc, d) => acc + (d.isOn ? d.powerWatts || 0 : 0), 0);
      const houseW = grid ? map[grid.id].value + (solar ? map[solar.id].value : 0) : deviceWatts;
      setPowerHistory((prev) => [...prev.slice(-59), Math.max(0, Math.round(houseW))]);

      const now = Date.now();
      const dtH = Math.min(60, (now - lastIntegrateRef.current) / 1000) / 3600;
      lastIntegrateRef.current = now;

      setEnergyLedger((prev) => {
        const dk = dayKey();
        const mk = monthKey();
        let next = prev;
        if (prev.dayKey !== dk) next = { ...next, dayKey: dk, dayStart: {}, integratedWhDay: 0 };
        if (prev.monthKey !== mk) next = { ...next, monthKey: mk, monthStart: {}, integratedWhMonth: 0 };
        // Zählerstand beim ersten Lesen des Tages/Monats als Startwert merken
        const fill = (start: EnergySnapshot): EnergySnapshot => {
          const out = { ...start };
          (Object.keys(snap) as Array<keyof EnergySnapshot>).forEach((k) => {
            if (out[k] === undefined && snap[k] !== undefined) out[k] = snap[k];
          });
          return out;
        };
        const dayStart = fill(next.dayStart);
        const monthStart = fill(next.monthStart);
        const changedStarts = JSON.stringify(dayStart) !== JSON.stringify(next.dayStart) || JSON.stringify(monthStart) !== JSON.stringify(next.monthStart);
        // Ohne Netz-Zähler: Geräte-Leistung aufaddieren
        const addWh = !grid && deviceWatts > 0 ? deviceWatts * dtH : 0;
        if (!changedStarts && addWh === 0 && next === prev) return prev;
        return {
          ...next,
          dayStart,
          monthStart,
          integratedWhDay: next.integratedWhDay + addWh,
          integratedWhMonth: next.integratedWhMonth + addWh
        };
      });
      setEnergyNow((prev) => (JSON.stringify(prev) === JSON.stringify(snap) ? prev : snap));
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [hydrated, meters]);

  // ---- Internet live: Bytes der Netzwerkkarte (Desktop) bzw. Schätzung des Browsers -----------
  useEffect(() => {
    let stopped = false;
    let last: { rx: number; tx: number; at: number } | null = null;
    let tickCount = 0;
    let latency: number | null = null;
    const tick = async () => {
      tickCount += 1;
      if (tickCount % 5 === 1) {
        bridge.measureLatency().then((ms) => {
          latency = ms;
        });
      }
      const counters = await bridge.readNetCounters();
      if (stopped) return;
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (counters?.ok) {
        if (last && counters.at > last.at) {
          const dt = (counters.at - last.at) / 1000;
          // Windows zählt mit 32 Bit und springt nach 4 GB auf 0 zurück
          const wrap = (d: number) => (d < 0 ? d + 4294967296 : d);
          const down = Math.max(0, (wrap(counters.rx - last.rx) * 8) / dt / 1e6);
          const up = Math.max(0, (wrap(counters.tx - last.tx) * 8) / dt / 1e6);
          setNetStats((prev) => ({
            source: 'system',
            downMbps: down,
            upMbps: up,
            latencyMs: latency,
            online,
            history: [...prev.history.slice(-59), down]
          }));
        }
        last = counters;
        return;
      }
      const conn = (navigator as Navigator & { connection?: { downlink?: number } }).connection;
      setNetStats((prev) => ({
        source: conn?.downlink ? 'estimate' : 'none',
        downMbps: conn?.downlink ?? 0,
        upMbps: 0,
        latencyMs: latency,
        online,
        history: [...prev.history.slice(-59), conn?.downlink ?? 0]
      }));
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(async () => {
      const energyIps = devices.filter((d) => d.category === 'energy' && d.protocol === 'homewizard' && d.ip);
      for (const dev of energyIps) {
        const res = await bridge.httpRequest({ url: `http://${dev.ip}/api/v1/data`, method: 'GET', timeoutMs: 2500 });
        if (res.ok && res.data && typeof res.data === 'object') {
          const payload = res.data as { active_power_w?: number; total_power_import_kwh?: number };
          if (typeof payload.active_power_w === 'number') {
            const w = Math.round(payload.active_power_w);
            setDevices((prev) =>
              prev.map((item) => {
                if (item.id !== dev.id) return item;
                const hist = [...(item.powerHistory || []).slice(-15), w];
                return {
                  ...item,
                  powerWatts: w,
                  gridWatts: w,
                  energyKwh: payload.total_power_import_kwh ?? item.energyKwh,
                  powerHistory: hist
                };
              })
            );
          }
        }
      }
    }, 5000);
    return () => clearInterval(id);
  }, [devices]);

  const refreshWeather = useCallback(
    async (overrideLat?: number, overrideLon?: number, overrideCity?: string) => {
      const lat = overrideLat ?? settings.weatherLat;
      const lon = overrideLon ?? settings.weatherLon;
      const city = overrideCity ?? settings.weatherCity;
      const data = await weatherService.fetchWeather(lat, lon, city);
      if (data) setWeather(data);
    },
    [settings.weatherLat, settings.weatherLon, settings.weatherCity]
  );

  useEffect(() => {
    if (!hydrated) return;
    refreshWeather();
    const id = setInterval(() => {
      refreshWeather();
    }, 900000);
    return () => clearInterval(id);
  }, [hydrated, refreshWeather]);

  const refreshWifi = useCallback(async () => {
    const [status, nets] = await Promise.all([bridge.getWifiStatus(), bridge.scanWifi()]);
    setWifiStatus(status);
    setWifiNetworks(nets);
  }, []);

  const refreshBluetooth = useCallback(async () => {
    const list = await bridge.scanBluetooth();
    setBluetoothDevices((prev) => {
      const bleOnly = prev.filter((item) => item.source === 'ble');
      const map = new Map<string, BluetoothDeviceInfo>();
      for (const item of [...bleOnly, ...list]) {
        map.set(item.id, item);
      }
      return Array.from(map.values());
    });
  }, []);

  const runLiveDiscovery = useCallback(async () => {
    setScanningHardware(true);
    const [lanList, btList] = await Promise.all([bridge.discoverLanDevices(), bridge.scanBluetooth()]);
    const btConverted: DiscoveredHardwareDevice[] = btList.slice(0, 8).map((b) => ({
      id: `bt-${b.id}`,
      name: b.name,
      ip: b.id,
      brand: b.name.split(' ')[0] || t('Bluetooth'),
      category: 'switch',
      protocol: 'bluetooth',
      model: 'Bluetooth / BLE Gerät',
      source: 'ble'
    }));
    const merged = [...lanList, ...btConverted];
    setDiscoveredHardware(merged);
    setScanningHardware(false);
    return merged;
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    bridge.getWifiStatus().then(setWifiStatus);
    // Mit Nido Server sucht der Server nach Geräten, nicht jedes Tablet für sich
    if (!server) runLiveDiscovery();
  }, [hydrated, runLiveDiscovery, server]);

  // Wetter und Himmel richten sich nach dem Ort, der am Server eingestellt ist
  const homeCity = remote?.settings?.city || '';
  const homeLat = remote?.settings?.lat;
  const homeLon = remote?.settings?.lon;
  useEffect(() => {
    if (!hydrated || !homeCity || homeLat === undefined || homeLon === undefined) return;
    setSettings((prev) => ({ ...prev, weatherCity: homeCity, weatherLat: homeLat, weatherLon: homeLon }));
  }, [hydrated, homeCity, homeLat, homeLon]);

  // Frisch gekoppeltes Wand-Tablet: Ruhebildschirm geht von allein an
  const isWall = remote?.me?.role === 'wall';
  useEffect(() => {
    if (!hydrated || !isWall || localStorage.getItem('nido.wallReady')) return;
    localStorage.setItem('nido.wallReady', '1');
    setSettings((prev) => ({ ...prev, aodEnabled: true, aodAutoEnabled: true }));
  }, [hydrated, isWall]);

  const addDiscoveredBleDevice = useCallback((bt: BluetoothDeviceInfo) => {
    setBluetoothDevices((prev) => {
      const filtered = prev.filter((item) => item.id !== bt.id);
      return [bt, ...filtered];
    });
  }, []);

  const navigate = useCallback(
    (page: PageId, roomId?: string) => {
      const prevIdx = PAGE_ORDER.indexOf(activePage);
      const nextIdx = PAGE_ORDER.indexOf(page);
      setNavDirection(nextIdx >= prevIdx ? 1 : -1);
      if (roomId) setSelectedRoomId(roomId);
      setActivePage(page);
    },
    [activePage]
  );

  const addRoom = useCallback((name: string, icon = 'sofa', accent?: string) => {
    const room: Room = { id: `room-${Date.now()}`, name: name.trim(), icon, accent };
    if (api) api.addRoom(room);
    else setRooms((prev) => [...prev, room]);
    return room;
  }, [api]);

  const updateRoom = useCallback((id: string, patch: Partial<Room>) => {
    if (api) return api.updateRoom(id, patch);
    setRooms((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, [api]);

  // Geräte im gelöschten Raum bleiben erhalten und landen unter „Ohne Raum“
  const deleteRoom = useCallback((id: string) => {
    if (api) return api.deleteRoom(id);
    setRooms((prev) => prev.filter((r) => r.id !== id));
    setDevices((prev) => prev.map((d) => (d.roomId === id ? { ...d, roomId: '' } : d)));
    setSelectedRoomId((prev) => (prev === id ? 'all' : prev));
  }, [api]);

  const addMeter = useCallback((meter: Omit<MeterConfig, 'id'>) => {
    setMeters((prev) => [...prev.filter((m) => m.role !== meter.role), { ...meter, id: `meter-${Date.now()}` }]);
  }, []);
  const updateMeter = useCallback((id: string, patch: Partial<MeterConfig>) => {
    setMeters((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);
  const deleteMeter = useCallback((id: string) => {
    setMeters((prev) => prev.filter((m) => m.id !== id));
  }, []);
  const testMeter = useCallback((meter: MeterConfig) => readMeter(meter), []);

  // ---- Alexa-Brücke (Desktop): dauerhaft an, sobald eingeschaltet --------------------------
  const setAlexaEnabled = useCallback(async (on: boolean) => {
    setSettings((prev) => ({ ...prev, alexaBridgeEnabled: on }));
    setAlexa(on ? await bridge.alexaStart() : await bridge.alexaStop());
  }, []);

  useEffect(() => {
    if (!hydrated || !bridge.alexaAvailable()) return;
    if (settings.alexaBridgeEnabled) bridge.alexaStart().then(setAlexa);
    else bridge.alexaStatus().then(setAlexa);
    const id = setInterval(() => bridge.alexaStatus().then(setAlexa), 15000);
    return () => clearInterval(id);
    // Nur beim Start bzw. beim Umschalten
  }, [hydrated, settings.alexaBridgeEnabled]);

  // ---- Ring (Desktop) ----------------------------------------------------------------------
  const refreshRing = useCallback(async () => {
    setRing(await bridge.ringStatus());
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    refreshRing();
    const off = bridge.onRingEvent((ev) => {
      setRingEvent(ev);
      // Klingel weckt das Tablet auf
      lastInteractionRef.current = Date.now();
      setPowerSaveDimmed(false);
    });
    return off;
  }, [hydrated, refreshRing]);

  const dismissRingEvent = useCallback(() => setRingEvent(null), []);

  const addDevice = useCallback((device: Omit<SmartDevice, 'id'>) => {
    const created: SmartDevice = { ...device, id: `dev-${Date.now()}` };
    setDevices((prev) => [...prev, created]);
  }, []);

  const updateDevice = useCallback((id: string, patch: Partial<SmartDevice>) => {
    if (api) return api.updateDevice(id, patch);
    setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }, [api]);

  const deleteDevice = useCallback((id: string) => {
    setDevices((prev) => prev.filter((d) => d.id !== id));
  }, []);

  /**
   * Schickt einen Befehl an ein echtes Gerät und trägt das Ergebnis ehrlich ein.
   * Im Demo-Modus wird nichts gesendet, die Oberfläche ändert sich nur lokal.
   * `revert` wird bei einem Fehler angewendet (z. B. Schalter zurückstellen).
   */
  const sendDeviceCommand = useCallback(
    async (
      target: SmartDevice,
      nextState: Parameters<typeof deviceController.dispatchDeviceCommand>[1],
      revert?: (current: SmartDevice) => Partial<SmartDevice>
    ) => {
      if (settings.demoMode) return;
      const res = await deviceController.dispatchDeviceCommand(target, nextState, hue, settings.matterControllerUrl);
      setDevices((prev) =>
        prev.map((d) => {
          if (d.id !== target.id) return d;
          if (res.ok) return d.lastError ? { ...d, lastError: undefined } : d;
          return { ...d, ...(revert ? revert(d) : {}), lastError: res.error || t('Gerät antwortet nicht') };
        })
      );
    },
    [hue, settings.matterControllerUrl, settings.demoMode]
  );

  const toggleDevice = useCallback(
    (id: string) => {
    if (api) return api.toggle(id);
      const target = devices.find((d) => d.id === id);
      if (!target) return;
      const nextOn = !target.isOn;
      setDevices((prev) =>
        prev.map((d) => {
          if (d.id !== id) return d;
          const nextWatts =
            d.category === 'light'
              ? nextOn
                ? Math.max(4, Math.round(d.brightness * 0.22))
                : 0
              : d.category === 'tv'
                ? nextOn
                  ? 92
                  : 0
                : d.category === 'plug'
                  ? nextOn
                    ? 48
                    : 0
                  : d.powerWatts;
          return { ...d, isOn: nextOn, powerWatts: nextWatts, lastError: undefined };
        })
      );
      // Schlägt der Befehl fehl, springt der Schalter zurück (sofern inzwischen nicht erneut geschaltet wurde)
      sendDeviceCommand(target, { isOn: nextOn }, (current) =>
        current.isOn === nextOn ? { isOn: target.isOn, powerWatts: target.powerWatts } : {}
      );
    },
    [devices, sendDeviceCommand, api]
  );

  const setDeviceBrightness = useCallback(
    (id: string, brightness: number) => {
    if (api) return api.control(id, { brightness: Math.max(1, Math.min(100, Math.round(brightness))) });
      const target = devices.find((d) => d.id === id);
      if (!target) return;
      const clamped = Math.max(1, Math.min(100, Math.round(brightness)));
      setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, brightness: clamped, isOn: true } : d)));
      sendDeviceCommand(target, { isOn: true, brightness: clamped });
    },
    [devices, sendDeviceCommand, api]
  );

  const setDeviceColor = useCallback(
    (id: string, color: string) => {
    if (api) return api.control(id, { color });
      const target = devices.find((d) => d.id === id);
      if (!target) return;
      setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, color, colorMode: 'color', isOn: true } : d)));
      sendDeviceCommand(target, { isOn: true, color });
    },
    [devices, sendDeviceCommand, api]
  );

  // Weißton: Gerät bekommt nur die Farbtemperatur. `color` dient nur der Anzeige (Kartenschimmer, Regler).
  const setDeviceColorTemp = useCallback(
    (id: string, kelvin: number) => {
    if (api) return api.control(id, { kelvin: Math.max(2000, Math.min(6500, Math.round(kelvin))) });
      const target = devices.find((d) => d.id === id);
      if (!target) return;
      const k = Math.max(2000, Math.min(6500, Math.round(kelvin)));
      setDevices((prev) =>
        prev.map((d) => (d.id === id ? { ...d, colorTemp: k, color: kelvinToHex(k), colorMode: 'temp', isOn: true } : d))
      );
      sendDeviceCommand(target, { isOn: true, colorTemp: k });
    },
    [devices, sendDeviceCommand, api]
  );

  const setDeviceTemp = useCallback(
    (id: string, temp: number) => {
    if (api) return api.control(id, { targetTemp: Math.max(14, Math.min(30, Number(temp.toFixed(1)))) });
      const target = devices.find((d) => d.id === id);
      if (!target) return;
      const next = Math.max(14, Math.min(30, Number(temp.toFixed(1))));
      setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, targetTemp: next, isOn: true } : d)));
      sendDeviceCommand(target, { isOn: true, targetTemp: next });
    },
    [devices, sendDeviceCommand, api]
  );

  const setDevicePosition = useCallback(
    (id: string, positionPct: number) => {
    if (api) return api.control(id, { position: Math.max(0, Math.min(100, Math.round(positionPct))) });
      const target = devices.find((d) => d.id === id);
      if (!target) return;
      const clamped = Math.max(0, Math.min(100, Math.round(positionPct)));
      setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, positionPct: clamped, isOn: clamped > 0 } : d)));
      sendDeviceCommand(target, { isOn: clamped > 0, positionPct: clamped });
    },
    [devices, sendDeviceCommand, api]
  );

  const addDoor = useCallback((door: Omit<SmartDoor, 'id' | 'lastChanged' | 'latchOpen'>) => {
    const created: SmartDoor = {
      ...door,
      id: `door-${Date.now()}`,
      lastChanged: Date.now(),
      latchOpen: false
    };
    setDoors((prev) => [...prev, created]);
  }, []);

  const updateDoor = useCallback((id: string, patch: Partial<SmartDoor>) => {
    setDoors((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }, []);

  const deleteDoor = useCallback((id: string) => {
    setDoors((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const triggerDoorAction = useCallback(
    async (doorId: string, action: 'unlock' | 'lock' | 'latch') => {
    if (api) return api.door(doorId, action);
      const door = doors.find((d) => d.id === doorId);
      if (!door) return { ok: false, error: t('Tür nicht gefunden') };
      if (!settings.demoMode) {
        const res = await deviceController.dispatchDoorCommand(door, action, settings.matterControllerUrl);
        if (!res.ok) {
          // Zustand bleibt wie er ist, die Karte zeigt stattdessen den Fehler
          const error = res.error || t('Schloss antwortet nicht');
          setDoors((prev) => prev.map((d) => (d.id === doorId ? { ...d, lastError: error } : d)));
          return { ok: false, error };
        }
      }
      const now = Date.now();
      setDoors((prev) =>
        prev.map((d) => {
          if (d.id !== doorId) return d;
          if (action === 'lock') return { ...d, locked: true, latchOpen: false, lastChanged: now, lastError: undefined };
          if (action === 'unlock') return { ...d, locked: false, lastChanged: now, lastError: undefined };
          return { ...d, locked: false, latchOpen: true, lastChanged: now, lastError: undefined };
        })
      );
      setDoorLogs((prev) => [
        { id: `log-${now}`, doorId: door.id, doorName: door.name, action, timestamp: now },
        ...prev.slice(0, 39)
      ]);
      if (action === 'latch') {
        setTimeout(() => {
          setDoors((prev) => prev.map((d) => (d.id === doorId ? { ...d, latchOpen: false } : d)));
        }, (door.latchDurationSec || 4) * 1000);
      }
      return { ok: true };
    },
    [doors, settings.matterControllerUrl, settings.demoMode, api]
  );

  const activateMood = useCallback(
    (moodId: string) => {
      const mood = moods.find((m) => m.id === moodId);
      if (!mood) return;
      setActiveMoodId(moodId);
      setPowerSaveDimmed(false);
      lastInteractionRef.current = Date.now();

      setSettings((prev) => ({
        ...prev,
        skyMode: mood.skyOverride ?? prev.skyMode,
        seasonMode: mood.seasonOverride ?? prev.seasonMode,
        weatherEffectMode: mood.weatherOverride ?? prev.weatherEffectMode,
        brightness: mood.brightness ?? prev.brightness
      }));
      if (api) return api.runScene(moodId);

      setDevices((prev) =>
        prev.map((dev) => {
          const action = mood.actions.find((a) => a.deviceId === dev.id);
          if (!action) return dev;
          return {
            ...dev,
            isOn: action.isOn,
            brightness: action.brightness ?? dev.brightness,
            color: action.color ?? dev.color,
            positionPct: action.positionPct ?? dev.positionPct,
            targetTemp: action.targetTemp ?? dev.targetTemp
          };
        })
      );
      // Befehle außerhalb des State-Updates senden (vorher passierte das als Nebeneffekt in setDevices)
      for (const action of mood.actions) {
        const dev = devices.find((d) => d.id === action.deviceId);
        if (!dev) continue;
        sendDeviceCommand(dev, {
          isOn: action.isOn,
          brightness: action.brightness,
          color: action.color,
          positionPct: action.positionPct,
          targetTemp: action.targetTemp
        });
      }
    },
    [moods, devices, sendDeviceCommand, api]
  );

  const addMood = useCallback((mood: Omit<Mood, 'id'>) => {
    if (api) return api.addScene(mood);
    const created: Mood = { ...mood, id: `mood-${Date.now()}` };
    setMoods((prev) => [...prev, created]);
  }, [api]);

  const updateMood = useCallback((id: string, patch: Partial<Mood>) => {
    if (api) return api.updateScene(id, patch);
    setMoods((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, [api]);

  const deleteMood = useCallback((id: string) => {
    if (api) return api.deleteScene(id);
    setMoods((prev) => prev.filter((m) => m.id !== id));
    setActiveMoodId((prev) => (prev === id ? null : prev));
  }, [api]);

  const commissionMatter = useCallback(
    async (opts: {
      name: string;
      category: DeviceCategory;
      roomId: string;
      code: string;
      ip?: string;
      brand?: string;
    }) => {
      const res = await matterService.commissionMatterDevice({
        code: opts.code,
        controllerUrl: settings.matterControllerUrl,
        ip: opts.ip,
        demoMode: settings.demoMode
      });
      if (!res.ok) return { ok: false, message: res.message };

      if (opts.category === 'door') {
        addDoor({
          name: opts.name.trim() || res.productName || t('Matter Türschloss'),
          location: rooms.find((r) => r.id === opts.roomId)?.name || t('Eingang'),
          brand: 'Matter',
          locked: true,
          doorSensor: 'closed',
          batteryPct: 100,
          autoLock: true,
          online: true,
          protocol: 'matter',
          requirePin: false,
          ip: opts.ip?.trim() || undefined,
          matterSupported: true,
          matterNodeId: res.nodeId,
          matterPairingCode: opts.code.trim(),
          threadEnabled: true,
          latchDurationSec: 4
        });
      } else {
        addDevice({
          name: opts.name.trim() || res.productName || t('Matter Gerät'),
          roomId: opts.roomId,
          category: opts.category,
          // Vom Gerät gemeldeter Hersteller, falls im Dialog nichts Eigenes eingetragen wurde
          brand: opts.brand && opts.brand !== 'Universal Matter' ? opts.brand : res.vendorName || opts.brand || t('Matter'),
          protocol: 'matter',
          isOn: res.isOn ?? true,
          online: true,
          brightness: res.brightness ?? 80,
          color: '#38bdf8',
          colorTemp: 3400,
          targetTemp: 21,
          positionPct: 75,
          favorite: true,
          ip: opts.ip?.trim() || undefined,
          matterSupported: true,
          matterNodeId: res.nodeId,
          matterPairingCode: opts.code.trim(),
          threadEnabled: true
        });
      }
      return { ok: true, message: res.message };
    },
    [settings.matterControllerUrl, settings.demoMode, addDoor, addDevice, rooms]
  );

  const syncHueLights = useCallback(async () => {
    if (!hue.connected || !hue.bridgeIp || !hue.username) return 0;
    const fetched = await hueService.fetchHueLights(hue.bridgeIp, hue.username, rooms[0]?.id || '');
    if (fetched.length === 0) return 0;
    setDevices((prev) => {
      const nonHue = prev.filter((d) => d.protocol !== 'hue');
      const existingHueMap = new Map(prev.filter((d) => d.protocol === 'hue').map((d) => [d.hueLightId, d]));
      const merged = fetched.map((f) => {
        const old = f.hueLightId ? existingHueMap.get(f.hueLightId) : undefined;
        return old ? { ...f, roomId: old.roomId, favorite: old.favorite } : f;
      });
      return [...merged, ...nonHue];
    });
    setHue((prev) => ({ ...prev, lastSync: Date.now() }));
    return fetched.length;
  }, [hue.connected, hue.bridgeIp, hue.username, rooms]);

  const addBookmark = useCallback((title: string, url: string) => {
    setBookmarks((prev) => {
      if (prev.some((b) => b.url === url)) return prev;
      return [...prev, { id: `bm-${Date.now()}`, title: title || url, url }];
    });
  }, []);

  const removeBookmark = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const updateSettings = useCallback((patch: Partial<OSSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const setBrightness = useCallback((val: number) => {
    const clamped = Math.max(8, Math.min(100, Math.round(val)));
    lastInteractionRef.current = Date.now();
    setPowerSaveDimmed(false);
    setSettings((prev) => ({ ...prev, brightness: clamped }));
    bridge.setBrightness(clamped);
  }, []);

  const resetAllData = useCallback(() => {
    setRooms(DEFAULT_ROOMS);
    setDevices(DEFAULT_DEVICES);
    setDoors(DEFAULT_DOORS);
    setDoorLogs([]);
    setMoods(DEFAULT_MOODS);
    setActiveMoodId(null);
    setHue({ bridgeIp: '', username: '', connected: false, lastSync: null });
    setBookmarks(DEFAULT_BOOKMARKS);
    setSettings(DEFAULT_SETTINGS);
    setMeters([]);
    setEnergyLedger(freshLedger());
  }, []);

  // ---- Live-Status vom python-matter-server -----------------------------------
  // Nur aktiv, wenn ein ws://-Controller eingestellt ist, der Demo-Modus aus ist und es gekoppelte Matter-Geräte gibt.
  const [matterLiveStatus, setMatterLiveStatus] = useState<MatterLiveStatus | null>(null);
  const hasMatterNodes = useMemo(
    () =>
      devices.some((d) => /^\d+$/.test(d.matterNodeId || '')) || doors.some((d) => /^\d+$/.test(d.matterNodeId || '')),
    [devices, doors]
  );
  const matterLiveUrl =
    !settings.demoMode && hasMatterNodes && isWebSocketUrl(settings.matterControllerUrl) ? settings.matterControllerUrl.trim() : '';

  useEffect(() => {
    if (!matterLiveUrl) {
      setMatterLiveStatus(null);
      return;
    }
    const unsubscribe = matterLive.subscribeMatterLive(matterLiveUrl, {
      onStatus: (connected, message) => setMatterLiveStatus({ connected, message }),
      onNode: (node, initial) => {
        const nodeId = String(node.node_id);
        // Beim (Wieder-)Verbinden alte Fehler wie „Server nicht erreichbar“ verwerfen, der Zustand ist jetzt frisch
        const reset = initial ? { lastError: undefined } : {};
        setDevices((prev) =>
          prev.map((d) =>
            d.matterNodeId === nodeId ? mergeIfChanged(d, { ...matterLive.deviceStateFromNode(node, d), ...reset }) : d
          )
        );
        setDoors((prev) =>
          prev.map((d) => (d.matterNodeId === nodeId ? mergeIfChanged(d, { ...matterLive.doorStateFromNode(node), ...reset }) : d))
        );
      }
    });
    return unsubscribe;
  }, [matterLiveUrl]);

  // Alexa: Geräteliste an die Brücke geben und Sprachbefehle ausführen
  const alexaSignature = useMemo(
    () =>
      JSON.stringify(
        devices
          .filter((d) => ['light', 'plug', 'switch', 'tv', 'appliance', 'garden'].includes(d.category))
          .map((d) => ({ id: d.id, name: d.name, on: d.isOn, bri: d.brightness }))
      ),
    [devices]
  );
  useEffect(() => {
    if (!alexa.running) return;
    bridge.alexaSync(JSON.parse(alexaSignature));
  }, [alexa.running, alexaSignature]);

  const alexaHandlerRef = useRef<(cmd: { id: string; on?: boolean; bri?: number }) => void>(() => {});
  alexaHandlerRef.current = (cmd) => {
    const dev = devices.find((d) => d.id === cmd.id);
    if (!dev) return;
    if (typeof cmd.bri === 'number' && dev.category === 'light') setDeviceBrightness(dev.id, cmd.bri);
    else if (typeof cmd.on === 'boolean' && cmd.on !== dev.isOn) toggleDevice(dev.id);
  };
  useEffect(() => bridge.onAlexaCommand((cmd) => alexaHandlerRef.current(cmd)), []);

  const value: OSContextValue = {
    activePage,
    navDirection,
    selectedRoomId,
    selectedCategory,
    setSelectedRoomId,
    setSelectedCategory,
    navigate,
    rooms,
    addRoom,
    updateRoom,
    deleteRoom,
    meters,
    meterReadings,
    addMeter,
    updateMeter,
    deleteMeter,
    testMeter,
    energyLedger,
    energyNow,
    powerHistory,
    netStats,
    alexa,
    setAlexaEnabled,
    ring,
    refreshRing,
    speedTest,
    runSpeedTest,
    setRing,
    ringEvent,
    dismissRingEvent,
    controlCenterOpen,
    setControlCenterOpen,
    scannerOpen,
    setScannerOpen,
    devices,
    addDevice,
    updateDevice,
    deleteDevice,
    toggleDevice,
    setDeviceBrightness,
    setDeviceColor,
    setDeviceColorTemp,
    setDeviceTemp,
    setDevicePosition,
    doors,
    doorLogs,
    addDoor,
    updateDoor,
    deleteDoor,
    triggerDoorAction,
    moods,
    activeMoodId,
    activateMood,
    addMood,
    updateMood,
    deleteMood,
    hue,
    setHue,
    syncHueLights,
    weather,
    refreshWeather,
    wifiStatus,
    wifiNetworks,
    refreshWifi,
    bluetoothDevices,
    refreshBluetooth,
    addDiscoveredBleDevice,
    discoveredHardware,
    scanningHardware,
    runLiveDiscovery,
    commissionMatter,
    tabs,
    activeTabId,
    setActiveTabId,
    setTabs,
    bookmarks,
    addBookmark,
    removeBookmark,
    server: remote,
    canManage: !remote || remote.me?.role === 'admin',
    // PIN und Demo regelt mit Nido Server der Server selbst
    settings: remote ? { ...settings, doorPinEnabled: false, demoMode: false } : settings,
    updateSettings,
    setBrightness,
    isNightActive,
    powerSaveDimmed,
    effectiveBrightness,
    aodActive,
    setAodActive,
    resetAllData,
    matterLiveStatus
  };

  return <OSContext.Provider value={value}>{children}</OSContext.Provider>;
};

export function useOSStore(): OSContextValue {
  const ctx = useContext(OSContext);
  if (!ctx) throw new Error('useOSStore must be used inside OSProvider');
  return ctx;
}
