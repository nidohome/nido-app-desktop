import type { BrandProtocol, DeviceCategory } from '../types/os';

export interface CategoryMeta {
  id: DeviceCategory;
  label: string;
  shortLabel: string;
  accent: string;
}

export interface BrandCatalogItem {
  id: string;
  brand: string;
  category: DeviceCategory;
  protocol: BrandProtocol;
  matterSupported: boolean;
  accent: string;
  defaultPort?: number;
  hint: string;
}

export const CATEGORIES_META: CategoryMeta[] = [
  { id: 'light', label: 'Licht', shortLabel: 'Licht', accent: '#fbbf24' },
  { id: 'door', label: 'Türen & Schlösser', shortLabel: 'Türen', accent: '#34d399' },
  { id: 'camera', label: 'Kameras & Klingeln', shortLabel: 'Kameras', accent: '#38bdf8' },
  { id: 'heating', label: 'Heizungen', shortLabel: 'Heizung', accent: '#fb923c' },
  { id: 'switch', label: 'Schalter & Relais', shortLabel: 'Schalter', accent: '#818cf8' },
  { id: 'plug', label: 'Steckdosen', shortLabel: 'Dosen', accent: '#22d3ee' },
  { id: 'blinds', label: 'Rollos & Vorhänge', shortLabel: 'Rollos', accent: '#a78bfa' },
  { id: 'tv', label: 'Fernseher', shortLabel: 'TV', accent: '#60a5fa' },
  { id: 'vacuum', label: 'Saugroboter', shortLabel: 'Sauger', accent: '#f472b6' },
  { id: 'appliance', label: 'Haushaltsgeräte', shortLabel: 'Haushalt', accent: '#2dd4bf' },
  { id: 'garden', label: 'Garten & Bewässerung', shortLabel: 'Garten', accent: '#4ade80' },
  { id: 'energy', label: 'Energie & Strom', shortLabel: 'Energie', accent: '#facc15' },
  { id: 'sensor', label: 'Sensoren', shortLabel: 'Sensoren', accent: '#93c5fd' },
  { id: 'nas', label: 'Speicher', shortLabel: 'NAS', accent: '#c4b5fd' }
];

export const BRAND_CATALOG: BrandCatalogItem[] = [
  { id: 'matter-universal', brand: 'Universal Matter', category: 'light', protocol: 'matter', matterSupported: true, accent: '#38bdf8', hint: 'Matter 1.3 · Thread / Wi-Fi / Bridge' },

  { id: 'hue', brand: 'Philips Hue', category: 'light', protocol: 'hue', matterSupported: true, accent: '#fbbf24', defaultPort: 80, hint: 'Hue Bridge / Matter' },
  { id: 'hue-ble', brand: 'Philips Hue (Bluetooth)', category: 'light', protocol: 'bluetooth', matterSupported: false, accent: '#fbbf24', hint: 'Ohne Bridge · direkt per Bluetooth (Mac/PC mit Chrome bzw. Desktop-App, Android)' },
  { id: 'nanoleaf', brand: 'Nanoleaf', category: 'light', protocol: 'nanoleaf', matterSupported: true, accent: '#f472b6', defaultPort: 16021, hint: 'Shapes / Lines · Matter over Thread' },
  { id: 'govee', brand: 'Govee', category: 'light', protocol: 'govee-udp', matterSupported: true, accent: '#a855f7', defaultPort: 4003, hint: 'LAN UDP :4003 / Matter' },
  { id: 'wiz', brand: 'WiZ', category: 'light', protocol: 'wiz-udp', matterSupported: true, accent: '#38bdf8', defaultPort: 38899, hint: 'LAN UDP :38899 / Matter' },
  { id: 'ikea', brand: 'IKEA', category: 'light', protocol: 'ikea', matterSupported: true, accent: '#facc15', defaultPort: 8443, hint: 'DIRIGERA Matter Bridge' },
  { id: 'lifx', brand: 'LIFX', category: 'light', protocol: 'lifx', matterSupported: true, accent: '#fb7185', defaultPort: 56700, hint: 'LAN Protocol / Matter' },

  { id: 'nuki', brand: 'Nuki', category: 'door', protocol: 'nuki', matterSupported: true, accent: '#34d399', defaultPort: 8080, hint: 'Smart Lock 4 / Pro · Matter & Bridge' },
  { id: 'aqara-door', brand: 'Aqara', category: 'door', protocol: 'aqara', matterSupported: true, accent: '#38bdf8', hint: 'Smart Lock U200 · Matter over Thread' },
  { id: 'yale', brand: 'Yale', category: 'door', protocol: 'yale', matterSupported: true, accent: '#fbbf24', hint: 'Linus L2 · Matter & BLE' },
  { id: 'tedee', brand: 'tedee', category: 'door', protocol: 'tedee', matterSupported: true, accent: '#60a5fa', hint: 'tedee PRO · Bridge & Matter' },

  { id: 'reolink', brand: 'Reolink', category: 'camera', protocol: 'reolink', matterSupported: false, accent: '#38bdf8', defaultPort: 80, hint: 'RTSP / HTTP Live-Stream' },
  { id: 'aqara-cam', brand: 'Aqara', category: 'camera', protocol: 'aqara', matterSupported: true, accent: '#818cf8', hint: 'G4 Klingel / Camera Hub G3' },
  { id: 'eufy', brand: 'Eufy', category: 'camera', protocol: 'eufy', matterSupported: false, accent: '#22d3ee', hint: 'eufyCam / Video Doorbell' },
  { id: 'arlo', brand: 'Arlo', category: 'camera', protocol: 'arlo', matterSupported: false, accent: '#4ade80', hint: 'Arlo Pro / Essential Stream' },

  { id: 'tado', brand: 'tado°', category: 'heating', protocol: 'tado', matterSupported: true, accent: '#fb923c', hint: 'tado° X · Matter over Thread' },
  { id: 'bosch-heat', brand: 'Bosch', category: 'heating', protocol: 'bosch-heat', matterSupported: true, accent: '#38bdf8', hint: 'Bosch Smart Home Controller II' },
  { id: 'eve-heat', brand: 'Eve', category: 'heating', protocol: 'eve', matterSupported: true, accent: '#34d399', hint: 'Eve Thermo · Matter over Thread' },
  { id: 'homematic', brand: 'Homematic IP', category: 'heating', protocol: 'homematic', matterSupported: false, accent: '#60a5fa', defaultPort: 2010, hint: 'CCU3 / Access Point REST' },

  { id: 'shelly-switch', brand: 'Shelly', category: 'switch', protocol: 'shelly', matterSupported: true, accent: '#38bdf8', defaultPort: 80, hint: 'Gen2/3 RPC & Matter' },
  { id: 'sonoff', brand: 'SONOFF', category: 'switch', protocol: 'sonoff', matterSupported: true, accent: '#f59e0b', defaultPort: 8081, hint: 'LAN DIY :8081 & Matter' },
  { id: 'aqara-switch', brand: 'Aqara', category: 'switch', protocol: 'aqara', matterSupported: true, accent: '#818cf8', hint: 'T2 Relais / Wandschalter · Matter' },

  { id: 'eve-plug', brand: 'Eve', category: 'plug', protocol: 'eve', matterSupported: true, accent: '#22d3ee', hint: 'Eve Energy · Matter & Strommessung' },
  { id: 'shelly-plug', brand: 'Shelly', category: 'plug', protocol: 'shelly', matterSupported: true, accent: '#38bdf8', defaultPort: 80, hint: 'Shelly Plug S · Matter & Power' },
  { id: 'tapo', brand: 'TP-Link Tapo', category: 'plug', protocol: 'tapo', matterSupported: true, accent: '#2dd4bf', hint: 'Tapo P110M · Matter' },
  { id: 'meross', brand: 'Meross', category: 'plug', protocol: 'meross', matterSupported: true, accent: '#60a5fa', hint: 'MSS315 · Matter' },

  { id: 'switchbot', brand: 'SwitchBot', category: 'blinds', protocol: 'switchbot', matterSupported: true, accent: '#fb7185', hint: 'Curtain 3 · Hub 2 Matter / BLE' },
  { id: 'somfy', brand: 'Somfy', category: 'blinds', protocol: 'somfy', matterSupported: false, accent: '#fbbf24', defaultPort: 8443, hint: 'TaHoma Switch Lokale API' },
  { id: 'eve-blinds', brand: 'Eve Motionblinds', category: 'blinds', protocol: 'motionblinds', matterSupported: true, accent: '#a78bfa', hint: 'Matter over Thread' },

  { id: 'samsung-tv', brand: 'Samsung', category: 'tv', protocol: 'samsung-tv', matterSupported: true, accent: '#60a5fa', defaultPort: 8002, hint: 'SmartThings / Tizen LAN & Matter Hub' },
  { id: 'lg-tv', brand: 'LG', category: 'tv', protocol: 'lg-tv', matterSupported: true, accent: '#f472b6', defaultPort: 3000, hint: 'webOS OLED LAN & Matter Hub' },
  { id: 'sony-tv', brand: 'Sony', category: 'tv', protocol: 'sony-tv', matterSupported: false, accent: '#94a3b8', defaultPort: 80, hint: 'BRAVIA IP Control' },
  { id: 'philips-tv', brand: 'Philips', category: 'tv', protocol: 'philips-tv', matterSupported: false, accent: '#38bdf8', defaultPort: 1926, hint: 'Ambilight JointSPACE API' },
  { id: 'tcl-tv', brand: 'TCL', category: 'tv', protocol: 'tcl-tv', matterSupported: false, accent: '#fbbf24', hint: 'Google TV / LAN' },

  { id: 'roborock', brand: 'Roborock', category: 'vacuum', protocol: 'roborock', matterSupported: true, accent: '#f472b6', hint: 'S8 / Saros · Matter 1.2+' },
  { id: 'dreame', brand: 'Dreame', category: 'vacuum', protocol: 'dreame', matterSupported: true, accent: '#a78bfa', hint: 'X40 / L20 Ultra · Matter' },
  { id: 'ecovacs', brand: 'Ecovacs', category: 'vacuum', protocol: 'ecovacs', matterSupported: true, accent: '#38bdf8', hint: 'DEEBOT X5 · Matter' },

  { id: 'bosch-app', brand: 'Bosch', category: 'appliance', protocol: 'homeconnect', matterSupported: false, accent: '#2dd4bf', hint: 'Home Connect' },
  { id: 'siemens-app', brand: 'Siemens', category: 'appliance', protocol: 'homeconnect', matterSupported: false, accent: '#38bdf8', hint: 'Home Connect' },
  { id: 'miele-app', brand: 'Miele', category: 'appliance', protocol: 'miele', matterSupported: false, accent: '#fb7185', hint: 'Miele@home' },
  { id: 'samsung-app', brand: 'Samsung', category: 'appliance', protocol: 'samsung-app', matterSupported: true, accent: '#60a5fa', hint: 'SmartThings / Matter' },
  { id: 'lg-app', brand: 'LG', category: 'appliance', protocol: 'lg-app', matterSupported: true, accent: '#f472b6', hint: 'ThinQ / Matter' },

  { id: 'gardena', brand: 'Gardena', category: 'garden', protocol: 'gardena', matterSupported: false, accent: '#4ade80', hint: 'Gardena smart system' },
  { id: 'eve-aqua', brand: 'Eve Aqua', category: 'garden', protocol: 'eve-aqua', matterSupported: true, accent: '#22d3ee', hint: 'Matter over Thread' },
  { id: 'rainbird', brand: 'Rain Bird', category: 'garden', protocol: 'rainbird', matterSupported: false, accent: '#38bdf8', hint: 'LNK2 WiFi Modul' },

  { id: 'shelly-energy', brand: 'Shelly', category: 'energy', protocol: 'shelly', matterSupported: true, accent: '#facc15', defaultPort: 80, hint: 'Shelly Pro 3EM / Matter' },
  { id: 'homewizard', brand: 'HomeWizard', category: 'energy', protocol: 'homewizard', matterSupported: false, accent: '#38bdf8', defaultPort: 80, hint: 'P1 Meter Lokal API v1' },
  { id: 'ecoflow', brand: 'EcoFlow', category: 'energy', protocol: 'ecoflow', matterSupported: true, accent: '#34d399', hint: 'DELTA / PowerStream · Matter' }
];
