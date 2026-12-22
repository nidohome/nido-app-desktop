import { t, locale } from '@nido/ui/lang';
import { httpRequest } from './nativeBridge';
import type { WeatherData } from '../types/os';

export interface GeocodingCity {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
}

export function describeWeatherCode(code: number): string {
  if (code === 0) return t('Klarer Himmel');
  if (code <= 2) return t('Leicht bewölkt');
  if (code === 3) return t('Bedeckt');
  if (code <= 48) return t('Nebel');
  if (code <= 57) return t('Nieselregen');
  if (code <= 67) return t('Regen');
  if (code <= 77) return t('Schneefall');
  if (code <= 82) return t('Regenschauer');
  if (code <= 86) return t('Schneeschauer');
  if (code >= 95) return t('Gewitter');
  return t('Wechselhaft');
}

function formatDayName(dateStr: string, index: number): string {
  if (index === 0) return t('Heute');
  if (index === 1) return t('Morgen');
  const d = new Date(dateStr);
  return d.toLocaleDateString(locale, { weekday: 'short' });
}

function extractClock(iso?: string, fallback = '07:15'): string {
  if (!iso || !iso.includes('T')) return fallback;
  return iso.split('T')[1].slice(0, 5);
}

export async function fetchWeather(lat: number, lon: number, city: string): Promise<WeatherData | null> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day,snowfall,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility` +
    `&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset` +
    `&timezone=auto&forecast_days=5`;

  const res = await httpRequest({ url, method: 'GET', timeoutMs: 6000 });
  if (!res.ok || !res.data || typeof res.data !== 'object') return null;

  const payload = res.data as {
    current?: {
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      weather_code: number;
      wind_speed_10m: number;
      is_day?: number;
      snowfall?: number;
      cloud_cover?: number;
      wind_direction_10m?: number;
      cloud_cover_low?: number;
      cloud_cover_mid?: number;
      cloud_cover_high?: number;
      visibility?: number;
    };
    elevation?: number;
    hourly?: {
      time: string[];
      temperature_2m: number[];
      weather_code: number[];
    };
    daily?: {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      weather_code: number[];
      sunrise?: string[];
      sunset?: string[];
    };
  };

  if (!payload.current) return null;

  const now = new Date();
  const hourly: WeatherData['hourly'] = [];
  if (payload.hourly?.time) {
    for (let i = 0; i < payload.hourly.time.length && hourly.length < 6; i++) {
      const dt = new Date(payload.hourly.time[i]);
      if (dt.getTime() >= now.getTime() - 1800000) {
        hourly.push({
          time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
          temp: Math.round(payload.hourly.temperature_2m[i]),
          code: payload.hourly.weather_code[i]
        });
      }
    }
  }

  const daily: WeatherData['daily'] = [];
  if (payload.daily?.time) {
    for (let i = 0; i < payload.daily.time.length; i++) {
      daily.push({
        day: formatDayName(payload.daily.time[i], i),
        high: Math.round(payload.daily.temperature_2m_max[i]),
        low: Math.round(payload.daily.temperature_2m_min[i]),
        code: payload.daily.weather_code[i]
      });
    }
  }

  return {
    temp: Math.round(payload.current.temperature_2m),
    feelsLike: Math.round(payload.current.apparent_temperature),
    conditionCode: payload.current.weather_code,
    description: describeWeatherCode(payload.current.weather_code),
    high: daily[0]?.high ?? Math.round(payload.current.temperature_2m + 3),
    low: daily[0]?.low ?? Math.round(payload.current.temperature_2m - 4),
    humidity: Math.round(payload.current.relative_humidity_2m),
    windSpeed: Math.round(payload.current.wind_speed_10m),
    sunrise: extractClock(payload.daily?.sunrise?.[0], '07:45'),
    sunset: extractClock(payload.daily?.sunset?.[0], '16:30'),
    isDay: payload.current.is_day !== 0,
    snowfall: Number(payload.current.snowfall ?? 0),
    cloudCover: Number(payload.current.cloud_cover ?? 25),
    windDir: Number(payload.current.wind_direction_10m ?? 250),
    cloudLow: payload.current.cloud_cover_low ?? undefined,
    cloudMid: payload.current.cloud_cover_mid ?? undefined,
    cloudHigh: payload.current.cloud_cover_high ?? undefined,
    visibility: payload.current.visibility ?? undefined,
    elevation: payload.elevation ?? undefined,
    city,
    hourly,
    daily,
    updatedAt: Date.now()
  };
}

export async function searchCities(query: string): Promise<GeocodingCity[]> {
  if (!query.trim()) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=6&language=de&format=json`;
  const res = await httpRequest({ url, method: 'GET', timeoutMs: 5000 });
  if (!res.ok || !res.data || typeof res.data !== 'object') return [];
  const results = (res.data as { results?: GeocodingCity[] }).results;
  return Array.isArray(results) ? results : [];
}
