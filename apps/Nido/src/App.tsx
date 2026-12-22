import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { OSProvider, useOSStore } from './store/useOSStore';
import { SkyScene } from './components/background/SkyScene';
import { TopBar } from './components/shell/TopBar';
import { BottomDock } from './components/shell/BottomDock';
import { ControlCenter } from './components/shell/ControlCenter';
import { NightOverlay } from './components/shell/NightOverlay';
import { Startup } from './components/shell/Startup';
import { AlwaysOnDisplay } from './components/shell/AlwaysOnDisplay';
import { OverviewPage } from './components/pages/OverviewPage';
import { SimpleHome } from './components/pages/SimpleHome';
import { RoomsPage } from './components/pages/RoomsPage';
import { EnergyPage } from './components/pages/EnergyPage';
import { DevicesPage } from './components/pages/DevicesPage';
import { SecurityPage } from './components/pages/SecurityPage';
import { BrowserPage } from './components/pages/BrowserPage';
import { ConnectivityPage } from './components/pages/ConnectivityPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { ScannerModal } from './components/modals/ScannerModal';
import { BlePickerOverlay } from './components/modals/BlePickerOverlay';
import { ConnectScreen } from './server/ConnectScreen';
import { ServerAddModal } from './server/ServerAddModal';
import { ServerLayer } from './server/ServerLayer';
import { useMode } from './server/mode';
import { useWallLocked } from './server/wall';
import { setLiquidRefraction } from './services/liquidGlass';

const pageVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? 40 : -40, opacity: 0, filter: 'blur(6px)' }),
  center: { x: 0, opacity: 1, filter: 'blur(0px)' },
  exit: (direction: number) => ({ x: direction > 0 ? -40 : 40, opacity: 0, filter: 'blur(6px)' })
};

const OSShell: React.FC = () => {
  const { activePage, navDirection, aodActive, settings, controlCenterOpen, scannerOpen, setScannerOpen, server } = useOSStore();
  const simple = settings.viewMode === 'simple';
  const mode = useMode();
  const locked = useWallLocked(server?.me?.role);

  useEffect(() => {
    const blurPx = Math.round(14 + (settings.glassIntensity / 100) * 28);
    document.documentElement.style.setProperty('--glass-blur', `${blurPx}px`);
    document.documentElement.style.setProperty('--glow-opacity', String(Math.max(0.25, settings.glowIntensity / 100)));
  }, [settings.glassIntensity, settings.glowIntensity]);

  // Glas-Qualität: „ultra“ = echte Lichtbrechung am Rand (nur Chromium/Electron/Android-WebView)
  useEffect(() => {
    document.documentElement.dataset.glass = settings.glassQuality;
    setLiquidRefraction(settings.glassQuality === 'ultra');
  }, [settings.glassQuality]);

  const renderPage = () => {
    switch (activePage) {
      case 'home':
        return simple ? <SimpleHome /> : <OverviewPage />;
      case 'rooms':
        return <RoomsPage />;
      case 'energy':
        return <EnergyPage />;
      case 'devices':
        return <DevicesPage />;
      case 'doors':
        return <SecurityPage />;
      case 'browser':
        return <BrowserPage />;
      case 'connectivity':
        return <ConnectivityPage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  // Themes erkennen daran App und Seite: html[data-app="dashboard"][data-page="energy"] …
  useEffect(() => { const r = document.documentElement.dataset; r.app = 'dashboard'; r.page = activePage; }, [activePage]);

  // Erst verbinden oder anmelden. Fällt der Server später aus, bleibt das letzte Bild stehen.
  if (mode === 'checking' || (server && !server.me)) {
    return (
      <div className="relative w-screen h-screen overflow-hidden bg-[var(--page-bg,#07080b)] text-white">
        <SkyScene />
        {mode === 'server' && <ConnectScreen />}
      </div>
    );
  }

  return (
    <div className="nido-shell relative w-screen h-screen overflow-hidden bg-[var(--page-bg,#07080b)] text-white">
      <SkyScene />

      {/* Inhalt: zoomt beim Entsperren aus dem Ruhebildschirm heran */}
      <motion.div
        className="relative z-10 w-full h-full flex flex-col px-3 sm:px-5 pt-2 pb-3 gap-2"
        initial={false}
        animate={aodActive ? { scale: 0.92, opacity: 0, filter: 'blur(14px)' } : { scale: 1, opacity: 1, filter: 'blur(0px)' }}
        transition={aodActive ? { duration: 0.35, ease: [0.4, 0, 1, 1] } : { type: 'spring', stiffness: 170, damping: 24, mass: 0.9, delay: 0.08 }}
        style={{ transformOrigin: '50% 100%' }}
      >
        <div className="nido-top relative z-40 shrink-0">
          <TopBar />
        </div>

        <main className="nido-main relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar stage-scroll-mask">
          <AnimatePresence mode="wait" custom={navDirection}>
            <motion.div
              key={`${activePage}-${simple && activePage === 'home' ? 's' : 'a'}`}
              custom={navDirection}
              variants={pageVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: 'spring', stiffness: 300, damping: 30, mass: 0.85 }}
              className={`mx-auto min-h-full py-2 ${activePage === 'home' && simple ? 'max-w-[1400px] h-full' : 'max-w-[1320px]'}`}
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="nido-dock-area relative z-40 shrink-0 flex justify-center">
          <BottomDock simple={simple} locked={locked} />
        </footer>
      </motion.div>

      <NightOverlay />

      <AnimatePresence>{controlCenterOpen && <ControlCenter locked={locked} />}</AnimatePresence>
      <AnimatePresence>{scannerOpen && (server ? <ServerAddModal onClose={() => setScannerOpen(false)} /> : <ScannerModal onClose={() => setScannerOpen(false)} />)}</AnimatePresence>
      <AnimatePresence>{aodActive && <AlwaysOnDisplay />}</AnimatePresence>
      {server ? <ServerLayer /> : <BlePickerOverlay />}
    </div>
  );
};

export const App: React.FC = () => {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('skyonly')) {
    return (
      <OSProvider>
        <SkyScene />
      </OSProvider>
    );
  }
  return (
    <OSProvider>
      <OSShell />
      <Startup />
    </OSProvider>
  );
};

export default App;
