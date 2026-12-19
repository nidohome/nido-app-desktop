/**
 * Ring (Klingel & Kameras) für die Desktop-App, über die Community-Bibliothek ring-client-api.
 * - Anmeldung mit E-Mail + Passwort + Zwei-Faktor-Code, danach nur noch mit Refresh-Token
 * - Der Token liegt verschlüsselt (safeStorage) im Benutzerordner der App, nie im Klartext in den Einstellungen
 * - Standbilder, Licht schalten, Klingeln/Bewegung als Ereignis
 */
const path = require('path');
const fs = require('fs');

let ringModule = null;
let restModule = null;
let api = null;
let cameras = [];
let pendingClient = null; // wartet auf den 2FA-Code
let subscriptions = [];
let lastError = '';

// Eine Abhängigkeit (binary-data, für Ring-Video) lädt ihre Teile über einen verschachtelten node_modules-Ordner,
// den der EXE-Packer weglässt. Er liegt deshalb unter resources/binary-data-modules und wird hier eingehängt.
function patchModulePaths() {
  if (!process.resourcesPath) return;
  const extra = path.join(process.resourcesPath, 'binary-data-modules');
  if (!fs.existsSync(extra)) return;
  const Module = require('module');
  const cur = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
  if (cur.includes(extra)) return;
  const appModules = path.join(process.resourcesPath, 'app.asar', 'node_modules');
  process.env.NODE_PATH = [...cur, extra, appModules].join(path.delimiter);
  Module._initPaths();
}

async function load() {
  patchModulePaths();
  if (!ringModule) ringModule = await import('ring-client-api');
  if (!restModule) restModule = await import('ring-client-api/rest-client');
}

function tokenFile(app) {
  return path.join(app.getPath('userData'), 'ring-token.bin');
}

function saveToken(app, safeStorage, token) {
  try {
    const data = safeStorage && safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(token) : Buffer.from(token, 'utf8');
    fs.writeFileSync(tokenFile(app), data);
  } catch {}
}

function readToken(app, safeStorage) {
  try {
    const file = tokenFile(app);
    if (!fs.existsSync(file)) return '';
    const data = fs.readFileSync(file);
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      try {
        return safeStorage.decryptString(data);
      } catch {
        return '';
      }
    }
    return data.toString('utf8');
  } catch {
    return '';
  }
}

function status() {
  return {
    available: true,
    connected: Boolean(api),
    cameras: cameras.map((c) => ({
      id: String(c.id),
      name: c.name,
      kind: c.deviceType || 'camera',
      isDoorbell: Boolean(c.isDoorbot),
      batteryLevel: c.batteryLevel ?? null,
      hasLight: Boolean(c.hasLight)
    })),
    error: lastError || undefined
  };
}

function cleanup() {
  subscriptions.forEach((s) => {
    try {
      s.unsubscribe();
    } catch {}
  });
  subscriptions = [];
  if (api) {
    try {
      api.disconnect();
    } catch {}
  }
  api = null;
  cameras = [];
}

async function connectWithToken(app, safeStorage, token, emit) {
  await load();
  cleanup();
  const { RingApi } = ringModule;
  api = new RingApi({ refreshToken: token, controlCenterDisplayName: 'Nido', avoidSnapshotBatteryDrain: false });
  subscriptions.push(
    api.onRefreshTokenUpdated.subscribe(({ newRefreshToken }) => {
      if (newRefreshToken) saveToken(app, safeStorage, newRefreshToken);
    })
  );
  cameras = await api.getCameras();
  for (const cam of cameras) {
    subscriptions.push(
      cam.onDoorbellPressed.subscribe(() => emit({ cameraId: String(cam.id), cameraName: cam.name, kind: 'ding', at: Date.now() }))
    );
    subscriptions.push(
      cam.onMotionDetected.subscribe((motion) => {
        if (motion) emit({ cameraId: String(cam.id), cameraName: cam.name, kind: 'motion', at: Date.now() });
      })
    );
  }
  lastError = '';
  return status();
}

function createRingBridge({ app, safeStorage, emit }) {
  return {
    /** Beim Start: mit gespeichertem Token verbinden (still, ohne Fehler-Popup) */
    async autoConnect() {
      const token = readToken(app, safeStorage);
      if (!token) return status();
      try {
        return await connectWithToken(app, safeStorage, token, emit);
      } catch (err) {
        cleanup();
        lastError = err && err.message ? `Ring: ${err.message}` : 'Ring nicht erreichbar';
        return status();
      }
    },
    status() {
      return status();
    },
    async login({ email, password, code }) {
      try {
        await load();
        if (code && pendingClient) {
          const auth = await pendingClient.getAuth(String(code).replace(/\s/g, ''));
          pendingClient = null;
          saveToken(app, safeStorage, auth.refresh_token);
          return { ok: true, status: await connectWithToken(app, safeStorage, auth.refresh_token, emit) };
        }
        if (!email || !password) return { ok: false, message: 'E-Mail und Passwort fehlen' };
        const { RingRestClient } = restModule;
        const client = new RingRestClient({ email, password, controlCenterDisplayName: 'Nido' });
        try {
          const auth = await client.getCurrentAuth();
          saveToken(app, safeStorage, auth.refresh_token);
          return { ok: true, status: await connectWithToken(app, safeStorage, auth.refresh_token, emit) };
        } catch (err) {
          if (client.promptFor2fa) {
            pendingClient = client;
            return { ok: false, needsCode: true, message: 'Ring hat dir einen Code geschickt (SMS, E-Mail oder Authenticator). Bitte hier eingeben.' };
          }
          throw err;
        }
      } catch (err) {
        const msg = err && err.message ? err.message : 'Anmeldung fehlgeschlagen';
        const german = /email and password|access_denied/i.test(msg)
          ? 'E-Mail oder Passwort stimmt nicht.'
          : /2fa|verification|code/i.test(msg)
            ? 'Code falsch – bitte nochmal.'
            : /fetch|network|ENOTFOUND|ECONN/i.test(msg)
              ? 'Ring ist gerade nicht erreichbar (Internet?).'
              : msg;
        return { ok: false, needsCode: Boolean(code && pendingClient), message: german };
      }
    },
    async logout() {
      cleanup();
      pendingClient = null;
      try {
        fs.unlinkSync(tokenFile(app));
      } catch {}
      return status();
    },
    async snapshot(cameraId) {
      const cam = cameras.find((c) => String(c.id) === String(cameraId));
      if (!cam) return { ok: false, error: 'Kamera nicht gefunden' };
      try {
        const buf = await cam.getSnapshot();
        return { ok: true, dataUrl: `data:image/jpeg;base64,${Buffer.from(buf).toString('base64')}` };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Kein Bild (Akku-Kameras liefern nur alle paar Minuten eins)' };
      }
    },
    async light(cameraId, on) {
      const cam = cameras.find((c) => String(c.id) === String(cameraId));
      if (!cam) return { ok: false, error: 'Kamera nicht gefunden' };
      try {
        await cam.setLight(Boolean(on));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Licht ging nicht' };
      }
    },
    shutdown() {
      cleanup();
    }
  };
}

module.exports = { createRingBridge };
