import { t } from '@nido/ui/lang';
import { clockText } from '@nido/ui/format';
import React, { useMemo, useState } from 'react';
import { Droplets, MapPin, RefreshCw, Search, Sunrise, Sunset, Wind, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useOSStore } from '../../store/useOSStore';
import { AnimatedWeatherIcon } from '../ui/AnimatedWeatherIcon';
import { MoonPhaseDisc } from '../ui/MoonPhaseDisc';
import { getMoonInfo } from '../../services/moonService';
import * as weatherService from '../../services/weatherService';

const QUICK_CITIES = [
  { name: t('Berlin'), lat: 52.52, lon: 13.405 },
  { name: t('München'), lat: 48.137, lon: 11.576 },
  { name: t('Hamburg'), lat: 53.551, lon: 9.993 },
  { name: t('Köln'), lat: 50.937, lon: 6.96 },
  { name: t('Wien'), lat: 48.208, lon: 16.373 },
  { name: t('Zürich'), lat: 47.376, lon: 8.541 }
];

export const WeatherWidget: React.FC = () => {
  const { weather, refreshWeather, updateSettings } = useOSStore();
  const [open, setOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [citySearchOpen, setCitySearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<weatherService.GeocodingCity[]>([]);
  const moonInfo = useMemo(() => getMoonInfo(), [weather.updatedAt]);

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setSpinning(true);
    await refreshWeather();
    setTimeout(() => setSpinning(false), 500);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = await weatherService.searchCities(query);
    setResults(list);
  };

  const selectCity = (name: string, lat: number, lon: number) => {
    updateSettings({ weatherCity: name, weatherLat: lat, weatherLon: lon });
    refreshWeather(lat, lon, name);
    setCitySearchOpen(false);
    setResults([]);
    setQuery('');
  };

  return (
    <div className="nido-weather-widget relative electron-no-drag">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="absolute bottom-full left-0 mb-3 w-80 sm:w-[410px] liquid-glass-strong liquid-specular rounded-3xl p-4 text-white z-50"
          >
            <div className="flex items-start justify-between mb-3">
              <div>
                <button
                  onClick={() => setCitySearchOpen((v) => !v)}
                  className="text-xs uppercase tracking-widest text-sky-300 font-medium flex items-center gap-1.5 hover:text-sky-100 transition"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{weather.city}</span>
                  <span className="text-[10px] text-white/45 normal-case">{t('(Stadt ändern)')}</span>
                </button>
                <div className="flex items-center gap-3 mt-1.5">
                  <AnimatedWeatherIcon code={weather.conditionCode} isDay={weather.isDay} className="w-12 h-12" />
                  <div>
                    <div className="text-3xl font-semibold leading-none tabular-nums">{weather.temp}°C</div>
                    <div className="text-xs text-white/75 mt-1">{weather.description}</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleRefresh}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${spinning ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {citySearchOpen && (
              <div className="mb-3 rounded-2xl bg-white/6 border border-white/15 p-3 space-y-2.5">
                <form onSubmit={handleSearch} className="flex gap-1.5">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('Stadt suchen...')}
                    className="flex-1 rounded-xl bg-black/35 border border-white/15 px-3 py-1.5 text-xs text-white outline-none focus:border-sky-300/60"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-sky-400/25 border border-sky-300/40 text-xs flex items-center gap-1"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </form>

                {results.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto no-scrollbar">
                    {results.map((c, idx) => (
                      <button
                        key={idx}
                        onClick={() => selectCity(c.name, c.latitude, c.longitude)}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl bg-white/6 hover:bg-white/15 text-xs"
                      >
                        {c.name} {c.admin1 ? `(${c.admin1}, ${c.country})` : `(${c.country})`}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CITIES.map((qc) => (
                    <button
                      key={qc.name}
                      onClick={() => selectCity(qc.name, qc.lat, qc.lon)}
                      className={`px-2.5 py-1 rounded-full text-[11px] border transition ${
                        weather.city === qc.name
                          ? 'bg-sky-400/30 border-sky-300/55 text-white'
                          : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/12'
                      }`}
                    >
                      {qc.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 mb-3 text-xs">
              <div className="rounded-2xl bg-white/6 px-3 py-2 border border-white/10">
                <div className="text-white/50 text-[10px]">{t('Gefühlt')}</div>
                <div className="font-semibold mt-0.5 tabular-nums">{weather.feelsLike}°C</div>
              </div>
              <div className="rounded-2xl bg-white/6 px-3 py-2 border border-white/10">
                <div className="text-white/50 text-[10px] flex items-center gap-1">
                  <Droplets className="w-3 h-3 text-sky-300" />{' '}{t('Feuchte')}</div>
                <div className="font-semibold mt-0.5 tabular-nums">{weather.humidity}%</div>
              </div>
              <div className="rounded-2xl bg-white/6 px-3 py-2 border border-white/10">
                <div className="text-white/50 text-[10px] flex items-center gap-1">
                  <Wind className="w-3 h-3 text-cyan-300" />{' '}{t('Wind')}</div>
                <div className="font-semibold mt-0.5 tabular-nums">{weather.windSpeed} km/h</div>
              </div>
            </div>

            <div className="mb-3 px-3.5 py-2.5 rounded-2xl bg-white/6 border border-white/12 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <MoonPhaseDisc phase={moonInfo.phase} size={26} />
                <div>
                  <div className="font-semibold text-white">{moonInfo.name}</div>
                  <div className="text-[10px] text-white/55">{t('Mondtag {0} · Beleuchtung {1}%', moonInfo.ageDays, moonInfo.illuminationPct)}</div>
                </div>
              </div>
            </div>

            {weather.hourly.length > 0 && (
              <div className="grid grid-cols-6 gap-1.5 mb-3">
                {weather.hourly.map((h, i) => (
                  <div
                    key={i}
                    className="rounded-2xl bg-white/6 border border-white/10 py-2 flex flex-col items-center gap-1"
                  >
                    <span className="text-[10px] text-white/60 tabular-nums">{clockText(h.time)}</span>
                    <AnimatedWeatherIcon code={h.code} isDay={h.time >= weather.sunrise && h.time < weather.sunset} className="w-6 h-6" />
                    <span className="text-xs font-semibold tabular-nums">{h.temp}°</span>
                  </div>
                ))}
              </div>
            )}

            {weather.daily.length > 0 && (
              <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                {weather.daily.slice(0, 4).map((d, i) => (
                  <div key={i} className="flex items-center justify-between text-xs px-1">
                    <span className="w-16 text-white/80 font-medium">{d.day}</span>
                    <AnimatedWeatherIcon code={d.code} isDay={true} className="w-5 h-5" />
                    <div className="flex items-center gap-2 font-medium tabular-nums">
                      <span className="text-white/50">{d.low}°</span>
                      <div className="w-14 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-sky-400 to-amber-300" />
                      </div>
                      <span>{d.high}°</span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between text-[11px] text-white/55 pt-1 px-1 tabular-nums">
                  <span className="flex items-center gap-1">
                    <Sunrise className="w-3.5 h-3.5 text-amber-300" /> {clockText(weather.sunrise)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Sunset className="w-3.5 h-3.5 text-orange-300" /> {clockText(weather.sunset)}
                  </span>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setOpen((v) => !v)}
        className="liquid-glass-pill liquid-specular rounded-2xl px-3.5 py-2 flex items-center gap-2.5 transition active:scale-95"
      >
        <AnimatedWeatherIcon code={weather.conditionCode} isDay={weather.isDay} className="w-7 h-7 shrink-0" />
        <div className="text-left leading-tight">
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold text-white tabular-nums">{weather.temp}°C</span>
            <span className="text-[11px] text-sky-200 hidden sm:inline font-medium">{weather.city}</span>
          </div>
          <div className="text-[10px] text-white/65 truncate max-w-[110px]">{weather.description}</div>
        </div>
      </button>
    </div>
  );
};
