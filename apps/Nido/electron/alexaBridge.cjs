/**
 * Alexa-Brücke: Die Desktop-App gibt sich im Heimnetz als (alte) Philips-Hue-Bridge aus.
 * Echo-Geräte finden sie mit „Alexa, suche Geräte“ – ohne Skill, ohne Cloud, ohne Konto.
 * Lampen & Steckdosen aus Nido erscheinen in der Alexa-App als Licht; Befehle kommen hier an
 * und gehen an die Oberfläche, die sie wie einen Tipper ausführt.
 *
 * Wichtig: Echos sprechen die Bridge nur auf Port 80 an. Die Windows-Firewall fragt beim ersten Start nach.
 */
const http = require('http');
const dgram = require('dgram');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SSDP_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;
const HTTP_PORT = 80;

function localIPv4() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const n of list || []) {
      if (n.family === 'IPv4' && !n.internal) candidates.push({ name, address: n.address, mac: n.mac });
    }
  }
  // Private Heimnetz-Adressen bevorzugen, virtuelle Adapter (VirtualBox, WSL, VPN) hinten anstellen
  const score = (c) =>
    (/^192\.168\./.test(c.address) ? 0 : /^10\./.test(c.address) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(c.address) ? 2 : 3) +
    (/virtual|vbox|vmware|wsl|hyper-v|vethernet|tailscale|zerotier|vpn/i.test(c.name) ? 10 : 0);
  candidates.sort((a, b) => score(a) - score(b));
  return candidates[0] || { address: '127.0.0.1', mac: '00:00:00:00:00:00' };
}

function createAlexaBridge({ app, onCommand }) {
  let httpServer = null;
  let ssdp = null;
  let running = false;
  let error = '';
  let lastCommand = '';
  let lights = []; // { id, name, on, bri }
  const idFile = path.join(app.getPath('userData'), 'alexa-ids.json');
  let idMap = {};
  try {
    idMap = JSON.parse(fs.readFileSync(idFile, 'utf8'));
  } catch {}
  let net = localIPv4();
  const serial = crypto.createHash('md5').update(`${os.hostname()}-nido`).digest('hex').slice(0, 12);
  const bridgeId = `${serial.slice(0, 6)}FFFE${serial.slice(6)}`.toUpperCase();
  const uuid = `2f402f80-da50-11e1-9b23-${serial}`;

  // Feste Nummern pro Gerät, damit Alexa ihre Zuordnung nach Neustarts behält
  function hueId(deviceId) {
    if (!idMap[deviceId]) {
      const used = new Set(Object.values(idMap));
      let n = 1;
      while (used.has(String(n))) n++;
      idMap[deviceId] = String(n);
      try {
        fs.writeFileSync(idFile, JSON.stringify(idMap));
      } catch {}
    }
    return idMap[deviceId];
  }
  function byHueId(hid) {
    const devId = Object.keys(idMap).find((k) => idMap[k] === hid);
    return lights.find((l) => l.id === devId);
  }

  function lightJson(l) {
    const hid = hueId(l.id);
    return {
      state: {
        on: Boolean(l.on),
        bri: Math.max(1, Math.min(254, Math.round((l.bri / 100) * 254))),
        alert: 'none',
        mode: 'homeautomation',
        reachable: true
      },
      swupdate: { state: 'noupdates', lastinstall: '2024-01-01T00:00:00' },
      type: 'Dimmable light',
      name: l.name,
      modelid: 'LWB010',
      manufacturername: 'Philips',
      productname: 'Hue white lamp',
      capabilities: { certified: true, control: { mindimlevel: 5000, maxlumen: 806 }, streaming: { renderer: false, proxy: false } },
      config: { archetype: 'classicbulb', function: 'functional', direction: 'omnidirectional' },
      uniqueid: `00:17:88:01:00:${serial.slice(0, 2)}:${serial.slice(2, 4)}:${String(hid).padStart(2, '0')}-0b`,
      swversion: '1.50.2_r30933'
    };
  }

  function allLights() {
    const out = {};
    for (const l of lights) out[hueId(l.id)] = lightJson(l);
    return out;
  }

  function description() {
    return `<?xml version="1.0" encoding="UTF-8" ?>
<root xmlns="urn:schemas-upnp-org:device-1-0">
<specVersion><major>1</major><minor>0</minor></specVersion>
<URLBase>http://${net.address}:${HTTP_PORT}/</URLBase>
<device>
<deviceType>urn:schemas-upnp-org:device:Basic:1</deviceType>
<friendlyName>Nido (${net.address})</friendlyName>
<manufacturer>Royal Philips Electronics</manufacturer>
<manufacturerURL>http://www.philips.com</manufacturerURL>
<modelDescription>Philips hue Personal Wireless Lighting</modelDescription>
<modelName>Philips hue bridge 2012</modelName>
<modelNumber>929000226503</modelNumber>
<modelURL>http://www.meethue.com</modelURL>
<serialNumber>${serial}</serialNumber>
<UDN>uuid:${uuid}</UDN>
<presentationURL>index.html</presentationURL>
</device>
</root>`;
  }

  function send(res, status, body, type = 'application/json') {
    const data = typeof body === 'string' ? body : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(data) });
    res.end(data);
  }

  function handleHttp(req, res) {
    const url = (req.url || '/').split('?')[0];
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 1e5) req.destroy();
    });
    req.on('end', () => {
      if (url === '/description.xml') return send(res, 200, description(), 'text/xml');
      const parts = url.split('/').filter(Boolean); // api, user, lights, id, state
      if (parts[0] !== 'api') return send(res, 404, 'not found', 'text/plain');
      if (parts.length === 1 && req.method === 'POST') {
        return send(res, 200, [{ success: { username: 'nido' + serial } }]);
      }
      if (parts.length === 2) {
        return send(res, 200, {
          lights: allLights(),
          groups: {},
          config: {
            name: 'Nido',
            mac: net.mac,
            bridgeid: bridgeId,
            modelid: 'BSB002',
            apiversion: '1.50.0',
            swversion: '1950207110',
            ipaddress: net.address
          }
        });
      }
      if (parts[2] === 'config') {
        return send(res, 200, { name: 'Nido', bridgeid: bridgeId, modelid: 'BSB002', apiversion: '1.50.0', mac: net.mac });
      }
      if (parts[2] !== 'lights') return send(res, 200, {});
      if (parts.length === 3) return send(res, 200, allLights());
      const light = byHueId(parts[3]);
      if (!light) return send(res, 200, [{ error: { type: 3, address: `/lights/${parts[3]}`, description: 'resource not available' } }]);
      if (parts.length === 4) return send(res, 200, lightJson(light));
      if (parts[4] === 'state' && req.method === 'PUT') {
        let state = {};
        try {
          state = JSON.parse(body || '{}');
        } catch {}
        const cmd = { id: light.id };
        const result = [];
        if (typeof state.on === 'boolean') {
          cmd.on = state.on;
          light.on = state.on;
          result.push({ success: { [`/lights/${parts[3]}/state/on`]: state.on } });
        }
        if (typeof state.bri === 'number') {
          cmd.bri = Math.max(1, Math.min(100, Math.round((state.bri / 254) * 100)));
          light.bri = cmd.bri;
          light.on = true;
          result.push({ success: { [`/lights/${parts[3]}/state/bri`]: state.bri } });
        }
        lastCommand = `${light.name}: ${cmd.on === false ? 'aus' : cmd.bri ? `${cmd.bri} %` : 'an'}`;
        onCommand(cmd);
        return send(res, 200, result);
      }
      return send(res, 200, []);
    });
  }

  function ssdpReply(rinfo, st) {
    const msg = [
      'HTTP/1.1 200 OK',
      `HOST: ${SSDP_ADDR}:${SSDP_PORT}`,
      'CACHE-CONTROL: max-age=100',
      'EXT:',
      `LOCATION: http://${net.address}:${HTTP_PORT}/description.xml`,
      'SERVER: Linux/3.14.0 UPnP/1.0 IpBridge/1.50.0',
      `hue-bridgeid: ${bridgeId}`,
      `ST: ${st}`,
      `USN: uuid:${uuid}::${st}`,
      '',
      ''
    ].join('\r\n');
    const buf = Buffer.from(msg);
    // Echos fragen mehrfach, kurz versetzt antworten
    [0, 300].forEach((delay) =>
      setTimeout(() => {
        if (ssdp) ssdp.send(buf, 0, buf.length, rinfo.port, rinfo.address);
      }, delay)
    );
  }

  function status() {
    return { available: true, running, port: HTTP_PORT, ip: net.address, error: error || undefined, lights: lights.length, lastCommand: lastCommand || undefined };
  }

  async function start() {
    if (running) return status();
    net = localIPv4();
    error = '';
    try {
      await new Promise((resolve, reject) => {
        httpServer = http.createServer(handleHttp);
        httpServer.once('error', reject);
        httpServer.listen(HTTP_PORT, '0.0.0.0', () => {
          httpServer.removeListener('error', reject);
          resolve();
        });
      });
    } catch (err) {
      httpServer = null;
      error =
        err && err.code === 'EADDRINUSE'
          ? 'Port 80 ist belegt (z. B. Skype, IIS oder ein anderer Webserver) – den beenden, dann klappt es.'
          : err && err.code === 'EACCES'
            ? 'Port 80 ist gesperrt – App einmal als Administrator starten oder Firewall-Freigabe erlauben.'
            : `Alexa-Brücke: ${err && err.message ? err.message : 'Start fehlgeschlagen'}`;
      return status();
    }
    try {
      ssdp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      ssdp.on('message', (msg, rinfo) => {
        const text = msg.toString();
        if (!/^M-SEARCH/i.test(text) || !/ssdp:discover/i.test(text)) return;
        const st = (text.match(/^ST:\s*(.+)$/im) || [])[1]?.trim() || '';
        if (/ssdp:all|upnp:rootdevice|urn:schemas-upnp-org:device:basic:1/i.test(st)) {
          ssdpReply(rinfo, /ssdp:all/i.test(st) ? 'urn:schemas-upnp-org:device:basic:1' : st);
        }
      });
      ssdp.on('error', (err) => {
        error = `SSDP: ${err.message}`;
      });
      await new Promise((resolve) => {
        ssdp.bind(SSDP_PORT, () => {
          try {
            ssdp.addMembership(SSDP_ADDR, net.address);
          } catch {
            try {
              ssdp.addMembership(SSDP_ADDR);
            } catch {}
          }
          ssdp.setMulticastTTL(4);
          resolve();
        });
      });
    } catch (err) {
      error = `Suche im Netz nicht möglich: ${err && err.message ? err.message : ''}`;
    }
    running = true;
    return status();
  }

  async function stop() {
    running = false;
    if (httpServer) {
      try {
        httpServer.close();
      } catch {}
      httpServer = null;
    }
    if (ssdp) {
      try {
        ssdp.close();
      } catch {}
      ssdp = null;
    }
    return status();
  }

  function sync(list) {
    if (!Array.isArray(list)) return false;
    lights = list
      .filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string')
      .slice(0, 60)
      .map((l) => ({ id: l.id, name: l.name.slice(0, 32), on: Boolean(l.on), bri: Math.max(1, Math.min(100, Number(l.bri) || 100)) }));
    lights.forEach((l) => hueId(l.id));
    return true;
  }

  return { start, stop, status, sync };
}

module.exports = { createAlexaBridge };
