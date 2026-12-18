const dgram = require('dgram');

function classifySsdp(headers, ip) {
  const joined = `${headers.server || ''} ${headers.st || ''} ${headers.usn || ''} ${headers.location || ''}`.toLowerCase();
  if (joined.includes('hue') || joined.includes('philips')) {
    return { brand: 'Philips Hue', category: 'light', protocol: 'hue', model: 'Hue Bridge / TV', matterReady: true };
  }
  if (joined.includes('nanoleaf')) {
    return { brand: 'Nanoleaf', category: 'light', protocol: 'nanoleaf', model: 'Nanoleaf Controller', matterReady: true };
  }
  if (joined.includes('shelly')) {
    return { brand: 'Shelly', category: 'switch', protocol: 'shelly', model: 'Shelly Smart Relay', matterReady: true };
  }
  if (joined.includes('samsung')) {
    return { brand: 'Samsung', category: 'tv', protocol: 'samsung-tv', model: 'Samsung Smart TV', matterReady: false };
  }
  if (joined.includes('webos') || joined.includes('lge') || joined.includes('lg ')) {
    return { brand: 'LG', category: 'tv', protocol: 'lg-tv', model: 'LG webOS TV', matterReady: false };
  }
  if (joined.includes('bravia') || joined.includes('sony')) {
    return { brand: 'Sony', category: 'tv', protocol: 'sony-tv', model: 'Sony Bravia', matterReady: false };
  }
  if (joined.includes('tcl')) {
    return { brand: 'TCL', category: 'tv', protocol: 'tcl-tv', model: 'TCL Smart TV', matterReady: false };
  }
  if (joined.includes('reolink')) {
    return { brand: 'Reolink', category: 'camera', protocol: 'reolink', model: 'Reolink IP Kamera', matterReady: false };
  }
  if (joined.includes('eufy')) {
    return { brand: 'Eufy', category: 'camera', protocol: 'eufy', model: 'Eufy HomeBase / Cam', matterReady: false };
  }
  if (joined.includes('sonos')) {
    return { brand: 'Sonos', category: 'tv', protocol: 'http', model: 'Sonos Speaker', matterReady: false };
  }
  return { brand: 'LAN Gerät', category: 'switch', protocol: 'http', model: headers.server || `UPnP (${ip})`, matterReady: false };
}

function parseSsdpResponse(msg) {
  const lines = msg.split(/\r?\n/);
  const headers = {};
  for (let i = 1; i < lines.length; i++) {
    const idx = lines[i].indexOf(':');
    if (idx === -1) continue;
    const k = lines[i].slice(0, idx).trim().toLowerCase();
    const v = lines[i].slice(idx + 1).trim();
    headers[k] = v;
  }
  return headers;
}

function buildMdnsQuery(serviceName) {
  const parts = serviceName.split('.').filter(Boolean);
  const labelBytes = [];
  for (const p of parts) {
    const b = Buffer.from(p, 'utf8');
    labelBytes.push(Buffer.from([b.length]), b);
  }
  labelBytes.push(Buffer.from([0]));
  const header = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const tail = Buffer.from([0x00, 0x0c, 0x00, 0x01]);
  return Buffer.concat([header, ...labelBytes, tail]);
}

function classifyMdnsText(text, ip) {
  const lower = text.toLowerCase();
  if (lower.includes('_matterc') || lower.includes('_matter')) {
    return { brand: 'Matter', category: 'light', protocol: 'matter', model: `Matter Node (${ip})`, matterReady: true };
  }
  if (lower.includes('_meshcop')) {
    return { brand: 'Thread Router', category: 'switch', protocol: 'matter', model: `Thread Border Router (${ip})`, matterReady: true };
  }
  if (lower.includes('_hue')) return { brand: 'Philips Hue', category: 'light', protocol: 'hue', model: 'Hue Bridge', matterReady: true };
  if (lower.includes('_nanoleaf') || lower.includes('nanoleaf')) return { brand: 'Nanoleaf', category: 'light', protocol: 'nanoleaf', model: 'Nanoleaf Panels', matterReady: true };
  if (lower.includes('_shelly') || lower.includes('shelly')) return { brand: 'Shelly', category: 'switch', protocol: 'shelly', model: 'Shelly Gerät', matterReady: true };
  if (lower.includes('_wiz') || lower.includes('wiz')) return { brand: 'WiZ', category: 'light', protocol: 'wiz-udp', model: 'WiZ Lampe', matterReady: true };
  if (lower.includes('aqara') || lower.includes('lumi')) return { brand: 'Aqara', category: 'switch', protocol: 'aqara', model: 'Aqara Hub', matterReady: true };
  if (lower.includes('nuki')) return { brand: 'Nuki', category: 'door', protocol: 'nuki', model: 'Nuki Bridge / Lock', matterReady: true };
  if (lower.includes('tedee')) return { brand: 'tedee', category: 'door', protocol: 'tedee', model: 'tedee Bridge / Lock', matterReady: true };
  if (lower.includes('tado')) return { brand: 'tado°', category: 'heating', protocol: 'tado', model: 'tado° Internet Bridge', matterReady: true };
  if (lower.includes('homewizard')) return { brand: 'HomeWizard', category: 'energy', protocol: 'homewizard', model: 'HomeWizard P1', matterReady: false };
  if (lower.includes('ecoflow')) return { brand: 'EcoFlow', category: 'energy', protocol: 'ecoflow', model: 'EcoFlow PowerStation', matterReady: true };
  if (lower.includes('roborock')) return { brand: 'Roborock', category: 'vacuum', protocol: 'roborock', model: 'Roborock Saugroboter', matterReady: true };
  if (lower.includes('_googlecast')) return { brand: 'Sony', category: 'tv', protocol: 'sony-tv', model: `Cast Display (${ip})`, matterReady: false };
  if (lower.includes('_hap')) return { brand: 'Eve', category: 'plug', protocol: 'eve', model: `HomeKit / Matter (${ip})`, matterReady: true };
  return { brand: 'mDNS Gerät', category: 'switch', protocol: 'http', model: `mDNS Gerät (${ip})`, matterReady: false };
}

function discoverLocalDevices(timeoutMs = 2300) {
  return new Promise((resolve) => {
    const found = new Map();
    const sockets = [];

    const addEntry = (entry) => {
      const key = `${entry.ip}-${entry.brand}`;
      if (!found.has(key)) found.set(key, entry);
    };

    try {
      const ssdp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sockets.push(ssdp);
      ssdp.on('message', (msg, rinfo) => {
        const headers = parseSsdpResponse(msg.toString('utf8'));
        const info = classifySsdp(headers, rinfo.address);
        addEntry({
          id: `ssdp-${rinfo.address}`,
          name: `${info.brand} (${rinfo.address})`,
          ip: rinfo.address,
          brand: info.brand,
          category: info.category,
          protocol: info.protocol,
          model: info.model,
          source: 'ssdp',
          matterReady: info.matterReady
        });
      });
      ssdp.on('error', () => {});
      ssdp.bind(() => {
        try {
          ssdp.setBroadcast(true);
          const query = Buffer.from(
            'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ssdp:all\r\n\r\n'
          );
          ssdp.send(query, 0, query.length, 1900, '239.255.255.250');
        } catch {}
      });
    } catch {}

    try {
      const mdns = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sockets.push(mdns);
      mdns.on('message', (msg, rinfo) => {
        const rawText = msg.toString('latin1').replace(/[^\x20-\x7E]/g, ' ');
        const info = classifyMdnsText(rawText, rinfo.address);
        addEntry({
          id: `mdns-${rinfo.address}-${info.protocol}`,
          name: `${info.brand} (${rinfo.address})`,
          ip: rinfo.address,
          brand: info.brand,
          category: info.category,
          protocol: info.protocol,
          model: info.model,
          source: 'mdns',
          matterReady: info.matterReady
        });
      });
      mdns.on('error', () => {});
      mdns.bind(() => {
        try {
          const services = [
            '_matter._tcp.local',
            '_matterc._udp.local',
            '_meshcop._udp.local',
            '_hap._tcp.local',
            '_hue._tcp.local',
            '_shelly._tcp.local',
            '_wiz._udp.local',
            '_googlecast._tcp.local'
          ];
          for (const svc of services) {
            const pkt = buildMdnsQuery(svc);
            mdns.send(pkt, 0, pkt.length, 5353, '224.0.0.251');
          }
        } catch {}
      });
    } catch {}

    try {
      const wiz = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sockets.push(wiz);
      wiz.on('message', (_msg, rinfo) => {
        addEntry({
          id: `wiz-${rinfo.address}`,
          name: `WiZ Lampe (${rinfo.address})`,
          ip: rinfo.address,
          brand: 'WiZ',
          category: 'light',
          protocol: 'wiz-udp',
          model: 'WiZ Smart Bulb',
          source: 'udp',
          matterReady: true
        });
      });
      wiz.on('error', () => {});
      wiz.bind(() => {
        try {
          wiz.setBroadcast(true);
          const probe = Buffer.from('{"method":"getPilot","params":{}}');
          wiz.send(probe, 0, probe.length, 38899, '255.255.255.255');
        } catch {}
      });
    } catch {}

    try {
      const govee = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sockets.push(govee);
      govee.on('message', (_msg, rinfo) => {
        addEntry({
          id: `govee-${rinfo.address}`,
          name: `Govee LED (${rinfo.address})`,
          ip: rinfo.address,
          brand: 'Govee',
          category: 'light',
          protocol: 'govee-udp',
          model: 'Govee LAN RGBIC',
          source: 'udp',
          matterReady: true
        });
      });
      govee.on('error', () => {});
      govee.bind(() => {
        try {
          const probe = Buffer.from('{"msg":{"cmd":"scan","data":{"account_topic":"reserve"}}}');
          govee.send(probe, 0, probe.length, 4001, '239.255.255.250');
        } catch {}
      });
    } catch {}

    setTimeout(() => {
      for (const s of sockets) {
        try {
          s.close();
        } catch {}
      }
      resolve(Array.from(found.values()));
    }, timeoutMs);
  });
}

async function fetchJsonProbe(url, timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { ok: res.ok, status: res.status, text, json };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function probeWizUdp(ip, timeoutMs = 1100) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket('udp4');
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      try {
        sock.close();
      } catch {}
      resolve(val);
    };
    sock.on('message', () => {
      finish({
        brand: 'WiZ',
        category: 'light',
        protocol: 'wiz-udp',
        name: `WiZ Lampe (${ip})`,
        matterReady: true
      });
    });
    sock.on('error', () => finish(null));
    const pkt = Buffer.from('{"method":"getPilot","params":{}}');
    sock.send(pkt, 0, pkt.length, 38899, ip);
    setTimeout(() => finish(null), timeoutMs);
  });
}

async function probeDeviceByIp(rawIp) {
  const ip = String(rawIp || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (!ip) return null;

  const checks = [
    fetchJsonProbe(`http://${ip}/api/config`).then((r) => {
      if (r && r.json && (r.json.bridgeid || String(r.json.name || '').toLowerCase().includes('hue'))) {
        return { brand: 'Philips Hue', category: 'light', protocol: 'hue', name: r.json.name || 'Philips Hue Bridge', matterReady: true };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}/rpc/Shelly.GetDeviceInfo`).then((r) => {
      if (r && r.json && (r.json.id || r.json.model)) {
        const model = String(r.json.model || r.json.app || '').toLowerCase();
        const category = model.includes('em') ? 'energy' : model.includes('plug') ? 'plug' : model.includes('cover') ? 'blinds' : 'switch';
        return { brand: 'Shelly', category, protocol: 'shelly', name: r.json.name || `Shelly ${r.json.model || ''}`.trim(), matterReady: true };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}/shelly`).then((r) => {
      if (r && r.json && r.json.type) {
        const t = String(r.json.type).toLowerCase();
        const category = t.includes('em') ? 'energy' : t.includes('plug') ? 'plug' : 'switch';
        return { brand: 'Shelly', category, protocol: 'shelly', name: `Shelly ${r.json.type}`, matterReady: true };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}/api/v1/data`).then((r) => {
      if (r && r.json && (r.json.active_power_w !== undefined || r.json.smr_version !== undefined)) {
        return { brand: 'HomeWizard', category: 'energy', protocol: 'homewizard', name: 'HomeWizard Energy Meter', matterReady: false };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}:8080/info`).then((r) => {
      if (r && (r.status === 401 || (r.json && r.json.bridgeType !== undefined))) {
        return { brand: 'Nuki', category: 'door', protocol: 'nuki', name: 'Nuki Smart Lock Bridge', matterReady: true };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}:16021/api/v1/`).then((r) => {
      if (r && (r.status === 401 || r.status === 403 || r.ok)) {
        return { brand: 'Nanoleaf', category: 'light', protocol: 'nanoleaf', name: 'Nanoleaf Light Panels', matterReady: true };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}:8081/zeroconf/info`).then((r) => {
      if (r && (r.ok || r.status === 405)) {
        return { brand: 'SONOFF', category: 'switch', protocol: 'sonoff', name: 'SONOFF Smart Switch', matterReady: true };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}:1925/6/system`).then((r) => {
      if (r && r.json && r.json.name) {
        return { brand: 'Philips', category: 'tv', protocol: 'philips-tv', name: r.json.name, matterReady: false };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}:8001/api/v2/`).then((r) => {
      if (r && r.json && r.json.device) {
        return { brand: 'Samsung', category: 'tv', protocol: 'samsung-tv', name: r.json.device.name || 'Samsung Smart TV', matterReady: true };
      }
      return null;
    }),
    fetchJsonProbe(`http://${ip}/cgi-bin/api.cgi`).then((r) => {
      if (r && r.text && r.text.toLowerCase().includes('reolink')) {
        return { brand: 'Reolink', category: 'camera', protocol: 'reolink', name: 'Reolink IP Kamera', matterReady: false };
      }
      return null;
    }),
    probeWizUdp(ip)
  ];

  const results = await Promise.all(checks);
  return results.find(Boolean) || null;
}

function sendUdpJson({ host, port, payload }) {
  return new Promise((resolve) => {
    if (!host || !port) {
      resolve({ ok: false, error: 'Host oder Port fehlt' });
      return;
    }
    const client = dgram.createSocket('udp4');
    const data = Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload));
    client.send(data, 0, data.length, Number(port), String(host), (err) => {
      try {
        client.close();
      } catch {}
      resolve({ ok: !err, error: err ? err.message : undefined });
    });
  });
}

module.exports = { discoverLocalDevices, probeDeviceByIp, sendUdpJson };
