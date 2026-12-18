const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nidoNative', {
  isElectron: true,
  platform: process.platform === 'darwin' ? 'macos' : process.platform === 'win32' ? 'windows' : 'linux',
  windowAction: (action, payload) => ipcRenderer.invoke('window:action', action, payload),
  setCloseToAod: (enabled) => ipcRenderer.invoke('window:setCloseToAod', enabled),
  forceQuit: () => ipcRenderer.invoke('window:forceQuit'),
  onEnterAod: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('os:enter-aod', handler);
    return () => ipcRenderer.removeListener('os:enter-aod', handler);
  },
  getSystemInfo: () => ipcRenderer.invoke('system:info'),
  setBrightness: (value) => ipcRenderer.invoke('system:brightness:set', value),
  getBrightness: () => ipcRenderer.invoke('system:brightness:get'),
  getWifiStatus: () => ipcRenderer.invoke('wifi:status'),
  scanWifi: () => ipcRenderer.invoke('wifi:scan'),
  connectWifi: (ssid, password) => ipcRenderer.invoke('wifi:connect', ssid, password),
  disconnectWifi: () => ipcRenderer.invoke('wifi:disconnect'),
  scanBluetooth: () => ipcRenderer.invoke('bluetooth:scan'),
  openBluetoothSettings: () => ipcRenderer.invoke('bluetooth:openSettings'),
  discoverLan: () => ipcRenderer.invoke('lan:discover'),
  probeIp: (ip) => ipcRenderer.invoke('lan:probe', ip),
  sendUdp: (opts) => ipcRenderer.invoke('udp:send', opts),
  httpRequest: (req) => ipcRenderer.invoke('http:request', req),
  readStorage: () => ipcRenderer.invoke('storage:read'),
  writeStorage: (jsonStr) => ipcRenderer.invoke('storage:write', jsonStr),
  // Bluetooth-Geräteauswahl (siehe select-bluetooth-device in main.cjs)
  onBleDeviceList: (cb) => {
    const list = (_e, devices) => cb(devices);
    const closed = () => cb(null);
    ipcRenderer.on('ble:device-list', list);
    ipcRenderer.on('ble:device-list-closed', closed);
    return () => {
      ipcRenderer.removeListener('ble:device-list', list);
      ipcRenderer.removeListener('ble:device-list-closed', closed);
    };
  },
  chooseBleDevice: (deviceId) => ipcRenderer.invoke('ble:choose', deviceId),
  preferBleDevice: (deviceId) => ipcRenderer.invoke('ble:prefer', deviceId),
  // Internet live
  netCounters: () => ipcRenderer.invoke('net:counters'),
  pingHost: (host) => ipcRenderer.invoke('net:ping', host),
  // Alexa-Brücke
  alexaStart: () => ipcRenderer.invoke('alexa:start'),
  alexaStop: () => ipcRenderer.invoke('alexa:stop'),
  alexaStatus: () => ipcRenderer.invoke('alexa:status'),
  alexaSync: (lights) => ipcRenderer.invoke('alexa:sync', lights),
  onAlexaCommand: (cb) => {
    const h = (_e, cmd) => cb(cmd);
    ipcRenderer.on('alexa:command', h);
    return () => ipcRenderer.removeListener('alexa:command', h);
  },
  // Ring
  ringLogin: (opts) => ipcRenderer.invoke('ring:login', opts),
  ringLogout: () => ipcRenderer.invoke('ring:logout'),
  ringStatus: () => ipcRenderer.invoke('ring:status'),
  ringSnapshot: (id) => ipcRenderer.invoke('ring:snapshot', id),
  ringLight: (id, on) => ipcRenderer.invoke('ring:light', id, on),
  onRingEvent: (cb) => {
    const h = (_e, ev) => cb(ev);
    ipcRenderer.on('ring:event', h);
    return () => ipcRenderer.removeListener('ring:event', h);
  }
});
