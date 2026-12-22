const { app, BrowserWindow, ipcMain, session, shell, safeStorage } = require('electron');
const netModule = require('net');
const { createAlexaBridge } = require('./alexaBridge.cjs');
const { createRingBridge } = require('./ringBridge.cjs');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const { discoverLocalDevices, probeDeviceByIp, sendUdpJson } = require('./discovery.cjs');

// Der Name steht fest, damit Einstellungen immer im selben Ordner liegen
app.setName('Nido');
if (process.platform === 'win32') app.setAppUserModelId('org.nidohome.app');

let mainWindow = null;
let closeToAod = true;
let forceQuitting = false;

// Laufende Bluetooth-Auswahl (Web Bluetooth requestDevice)
let bleSelectCallback = null;
let bleSelectTimer = null;
let blePreferredId = '';

function finishBleSelection(deviceId) {
  clearTimeout(bleSelectTimer);
  bleSelectTimer = null;
  const cb = bleSelectCallback;
  bleSelectCallback = null;
  blePreferredId = '';
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ble:device-list-closed');
  if (cb) cb(deviceId || '');
}

// Eigene, vom Rest der App getrennte Session für den eingebauten Browser (Cookies, Cache, Berechtigungen)
const BROWSER_PARTITION = 'persist:nido-browser';

function isWebUrl(url) {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

// Nur die eigene Oberfläche (Hauptfenster, oberster Frame) darf die System-Funktionen per IPC aufrufen,
// niemals eine Webseite aus dem eingebauten Browser.
function isTrustedSender(event) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  return !event.senderFrame || event.senderFrame.parent === null;
}

function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isTrustedSender(event)) throw new Error(`IPC ${channel} von fremder Quelle blockiert`);
    return fn(event, ...args);
  });
}

app.on('web-contents-created', (_event, contents) => {
  // Jede <webview> wird beim Anhängen abgeschottet, egal was im HTML steht
  contents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.nodeIntegrationInSubFrames = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    params.partition = BROWSER_PARTITION;
    if (params.src && !isWebUrl(params.src)) event.preventDefault();
  });

  if (contents.getType() === 'webview') {
    // Popups/neue Fenster im selben Browser-Tab öffnen statt als eigenes Electron-Fenster
    contents.setWindowOpenHandler(({ url }) => {
      if (isWebUrl(url)) contents.loadURL(url);
      return { action: 'deny' };
    });
    // Nur http(s), keine file://- oder sonstigen Schemata
    contents.on('will-navigate', (event, url) => {
      if (!isWebUrl(url)) event.preventDefault();
    });
  }
});

function runExec(cmd, args, timeoutMs = 10000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: timeoutMs }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        stdout: (stdout || '').toString(),
        stderr: (stderr || '').toString(),
        error: error ? error.message : null
      });
    });
  });
}

function getStateFilePath() {
  return path.join(app.getPath('userData'), 'nido-state-v1.json');
}

function parseNetshInterfaces(output) {
  const lines = output.split(/\r?\n/);
  const data = { connected: false, ssid: '', signal: 0, state: 'disconnected', radio: '' };
  for (const raw of lines) {
    const line = raw.trim();
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === 'state' || key === 'status') {
      data.state = val.toLowerCase();
      if (val.toLowerCase().includes('connected') || val.toLowerCase().includes('verbunden')) {
        data.connected = true;
      }
    } else if (key === 'ssid') {
      data.ssid = val;
    } else if (key === 'signal') {
      const m = val.match(/(\d+)/);
      if (m) data.signal = parseInt(m[1], 10);
    } else if (key.includes('radio')) {
      data.radio = val;
    }
  }
  return data;
}

function parseNetshNetworks(output) {
  const lines = output.split(/\r?\n/);
  const networks = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trim();
    const ssidMatch = line.match(/^SSID\s+\d+\s*:\s*(.*)$/i);
    if (ssidMatch) {
      if (current && current.ssid) networks.push(current);
      current = {
        ssid: ssidMatch[1].trim(),
        signal: 0,
        security: 'WPA2',
        channel: ''
      };
      continue;
    }
    if (!current) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key.includes('authentication') || key.includes('authentifizierung')) {
      current.security = val;
    } else if (key === 'signal' && current.signal === 0) {
      const m = val.match(/(\d+)/);
      if (m) current.signal = parseInt(m[1], 10);
    } else if ((key === 'channel' || key === 'kanal') && !current.channel) {
      current.channel = val;
    }
  }
  if (current && current.ssid) networks.push(current);
  const seen = new Map();
  for (const n of networks) {
    if (!n.ssid) continue;
    const prev = seen.get(n.ssid);
    if (!prev || n.signal > prev.signal) {
      seen.set(n.ssid, n);
    }
  }
  return Array.from(seen.values()).sort((a, b) => b.signal - a.signal);
}

function parseMacWifiScan(jsonStr) {
  try {
    const data = JSON.parse(jsonStr);
    const items = data.SPAirPortDataType || [];
    const results = [];
    for (const entry of items) {
      const interfaces = entry.spairport_airport_interfaces || [];
      for (const iface of interfaces) {
        const nets = iface.spairport_airport_other_local_wireless_networks || [];
        for (const net of nets) {
          if (!net._name) continue;
          const rssiMatch = String(net.spairport_signal_noise || '').match(/-?\d+/);
          const rssi = rssiMatch ? parseInt(rssiMatch[0], 10) : -65;
          const signal = Math.max(10, Math.min(100, Math.round((rssi + 100) * 1.6)));
          results.push({
            ssid: String(net._name),
            signal,
            security: String(net.spairport_security_mode || 'WPA2').replace('spairport_security_mode_', ''),
            channel: String(net.spairport_network_channel || '')
          });
        }
      }
    }
    return results;
  } catch {
    return [];
  }
}

function parseMacBluetooth(jsonStr) {
  try {
    const data = JSON.parse(jsonStr);
    const items = data.SPBluetoothDataType || [];
    const out = [];
    for (const entry of items) {
      const groups = [
        ...(entry.device_connected || []),
        ...(entry.device_not_connected || [])
      ];
      for (const group of groups) {
        for (const [name, details] of Object.entries(group || {})) {
          const isConn = Array.isArray(entry.device_connected) && entry.device_connected.includes(group);
          out.push({
            id: String((details && details.device_address) || name),
            name,
            connected: isConn,
            status: isConn ? 'Verbunden' : 'Gekoppelt',
            source: 'system'
          });
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

function xmlEscape(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getPlatformName() {
  if (process.platform === 'darwin') return 'macos';
  if (process.platform === 'win32') return 'windows';
  return 'linux';
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 760,
    minHeight: 480,
    frame: false,
    transparent: false,
    backgroundColor: '#04060e',
    resizable: true,
    show: false,
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: true
    }
  });

  // Die Oberfläche selbst navigiert nie weg; externe Links gehen in den Standardbrowser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl && url.startsWith(devUrl)) return;
    event.preventDefault();
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) mainWindow.show();
  });

  mainWindow.on('close', (e) => {
    if (closeToAod && !forceQuitting) {
      e.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('os:enter-aod');
      }
    }
  });

  // Web Bluetooth: Electron hat keine eigene Geräteauswahl. Früher wurde hier einfach das erste gefundene
  // Gerät genommen. Jetzt: gemerktes Gerät automatisch wählen, sonst die Liste an die Oberfläche schicken.
  mainWindow.webContents.on('select-bluetooth-device', (event, deviceList, callback) => {
    event.preventDefault();
    // Das Ereignis kommt mehrfach, solange neue Geräte gefunden werden; immer den neuesten Callback merken
    if (!bleSelectCallback) {
      // Nach 60 s ohne Auswahl abbrechen, sonst hängt requestDevice() ewig
      bleSelectTimer = setTimeout(() => finishBleSelection(''), 60000);
    }
    bleSelectCallback = callback;
    if (blePreferredId && deviceList.some((d) => d.deviceId === blePreferredId)) {
      finishBleSelection(blePreferredId);
      return;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(
        'ble:device-list',
        deviceList.map((d) => ({ deviceId: d.deviceId, deviceName: d.deviceName || '' }))
      );
    }
  });

  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.on('before-quit', () => {
  forceQuitting = true;
});

app.whenReady().then(() => {
  // Webseiten im eingebauten Browser bekommen keine Kamera, Mikrofon, Standort, Benachrichtigungen usw.
  const browserSession = session.fromPartition(BROWSER_PARTITION);
  browserSession.setPermissionRequestHandler((_wc, permission, callback) => callback(permission === 'fullscreen'));
  browserSession.setPermissionCheckHandler((_wc, permission) => permission === 'fullscreen');

  createWindow();

  handle('window:action', (_event, action, payload) => {
    if (!mainWindow) return false;
    if (action === 'minimize') {
      mainWindow.minimize();
    } else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else if (action === 'close') {
      if (closeToAod) {
        mainWindow.webContents.send('os:enter-aod');
      } else {
        forceQuitting = true;
        mainWindow.close();
      }
    } else if (action === 'fullscreen') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (action === 'kiosk') {
      // Wand-Modus: Vollbild ohne Fensterrahmen, bis die Admin-PIN eingegeben wird
      const on = Boolean(payload && payload.value);
      if (mainWindow.isKiosk() !== on) mainWindow.setKiosk(on);
      return on;
    } else if (action === 'alwaysOnTop') {
      const next = payload && typeof payload.value === 'boolean' ? payload.value : !mainWindow.isAlwaysOnTop();
      mainWindow.setAlwaysOnTop(next);
      return next;
    } else if (action === 'resize' && payload && payload.width && payload.height) {
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      mainWindow.setSize(Number(payload.width), Number(payload.height), true);
      mainWindow.center();
    }
    return true;
  });

  handle('window:setCloseToAod', (_event, enabled) => {
    closeToAod = Boolean(enabled);
    return closeToAod;
  });

  handle('window:forceQuit', () => {
    forceQuitting = true;
    app.quit();
    return true;
  });

  handle('system:info', () => {
    const bounds = mainWindow ? mainWindow.getBounds() : { width: 1280, height: 800 };
    return {
      platform: getPlatformName(),
      hostname: os.hostname(),
      uptimeSec: os.uptime(),
      width: bounds.width,
      height: bounds.height,
      isFullscreen: mainWindow ? mainWindow.isFullScreen() : false,
      isAlwaysOnTop: mainWindow ? mainWindow.isAlwaysOnTop() : false
    };
  });

  handle('system:brightness:set', async (_event, value) => {
    const level = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    if (process.platform === 'win32') {
      const cmd = `(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, ${level})`;
      const res = await runExec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], 4000);
      return { ok: res.ok, level };
    }
    return { ok: true, level };
  });

  handle('system:brightness:get', async () => {
    if (process.platform === 'win32') {
      const cmd = `(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness).CurrentBrightness`;
      const res = await runExec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], 4000);
      const num = parseInt((res.stdout || '').trim(), 10);
      return { ok: res.ok && !Number.isNaN(num), level: Number.isNaN(num) ? null : num };
    }
    return { ok: true, level: null };
  });

  handle('wifi:status', async () => {
    if (process.platform === 'darwin') {
      for (const iface of ['en0', 'en1']) {
        const res = await runExec('networksetup', ['-getairportnetwork', iface], 5000);
        if (res.ok && res.stdout.includes(':')) {
          const ssid = res.stdout.split(':').slice(1).join(':').trim();
          if (ssid && !ssid.toLowerCase().includes('not associated')) {
            return { connected: true, ssid, signal: 92, state: 'connected', radio: 'Wi-Fi' };
          }
        }
      }
      return { connected: false, ssid: '', signal: 0, state: 'disconnected', radio: 'Wi-Fi' };
    }
    if (process.platform === 'win32') {
      const res = await runExec('netsh', ['wlan', 'show', 'interfaces'], 5000);
      if (!res.ok) return { connected: false, ssid: '', signal: 0, state: 'unavailable', radio: '' };
      return parseNetshInterfaces(res.stdout);
    }
    const nm = await runExec('nmcli', ['-t', '-f', 'ACTIVE,SSID,SIGNAL', 'dev', 'wifi'], 5000);
    if (nm.ok) {
      const active = nm.stdout.split(/\r?\n/).find((l) => l.startsWith('yes:'));
      if (active) {
        const parts = active.split(':');
        return { connected: true, ssid: parts[1] || '', signal: Number(parts[2] || 80), state: 'connected', radio: 'Wi-Fi' };
      }
    }
    return { connected: false, ssid: '', signal: 0, state: 'disconnected', radio: '' };
  });

  handle('wifi:scan', async () => {
    if (process.platform === 'darwin') {
      const res = await runExec('system_profiler', ['SPAirPortDataType', '-json'], 9000);
      if (res.ok && res.stdout) return parseMacWifiScan(res.stdout);
      return [];
    }
    if (process.platform === 'win32') {
      const res = await runExec('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], 8000);
      if (!res.ok) return [];
      return parseNetshNetworks(res.stdout);
    }
    const nm = await runExec('nmcli', ['-t', '-f', 'SSID,SIGNAL,SECURITY', 'dev', 'wifi', 'list'], 6000);
    if (!nm.ok) return [];
    return nm.stdout
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const [ssid, sig, sec] = line.split(':');
        return { ssid: ssid || '', signal: Number(sig || 60), security: sec || 'WPA2', channel: '' };
      })
      .filter((n) => n.ssid);
  });

  handle('wifi:connect', async (_event, ssid, password) => {
    if (!ssid) return { ok: false, message: 'SSID fehlt' };
    if (process.platform === 'darwin') {
      const args = ['-setairportnetwork', 'en0', ssid];
      if (password) args.push(password);
      const res = await runExec('networksetup', args, 9000);
      return { ok: res.ok, message: res.ok ? `Mit ${ssid} verbunden` : res.stderr || 'Verbindung fehlgeschlagen' };
    }
    if (process.platform === 'win32') {
      if (password && String(password).length > 0) {
        const safeSsid = xmlEscape(ssid);
        const safePass = xmlEscape(password);
        const profileXml = `<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>${safeSsid}</name>
  <SSIDConfig><SSID><name>${safeSsid}</name></SSID></SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>auto</connectionMode>
  <MSM>
    <security>
      <authEncryption>
        <authentication>WPA2PSK</authentication>
        <encryption>AES</encryption>
        <useOneX>false</useOneX>
      </authEncryption>
      <sharedKey>
        <keyType>passPhrase</keyType>
        <protected>false</protected>
        <keyMaterial>${safePass}</keyMaterial>
      </sharedKey>
    </security>
  </MSM>
</WLANProfile>`;
        const tmpPath = path.join(os.tmpdir(), `nido_wlan_${Date.now()}.xml`);
        try {
          fs.writeFileSync(tmpPath, profileXml, 'utf8');
          await runExec('netsh', ['wlan', 'add', 'profile', `filename=${tmpPath}`], 5000);
        } finally {
          try {
            fs.unlinkSync(tmpPath);
          } catch {}
        }
      }
      const conn = await runExec('netsh', ['wlan', 'connect', `name=${ssid}`], 8000);
      return {
        ok: conn.ok,
        message: conn.ok ? `Mit ${ssid} verbunden` : conn.stderr || conn.stdout || 'Verbindung fehlgeschlagen'
      };
    }
    const nm = await runExec('nmcli', ['dev', 'wifi', 'connect', ssid, ...(password ? ['password', password] : [])], 8000);
    return { ok: nm.ok, message: nm.ok ? `Mit ${ssid} verbunden` : nm.stderr || 'Verbindung fehlgeschlagen' };
  });

  handle('wifi:disconnect', async () => {
    if (process.platform === 'darwin') {
      await shell.openExternal('x-apple.systempreferences:com.apple.wifi-settings-extension');
      return { ok: true };
    }
    if (process.platform === 'win32') {
      const res = await runExec('netsh', ['wlan', 'disconnect'], 5000);
      return { ok: res.ok };
    }
    const res = await runExec('nmcli', ['dev', 'disconnect', 'wlan0'], 5000);
    return { ok: res.ok };
  });

  handle('bluetooth:scan', async () => {
    if (process.platform === 'darwin') {
      const res = await runExec('system_profiler', ['SPBluetoothDataType', '-json'], 8000);
      if (res.ok && res.stdout) return parseMacBluetooth(res.stdout);
      return [];
    }
    if (process.platform === 'win32') {
      const cmd = `Get-PnpDevice -Class Bluetooth | Select-Object FriendlyName, Status, InstanceId | ConvertTo-Json -Compress`;
      const res = await runExec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], 8000);
      if (!res.ok || !res.stdout.trim()) return [];
      try {
        const parsed = JSON.parse(res.stdout);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        return list
          .filter((item) => item && item.FriendlyName)
          .map((item) => ({
            id: String(item.InstanceId || item.FriendlyName),
            name: String(item.FriendlyName),
            connected: String(item.Status).toUpperCase() === 'OK',
            status: String(item.Status || 'Unknown'),
            source: 'system'
          }));
      } catch {
        return [];
      }
    }
    const bt = await runExec('bluetoothctl', ['devices'], 5000);
    if (!bt.ok) return [];
    return bt.stdout
      .split(/\r?\n/)
      .filter((l) => l.startsWith('Device '))
      .map((l) => {
        const parts = l.split(' ');
        return {
          id: parts[1] || l,
          name: parts.slice(2).join(' ') || parts[1],
          connected: false,
          status: 'Gekoppelt',
          source: 'system'
        };
      });
  });

  handle('bluetooth:openSettings', async () => {
    if (process.platform === 'darwin') {
      await shell.openExternal('x-apple.systempreferences:com.apple.BluetoothSettings');
      return true;
    }
    if (process.platform === 'win32') {
      await shell.openExternal('ms-settings:bluetooth');
      return true;
    }
    return false;
  });

  handle('lan:discover', async () => {
    return discoverLocalDevices(2300);
  });

  handle('lan:probe', async (_event, ip) => {
    return probeDeviceByIp(ip);
  });

  handle('udp:send', async (_event, opts) => {
    return sendUdpJson(opts || {});
  });

  // Oberfläche hat ein Gerät gewählt ('' = abgebrochen)
  handle('ble:choose', (_event, deviceId) => {
    if (!bleSelectCallback) return false;
    finishBleSelection(typeof deviceId === 'string' ? deviceId : '');
    return true;
  });

  // Beim nächsten requestDevice() dieses Gerät automatisch wählen (Wiederverbinden ohne Liste)
  handle('ble:prefer', (_event, deviceId) => {
    blePreferredId = typeof deviceId === 'string' ? deviceId : '';
    return true;
  });

  handle('http:request', async (_event, req) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), req.timeoutMs || 5000);
    try {
      const response = await fetch(req.url, {
        method: req.method || 'GET',
        headers: req.headers || undefined,
        body: req.method && req.method !== 'GET' && req.method !== 'HEAD' ? req.body : undefined,
        signal: controller.signal
      });
      const text = await response.text();
      let data = text;
      try {
        data = JSON.parse(text);
      } catch {}
      return { ok: response.ok, status: response.status, data, error: response.ok ? undefined : `Gerät meldet HTTP ${response.status}` };
    } catch (err) {
      const aborted = err && err.name === 'AbortError';
      return { ok: false, status: 0, error: aborted ? 'Zeitüberschreitung – Gerät antwortet nicht' : 'Nicht erreichbar' };
    } finally {
      clearTimeout(timeout);
    }
  });

  // ---- Internet live: Byte-Zähler der Netzwerkkarte -----------------------------------------
  handle('net:counters', async () => {
    const at = Date.now();
    try {
      if (process.platform === 'win32') {
        const r = await runExec('netstat', ['-e'], 4000);
        const m = r.stdout.match(/^\s*Bytes\s+(\d+)\s+(\d+)/m);
        if (m) return { ok: true, rx: Number(m[1]), tx: Number(m[2]), at };
        return { ok: false, rx: 0, tx: 0, at };
      }
      if (process.platform === 'linux') {
        const text = fs.readFileSync('/proc/net/dev', 'utf8');
        let rx = 0;
        let tx = 0;
        for (const line of text.split('\n').slice(2)) {
          const [name, rest] = line.split(':');
          if (!rest || /^\s*lo$/.test(name)) continue;
          const f = rest.trim().split(/\s+/).map(Number);
          rx += f[0] || 0;
          tx += f[8] || 0;
        }
        return { ok: true, rx, tx, at };
      }
      const r = await runExec('netstat', ['-ib'], 4000);
      let rx = 0;
      let tx = 0;
      const seen = new Set();
      for (const line of r.stdout.split('\n').slice(1)) {
        const f = line.trim().split(/\s+/);
        if (f.length < 10 || f[0].startsWith('lo') || seen.has(f[0])) continue;
        seen.add(f[0]);
        rx += Number(f[f.length - 5]) || 0;
        tx += Number(f[f.length - 2]) || 0;
      }
      return { ok: true, rx, tx, at };
    } catch {
      return { ok: false, rx: 0, tx: 0, at };
    }
  });

  // Antwortzeit ins Internet: TCP-Verbindung auf Port 443 (kein ICMP nötig, keine Adminrechte)
  handle('net:ping', async (_event, host) => {
    const target = typeof host === 'string' && /^[\w.-]+$/.test(host) ? host : '1.1.1.1';
    return new Promise((resolve) => {
      const t0 = process.hrtime.bigint();
      const sock = netModule.connect({ host: target, port: 443 });
      const done = (ok) => {
        sock.destroy();
        resolve({ ok, ms: ok ? Math.round(Number(process.hrtime.bigint() - t0) / 1e6) : null });
      };
      sock.setTimeout(3000, () => done(false));
      sock.once('connect', () => done(true));
      sock.once('error', () => done(false));
    });
  });

  // ---- Alexa-Brücke ------------------------------------------------------------------------
  const alexa = createAlexaBridge({
    app,
    onCommand: (cmd) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('alexa:command', cmd);
    }
  });
  handle('alexa:start', () => alexa.start());
  handle('alexa:stop', () => alexa.stop());
  handle('alexa:status', () => alexa.status());
  handle('alexa:sync', (_event, list) => alexa.sync(list));
  app.on('before-quit', () => {
    alexa.stop();
  });

  // ---- Ring ----------------------------------------------------------------------------------
  const ring = createRingBridge({
    app,
    safeStorage,
    emit: (ev) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ring:event', ev);
    }
  });
  let ringReady = ring.autoConnect();
  handle('ring:status', async () => {
    await ringReady;
    return ring.status();
  });
  handle('ring:login', async (_event, opts) => {
    await ringReady;
    const res = await ring.login(opts || {});
    ringReady = Promise.resolve();
    return res;
  });
  handle('ring:logout', () => ring.logout());
  handle('ring:snapshot', (_event, id) => ring.snapshot(id));
  handle('ring:light', (_event, id, on) => ring.light(id, on));
  app.on('before-quit', () => ring.shutdown());

  handle('storage:read', async () => {
    try {
      const file = getStateFilePath();
      if (!fs.existsSync(file)) return null;
      return fs.readFileSync(file, 'utf8');
    } catch {
      return null;
    }
  });

  handle('storage:write', async (_event, jsonStr) => {
    try {
      const file = getStateFilePath();
      fs.writeFileSync(file, String(jsonStr), 'utf8');
      return true;
    } catch {
      return false;
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
