import { DEFAULT_DAY_OF_YEAR, SNAP_MARKERS, normalizeDayOfYear } from './astronomy';
import type { AppState, CameraMode, CityId, RenderMode, TiltAngle } from '../types';

const DAYS_IN_YEAR = 365;
const SNAP_EPSILON = 1e-3;
const SORTED_SNAP_MARKERS = [...SNAP_MARKERS].sort((a, b) => a.dayOfYear - b.dayOfYear);

export const SNAP_RADIUS_DAYS = 3;
export const YEAR_PLAYBACK_SECONDS = 18;

export interface AppStore {
  getState(): AppState;
  subscribe(listener: (state: AppState, prev: AppState) => void): () => void;
  setDayOfYear(day: number, opts?: { snap?: boolean }): void;
  stepDayOfYear(deltaDays: number): void;
  jumpToSnap(direction: 1 | -1): void;
  setTilt(tilt: TiltAngle): void;
  toggleClimateBands(): void;
  setCameraMode(mode: CameraMode): void;
  setRenderMode(mode: RenderMode): void;
  setPlaying(playing: boolean): void;
  togglePlaying(): void;
  advancePlayback(deltaSeconds: number): void;
  selectCity(cityId: CityId | null): void;
  setReducedMotion(reduced: boolean): void;
  setWebglAvailable(available: boolean): void;
  setWhyOpen(open: boolean): void;
}

const DEFAULT_STATE: AppState = {
  dayOfYear: DEFAULT_DAY_OF_YEAR,
  tiltDeg: 23.5,
  showClimateBands: true,
  cameraMode: 'earth',
  renderMode: '2d',
  isPlaying: false,
  selectedCity: null,
  reducedMotion: false,
  webglAvailable: false,
  whyOpen: false,
};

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

  let state: AppState = {
    ...DEFAULT_STATE,
    ...initial,
    dayOfYear: initialDay,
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
      setState({ dayOfYear: nextDay });
    },

    stepDayOfYear(deltaDays) {
      if (!Number.isFinite(deltaDays)) {
        return;
      }
      setState({ dayOfYear: normalizeDayOfYear(state.dayOfYear + deltaDays) });
    },

    jumpToSnap(direction) {
      if (direction === 1) {
        const next =
          SORTED_SNAP_MARKERS.find((marker) => marker.dayOfYear > state.dayOfYear + SNAP_EPSILON) ??
          SORTED_SNAP_MARKERS[0];
        setState({ dayOfYear: next.dayOfYear });
        return;
      }

      let prev = SORTED_SNAP_MARKERS[SORTED_SNAP_MARKERS.length - 1];
      for (let i = SORTED_SNAP_MARKERS.length - 1; i >= 0; i -= 1) {
        if (SORTED_SNAP_MARKERS[i].dayOfYear < state.dayOfYear - SNAP_EPSILON) {
          prev = SORTED_SNAP_MARKERS[i];
          break;
        }
      }
      setState({ dayOfYear: prev.dayOfYear });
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

    setPlaying(playing) {
      if (playing && state.reducedMotion) {
        return;
      }
      setState({ isPlaying: playing });
    },

    togglePlaying() {
      if (!state.isPlaying && state.reducedMotion) {
        return;
      }
      setState({ isPlaying: !state.isPlaying });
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
