import { t } from '@nido/ui/lang';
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
  { id: 'light', label: t('Licht'), shortLabel: t('Licht'), accent: '#fbbf24' },
  { id: 'door', label: t('Türen & Schlösser'), shortLabel: t('Türen'), accent: '#34d399' },
  { id: 'camera', label: t('Kameras & Klingeln'), shortLabel: t('Kameras'), accent: '#38bdf8' },
  { id: 'heating', label: t('Heizungen'), shortLabel: t('Heizung'), accent: '#fb923c' },
  { id: 'switch', label: t('Schalter & Relais'), shortLabel: t('Schalter'), accent: '#818cf8' },
  { id: 'plug', label: t('Steckdosen'), shortLabel: t('Dosen'), accent: '#22d3ee' },
  { id: 'blinds', label: t('Rollos & Vorhänge'), shortLabel: t('Rollos'), accent: '#a78bfa' },
  { id: 'tv', label: t('Fernseher'), shortLabel: 'TV', accent: '#60a5fa' },
  { id: 'vacuum', label: t('Saugroboter'), shortLabel: t('Sauger'), accent: '#f472b6' },
  { id: 'appliance', label: t('Haushaltsgeräte'), shortLabel: t('Haushalt'), accent: '#2dd4bf' },
  { id: 'garden', label: t('Garten & Bewässerung'), shortLabel: t('Garten'), accent: '#4ade80' },
  { id: 'energy', label: t('Energie & Strom'), shortLabel: t('Energie'), accent: '#facc15' },
  { id: 'sensor', label: t('Sensoren'), shortLabel: t('Sensoren'), accent: '#93c5fd' },
  { id: 'nas', label: t('Speicher'), shortLabel: 'NAS', accent: '#c4b5fd' }
];

export const BRAND_CATALOG: BrandCatalogItem[] = [
  { id: 'matter-universal', brand: 'Universal Matter', category: 'light', protocol: 'matter', matterSupported: true, accent: '#38bdf8', hint: t('Matter 1.3 · Thread / Wi-Fi / Bridge') },

  { id: 'hue', brand: 'Philips Hue', category: 'light', protocol: 'hue', matterSupported: true, accent: '#fbbf24', defaultPort: 80, hint: t('Hue Bridge / Matter') },
  { id: 'hue-ble', brand: 'Philips Hue (Bluetooth)', category: 'light', protocol: 'bluetooth', matterSupported: false, accent: '#fbbf24', hint: t('Ohne Bridge · direkt per Bluetooth (Mac/PC mit Chrome bzw. Desktop-App, Android)') },
  { id: 'nanoleaf', brand: 'Nanoleaf', category: 'light', protocol: 'nanoleaf', matterSupported: true, accent: '#f472b6', defaultPort: 16021, hint: t('Shapes / Lines · Matter over Thread') },
  { id: 'govee', brand: 'Govee', category: 'light', protocol: 'govee-udp', matterSupported: true, accent: '#a855f7', defaultPort: 4003, hint: t('LAN UDP :4003 / Matter') },
  { id: 'wiz', brand: 'WiZ', category: 'light', protocol: 'wiz-udp', matterSupported: true, accent: '#38bdf8', defaultPort: 38899, hint: t('LAN UDP :38899 / Matter') },
  { id: 'ikea', brand: 'IKEA', category: 'light', protocol: 'ikea', matterSupported: true, accent: '#facc15', defaultPort: 8443, hint: t('DIRIGERA Matter Bridge') },
  { id: 'lifx', brand: 'LIFX', category: 'light', protocol: 'lifx', matterSupported: true, accent: '#fb7185', defaultPort: 56700, hint: t('LAN Protocol / Matter') },

  { id: 'nuki', brand: 'Nuki', category: 'door', protocol: 'nuki', matterSupported: true, accent: '#34d399', defaultPort: 8080, hint: t('Smart Lock 4 / Pro · Matter & Bridge') },
  { id: 'aqara-door', brand: 'Aqara', category: 'door', protocol: 'aqara', matterSupported: true, accent: '#38bdf8', hint: t('Smart Lock U200 · Matter over Thread') },
  { id: 'yale', brand: 'Yale', category: 'door', protocol: 'yale', matterSupported: true, accent: '#fbbf24', hint: t('Linus L2 · Matter & BLE') },
  { id: 'tedee', brand: 'tedee', category: 'door', protocol: 'tedee', matterSupported: true, accent: '#60a5fa', hint: t('tedee PRO · Bridge & Matter') },

  { id: 'reolink', brand: 'Reolink', category: 'camera', protocol: 'reolink', matterSupported: false, accent: '#38bdf8', defaultPort: 80, hint: t('RTSP / HTTP Live-Stream') },
  { id: 'aqara-cam', brand: 'Aqara', category: 'camera', protocol: 'aqara', matterSupported: true, accent: '#818cf8', hint: t('G4 Klingel / Camera Hub G3') },
  { id: 'eufy', brand: 'Eufy', category: 'camera', protocol: 'eufy', matterSupported: false, accent: '#22d3ee', hint: t('eufyCam / Video Doorbell') },
  { id: 'arlo', brand: 'Arlo', category: 'camera', protocol: 'arlo', matterSupported: false, accent: '#4ade80', hint: t('Arlo Pro / Essential Stream') },

  { id: 'tado', brand: 'tado°', category: 'heating', protocol: 'tado', matterSupported: true, accent: '#fb923c', hint: t('tado° X · Matter over Thread') },
  { id: 'bosch-heat', brand: 'Bosch', category: 'heating', protocol: 'bosch-heat', matterSupported: true, accent: '#38bdf8', hint: t('Bosch Smart Home Controller II') },
  { id: 'eve-heat', brand: 'Eve', category: 'heating', protocol: 'eve', matterSupported: true, accent: '#34d399', hint: t('Eve Thermo · Matter over Thread') },
  { id: 'homematic', brand: 'Homematic IP', category: 'heating', protocol: 'homematic', matterSupported: false, accent: '#60a5fa', defaultPort: 2010, hint: t('CCU3 / Access Point REST') },

  { id: 'shelly-switch', brand: 'Shelly', category: 'switch', protocol: 'shelly', matterSupported: true, accent: '#38bdf8', defaultPort: 80, hint: t('Gen2/3 RPC & Matter') },
  { id: 'sonoff', brand: 'SONOFF', category: 'switch', protocol: 'sonoff', matterSupported: true, accent: '#f59e0b', defaultPort: 8081, hint: t('LAN DIY :8081 & Matter') },
  { id: 'aqara-switch', brand: 'Aqara', category: 'switch', protocol: 'aqara', matterSupported: true, accent: '#818cf8', hint: t('T2 Relais / Wandschalter · Matter') },

  { id: 'eve-plug', brand: 'Eve', category: 'plug', protocol: 'eve', matterSupported: true, accent: '#22d3ee', hint: t('Eve Energy · Matter & Strommessung') },
  { id: 'shelly-plug', brand: 'Shelly', category: 'plug', protocol: 'shelly', matterSupported: true, accent: '#38bdf8', defaultPort: 80, hint: t('Shelly Plug S · Matter & Power') },
  { id: 'tapo', brand: 'TP-Link Tapo', category: 'plug', protocol: 'tapo', matterSupported: true, accent: '#2dd4bf', hint: t('Tapo P110M · Matter') },
  { id: 'meross', brand: 'Meross', category: 'plug', protocol: 'meross', matterSupported: true, accent: '#60a5fa', hint: t('MSS315 · Matter') },

  { id: 'switchbot', brand: 'SwitchBot', category: 'blinds', protocol: 'switchbot', matterSupported: true, accent: '#fb7185', hint: t('Curtain 3 · Hub 2 Matter / BLE') },
  { id: 'somfy', brand: 'Somfy', category: 'blinds', protocol: 'somfy', matterSupported: false, accent: '#fbbf24', defaultPort: 8443, hint: t('TaHoma Switch Lokale API') },
  { id: 'eve-blinds', brand: 'Eve Motionblinds', category: 'blinds', protocol: 'motionblinds', matterSupported: true, accent: '#a78bfa', hint: t('Matter over Thread') },

  { id: 'samsung-tv', brand: 'Samsung', category: 'tv', protocol: 'samsung-tv', matterSupported: true, accent: '#60a5fa', defaultPort: 8002, hint: t('SmartThings / Tizen LAN & Matter Hub') },
  { id: 'lg-tv', brand: 'LG', category: 'tv', protocol: 'lg-tv', matterSupported: true, accent: '#f472b6', defaultPort: 3000, hint: t('webOS OLED LAN & Matter Hub') },
  { id: 'sony-tv', brand: 'Sony', category: 'tv', protocol: 'sony-tv', matterSupported: false, accent: '#94a3b8', defaultPort: 80, hint: t('BRAVIA IP Control') },
  { id: 'philips-tv', brand: 'Philips', category: 'tv', protocol: 'philips-tv', matterSupported: false, accent: '#38bdf8', defaultPort: 1926, hint: t('Ambilight JointSPACE API') },
  { id: 'tcl-tv', brand: 'TCL', category: 'tv', protocol: 'tcl-tv', matterSupported: false, accent: '#fbbf24', hint: t('Google TV / LAN') },

  { id: 'roborock', brand: 'Roborock', category: 'vacuum', protocol: 'roborock', matterSupported: true, accent: '#f472b6', hint: t('S8 / Saros · Matter 1.2+') },
  { id: 'dreame', brand: 'Dreame', category: 'vacuum', protocol: 'dreame', matterSupported: true, accent: '#a78bfa', hint: t('X40 / L20 Ultra · Matter') },
  { id: 'ecovacs', brand: 'Ecovacs', category: 'vacuum', protocol: 'ecovacs', matterSupported: true, accent: '#38bdf8', hint: t('DEEBOT X5 · Matter') },

  { id: 'bosch-app', brand: 'Bosch', category: 'appliance', protocol: 'homeconnect', matterSupported: false, accent: '#2dd4bf', hint: t('Home Connect') },
  { id: 'siemens-app', brand: 'Siemens', category: 'appliance', protocol: 'homeconnect', matterSupported: false, accent: '#38bdf8', hint: t('Home Connect') },
  { id: 'miele-app', brand: 'Miele', category: 'appliance', protocol: 'miele', matterSupported: false, accent: '#fb7185', hint: 'Miele@home' },
  { id: 'samsung-app', brand: 'Samsung', category: 'appliance', protocol: 'samsung-app', matterSupported: true, accent: '#60a5fa', hint: t('SmartThings / Matter') },
  { id: 'lg-app', brand: 'LG', category: 'appliance', protocol: 'lg-app', matterSupported: true, accent: '#f472b6', hint: t('ThinQ / Matter') },

  { id: 'gardena', brand: 'Gardena', category: 'garden', protocol: 'gardena', matterSupported: false, accent: '#4ade80', hint: t('Gardena smart system') },
  { id: 'eve-aqua', brand: 'Eve Aqua', category: 'garden', protocol: 'eve-aqua', matterSupported: true, accent: '#22d3ee', hint: t('Matter over Thread') },
  { id: 'rainbird', brand: 'Rain Bird', category: 'garden', protocol: 'rainbird', matterSupported: false, accent: '#38bdf8', hint: t('LNK2 WiFi Modul') },

  { id: 'shelly-energy', brand: 'Shelly', category: 'energy', protocol: 'shelly', matterSupported: true, accent: '#facc15', defaultPort: 80, hint: t('Shelly Pro 3EM / Matter') },
  { id: 'homewizard', brand: 'HomeWizard', category: 'energy', protocol: 'homewizard', matterSupported: false, accent: '#38bdf8', defaultPort: 80, hint: t('P1 Meter Lokal API v1') },
  { id: 'ecoflow', brand: 'EcoFlow', category: 'energy', protocol: 'ecoflow', matterSupported: true, accent: '#34d399', hint: t('DELTA / PowerStream · Matter') }
];
