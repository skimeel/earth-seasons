import { CITIES } from '../data/cities';
import type {
  AstronomySnapshot,
  CityConfig,
  CitySnapshot,
  ClimateBandSpec,
  DaylightPhase,
  SnapMarker,
  TiltAngle,
} from '../types';

const DAYS_IN_YEAR = 365;
const HOURS_IN_DAY = 24;
const MINUTES_IN_DAY = HOURS_IN_DAY * 60;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const REF_YEAR_START_MS = Date.UTC(2026, 0, 1);
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const DEFAULT_DAY_OF_YEAR = 354.44;
export const DEFAULT_UTC_HOURS = 5.5;

const TIME_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat | null>();

export const SNAP_MARKERS: readonly SnapMarker[] = [
  {
    id: 'mar-equinox',
    label: 'March Equinox',
    shortLabel: 'Mar',
    dateLabel: 'Mar 20',
    dayOfYear: 78.4,
    eclipticLonDeg: 0,
  },
  {
    id: 'jun-solstice',
    label: 'June Solstice',
    shortLabel: 'Jun',
    dateLabel: 'Jun 21',
    dayOfYear: 171.08,
    eclipticLonDeg: 90,
  },
  {
    id: 'sep-equinox',
    label: 'September Equinox',
    shortLabel: 'Sep',
    dateLabel: 'Sep 22',
    dayOfYear: 264.68,
    eclipticLonDeg: 180,
  },
  {
    id: 'dec-solstice',
    label: 'December Solstice',
    shortLabel: 'Dec',
    dateLabel: 'Dec 21',
    dayOfYear: 354.44,
    eclipticLonDeg: 270,
  },
];

export function normalizeDayOfYear(day: number): number {
  if (!Number.isFinite(day)) {
    return 0;
  }
  if (day >= 0 && day < DAYS_IN_YEAR) {
    return day === 0 ? 0 : day;
  }
  return ((day % DAYS_IN_YEAR) + DAYS_IN_YEAR) % DAYS_IN_YEAR;
}

export function normalizeUtcHours(hours: number): number {
  if (!Number.isFinite(hours)) {
    return 0;
  }
  if (hours >= 0 && hours < HOURS_IN_DAY) {
    return hours === 0 ? 0 : hours;
  }
  const wrapped = ((hours % HOURS_IN_DAY) + HOURS_IN_DAY) % HOURS_IN_DAY;
  return wrapped === HOURS_IN_DAY || wrapped === 0 ? 0 : wrapped;
}

export function formatUtcHours(utcHours: number): string {
  const normalized = normalizeUtcHours(utcHours);
  const totalMinutes = Math.round(normalized * 60) % MINUTES_IN_DAY;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} UTC`;
}

export function getEclipticLongitudeDeg(dayOfYear: number): number {
  const d = normalizeDayOfYear(dayOfYear);
  const M = ((2 * Math.PI) / DAYS_IN_YEAR) * (d - 2);
  const lon = 282.8 + M * RAD_TO_DEG + 2 * 0.0167 * Math.sin(M) * RAD_TO_DEG;
  return ((lon % 360) + 360) % 360;
}

export function getSolarDeclinationDeg(dayOfYear: number, tiltDeg: TiltAngle): number {
  const lonRad = getEclipticLongitudeDeg(dayOfYear) * DEG_TO_RAD;
  const tiltRad = tiltDeg * DEG_TO_RAD;
  return Math.asin(Math.sin(tiltRad) * Math.sin(lonRad)) * RAD_TO_DEG;
}

export function getSignedNoonSunAngleDeg(latDeg: number, declinationDeg: number): number {
  return Math.min(90, 90 - Math.abs(latDeg - declinationDeg));
}

export function getNoonSunAngleDeg(latDeg: number, declinationDeg: number): number {
  return Math.max(0, getSignedNoonSunAngleDeg(latDeg, declinationDeg));
}

export function formatNoonSunAngle(signedAngleDeg: number): string {
  if (signedAngleDeg < -0.05) {
    return `${Math.abs(signedAngleDeg).toFixed(1)}° below horizon`;
  }
  const nonNegative = Math.max(0, signedAngleDeg) || 0;
  return `${nonNegative.toFixed(1)}°`;
}

export function getLiveSolarElevationDeg(
  latDeg: number,
  lonDeg: number,
  declinationDeg: number,
  utcHours: number,
): number {
  const normalizedUtc = normalizeUtcHours(utcHours);
  const solarHours = normalizedUtc + lonDeg / 15;
  const hourAngleRad = (solarHours - 12) * 15 * DEG_TO_RAD;
  const latRad = latDeg * DEG_TO_RAD;
  const decRad = declinationDeg * DEG_TO_RAD;
  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourAngleRad);
  const clamped = Math.max(-1, Math.min(1, sinAlt));
  return Math.asin(clamped) * RAD_TO_DEG;
}

export function getDaylightPhase(sunAltDeg: number): DaylightPhase {
  if (sunAltDeg >= 0) {
    return 'day';
  }
  if (sunAltDeg >= -6) {
    return 'twilight';
  }
  return 'night';
}

function getTimeFormatter(ianaTz: string): Intl.DateTimeFormat | null {
  if (TIME_FORMATTER_CACHE.has(ianaTz)) {
    return TIME_FORMATTER_CACHE.get(ianaTz) ?? null;
  }
  try {
    const formatter = new Intl.DateTimeFormat('en-AU', {
      timeZone: ianaTz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'short',
    });
    TIME_FORMATTER_CACHE.set(ianaTz, formatter);
    return formatter;
  } catch {
    TIME_FORMATTER_CACHE.set(ianaTz, null);
    return null;
  }
}

export function formatCityLocalTime(
  dayOfYear: number,
  utcHours: number,
  ianaTz: string,
  fallbackLonDeg?: number,
): { time: string; tzShort: string } {
  const normalizedDay = normalizeDayOfYear(dayOfYear);
  const normalizedUtc = normalizeUtcHours(utcHours);
  const totalUtcMinutes = Math.round(normalizedUtc * 60) % MINUTES_IN_DAY;
  const formatter = getTimeFormatter(ianaTz);

  if (formatter) {
    const instant = new Date(
      REF_YEAR_START_MS + Math.floor(normalizedDay) * MS_PER_DAY + totalUtcMinutes * MS_PER_MINUTE,
    );
    const parts = formatter.formatToParts(instant);
    let hour = '00';
    let minute = '00';
    let tzShort = 'UTC';
    for (const part of parts) {
      if (part.type === 'hour') {
        hour = part.value === '24' ? '00' : part.value.padStart(2, '0');
      } else if (part.type === 'minute') {
        minute = part.value.padStart(2, '0');
      } else if (part.type === 'timeZoneName' && part.value) {
        tzShort = part.value;
      }
    }
    return { time: `${hour}:${minute}`, tzShort };
  }

  const offsetHours =
    fallbackLonDeg !== undefined && Number.isFinite(fallbackLonDeg)
      ? Math.round(fallbackLonDeg / 15)
      : 0;
  const localMinutes =
    ((totalUtcMinutes + offsetHours * 60) % MINUTES_IN_DAY + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const h = Math.floor(localMinutes / 60);
  const m = localMinutes % 60;
  const tzShort = `UTC${offsetHours >= 0 ? '+' : ''}${offsetHours}`;
  return {
    time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    tzShort,
  };
}

export function getDaylightHours(latDeg: number, declinationDeg: number): number {
  if (Math.abs(declinationDeg) < 1e-12) {
    return 12;
  }
  const latRad = latDeg * DEG_TO_RAD;
  const decRad = declinationDeg * DEG_TO_RAD;
  const rawCosH0 = -Math.tan(latRad) * Math.tan(decRad);
  if (!Number.isFinite(rawCosH0)) {
    return latDeg * declinationDeg >= 0 ? 24 : 0;
  }
  const cosH0 = Math.max(-1, Math.min(1, rawCosH0));
  return (24 / Math.PI) * Math.acos(cosH0);
}

export function formatDaylight(hours: number): string {
  const clamped = Number.isFinite(hours) ? Math.max(0, Math.min(24, hours)) : 12;
  const totalMinutes = Math.round(clamped * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatDayOfYear(dayOfYear: number): string {
  let remaining = Math.floor(normalizeDayOfYear(dayOfYear));
  for (let i = 0; i < MONTH_LENGTHS.length; i += 1) {
    const length = MONTH_LENGTHS[i];
    if (remaining < length) {
      return `${MONTH_NAMES[i]} ${remaining + 1}`;
    }
    remaining -= length;
  }
  return 'Dec 31';
}

export function getClimateBands(tiltDeg: TiltAngle): {
  bands: ClimateBandSpec[];
  legendNote: string;
} {
  if (tiltDeg === 0) {
    return {
      bands: [
        {
          id: 'tropical',
          label: 'Tropical',
          minLat: 0,
          maxLat: 23.5,
          active: true,
          isStatic: true,
          color: '#f97316',
          fillAlpha: 0.12,
          borderStyle: 'none',
          note: 'Static warm belt',
        },
        {
          id: 'subtropical',
          label: 'Subtropical',
          minLat: 23.5,
          maxLat: 35,
          active: true,
          isStatic: true,
          color: '#eab308',
          fillAlpha: 0.14,
          borderStyle: 'dotted',
          note: 'Static subtropical belt',
        },
        {
          id: 'temperate',
          label: 'Temperate',
          minLat: 35,
          maxLat: 66.5,
          active: true,
          isStatic: true,
          color: '#14b8a6',
          fillAlpha: 0.12,
          borderStyle: 'none',
          note: 'Static mid-latitude belt',
        },
        {
          id: 'polar',
          label: 'Polar',
          minLat: 66.5,
          maxLat: 90,
          active: true,
          isStatic: true,
          color: '#93c5fd',
          fillAlpha: 0.14,
          borderStyle: 'none',
          note: 'Static polar belt',
        },
      ],
      legendNote: 'Fixed latitude zones (no seasonal shift)',
    };
  }

  if (tiltDeg === 45) {
    return {
      bands: [
        {
          id: 'tropical',
          label: 'Tropical',
          minLat: 0,
          maxLat: 45,
          active: true,
          isStatic: false,
          color: '#f97316',
          fillAlpha: 0.28,
          borderStyle: 'dashed',
          note: 'Expanded overhead sun zone (includes Melbourne)',
        },
        {
          id: 'subtropical',
          label: 'Subtropical',
          minLat: 45,
          maxLat: 45,
          active: false,
          isStatic: false,
          color: '#eab308',
          fillAlpha: 0,
          borderStyle: 'none',
          note: 'Squeezed out at 45°',
        },
        {
          id: 'temperate',
          label: 'Temperate',
          minLat: 45,
          maxLat: 45,
          active: false,
          isStatic: false,
          color: '#14b8a6',
          fillAlpha: 0,
          borderStyle: 'none',
          note: 'Squeezed out at 45°',
        },
        {
          id: 'polar',
          label: 'Polar',
          minLat: 45,
          maxLat: 90,
          active: true,
          isStatic: false,
          color: '#93c5fd',
          fillAlpha: 0.28,
          borderStyle: 'dashed',
          note: 'Expanded polar zone (includes London)',
        },
      ],
      legendNote: 'Tropics and Polar Circles collide at 45°; Subtropical and Temperate zones disappear.',
    };
  }

  return {
    bands: [
      {
        id: 'tropical',
        label: 'Tropical',
        minLat: 0,
        maxLat: 23.5,
        active: true,
        isStatic: false,
        color: '#f97316',
        fillAlpha: 0.24,
        borderStyle: 'dashed',
        note: 'Overhead sun zone',
      },
      {
        id: 'subtropical',
        label: 'Subtropical',
        minLat: 23.5,
        maxLat: 35,
        active: true,
        isStatic: false,
        color: '#eab308',
        fillAlpha: 0.22,
        borderStyle: 'dotted',
        note: 'Warm transition belt',
      },
      {
        id: 'temperate',
        label: 'Temperate',
        minLat: 35,
        maxLat: 66.5,
        active: true,
        isStatic: false,
        color: '#14b8a6',
        fillAlpha: 0.2,
        borderStyle: 'dashed',
        note: 'Four distinct seasons',
      },
      {
        id: 'polar',
        label: 'Polar',
        minLat: 66.5,
        maxLat: 90,
        active: true,
        isStatic: false,
        color: '#93c5fd',
        fillAlpha: 0.24,
        borderStyle: 'none',
        note: 'Midnight sun and polar night',
      },
    ],
    legendNote: 'Active seasonal boundaries driven by 23.5° axial tilt.',
  };
}

function getSeasonLabel(
  city: CityConfig,
  dayOfYear: number,
  eclipticLonDeg: number,
  tiltDeg: TiltAngle,
  daylightHours: number,
): string {
  if (tiltDeg === 0) {
    return 'No seasons';
  }

  const absLat = Math.abs(city.lat);
  if (absLat < 4) {
    return 'Equatorial (steady)';
  }

  if (absLat <= 23.5) {
    const isNovToMar = dayOfYear >= 304 || dayOfYear < 90;
    const isMayToSep = dayOfYear >= 120 && dayOfYear < 273;
    if (city.lat < 0) {
      if (isNovToMar) return 'High-sun (wet)';
      if (isMayToSep) return 'Lower-sun (dry)';
      return 'Transition';
    }
    if (isMayToSep) return 'High-sun (wet)';
    if (isNovToMar) return 'Lower-sun (dry)';
    return 'Transition';
  }

  const isSouth = city.lat < 0;
  let base: string;
  if (eclipticLonDeg < 90) {
    base = isSouth ? 'Autumn' : 'Spring';
  } else if (eclipticLonDeg < 180) {
    base = isSouth ? 'Winter' : 'Summer';
  } else if (eclipticLonDeg < 270) {
    base = isSouth ? 'Spring' : 'Autumn';
  } else {
    base = isSouth ? 'Summer' : 'Winter';
  }

  if (daylightHours >= 23.999) {
    return `${base} (Midnight sun)`;
  }
  if (daylightHours <= 0.001) {
    return `${base} (Polar night)`;
  }
  return base;
}

function findActiveSnap(dayOfYear: number): SnapMarker | null {
  for (const marker of SNAP_MARKERS) {
    const diff = Math.abs(dayOfYear - marker.dayOfYear);
    const circularDiff = Math.min(diff, DAYS_IN_YEAR - diff);
    if (circularDiff < 0.05) {
      return marker;
    }
  }
  return null;
}

function buildStageCopy(
  declinationDeg: number,
  tiltDeg: TiltAngle,
  cities: CitySnapshot[],
): { hemisphereLean: string; takeaway: string } {
  if (tiltDeg === 0) {
    return {
      hemisphereLean: 'Neither hemisphere leans toward the Sun',
      takeaway: 'With 0° tilt, every latitude gets 12 hours of daylight all year and no seasons.',
    };
  }

  if (Math.abs(declinationDeg) < 1.5) {
    return {
      hemisphereLean: 'Both hemispheres receive equal sunlight',
      takeaway:
        'At the equinox, Earth leans sideways to the Sun, giving ~12 hours of daylight everywhere.',
    };
  }

  const london = cities.find((c) => c.city.id === 'london');
  const melbourne = cities.find((c) => c.city.id === 'melbourne');
  const hasBenchmarks = london !== undefined && melbourne !== undefined;

  if (declinationDeg > 0) {
    const hemisphereLean = 'North leaning toward Sun, South leaning away';
    if (tiltDeg === 45) {
      if (hasBenchmarks) {
        return {
          hemisphereLean,
          takeaway:
            london.daylightHours >= 24
              ? 'Extreme 45° tilt brings London 24-hour midnight sun while Melbourne drops to very short winter days.'
              : 'Extreme 45° tilt stretches London daylight rapidly while Melbourne days shrink toward winter.',
        };
      }
      const midnightNorth = cities.find((c) => c.city.lat > 0 && c.daylightHours >= 23.999);
      return {
        hemisphereLean,
        takeaway: midnightNorth
          ? `Extreme 45° tilt brings 24-hour midnight sun to ${midnightNorth.city.name} while southern days shrink toward winter.`
          : 'Extreme 45° tilt stretches northern daylight rapidly while southern days shrink toward winter.',
      };
    }
    return {
      hemisphereLean,
      takeaway:
        'Northern Hemisphere leans toward the Sun for longer summer days, while the South has winter.',
    };
  }

  const hemisphereLean = 'South leaning toward Sun, North leaning away';
  if (tiltDeg === 45) {
    if (hasBenchmarks) {
      let takeaway =
        'Extreme 45° tilt stretches Melbourne daylight rapidly while London days shrink toward winter.';
      if (london.daylightHours <= 0) {
        takeaway =
          melbourne.daylightHours >= 18
            ? 'Extreme 45° tilt plunges London into polar night while Melbourne stretches past 18h of summer daylight.'
            : 'Extreme 45° tilt plunges London into polar night while Melbourne enjoys long summer days.';
      }
      return {
        hemisphereLean,
        takeaway,
      };
    }
    const polarNightNorth = cities.find((c) => c.city.lat > 0 && c.daylightHours <= 0.001);
    return {
      hemisphereLean,
      takeaway: polarNightNorth
        ? `Extreme 45° tilt plunges ${polarNightNorth.city.name} into polar night while southern days grow long.`
        : 'Extreme 45° tilt stretches southern daylight rapidly while northern days shrink toward winter.',
    };
  }
  return {
    hemisphereLean,
    takeaway: hasBenchmarks
      ? 'Southern Hemisphere leans toward the Sun for Melbourne summer, while London gets short winter days.'
      : 'Southern Hemisphere leans toward the Sun for longer summer days, while the North gets short winter days.',
  };
}

export function computeAstronomy(
  dayOfYear: number,
  tiltDeg: TiltAngle,
  utcHours: number = DEFAULT_UTC_HOURS,
  citiesList: readonly CityConfig[] = CITIES,
): AstronomySnapshot {
  const normalizedDay = normalizeDayOfYear(dayOfYear);
  const normalizedUtc = normalizeUtcHours(utcHours);
  const eclipticLonDeg = getEclipticLongitudeDeg(normalizedDay);
  const declinationDeg = getSolarDeclinationDeg(normalizedDay, tiltDeg);
  const dateLabel = formatDayOfYear(normalizedDay);
  const utcFormatted = formatUtcHours(normalizedUtc);
  const activeSnap = findActiveSnap(normalizedDay);
  const { bands, legendNote } = getClimateBands(tiltDeg);

  const cities: CitySnapshot[] = citiesList.map((city) => {
    const daylightHours = getDaylightHours(city.lat, declinationDeg);
    const signedNoonAngleDeg = getSignedNoonSunAngleDeg(city.lat, declinationDeg);
    const noonAngleDeg = Math.max(0, signedNoonAngleDeg);
    const noonAngleFormatted = formatNoonSunAngle(signedNoonAngleDeg);
    const seasonLabel = getSeasonLabel(
      city,
      normalizedDay,
      eclipticLonDeg,
      tiltDeg,
      daylightHours,
    );
    const currentSunAltDeg = getLiveSolarElevationDeg(
      city.lat,
      city.lon,
      declinationDeg,
      normalizedUtc,
    );
    const daylightPhase = getDaylightPhase(currentSunAltDeg);
    const { time: localTimeFormatted, tzShort: timeZoneShort } = formatCityLocalTime(
      normalizedDay,
      normalizedUtc,
      city.ianaTz,
      city.lon,
    );
    return {
      city,
      daylightHours,
      daylightFormatted: formatDaylight(daylightHours),
      noonAngleDeg,
      signedNoonAngleDeg,
      noonAngleFormatted,
      seasonLabel,
      localTimeFormatted,
      timeZoneShort,
      currentSunAltDeg,
      daylightPhase,
    };
  });

  const { hemisphereLean, takeaway } = buildStageCopy(declinationDeg, tiltDeg, cities);

  return {
    dayOfYear: normalizedDay,
    dateLabel,
    utcHours: normalizedUtc,
    utcFormatted,
    eclipticLonDeg,
    declinationDeg,
    tiltDeg,
    activeSnap,
    hemisphereLean,
    takeaway,
    climateBands: bands,
    bandsLegendNote: legendNote,
    cities,
  };
}
