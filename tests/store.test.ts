import { describe, expect, it, vi } from 'vitest';
import {
  MAX_PINNED_CITIES,
  MIN_PINNED_CITIES,
  SNAP_RADIUS_DAYS,
  YEAR_PLAYBACK_SECONDS,
  createStore,
} from '../src/engine/store';

describe('app store', () => {
  it('defaults to Dec 21, 23.5 deg tilt, bands on, earth view, paused, plus V2 defaults', () => {
    expect(MAX_PINNED_CITIES).toBe(4);
    expect(MIN_PINNED_CITIES).toBe(1);

    const s = createStore().getState();
    expect(s.dayOfYear).toBeCloseTo(354.44, 2);
    expect(s.utcHours).toBe(5.5);
    expect(s.liveClock).toBe(false);
    expect(s.tiltDeg).toBe(23.5);
    expect(s.showClimateBands).toBe(true);
    expect(s.cameraMode).toBe('earth');
    expect(s.renderMode).toBe('2d');
    expect(s.globeStyle).toBe('satellite');
    expect(s.isPlaying).toBe(false);
    expect(s.selectedCity).toBeNull();
    expect(s.pinnedCityIds).toEqual(['melbourne', 'london', 'jakarta']);
    expect(s.whyOpen).toBe(false);
  });

  it('wraps dayOfYear cleanly across Dec 31 and Jan 1 (Review Focus #1)', () => {
    const store = createStore({ dayOfYear: 0 });
    store.stepDayOfYear(-1);
    expect(store.getState().dayOfYear).toBe(364);
    store.stepDayOfYear(2);
    expect(store.getState().dayOfYear).toBe(1);
    store.setDayOfYear(364.5);
    store.advancePlayback(1); // +20.28 days
    expect(store.getState().dayOfYear).toBeGreaterThan(19);
    expect(store.getState().dayOfYear).toBeLessThan(21);
  });

  it('handles NaN, Infinity, negative, and >=365 values safely in setDayOfYear and advancePlayback', () => {
    const store = createStore({ dayOfYear: 100 });
    const listener = vi.fn();
    store.subscribe(listener);

    store.setDayOfYear(Number.NaN);
    expect(store.getState().dayOfYear).toBe(100);
    store.setDayOfYear(Number.POSITIVE_INFINITY);
    expect(store.getState().dayOfYear).toBe(100);
    store.advancePlayback(Number.NaN);
    store.advancePlayback(-1);
    store.advancePlayback(0);
    expect(store.getState().dayOfYear).toBe(100);
    expect(listener).not.toHaveBeenCalled();

    store.setDayOfYear(-10);
    expect(store.getState().dayOfYear).toBe(355);

    store.setDayOfYear(365);
    expect(store.getState().dayOfYear).toBe(0);

    store.setDayOfYear(370.5);
    expect(store.getState().dayOfYear).toBe(5.5);
  });

  it('magnetically snaps within +/- 3 days of solstices and equinoxes when snap=true', () => {
    expect(SNAP_RADIUS_DAYS).toBe(3);
    expect(YEAR_PLAYBACK_SECONDS).toBe(18);

    const store = createStore();
    store.setDayOfYear(169, { snap: true });
    expect(store.getState().dayOfYear).toBe(171.08);
    store.setDayOfYear(165, { snap: true });
    expect(store.getState().dayOfYear).toBe(165);
    // Exact boundary within 3 days of Dec solstice (354.44 + 3 = 357.44)
    store.setDayOfYear(357.44, { snap: true });
    expect(store.getState().dayOfYear).toBe(354.44);
    // Wraparound input (365 + 78.4 - 2 = 441.4 -> wraps to 76.4, within 3 days of 78.4)
    store.setDayOfYear(441.4, { snap: true });
    expect(store.getState().dayOfYear).toBe(78.4);
  });

  it('cycles snap markers forward and backward across year wrap with jumpToSnap', () => {
    const store = createStore({ dayOfYear: 354.44 });
    store.jumpToSnap(1);
    expect(store.getState().dayOfYear).toBe(78.4);
    store.jumpToSnap(-1);
    expect(store.getState().dayOfYear).toBe(354.44);

    // Mid-year arbitrary days
    store.setDayOfYear(100);
    store.jumpToSnap(1);
    expect(store.getState().dayOfYear).toBe(171.08);
    store.setDayOfYear(100);
    store.jumpToSnap(-1);
    expect(store.getState().dayOfYear).toBe(78.4);

    // Early January before March equinox wraps backward to Dec solstice
    store.setDayOfYear(10);
    store.jumpToSnap(-1);
    expect(store.getState().dayOfYear).toBe(354.44);

    // Late December after Dec solstice wraps forward to March equinox
    store.setDayOfYear(360);
    store.jumpToSnap(1);
    expect(store.getState().dayOfYear).toBe(78.4);
  });

  it('switches to 2D and pauses playback when reducedMotion turns on (Review Focus #4)', () => {
    const store = createStore({ renderMode: '3d', isPlaying: true, webglAvailable: true });
    const listener = vi.fn();
    store.subscribe(listener);
    store.setReducedMotion(true);
    expect(store.getState().reducedMotion).toBe(true);
    expect(store.getState().renderMode).toBe('2d');
    expect(store.getState().isPlaying).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    store.setPlaying(true);
    store.togglePlaying();
    expect(store.getState().isPlaying).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    store.setReducedMotion(false);
    store.togglePlaying();
    expect(store.getState().isPlaying).toBe(true);
  });

  it('ignores setRenderMode("3d") when webglAvailable is false and reverts on setWebglAvailable(false)', () => {
    const store = createStore({ webglAvailable: false, renderMode: '2d' });
    const listener = vi.fn();
    store.subscribe(listener);

    store.setRenderMode('3d');
    expect(store.getState().renderMode).toBe('2d');
    expect(listener).not.toHaveBeenCalled();

    store.setWebglAvailable(true);
    store.setRenderMode('3d');
    expect(store.getState().renderMode).toBe('3d');

    store.setWebglAvailable(false);
    expect(store.getState().webglAvailable).toBe(false);
    expect(store.getState().renderMode).toBe('2d');
  });

  it('switches to 2D and pauses playback atomically when setWebglAvailable(false) is called (Review Focus #4)', () => {
    const store = createStore({ webglAvailable: true, renderMode: '3d', isPlaying: true });
    const listener = vi.fn();
    store.subscribe(listener);

    store.setWebglAvailable(false);
    expect(store.getState().webglAvailable).toBe(false);
    expect(store.getState().renderMode).toBe('2d');
    expect(store.getState().isPlaying).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('updates tilt, bands, cameraMode, playing, city, whyOpen, and supports unsubscribe', () => {
    const store = createStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.setTilt(45);
    expect(store.getState().tiltDeg).toBe(45);

    store.toggleClimateBands();
    expect(store.getState().showClimateBands).toBe(false);

    store.setCameraMode('orbit');
    expect(store.getState().cameraMode).toBe('orbit');

    store.togglePlaying();
    expect(store.getState().isPlaying).toBe(true);
    store.setPlaying(false);
    expect(store.getState().isPlaying).toBe(false);

    store.selectCity('melbourne');
    expect(store.getState().selectedCity).toBe('melbourne');

    store.setWhyOpen(true);
    expect(store.getState().whyOpen).toBe(true);

    expect(listener).toHaveBeenCalledTimes(7);

    unsubscribe();
    store.setTilt(0);
    expect(listener).toHaveBeenCalledTimes(7);
  });

  it('sanitizes initial utcHours and pinnedCityIds in createStore', () => {
    const wrapped = createStore({
      utcHours: -3,
      pinnedCityIds: ['tokyo', 'unknown-city', 'tokyo', 'paris', 'cairo', 'lima', 'seoul'],
    }).getState();
    expect(wrapped.utcHours).toBe(21);
    expect(wrapped.pinnedCityIds).toEqual(['tokyo', 'paris', 'cairo', 'lima']);

    const emptyPins = createStore({
      utcHours: Number.NaN,
      pinnedCityIds: ['not-a-city'],
    }).getState();
    expect(emptyPins.utcHours).toBe(5.5);
    expect(emptyPins.pinnedCityIds).toEqual(['melbourne', 'london', 'jakarta']);
  });

  it('wraps utcHours across 0 <-> 24 cleanly and turns off liveClock (Review Focus #1)', () => {
    const store = createStore({ utcHours: 1, liveClock: true });
    const listener = vi.fn();
    store.subscribe(listener);

    store.stepUtcHours(-2);
    expect(store.getState().utcHours).toBe(23);
    expect(store.getState().liveClock).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    store.stepUtcHours(2);
    expect(store.getState().utcHours).toBe(1);

    store.setUtcHours(24);
    expect(store.getState().utcHours).toBe(0);

    store.setUtcHours(-0.5);
    expect(store.getState().utcHours).toBe(23.5);

    store.setUtcHours(Number.NaN);
    store.stepUtcHours(Number.POSITIVE_INFINITY);
    expect(store.getState().utcHours).toBe(23.5);
  });

  it('syncs liveClock from UTC Date, pauses playback, and disables liveClock on manual date or play changes', () => {
    const store = createStore({ isPlaying: true, dayOfYear: 10, utcHours: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    store.setLiveClock(true, new Date('2026-06-21T14:30:00Z'));
    expect(store.getState().liveClock).toBe(true);
    expect(store.getState().dayOfYear).toBe(171);
    expect(store.getState().utcHours).toBeCloseTo(14.5, 6);
    expect(store.getState().isPlaying).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    // syncLiveClockTick updates when liveClock is true
    store.syncLiveClockTick(new Date('2026-06-21T15:00:00Z'));
    expect(store.getState().utcHours).toBeCloseTo(15, 6);

    // Leap day Feb 29 clamps cleanly without shifting Mar 1
    store.syncLiveClockTick(new Date('2024-02-29T12:00:00Z'));
    expect(store.getState().dayOfYear).toBe(58);
    expect(store.getState().utcHours).toBeCloseTo(12, 6);
    store.syncLiveClockTick(new Date('2024-03-01T00:00:00Z'));
    expect(store.getState().dayOfYear).toBe(59);

    // setPlaying(false) does not disable liveClock
    store.setPlaying(false);
    expect(store.getState().liveClock).toBe(true);

    // Scrubbing date turns liveClock off atomically
    store.setDayOfYear(100);
    expect(store.getState().dayOfYear).toBe(100);
    expect(store.getState().liveClock).toBe(false);

    // syncLiveClockTick is a no-op when liveClock is false
    store.syncLiveClockTick(new Date('2026-12-21T06:00:00Z'));
    expect(store.getState().dayOfYear).toBe(100);

    // stepDayOfYear, jumpToSnap, setPlaying(true), togglePlaying() turn off liveClock
    store.setLiveClock(true, new Date('2026-06-21T14:30:00Z'));
    store.stepDayOfYear(1);
    expect(store.getState().liveClock).toBe(false);

    store.setLiveClock(true, new Date('2026-06-21T14:30:00Z'));
    store.jumpToSnap(1);
    expect(store.getState().liveClock).toBe(false);

    store.setLiveClock(true, new Date('2026-06-21T14:30:00Z'));
    store.setPlaying(true);
    expect(store.getState().isPlaying).toBe(true);
    expect(store.getState().liveClock).toBe(false);

    store.setLiveClock(true, new Date('2026-06-21T14:30:00Z'));
    store.togglePlaying();
    expect(store.getState().isPlaying).toBe(true);
    expect(store.getState().liveClock).toBe(false);

    store.setLiveClock(false);
    expect(store.getState().liveClock).toBe(false);
  });

  it('updates globeStyle via setGlobeStyle', () => {
    const store = createStore();
    expect(store.getState().globeStyle).toBe('satellite');
    store.setGlobeStyle('stylized');
    expect(store.getState().globeStyle).toBe('stylized');
  });

  it('enforces 1..4 pinned cities, rejects duplicates/unknowns, clears selectedCity on remove, and resets (Review Focus #2)', () => {
    const store = createStore();

    // Reject unknown and duplicate IDs
    expect(store.addPinnedCity('atlantis')).toBe(false);
    expect(store.addPinnedCity('melbourne')).toBe(false);
    expect(store.getState().pinnedCityIds).toEqual(['melbourne', 'london', 'jakarta']);

    // Add 4th city succeeds; 5th city is rejected
    expect(store.addPinnedCity('tokyo')).toBe(true);
    expect(store.getState().pinnedCityIds).toEqual(['melbourne', 'london', 'jakarta', 'tokyo']);
    expect(store.addPinnedCity('paris')).toBe(false);
    expect(store.getState().pinnedCityIds).toHaveLength(4);

    // Selecting a city and removing a different city keeps selectedCity
    store.selectCity('tokyo');
    expect(store.removePinnedCity('london')).toBe(true);
    expect(store.getState().selectedCity).toBe('tokyo');

    // Removing the selected city clears selectedCity atomically
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.removePinnedCity('tokyo')).toBe(true);
    expect(store.getState().selectedCity).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);

    // Removing a city that is not pinned returns false
    expect(store.removePinnedCity('tokyo')).toBe(false);

    // Removing down to 1 city works; removing the last city is rejected
    expect(store.removePinnedCity('jakarta')).toBe(true);
    expect(store.getState().pinnedCityIds).toEqual(['melbourne']);
    expect(store.removePinnedCity('melbourne')).toBe(false);
    expect(store.getState().pinnedCityIds).toEqual(['melbourne']);

    // Reset restores defaults and clears non-default selectedCity
    store.addPinnedCity('paris');
    store.selectCity('paris');
    store.resetPinnedCities();
    expect(store.getState().pinnedCityIds).toEqual(['melbourne', 'london', 'jakarta']);
    expect(store.getState().selectedCity).toBeNull();
  });
});
