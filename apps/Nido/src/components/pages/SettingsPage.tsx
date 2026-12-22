import { t } from '@nido/ui/lang';
import React, { useEffect, useState } from 'react';
import {
  CloudSun,
  Cpu,
  Download,
  Home,
  Link2,
  Monitor,
  Moon,
  PowerOff,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Sun,
  Tablet,
  Trash2
} from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import * as bridge from '../../services/nativeBridge';
import * as hueService from '../../services/hueService';
import * as weatherService from '../../services/weatherService';
import { LiquidSegmented, LiquidSelect, LiquidSlider, LiquidToggle } from '../ui/LiquidControls';
import { testMatterController } from '../../services/matterService';
import { ServerPanel } from '../../server/ServerPanel';
import { PushPanel } from '../../server/PushPanel';
import { LanguagePanel } from '../../server/LanguagePanel';
import { FormatPanel } from '../../server/FormatPanel';
import { StartupPanel } from '../shell/Startup';
import type { MatterServerInfo } from '../../services/matterServerClient';
import type { AODClockStyle, HorizonStyle, SeasonMode, SkyMode, WeatherEffectMode } from '../../types/os';

type SettingsTab = 'home' | 'atmosphere' | 'display' | 'aod' | 'smarthome' | 'server' | 'system';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    setBrightness,
    isNightActive,
    setAodActive,
    hue,
    setHue,
    syncHueLights,
    refreshWeather,
    resetAllData,
    matterLiveStatus,
    alexa,
    setAlexaEnabled,
    navigate,
    server
  } = useOSStore();

  const [tab, setTab] = useState<SettingsTab>('home');
  const [hueIp, setHueIp] = useState(hue.bridgeIp);
  const [hueMsg, setHueMsg] = useState('');
  const [matterTest, setMatterTest] = useState<{ ok: boolean; message: string; info?: MatterServerInfo } | null>(null);
  const [matterTesting, setMatterTesting] = useState(false);

  const handleTestMatter = async () => {
    setMatterTesting(true);
    setMatterTest(await testMatterController(settings.matterControllerUrl));
    setMatterTesting(false);
  };
  const [cityQuery, setCityQuery] = useState(settings.weatherCity);
  const [cityResults, setCityResults] = useState<weatherService.GeocodingCity[]>([]);
  const [osStatus, setOsStatus] = useState<{
    osEnabled: boolean;
    isDefaultHome: boolean;
    manufacturer: string;
    model: string;
  } | null>(null);
  const [systemMessage, setSystemMessage] = useState('');

  const platform = bridge.getPlatform();
  const desktop = bridge.isDesktopApp();

  useEffect(() => {
    bridge.getAndroidOsStatus().then(setOsStatus);
  }, []);

  const handleDiscoverHue = async () => {
    setHueMsg(t('Suche Philips Hue Bridge...'));
    const found = await hueService.discoverBridges();
    if (found.length > 0) {
      setHueIp(found[0].internalipaddress);
      setHueMsg(t('Bridge gefunden: {0}', found[0].internalipaddress));
    } else {
      setHueMsg(t('Keine Bridge per Cloud gefunden, IP manuell eingeben.'));
    }
  };

  const handlePairHue = async () => {
    setHueMsg(t('Kopple Bridge...'));
    const res = await hueService.pairBridge(hueIp);
    if (res.ok && res.username) {
      setHue({ bridgeIp: hueIp, username: res.username, connected: true, lastSync: Date.now() });
      setHueMsg(t('Hue Bridge verbunden! Synchronisiere Lampen...'));
    } else {
      setHueMsg(res.message);
    }
  };

  const handleSyncHue = async () => {
    const count = await syncHueLights();
    setHueMsg(count > 0 ? t('{0} Hue Lampen synchronisiert.', count) : t('Keine Lampen abgerufen.'));
  };

  const handleSearchCity = async () => {
    const list = await weatherService.searchCities(cityQuery);
    setCityResults(list);
  };

  const handleDisableAndroidOs = async () => {
    const res = await bridge.setAndroidOsEnabled(false);
    setOsStatus((prev) => (prev ? { ...prev, osEnabled: res.enabled } : prev));
    updateSettings({ kioskPriorityEnabled: false });
    setSystemMessage(t('Nido wurde deaktiviert. Der Nido Installer bleibt auf dem Tablet erhalten.'));
  };

  const handleEnableAndroidOs = async () => {
    const res = await bridge.setAndroidOsEnabled(true);
    setOsStatus((prev) => (prev ? { ...prev, osEnabled: res.enabled } : prev));
    updateSettings({ kioskPriorityEnabled: true });
    await bridge.openAndroidHomeSettings();
    setSystemMessage(t('Nido ist wieder aktiv und als Standard-OS auswählbar.'));
  };

  const handleExportBackup = () => {
    const data = localStorage.getItem('nido_state_v1') || '{}';
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nido-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="nido-settings-page space-y-4 pb-6">
      <div>
        <h1 className="font-display text-[48px] leading-none">{t('Einstellungen')}</h1>
        <p className="text-[13px] text-white/55 mt-1.5">{t('Ansicht, Himmel, Ruhebildschirm, Alexa, Matter und Tablet-Betrieb.')}</p>
      </div>

      <LiquidSegmented
        value={tab}
        onChange={setTab}
        layoutId="settings-tabs"
        options={[
          { value: 'home', label: t('Zuhause & Ansicht') },
          { value: 'atmosphere', label: t('Himmel & Wetter') },
          { value: 'display', label: t('Helligkeit & Nacht') },
          { value: 'aod', label: t('Always-On Display') },
          { value: 'server', label: t('Nido Server') },
          ...(server ? [] : [{ value: 'smarthome' as const, label: t('Matter, Hue & PIN') }]),
          { value: 'system', label: 'Tablet-OS' }
        ]}
      />

      {tab === 'home' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <LanguagePanel />
          <FormatPanel />
          <StartupPanel />
          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Home className="w-4 h-4 text-amber-300" />{' '}{t('Ansicht')}</div>
            <div>
              <div className="text-white/65 mb-1.5">{t('Dein Name (für die Begrüßung)')}</div>
              <input
                value={settings.userName}
                onChange={(e) => updateSettings({ userName: e.target.value.slice(0, 24) })}
                placeholder={t('z. B. Sandro')}
                className="w-full h-10 rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 text-[13px] outline-none"
              />
            </div>
            <div>
              <div className="text-white/65 mb-1.5">{t('Startseite')}</div>
              <LiquidSegmented
                value={settings.viewMode}
                onChange={(v) => updateSettings({ viewMode: v })}
                layoutId="view-mode"
                options={[
                  { value: 'simple', label: t('Einfach') },
                  { value: 'advanced', label: t('Erweitert') }
                ]}
              />
              <p className="text-white/45 mt-1.5">{t('Einfach: großes Haus mit Licht- und Heizungsregler, nur das Wichtigste. Erweitert: alle Karten, Energie live, Kosten, Ring.')}</p>
            </div>
            <div>
              <div className="text-white/65 mb-1.5">{t('Glas-Qualität')}</div>
              <LiquidSegmented
                value={settings.glassQuality}
                onChange={(v) => updateSettings({ glassQuality: v })}
                layoutId="glass-quality"
                options={[
                  { value: 'ultra', label: t('Ultra (Lichtbrechung)') },
                  { value: 'high', label: t('Hoch') },
                  { value: 'lite', label: t('Sparsam') }
                ]}
              />
              <p className="text-white/45 mt-1.5">{t('Ultra bricht den Hintergrund wie echtes Glas. Auf schwachen Tablets „Sparsam" wählen.')}</p>
            </div>
            <LiquidToggle
              label={t('Realistischer Himmel')}
              subtitle={t('Sonne, Mond, Sterne und Wolken live nach deinem Standort und Wetter')}
              checked={settings.realisticSky}
              onChange={(v) => updateSettings({ realisticSky: v })}
            />
          </div>

          <div className="space-y-4">
            <div className="liquid-glass rounded-3xl p-5 space-y-3">
              <div className="text-sm font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-300" />{' '}{t('Alexa')}</div>
              {alexa.available ? (
                <>
                  <LiquidToggle
                    label={t('Mit Alexa verbinden (dauerhaft)')}
                    subtitle={t('Lampen & Steckdosen erscheinen in der Alexa-App. Danach einmal: „Alexa, suche Geräte“.')}
                    checked={settings.alexaBridgeEnabled}
                    onChange={(v) => setAlexaEnabled(v)}
                  />
                  <div className="rounded-2xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5 text-[12px] text-white/70 space-y-0.5">
                    <div>
                      Status: <span className={alexa.running ? 'text-mint' : 'text-white/55'}>{alexa.running ? t('läuft auf {0}', alexa.ip) : 'aus'}</span>
                      {alexa.running && <>{' '}{t('· {0} Geräte freigegeben', alexa.lights)}</>}
                    </div>
                    {alexa.lastCommand && <div>Zuletzt: {alexa.lastCommand}</div>}
                    {alexa.error && <div className="text-ember">{alexa.error}</div>}
                  </div>
                  <p className="text-white/45">{t('Läuft komplett lokal im Heimnetz, ohne Skill und ohne Konto. Der PC muss an sein und im selben WLAN wie dein Echo hängen. Windows fragt beim ersten Mal nach der Firewall – „Zulassen“ klicken.')}</p>
                </>
              ) : (
                <p className="text-white/55">{t('Die Alexa-Verbindung läuft über die Desktop-App (EXE) im Heimnetz. Auf dem Tablet erscheinen die Geräte dann automatisch mit.')}</p>
              )}
            </div>

            <div className="liquid-glass rounded-3xl p-5 space-y-3">
              <div className="text-sm font-semibold text-white flex items-center gap-2">
                <Link2 className="w-4 h-4 text-emerald-300" />{' '}{t('Zähler, Preise & Ring')}</div>
              <p className="text-white/55">{t('Stromzähler, Solar, Wasser und deinen Strompreis stellst du direkt auf der Energie-Seite ein. Ring meldest du unter Sicherheit an.')}</p>
              <div className="flex gap-2">
                <button onClick={() => navigate('energy')} className="glass-btn rounded-full px-3.5 py-2 text-[12px]">{t('Zur Energie-Seite')}</button>
                <button onClick={() => navigate('doors')} className="glass-btn rounded-full px-3.5 py-2 text-[12px]">{t('Zu Sicherheit & Ring')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'atmosphere' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Sun className="w-4 h-4 text-amber-300" />{' '}{t('Himmel, Tageszeit & Jahreszeit')}</div>

            <div>
              <div className="text-white/65 mb-1.5">{t('Himmel & Sonnenverlauf')}</div>
              <LiquidSelect<SkyMode>
                value={settings.skyMode}
                onChange={(v) => updateSettings({ skyMode: v })}
                options={[
                  { value: 'auto', label: t('Automatisch (Live Sonnenaufgang / -untergang)') },
                  { value: 'night', label: t('Nacht & Realistischer Mond') },
                  { value: 'sunrise', label: t('Sonnenaufgang (Goldene Morgenröte)') },
                  { value: 'day', label: t('Tag & Strahlende Sonne') },
                  { value: 'sunset', label: t('Sonnenuntergang (Abendrot)') }
                ]}
              />
            </div>

            <div>
              <div className="text-white/65 mb-1.5">{t('Landschaft am Horizont')}</div>
              <LiquidSelect<HorizonStyle>
                value={settings.horizonStyle ?? 'auto'}
                onChange={(v) => updateSettings({ horizonStyle: v })}
                options={[
                  { value: 'auto', label: t('Automatisch nach Ort'), subtitle: t('Berge ab 700 m Höhe, sonst Stadt') },
                  { value: 'city', label: t('Stadt'), subtitle: t('Häuser, abends gehen Fenster an') },
                  { value: 'hills', label: t('Land'), subtitle: t('Hügel, Wald, Dorflichter') },
                  { value: 'mountains', label: t('Berge'), subtitle: t('Gipfel mit Schnee') },
                  { value: 'sea', label: t('Meer'), subtitle: t('Wasser spiegelt Himmel, Sonne und Mond') }
                ]}
              />
              <p className="text-white/45 mt-1.5">{t('Wolken, Wind und Dunst kommen live vom Wetterdienst für deinen Ort.')}</p>
            </div>

            <div>
              <div className="text-white/65 mb-1.5">{t('Jahreszeit (Sommer bis Winter)')}</div>
              <LiquidSelect<SeasonMode>
                value={settings.seasonMode}
                onChange={(v) => updateSettings({ seasonMode: v })}
                options={[
                  { value: 'auto', label: t('Automatisch nach Datum') },
                  { value: 'winter', label: t('Winter (Frost & Eis-Aura)') },
                  { value: 'spring', label: t('Frühling (Frisch & Polar-Grün)') },
                  { value: 'summer', label: t('Sommer (Warmes Leuchten)') },
                  { value: 'autumn', label: t('Herbst (Bernstein & Abendhimmel)') }
                ]}
              />
            </div>

            <div>
              <div className="text-white/65 mb-1.5">{t('Wetter-Effekte im Hintergrund & AOD')}</div>
              <LiquidSelect<WeatherEffectMode>
                value={settings.weatherEffectMode}
                onChange={(v) => updateSettings({ weatherEffectMode: v })}
                options={[
                  { value: 'auto', label: t('Live-Wetterdaten (Schnee, Regen, Wolken)') },
                  { value: 'clear', label: t('Klarer Himmel') },
                  { value: 'snow', label: t('Schneefall (Live Partikel)') },
                  { value: 'rain', label: t('Regen') },
                  { value: 'clouds', label: t('Wolken & Dunst') },
                  { value: 'storm', label: t('Gewitter mit Blitzen') }
                ]}
              />
            </div>
          </div>

          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-300" />{' '}{t('Glow, Mond, Sterne & Liquid Glass')}</div>

            <LiquidSlider
              label={t('Mond-, Sonnen- & Liquid-Glass Glow')}
              value={settings.glowIntensity}
              min={20}
              max={100}
              onChange={(v) => updateSettings({ glowIntensity: v })}
              accent="#7dd3fc"
            />

            <LiquidSlider
              label={t('Liquid Glass Unschärfe')}
              value={settings.glassIntensity}
              min={20}
              max={100}
              onChange={(v) => updateSettings({ glassIntensity: v })}
              accent="#a78bfa"
            />

            <LiquidSlider
              label={t('Sternendichte')}
              value={settings.starfieldDensity}
              min={10}
              max={100}
              onChange={(v) => updateSettings({ starfieldDensity: v })}
              accent="#38bdf8"
            />

            <div className="space-y-2 pt-1">
              <LiquidToggle
                checked={settings.showMoon}
                onChange={(v) => updateSettings({ showMoon: v })}
                label={t('Realistischer Mond mit Mondphase & Halo')}
              />
              <LiquidToggle
                checked={settings.showStars}
                onChange={(v) => updateSettings({ showStars: v })}
                label={t('Funkelnde Sterne')}
              />
              <LiquidToggle
                checked={settings.showClouds}
                onChange={(v) => updateSettings({ showClouds: v })}
                label={t('Animierte Wolken')}
              />
              <LiquidToggle
                checked={settings.showWeatherParticles}
                onChange={(v) => updateSettings({ showWeatherParticles: v })}
                label={t('Schnee- & Regenpartikel')}
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'display' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Moon className="w-4 h-4 text-amber-300" />{' '}{t('Helligkeit & Nachtmodus')}</div>

            <LiquidSlider
              label={t('Aktuelle Display-Helligkeit (immer bis 100%)')}
              value={settings.brightness}
              min={8}
              max={100}
              onChange={setBrightness}
              accent="#38bdf8"
            />

            <LiquidToggle
              checked={settings.nightModeEnabled}
              onChange={(v) => updateSettings({ nightModeEnabled: v, nightModeManual: null })}
              label={t('Automatischer Nachtmodus ({0})', isNightActive ? 'Aktiv' : 'Tag')}
              subtitle={t('Du kannst nachts jederzeit manuell auf 100% hochregeln')}
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-white/60 block mb-1">{t('Nacht Start')}</label>
                <input
                  type="time"
                  value={settings.nightStart}
                  onChange={(e) => updateSettings({ nightStart: e.target.value })}
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3 py-2 text-white outline-none"
                />
              </div>
              <div>
                <label className="text-white/60 block mb-1">{t('Nacht Ende')}</label>
                <input
                  type="time"
                  value={settings.nightEnd}
                  onChange={(e) => updateSettings({ nightEnd: e.target.value })}
                  className="w-full rounded-2xl bg-black/35 border border-white/15 px-3 py-2 text-white outline-none"
                />
              </div>
            </div>

            <LiquidSlider
              label="Nacht-Zielhelligkeit"
              value={settings.nightBrightness}
              min={8}
              max={75}
              onChange={(v) => updateSettings({ nightBrightness: v })}
              accent="#f59e0b"
            />

            <LiquidSlider
              label={t('Nacht-Wärmefilter')}
              value={settings.nightWarmth}
              min={0}
              max={100}
              onChange={(v) => updateSettings({ nightWarmth: v })}
              accent="#fb923c"
            />
          </div>

          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-300" />{' '}{t('Stromspar-Dimmer & Fenstergröße')}</div>

            <LiquidToggle
              checked={settings.autoDimEnabled}
              onChange={(v) => updateSettings({ autoDimEnabled: v })}
              label={t('Bei Nichtbenutzung automatisch abdunkeln')}
              subtitle={t('Spart Strom, wird bei Berührung direkt wieder hell')}
            />

            <div>
              <div className="text-white/65 mb-1.5">{t('Abdunkeln nach Inaktivität')}</div>
              <LiquidSelect
                value={String(settings.autoDimTimeoutSec)}
                onChange={(v) => updateSettings({ autoDimTimeoutSec: Number(v) })}
                options={[
                  { value: '15', label: t('Nach 15 Sekunden') },
                  { value: '30', label: t('Nach 30 Sekunden') },
                  { value: '45', label: t('Nach 45 Sekunden') },
                  { value: '90', label: t('Nach 90 Sekunden') },
                  { value: '180', label: t('Nach 3 Minuten') },
                  { value: '0', label: t('Deaktiviert') }
                ]}
              />
            </div>

            <LiquidSlider
              label="Stromspar-Helligkeit"
              value={settings.autoDimBrightness}
              min={8}
              max={60}
              onChange={(v) => updateSettings({ autoDimBrightness: v })}
              accent="#34d399"
            />

            <LiquidToggle
              checked={settings.wakeOnTouchRestore}
              onChange={(v) => updateSettings({ wakeOnTouchRestore: v })}
              label={t('Bei Touch sofort wieder aufhellen')}
            />

            {desktop && (
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="text-white/75 font-medium">{t('Desktop Tablet-Fenstergröße')}</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => bridge.windowAction('resize', { width: 1280, height: 800 })}
                    className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15"
                  >{t('10" Tablet (1280×800)')}</button>
                  <button
                    onClick={() => bridge.windowAction('resize', { width: 1440, height: 900 })}
                    className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15"
                  >{t('11" Tablet (1440×900)')}</button>
                  <button
                    onClick={() => bridge.windowAction('resize', { width: 1024, height: 640 })}
                    className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15"
                  >{t('Kompakt (1024×640)')}</button>
                  <button
                    onClick={() => bridge.windowAction('resize', { width: 800, height: 1120 })}
                    className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15"
                  >{t('Hochformat (800×1120)')}</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'aod' && (
        <div className="liquid-glass rounded-3xl p-5 space-y-4 text-xs max-w-2xl">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Monitor className="w-4 h-4 text-cyan-300" />{' '}{t('Always-On Display (AOD)')}</div>
            <button
              onClick={() => setAodActive(true)}
              className="px-4 py-2 rounded-2xl bg-sky-400/25 hover:bg-sky-400/35 border border-sky-300/50 text-white font-semibold"
            >
              {t('AOD jetzt starten')}
            </button>
          </div>

          <LiquidToggle
            checked={settings.aodEnabled}
            onChange={(v) => updateSettings({ aodEnabled: v })}
            label={t('Ruhebildschirm erlauben')}
            subtitle={t('Manuell über das Kontrollzentrum oder beim Schließen des Fensters')}
          />
          <LiquidToggle
            checked={settings.aodAutoEnabled}
            onChange={(v) => updateSettings({ aodAutoEnabled: v })}
            label={t('Von selbst einschalten')}
            subtitle={t('Standard: aus. Nur wenn an, startet er nach dem Timer unten')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-white/60 mb-1.5">{t('Inaktivitäts-Timer')}</div>
              <LiquidSelect
                value={String(settings.aodTimeoutMin)}
                onChange={(v) => updateSettings({ aodTimeoutMin: Number(v) })}
                options={[
                  { value: '0', label: t('Nie automatisch') },
                  { value: '1', label: t('1 Minute') },
                  { value: '3', label: t('3 Minuten') },
                  { value: '4', label: t('4 Minuten') },
                  { value: '10', label: t('10 Minuten') }
                ]}
              />
            </div>

            <div>
              <div className="text-white/60 mb-1.5">Uhren-Design</div>
              <LiquidSelect<AODClockStyle>
                value={settings.aodClockStyle}
                onChange={(v) => updateSettings({ aodClockStyle: v })}
                options={[
                  { value: 'editorial', label: t('Editorial Liquid + Sekunden-Badge') },
                  { value: 'stacked', label: t('StandBy Stacked + Ring') },
                  { value: 'chronograph', label: t('Chronograph Analog + Digital') },
                  { value: 'horizon', label: t('Horizon Wide') }
                ]}
              />
            </div>
          </div>

          <LiquidSlider
            label={t('AOD Helligkeit')}
            value={settings.aodBrightness}
            min={20}
            max={95}
            onChange={(v) => updateSettings({ aodBrightness: v })}
            accent="#22d3ee"
          />

          <div className="space-y-2">
            <LiquidToggle
              checked={settings.aodShowSeconds}
              onChange={(v) => updateSettings({ aodShowSeconds: v })}
              label={t('Sekunden live anzeigen')}
            />
            <LiquidToggle
              checked={settings.aodShowLiveBackground}
              onChange={(v) => updateSettings({ aodShowLiveBackground: v })}
              label={t('Live Himmel (Mond, Sonnenaufgang, Schnee) im AOD zeigen')}
            />
            <LiquidToggle
              checked={settings.aodShowWeather}
              onChange={(v) => updateSettings({ aodShowWeather: v })}
              label={t('Animiertes Wetter im AOD anzeigen')}
            />
            <LiquidToggle
              checked={settings.aodShowStatus}
              onChange={(v) => updateSettings({ aodShowStatus: v })}
              label={t('Lichter & Türschlösser im AOD anzeigen')}
            />
            <LiquidToggle
              checked={settings.aodShowEnergy}
              onChange={(v) => updateSettings({ aodShowEnergy: v })}
              label={t('Live Energieverbrauch (W) im AOD anzeigen')}
            />
            <LiquidToggle
              checked={settings.aodPixelShift}
              onChange={(v) => updateSettings({ aodPixelShift: v })}
              label={t('OLED Burn-In Pixel-Shift')}
            />
          </div>
        </div>
      )}

      {tab === 'server' && <>{server && <PushPanel />}<ServerPanel /></>}

      {tab === 'smarthome' && !server && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-sky-300" />{' '}{t('Matter Controller & Philips Hue')}</div>
            <div className="rounded-2xl bg-amber-400/10 border border-amber-300/25 px-3 py-1.5">
              <LiquidToggle
                checked={settings.demoMode}
                onChange={(v) => updateSettings({ demoMode: v })}
                label="Demo-Modus"
                subtitle={t('Schalten, Türen und Matter-Kopplung werden nur simuliert, es geht nichts an echte Geräte raus.')}
              />
            </div>
            <div>
              <label className="text-white/60 block mb-1">{t('Matter Controller / Bridge URL')}</label>
              <input
                value={settings.matterControllerUrl}
                onChange={(e) => {
                  updateSettings({ matterControllerUrl: e.target.value });
                  setMatterTest(null);
                }}
                placeholder="ws://localhost:5580/ws"
                className="w-full rounded-2xl bg-black/35 border border-white/15 px-3 py-2 text-white outline-none"
              />
              <div className="mt-1.5 flex items-start gap-2">
                <button
                  onClick={handleTestMatter}
                  disabled={matterTesting}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 disabled:opacity-50"
                >
                  {matterTesting ? t('Teste…') : t('Verbindung testen')}
                </button>
                <p className="text-[11px] text-white/50 leading-snug pt-1">{t('Matter Server:')}{' '}<span className="text-white/70">ws://&lt;IP&gt;:5580/ws</span>{' '}{t('· eigene HTTP-Brücke: http://…')}</p>
              </div>
              {matterLiveStatus && (
                <div className="mt-2 flex items-center gap-2 text-[11px]">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${matterLiveStatus.connected ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  />
                  <span className={matterLiveStatus.connected ? 'text-emerald-200' : 'text-amber-200'}>
                    {matterLiveStatus.connected
                      ? t('Live-Status aktiv: Änderungen an Matter-Geräten kommen sofort an')
                      : t('Live-Status getrennt{0}', matterLiveStatus.message ? `: ${matterLiveStatus.message}` : '')}
                  </span>
                </div>
              )}
              {matterTest && (
                <div
                  className={`mt-2 rounded-2xl px-3 py-2 border text-[11px] space-y-0.5 ${
                    matterTest.ok
                      ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-100'
                      : 'bg-rose-500/12 border-rose-400/30 text-rose-100'
                  }`}
                >
                  <div>{matterTest.message}</div>
                  {matterTest.info && (
                    <div className="text-white/60">{t('Bluetooth {0} · WLAN-Daten{1} {2} · Thread-Daten{3} {4} {5}', matterTest.info.bluetooth_enabled ? 'an' : 'aus', ' ', matterTest.info.wifi_credentials_set ? 'gesetzt' : 'fehlen', ' ', matterTest.info.thread_credentials_set ? 'gesetzt' : 'fehlen', !matterTest.info.bluetooth_enabled && ' · koppelt nur Geräte, die schon im Netzwerk sind')}</div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="font-medium text-white flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-amber-300" />{' '}{t('Philips Hue Bridge')}</div>
              <div className="flex gap-2">
                <input
                  value={hueIp}
                  onChange={(e) => setHueIp(e.target.value)}
                  placeholder={t('Bridge IP (z.B. 192.168.1.25)')}
                  className="flex-1 rounded-2xl bg-black/35 border border-white/15 px-3 py-2 text-white outline-none"
                />
                <button
                  onClick={handleDiscoverHue}
                  className="px-3 py-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15"
                >{t('Suchen')}</button>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handlePairHue}
                  className="flex-1 py-2.5 rounded-2xl bg-sky-400/25 hover:bg-sky-400/35 border border-sky-300/45 font-semibold text-white"
                >{t('Koppeln (Link-Taste drücken)')}</button>
                {hue.connected && (
                  <button
                    onClick={handleSyncHue}
                    className="px-4 py-2.5 rounded-2xl bg-emerald-500/25 border border-emerald-400/45 font-semibold text-emerald-100"
                  >{t('Sync')}</button>
                )}
              </div>
              {hueMsg && <div className="text-sky-200">{hueMsg}</div>}
            </div>
          </div>

          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <CloudSun className="w-4 h-4 text-amber-300" />{' '}{t('Wetter-Stadt & Tür-PIN')}</div>
            <div className="flex gap-2">
              <input
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder={t('Stadt eingeben...')}
                className="flex-1 rounded-2xl bg-black/35 border border-white/15 px-3 py-2 text-white outline-none"
              />
              <button
                onClick={handleSearchCity}
                className="px-3.5 py-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5" />{' '}{t('Suchen')}</button>
            </div>
            {cityResults.length > 0 && (
              <div className="space-y-1 max-h-28 overflow-y-auto no-scrollbar">
                {cityResults.map((c, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      updateSettings({
                        weatherCity: c.name,
                        weatherLat: c.latitude,
                        weatherLon: c.longitude
                      });
                      setCityQuery(c.name);
                      setCityResults([]);
                      refreshWeather(c.latitude, c.longitude, c.name);
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/16"
                  >
                    {c.name} {c.admin1 ? `(${c.admin1}, ${c.country})` : `(${c.country})`}
                  </button>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-white/10 space-y-2">
              <LiquidToggle
                checked={settings.doorPinEnabled && Boolean(settings.doorPin)}
                onChange={(v) => updateSettings({ doorPinEnabled: v && settings.doorPin.length >= 4 })}
                label={t('PIN für alle Türöffnungen erzwingen')}
                subtitle={settings.doorPin.length < 4 ? t('Lege zuerst eine PIN mit mindestens 4 Ziffern fest') : undefined}
              />
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-sky-300 shrink-0" />
                <input
                  value={settings.doorPin}
                  onChange={(e) => updateSettings({ doorPin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  placeholder={t('Tür-PIN (4-6 Ziffern)')}
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  className="flex-1 rounded-2xl bg-black/35 border border-white/15 px-3 py-2 text-white outline-none tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'system' && (
        <div className="liquid-glass rounded-3xl p-5 space-y-4 text-xs max-w-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Tablet className="w-4 h-4 text-sky-300" />{' '}{t('Nido & Tablet-Installer')}</div>
            <span className="px-2.5 py-1 rounded-full bg-white/12 text-white/80 uppercase text-[10px]">
              {platform}
            </span>
          </div>

          {osStatus && (
            <div className="rounded-2xl bg-white/6 border border-white/12 p-3.5 space-y-1 text-white/80">
              <div>{t('Gerät:')}{' '}<span className="text-white font-medium">{osStatus.manufacturer} {osStatus.model}</span>
              </div>
              <div>{t('OS Priorität:{0}', ' ')}<span className={osStatus.osEnabled ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
                  {osStatus.osEnabled ? t('Aktiv (Home-Launcher priorisiert)') : t('Deaktiviert (Installer aktiv)')}
                </span>
              </div>
            </div>
          )}

          {desktop && (
            <LiquidToggle
              checked={settings.closeToAod}
              onChange={(v) => updateSettings({ closeToAod: v })}
              label={t('Fenster-Schließen wechselt in AOD Modus')}
              subtitle={t('Verhindert versehentliches Beenden im Tablet-Betrieb')}
            />
          )}

          {systemMessage && (
            <div className="rounded-2xl bg-sky-500/18 border border-sky-300/40 px-3.5 py-2.5 text-sky-100">
              {systemMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              onClick={handleEnableAndroidOs}
              className="py-3 px-4 rounded-2xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-300/40 text-white font-medium flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" />{' '}{t('Als Standard-OS priorisieren')}</button>

            <button
              onClick={handleDisableAndroidOs}
              className="py-3 px-4 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-medium flex items-center justify-center gap-2"
            >
              <PowerOff className="w-4 h-4" />{' '}{t('OS löschen (Installer behalten)')}</button>

            <button
              onClick={handleExportBackup}
              className="py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/15 text-white flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />{' '}{t('Konfiguration exportieren')}</button>

            <button
              onClick={() => {
                resetAllData();
                setSystemMessage(t('Alle Nido Daten wurden zurückgesetzt.'));
              }}
              className="py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/15 text-white flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />{' '}{t('Daten zurücksetzen')}</button>
          </div>

          {desktop && (
            <button
              onClick={() => bridge.forceQuitApp()}
              className="w-full py-2.5 rounded-2xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 font-medium flex items-center justify-center gap-2"
            >
              <PowerOff className="w-4 h-4" />{' '}{t('Desktop-App komplett beenden')}</button>
          )}

          {platform === 'android' && (
            <button
              onClick={() => bridge.uninstallAndroidApp()}
              className="w-full py-2.5 rounded-2xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-medium flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />{' '}{t('Nido komplett deinstallieren')}</button>
          )}
        </div>
      )}
    </div>
  );
};
