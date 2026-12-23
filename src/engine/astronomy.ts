import { CITIES } from '../data/cities';
import type {
  AstronomySnapshot,
  CityConfig,
  CitySnapshot,
  ClimateBandSpec,
  SnapMarker,
  TiltAngle,
} from '../types';

const DAYS_IN_YEAR = 365;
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

export function getNoonSunAngleDeg(latDeg: number, declinationDeg: number): number {
  return Math.max(0, Math.min(90, 90 - Math.abs(latDeg - declinationDeg)));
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

  if (city.isTropical) {
    if (dayOfYear >= 304 || dayOfYear < 90) {
      return 'Wet season';
    }
    if (dayOfYear >= 120 && dayOfYear < 273) {
      return 'Dry season';
    }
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

  if (declinationDeg > 0) {
    const hemisphereLean = 'North leaning toward Sun, South leaning away';
    if (tiltDeg === 45) {
      return {
        hemisphereLean,
        takeaway:
          (london?.daylightHours ?? 0) >= 24
            ? 'Extreme 45° tilt brings London 24-hour midnight sun while Melbourne drops to very short winter days.'
            : 'Extreme 45° tilt stretches London daylight rapidly while Melbourne days shrink toward winter.',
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
    let takeaway =
      'Extreme 45° tilt stretches Melbourne daylight rapidly while London days shrink toward winter.';
    if ((london?.daylightHours ?? 24) <= 0) {
      takeaway =
        (melbourne?.daylightHours ?? 0) >= 18
          ? 'Extreme 45° tilt plunges London into polar night while Melbourne stretches past 18h of summer daylight.'
          : 'Extreme 45° tilt plunges London into polar night while Melbourne enjoys long summer days.';
    }
    return {
      hemisphereLean,
      takeaway,
    };
  }
  return {
    hemisphereLean,
    takeaway:
      'Southern Hemisphere leans toward the Sun for Melbourne summer, while London gets short winter days.',
  };
}

export function computeAstronomy(dayOfYear: number, tiltDeg: TiltAngle): AstronomySnapshot {
  const normalizedDay = normalizeDayOfYear(dayOfYear);
  const eclipticLonDeg = getEclipticLongitudeDeg(normalizedDay);
  const declinationDeg = getSolarDeclinationDeg(normalizedDay, tiltDeg);
  const dateLabel = formatDayOfYear(normalizedDay);
  const activeSnap = findActiveSnap(normalizedDay);
  const { bands, legendNote } = getClimateBands(tiltDeg);

  const cities: CitySnapshot[] = CITIES.map((city) => {
    const daylightHours = getDaylightHours(city.lat, declinationDeg);
    const noonAngleDeg = getNoonSunAngleDeg(city.lat, declinationDeg);
    const seasonLabel = getSeasonLabel(
      city,
      normalizedDay,
      eclipticLonDeg,
      tiltDeg,
      daylightHours,
    );
    return {
      city,
      daylightHours,
      daylightFormatted: formatDaylight(daylightHours),
      noonAngleDeg,
      seasonLabel,
    };
  });

  const { hemisphereLean, takeaway } = buildStageCopy(declinationDeg, tiltDeg, cities);

  return {
    dayOfYear: normalizedDay,
    dateLabel,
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
