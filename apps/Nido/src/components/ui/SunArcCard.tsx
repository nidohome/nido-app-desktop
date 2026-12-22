import { t } from '@nido/ui/lang';
import { clockText } from '@nido/ui/format';
import React, { useEffect, useMemo, useState } from 'react';
import { useOSStore } from '../../store/useOSStore';
import { getMoonIllumination, getMoonPosition, getSunPosition, getSunTimes, compassLabel, formatClock } from '../../services/astro';
import { AnimatedWeatherIcon } from './AnimatedWeatherIcon';

/** Wetter + echter Sonnenbogen vom eigenen Standort */
export const SunArcCard: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { weather, settings } = useOSStore();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const lat = settings.weatherLat;
  const lon = settings.weatherLon;
  const { sunrise, sunset } = useMemo(() => getSunTimes(now, lat, lon), [now, lat, lon]);
  const sun = getSunPosition(now, lat, lon);
  const moon = getMoonPosition(now, lat, lon);
  const moonIll = getMoonIllumination(now);

  // Position der Sonne auf dem Bogen: 0 = Aufgang, 1 = Untergang
  let it = 0.5;
  let daytime = sun.altitude > -0.83;
  if (sunrise && sunset) {
    it = (now.getTime() - sunrise.getTime()) / (sunset.getTime() - sunrise.getTime());
    daytime = it >= 0 && it <= 1;
  }
  const tc = daytime ? Math.max(0, Math.min(1, it)) : 0;
  const W = 260;
  const H = 86;
  const px = 14 + tc * (W - 28);
  const py = H - 10 - Math.sin(tc * Math.PI) * (H - 22);
  const dayLenMin = sunrise && sunset ? Math.round((sunset.getTime() - sunrise.getTime()) / 60000) : null;

  return (
    <div className={`nido-sun-arc-card lg liquid-specular rounded-[28px] p-5 flex flex-col ${className}`}>
      <span className="sheen" aria-hidden style={{ ['--sheen-delay' as string]: '4s' }} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="label-caps">{weather.city || settings.weatherCity}</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-display text-[54px] leading-none text-white tabular-nums">{Math.round(weather.temp)}°</span>
            <span className="text-sm text-white/60">{weather.description}</span>
          </div>
          <div className="text-[11.5px] text-white/45 mt-1 tabular-nums">{t('H {0}° · T {1}° · gefühlt {2}° · {3} % Feuchte', Math.round(weather.high), Math.round(weather.low), Math.round(weather.feelsLike), Math.round(weather.humidity))}</div>
        </div>
        <AnimatedWeatherIcon code={weather.conditionCode} isDay={weather.isDay} className="w-14 h-14 shrink-0" />
      </div>

      <div className="relative mt-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[420px] mx-auto h-auto overflow-visible">
          <defs>
            <linearGradient id="arcGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ff7f5c" stopOpacity="0.6" />
              <stop offset="50%" stopColor="#ffd25e" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#ff7f5c" stopOpacity="0.6" />
            </linearGradient>
            <radialGradient id="sunDot">
              <stop offset="0%" stopColor="#fff6dc" />
              <stop offset="45%" stopColor="#ffd25e" />
              <stop offset="100%" stopColor="#ffb367" stopOpacity="0" />
            </radialGradient>
          </defs>
          <line x1="4" y1={H - 10} x2={W - 4} y2={H - 10} stroke="color-mix(in srgb, var(--ink,#fff) 14%, transparent)" strokeDasharray="2 4" />
          <path
            d={`M 14 ${H - 10} Q ${W / 2} ${-H + 34} ${W - 14} ${H - 10}`}
            fill="none"
            stroke="color-mix(in srgb, var(--ink,#fff) 12%, transparent)"
            strokeWidth="1.5"
            strokeDasharray="3 5"
          />
          {/* zurückgelegter Teil */}
          <path
            d={Array.from({ length: 41 }, (_, i) => {
              const tt = (i / 40) * tc;
              const x = 14 + tt * (W - 28);
              const y = H - 10 - Math.sin(tt * Math.PI) * (H - 22);
              return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
            }).join(' ')}
            fill="none"
            stroke="url(#arcGrad)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {daytime ? (
            <>
              <circle cx={px} cy={py} r="16" fill="url(#sunDot)" opacity="0.8" />
              <circle cx={px} cy={py} r="5.5" fill="#fff3cf" />
            </>
          ) : (
            <text x={W / 2} y={H - 22} textAnchor="middle" fill="color-mix(in srgb, var(--ink,#fff) 45%, transparent)" fontSize="10.5">{t('Sonne unter dem Horizont ({0}°)', Math.round(sun.altitude))}</text>
          )}
        </svg>
        <div className="flex justify-between text-[11px] text-white/55 tabular-nums -mt-1">
          <span>↑ {formatClock(sunrise)}</span>
          {dayLenMin !== null && (
            <span className="text-white/35">{t('{0} h {1} min Tag', Math.floor(dayLenMin / 60), dayLenMin % 60)}</span>
          )}
          <span>↓ {formatClock(sunset)}</span>
        </div>
      </div>

      <div className="mt-auto pt-3 grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-2xl bg-white/[0.05] border border-white/[0.07] px-2.5 py-2">
          <div className="text-white/40">{t('Sonne')}</div>
          <div className="text-white/85 tabular-nums">
            {Math.round(sun.altitude)}° {compassLabel(sun.azimuth)}
          </div>
        </div>
        <div className="rounded-2xl bg-white/[0.05] border border-white/[0.07] px-2.5 py-2">
          <div className="text-white/40">{t('Mond')}</div>
          <div className="text-white/85 tabular-nums">
            {Math.round(moonIll.fraction * 100)} % · {moon.altitude > 0 ? `${Math.round(moon.altitude)}°` : t('unter')}
          </div>
        </div>
        <div className="rounded-2xl bg-white/[0.05] border border-white/[0.07] px-2.5 py-2">
          <div className="text-white/40">{t('Wind')}</div>
          <div className="text-white/85 tabular-nums whitespace-nowrap">
            {Math.round(weather.windSpeed)} km/h
          </div>
        </div>
      </div>

      {weather.hourly.length > 0 && (
        <div className="mt-3 flex justify-between gap-1">
          {weather.hourly.slice(0, 6).map((h) => (
            <div key={h.time} className="flex flex-col items-center gap-0.5 text-[10.5px] text-white/55 tabular-nums">
              <span>{clockText(h.time)}</span>
              <AnimatedWeatherIcon code={h.code} isDay={h.time >= weather.sunrise && h.time < weather.sunset} className="w-5 h-5" />
              <span className="text-white/85">{Math.round(h.temp)}°</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
