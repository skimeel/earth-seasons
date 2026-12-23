import { DEFAULT_PINNED_CITY_IDS, getCityById } from '../data/worldCities';
import {
  DEFAULT_DAY_OF_YEAR,
  DEFAULT_UTC_HOURS,
  SNAP_MARKERS,
  normalizeDayOfYear,
  normalizeUtcHours,
} from './astronomy';
import type { AppState, CameraMode, CityId, GlobeStyle, RenderMode, TiltAngle } from '../types';

const DAYS_IN_YEAR = 365;
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const SNAP_EPSILON = 1e-3;
const SORTED_SNAP_MARKERS = [...SNAP_MARKERS].sort((a, b) => a.dayOfYear - b.dayOfYear);

export const SNAP_RADIUS_DAYS = 3;
export const YEAR_PLAYBACK_SECONDS = 18;
export const MAX_PINNED_CITIES = 4;
export const MIN_PINNED_CITIES = 1;

export interface AppStore {
  getState(): AppState;
  subscribe(listener: (state: AppState, prev: AppState) => void): () => void;
  setDayOfYear(day: number, opts?: { snap?: boolean }): void;
  stepDayOfYear(deltaDays: number): void;
  jumpToSnap(direction: 1 | -1): void;
  setUtcHours(hours: number): void;
  stepUtcHours(deltaHours: number): void;
  setLiveClock(enabled: boolean, now?: Date): void;
  syncLiveClockTick(now?: Date): void;
  setTilt(tilt: TiltAngle): void;
  toggleClimateBands(): void;
  setCameraMode(mode: CameraMode): void;
  setRenderMode(mode: RenderMode): void;
  setGlobeStyle(style: GlobeStyle): void;
  setPlaying(playing: boolean): void;
  togglePlaying(): void;
  advancePlayback(deltaSeconds: number): void;
  selectCity(cityId: CityId | null): void;
  addPinnedCity(cityId: CityId): boolean;
  removePinnedCity(cityId: CityId): boolean;
  resetPinnedCities(): void;
  setReducedMotion(reduced: boolean): void;
  setWebglAvailable(available: boolean): void;
  setWhyOpen(open: boolean): void;
}

const DEFAULT_STATE: AppState = {
  dayOfYear: DEFAULT_DAY_OF_YEAR,
  utcHours: DEFAULT_UTC_HOURS,
  liveClock: false,
  tiltDeg: 23.5,
  showClimateBands: true,
  cameraMode: 'earth',
  renderMode: '2d',
  globeStyle: 'satellite',
  isPlaying: false,
  selectedCity: null,
  pinnedCityIds: [...DEFAULT_PINNED_CITY_IDS],
  reducedMotion: false,
  webglAvailable: false,
  whyOpen: false,
};

export function dateToDayAndUtc(now: Date): { dayOfYear: number; utcHours: number } {
  const month = now.getUTCMonth();
  const clampedDayInMonth = Math.min(now.getUTCDate(), MONTH_LENGTHS[month]);
  let dayIndex = clampedDayInMonth - 1;
  for (let i = 0; i < month; i += 1) {
    dayIndex += MONTH_LENGTHS[i];
  }
  const utcHours = normalizeUtcHours(
    now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600,
  );
  return {
    dayOfYear: normalizeDayOfYear(dayIndex),
    utcHours,
  };
}

function sanitizePinnedCityIds(ids: readonly CityId[] | undefined): CityId[] {
  if (!ids) {
    return [...DEFAULT_PINNED_CITY_IDS];
  }
  const seen = new Set<CityId>();
  const sanitized: CityId[] = [];
  for (const id of ids) {
    if (seen.has(id) || !getCityById(id)) {
      continue;
    }
    seen.add(id);
    sanitized.push(id);
    if (sanitized.length >= MAX_PINNED_CITIES) {
      break;
    }
  }
  return sanitized.length >= MIN_PINNED_CITIES ? sanitized : [...DEFAULT_PINNED_CITY_IDS];
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function snapToClosestMarker(dayOfYear: number): number {
  let closestDay = dayOfYear;
  let closestDistance = Number.POSITIVE_INFINITY;

  for (const marker of SORTED_SNAP_MARKERS) {
    const diff = Math.abs(dayOfYear - marker.dayOfYear);
    const circularDiff = Math.min(diff, DAYS_IN_YEAR - diff);
    if (circularDiff < closestDistance) {
      closestDistance = circularDiff;
      closestDay = marker.dayOfYear;
    }
  }

  return closestDistance <= SNAP_RADIUS_DAYS + 1e-9 ? closestDay : dayOfYear;
}

export function createStore(initial?: Partial<AppState>): AppStore {
  const initialDay =
    initial?.dayOfYear !== undefined && Number.isFinite(initial.dayOfYear)
      ? normalizeDayOfYear(initial.dayOfYear)
      : DEFAULT_STATE.dayOfYear;
  const initialUtcHours =
    initial?.utcHours !== undefined && Number.isFinite(initial.utcHours)
      ? normalizeUtcHours(initial.utcHours)
      : DEFAULT_STATE.utcHours;
  const initialPinnedCityIds = sanitizePinnedCityIds(initial?.pinnedCityIds);

  let state: AppState = {
    ...DEFAULT_STATE,
    ...initial,
    dayOfYear: initialDay,
    utcHours: initialUtcHours,
    pinnedCityIds: initialPinnedCityIds,
  };

  const listeners = new Set<(state: AppState, prev: AppState) => void>();

  function setState(patch: Partial<AppState>): void {
    let changed = false;
    for (const key of Object.keys(patch) as (keyof AppState)[]) {
      if (!Object.is(state[key], patch[key])) {
        changed = true;
        break;
      }
    }
    if (!changed) {
      return;
    }
    const prev = state;
    state = { ...state, ...patch };
    for (const listener of [...listeners]) {
      listener(state, prev);
    }
  }

  return {
    getState() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    setDayOfYear(day, opts) {
      if (!Number.isFinite(day)) {
        return;
      }
      const normalized = normalizeDayOfYear(day);
      const nextDay = opts?.snap ? snapToClosestMarker(normalized) : normalized;
      setState({ dayOfYear: nextDay, liveClock: false });
    },

    stepDayOfYear(deltaDays) {
      if (!Number.isFinite(deltaDays)) {
        return;
      }
      setState({ dayOfYear: normalizeDayOfYear(state.dayOfYear + deltaDays), liveClock: false });
    },

    jumpToSnap(direction) {
      if (direction === 1) {
        const next =
          SORTED_SNAP_MARKERS.find((marker) => marker.dayOfYear > state.dayOfYear + SNAP_EPSILON) ??
          SORTED_SNAP_MARKERS[0];
        setState({ dayOfYear: next.dayOfYear, liveClock: false });
        return;
      }

      let prev = SORTED_SNAP_MARKERS[SORTED_SNAP_MARKERS.length - 1];
      for (let i = SORTED_SNAP_MARKERS.length - 1; i >= 0; i -= 1) {
        if (SORTED_SNAP_MARKERS[i].dayOfYear < state.dayOfYear - SNAP_EPSILON) {
          prev = SORTED_SNAP_MARKERS[i];
          break;
        }
      }
      setState({ dayOfYear: prev.dayOfYear, liveClock: false });
    },

    setUtcHours(hours) {
      if (!Number.isFinite(hours)) {
        return;
      }
      setState({ utcHours: normalizeUtcHours(hours), liveClock: false });
    },

    stepUtcHours(deltaHours) {
      if (!Number.isFinite(deltaHours)) {
        return;
      }
      setState({ utcHours: normalizeUtcHours(state.utcHours + deltaHours), liveClock: false });
    },

    setLiveClock(enabled, now) {
      if (!enabled) {
        setState({ liveClock: false });
        return;
      }
      const target = now ?? new Date();
      if (Number.isNaN(target.getTime())) {
        return;
      }
      const { dayOfYear, utcHours } = dateToDayAndUtc(target);
      setState({
        liveClock: true,
        dayOfYear,
        utcHours,
        isPlaying: false,
      });
    },

    syncLiveClockTick(now) {
      if (!state.liveClock) {
        return;
      }
      const target = now ?? new Date();
      if (Number.isNaN(target.getTime())) {
        return;
      }
      const { dayOfYear, utcHours } = dateToDayAndUtc(target);
      setState({ dayOfYear, utcHours });
    },

    setTilt(tilt) {
      setState({ tiltDeg: tilt });
    },

    toggleClimateBands() {
      setState({ showClimateBands: !state.showClimateBands });
    },

    setCameraMode(mode) {
      setState({ cameraMode: mode });
    },

    setRenderMode(mode) {
      if (mode === '3d' && !state.webglAvailable) {
        return;
      }
      setState({ renderMode: mode });
    },

    setGlobeStyle(style) {
      setState({ globeStyle: style });
    },

    setPlaying(playing) {
      if (playing && state.reducedMotion) {
        return;
      }
      setState(playing ? { isPlaying: true, liveClock: false } : { isPlaying: false });
    },

    togglePlaying() {
      if (!state.isPlaying && state.reducedMotion) {
        return;
      }
      const nextPlaying = !state.isPlaying;
      setState(nextPlaying ? { isPlaying: true, liveClock: false } : { isPlaying: false });
    },

    advancePlayback(deltaSeconds) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
        return;
      }
      const deltaDays = (DAYS_IN_YEAR / YEAR_PLAYBACK_SECONDS) * deltaSeconds;
      setState({ dayOfYear: normalizeDayOfYear(state.dayOfYear + deltaDays) });
    },

    selectCity(cityId) {
      setState({ selectedCity: cityId });
    },

    addPinnedCity(cityId) {
      if (!getCityById(cityId)) {
        return false;
      }
      if (state.pinnedCityIds.includes(cityId)) {
        return false;
      }
      if (state.pinnedCityIds.length >= MAX_PINNED_CITIES) {
        return false;
      }
      setState({ pinnedCityIds: [...state.pinnedCityIds, cityId] });
      return true;
    },

    removePinnedCity(cityId) {
      if (state.pinnedCityIds.length <= MIN_PINNED_CITIES) {
        return false;
      }
      if (!state.pinnedCityIds.includes(cityId)) {
        return false;
      }
      const nextPinned = state.pinnedCityIds.filter((id) => id !== cityId);
      const patch: Partial<AppState> = { pinnedCityIds: nextPinned };
      if (state.selectedCity === cityId) {
        patch.selectedCity = null;
      }
      setState(patch);
      return true;
    },

    resetPinnedCities() {
      const patch: Partial<AppState> = {};
      if (!arraysEqual(state.pinnedCityIds, DEFAULT_PINNED_CITY_IDS)) {
        patch.pinnedCityIds = [...DEFAULT_PINNED_CITY_IDS];
      }
      if (state.selectedCity !== null && !DEFAULT_PINNED_CITY_IDS.includes(state.selectedCity)) {
        patch.selectedCity = null;
      }
      if (Object.keys(patch).length > 0) {
        setState(patch);
      }
    },

    setReducedMotion(reduced) {
      if (reduced) {
        setState({
          reducedMotion: true,
          renderMode: '2d',
          isPlaying: false,
        });
        return;
      }
      setState({ reducedMotion: false });
    },

    setWebglAvailable(available) {
      if (!available) {
        setState({
          webglAvailable: false,
          renderMode: '2d',
          isPlaying: false,
        });
        return;
      }
      setState({ webglAvailable: true });
    },

    setWhyOpen(open) {
      setState({ whyOpen: open });
    },
  };
}
