import { DEFAULT_PINNED_CITY_IDS, getCityById } from './data/worldCities';
import { computeAstronomy } from './engine/astronomy';
import {
  type CapabilitySnapshot,
  detectCapabilities,
  watchReducedMotion,
} from './engine/capabilities';
import { type AppStore, createStore } from './engine/store';
import { createSvg2dRenderer } from './renderers/svg2d';
import type { EarthRenderer } from './renderers/types';
import type { AppState, AstronomySnapshot, CityConfig } from './types';
import { mountCityPanel } from './ui/cityPanel';
import { mountCitySearch } from './ui/citySearch';
import { mountControls } from './ui/controls';
import { mountMinimap } from './ui/minimap';
import { mountScrubber } from './ui/scrubber';
import { mountTimeControl } from './ui/timeControl';
import { mountWhyDrawer } from './ui/whyDrawer';

const LIVE_CLOCK_INTERVAL_MS = 30_000;

export interface Renderer3dFactoryOptions {
  onContextLost?: () => void;
  onSunLeftAlignedChange?: (aligned: boolean) => void;
  onViewOffDefaultChange?: (offDefault: boolean) => void;
}

export interface BootDeps {
  load3dRenderer?: () => Promise<(opts: Renderer3dFactoryOptions) => EarthRenderer>;
  capabilities?: CapabilitySnapshot;
}

const defaultLoad3dRenderer = () =>
  import('./renderers/webgl3d/EarthScene').then((m) => m.createWebgl3dRenderer);

function requireElement<T extends HTMLElement>(root: HTMLElement, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) {
    throw new Error(`Earth Seasons boot failed: missing required element "${selector}"`);
  }
  return el;
}

export function bootApp(
  root: HTMLElement,
  deps: BootDeps = {},
): { store: AppStore; dispose: () => void } {
  const topControlsEl = requireElement<HTMLElement>(root, '#top-controls');
  const whyTriggerEl = requireElement<HTMLButtonElement>(root, '#why-trigger');
  const stageEl = requireElement<HTMLElement>(root, '#stage');
  const stage2dEl = requireElement<HTMLElement>(root, '#stage-2d');
  const stage3dEl = requireElement<HTMLElement>(root, '#stage-3d');
  const stage3dRaysEl = root.querySelector<HTMLElement>('#stage-3d-rays');
  const resetViewBtnEl = root.querySelector<HTMLButtonElement>('#reset-view-btn');
  const orbitBadgesEl = root.querySelector<HTMLElement>('#orbit-badges');
  const stageHudEl = requireElement<HTMLElement>(root, '#stage-hud');
  const bandLegendEl = requireElement<HTMLElement>(root, '#band-legend');
  const minimapSlotEl = requireElement<HTMLElement>(root, '#minimap-slot');
  const citySearchSlotEl = root.querySelector<HTMLElement>('#city-search-slot');
  const cityPanelEl = requireElement<HTMLElement>(root, '#city-panel');
  const scrubberSlotEl = requireElement<HTMLElement>(root, '#scrubber-slot');
  const timeControlSlotEl = root.querySelector<HTMLElement>('#time-control-slot');
  const whyDrawerSlotEl = requireElement<HTMLElement>(root, '#why-drawer-slot');
  const liveRegionEl = requireElement<HTMLElement>(root, '#live-region');

  const capabilities = deps.capabilities ?? detectCapabilities();
  const load3dRenderer = deps.load3dRenderer ?? defaultLoad3dRenderer;

  const store = createStore({
    webglAvailable: capabilities.webglAvailable,
    reducedMotion: capabilities.reducedMotion,
    renderMode: capabilities.initialRenderMode,
  });

  let disposed = false;
  let renderer3d: EarthRenderer | null = null;
  let renderer3dFactory: ((opts: Renderer3dFactoryOptions) => EarthRenderer) | null = null;
  let is3dActive = false;
  let sunLeftAligned = true;
  let is3dViewOffDefault = false;
  let loadInFlight = false;
  let isTicking = false;
  let rafId: number | null = null;
  let lastFrameMs: number | null = null;
  let liveClockTimerId: ReturnType<typeof window.setInterval> | null = null;

  const svg2dRenderer = createSvg2dRenderer();
  svg2dRenderer.mount(stage2dEl);

  function getActiveRenderer(): EarthRenderer {
    return is3dActive && renderer3d ? renderer3d : svg2dRenderer;
  }

  let cachedDay = Number.NaN;
  let cachedTilt = Number.NaN;
  let cachedUtcHours = Number.NaN;
  let cachedPinnedKey = '';
  let cachedPinnedCities: CityConfig[] = [];
  let cachedAstronomy: AstronomySnapshot | null = null;

  function resolvePinnedCities(ids: readonly string[]): CityConfig[] {
    const resolved: CityConfig[] = [];
    for (const id of ids) {
      const city = getCityById(id);
      if (city) {
        resolved.push(city);
      }
    }
    if (resolved.length > 0) {
      return resolved;
    }
    for (const id of DEFAULT_PINNED_CITY_IDS) {
      const city = getCityById(id);
      if (city) {
        resolved.push(city);
      }
    }
    return resolved;
  }

  function getAstronomy(state: AppState): AstronomySnapshot {
    const pinnedKey = state.pinnedCityIds.join(',');
    if (
      cachedAstronomy &&
      state.dayOfYear === cachedDay &&
      state.tiltDeg === cachedTilt &&
      state.utcHours === cachedUtcHours &&
      pinnedKey === cachedPinnedKey
    ) {
      return cachedAstronomy;
    }
    if (pinnedKey !== cachedPinnedKey) {
      cachedPinnedKey = pinnedKey;
      cachedPinnedCities = resolvePinnedCities(state.pinnedCityIds);
    }
    cachedDay = state.dayOfYear;
    cachedTilt = state.tiltDeg;
    cachedUtcHours = state.utcHours;
    cachedAstronomy = computeAstronomy(
      state.dayOfYear,
      state.tiltDeg,
      state.utcHours,
      cachedPinnedCities,
    );
    return cachedAstronomy;
  }

  const controlsUi = mountControls(
    {
      topBar: topControlsEl,
      stageHud: stageHudEl,
      legend: bandLegendEl,
      liveRegion: liveRegionEl,
    },
    store,
  );
  const minimapUi = mountMinimap(minimapSlotEl, store);
  const citySearchUi = citySearchSlotEl ? mountCitySearch(citySearchSlotEl, store) : null;
  function findCityCardButton(cityId: string | null): HTMLButtonElement | null {
    const buttons = cityPanelEl.querySelectorAll<HTMLButtonElement>('[data-city-card]');
    if (cityId) {
      for (const btn of buttons) {
        if (!btn.hidden && !btn.disabled && btn.getAttribute('data-city-card') === cityId) {
          return btn;
        }
      }
    }
    for (const btn of buttons) {
      if (!btn.hidden && !btn.disabled) {
        return btn;
      }
    }
    return null;
  }

  function moveFocusFromResetView(preferredCityId?: string | null): void {
    if (!resetViewBtnEl || document.activeElement !== resetViewBtnEl) {
      return;
    }
    const target =
      findCityCardButton(preferredCityId ?? store.getState().selectedCity) ??
      topControlsEl.querySelector<HTMLButtonElement>('[data-render-mode]:not([disabled])') ??
      topControlsEl.querySelector<HTMLButtonElement>('button:not([disabled])') ??
      whyTriggerEl;
    target?.focus({ preventScroll: true });
  }

  function handleResetView(): void {
    const prevSelectedId = store.getState().selectedCity;
    if (resetViewBtnEl && document.activeElement === resetViewBtnEl) {
      moveFocusFromResetView(prevSelectedId);
    }
    store.selectCity(null);
    if (is3dActive) {
      renderer3d?.resetView?.();
    }
  }

  resetViewBtnEl?.addEventListener('click', handleResetView);

  const cityPanelUi = mountCityPanel(
    cityPanelEl,
    store,
    (cityId) => {
      getActiveRenderer().focusCity(cityId);
    },
    handleResetView,
  );
  const scrubberUi = mountScrubber(scrubberSlotEl, store);
  const timeControlUi = timeControlSlotEl ? mountTimeControl(timeControlSlotEl, store) : null;
  const whyDrawerUi = mountWhyDrawer(whyDrawerSlotEl, whyTriggerEl, store);

  function syncStageLayers(cameraMode: AppState['cameraMode']): void {
    const showSunRays = is3dActive && cameraMode === 'earth' && sunLeftAligned;
    const showOrbitBadges = is3dActive && cameraMode === 'orbit';
    const showResetView =
      (!is3dActive || cameraMode === 'earth') &&
      (is3dViewOffDefault || store.getState().selectedCity !== null);
    stageEl.classList.toggle('stage-3d-ready', is3dActive);
    stage2dEl.classList.toggle('stage-layer--hidden', is3dActive);
    stageEl.classList.toggle('stage-orbit-view', showOrbitBadges);
    stageEl.classList.toggle('stage-sun-rays-hidden', !showSunRays);
    if (stage3dRaysEl) {
      stage3dRaysEl.setAttribute('data-visible', String(showSunRays));
    }
    if (resetViewBtnEl) {
      if (!showResetView && document.activeElement === resetViewBtnEl) {
        moveFocusFromResetView();
      }
      resetViewBtnEl.hidden = !showResetView;
    }
    if (orbitBadgesEl) {
      orbitBadgesEl.hidden = !showOrbitBadges;
    }
  }

  function teardown3d(): void {
    is3dActive = false;
    sunLeftAligned = true;
    is3dViewOffDefault = false;
    syncStageLayers(store.getState().cameraMode);
    if (renderer3d) {
      renderer3d.dispose();
      renderer3d = null;
    }
  }

  function handleWebglFailure(): void {
    if (disposed) {
      return;
    }
    teardown3d();
    store.setWebglAvailable(false);
    const state = store.getState();
    svg2dRenderer.update(state, getAstronomy(state));
  }

  function activate3dWithFactory(
    factory: (opts: Renderer3dFactoryOptions) => EarthRenderer,
  ): void {
    if (disposed) {
      return;
    }
    const latestState = store.getState();
    if (latestState.renderMode !== '3d' || !latestState.webglAvailable) {
      return;
    }

    let instance = renderer3d;
    if (!instance) {
      try {
        instance = factory({
          onContextLost: handleWebglFailure,
          onSunLeftAlignedChange: (aligned) => {
            if (disposed) {
              return;
            }
            sunLeftAligned = aligned;
            if (is3dActive) {
              syncStageLayers(store.getState().cameraMode);
            }
          },
          onViewOffDefaultChange: (offDefault) => {
            if (disposed) {
              return;
            }
            is3dViewOffDefault = offDefault;
            if (is3dActive) {
              syncStageLayers(store.getState().cameraMode);
            }
          },
        });
        instance.mount(stage3dEl);
        if (disposed || !store.getState().webglAvailable || store.getState().renderMode !== '3d') {
          try {
            instance.dispose();
          } catch {
            // Ignore secondary disposal failures after synchronous context loss or teardown.
          }
          return;
        }
        instance.update(latestState, getAstronomy(latestState));
        if (disposed || !store.getState().webglAvailable || store.getState().renderMode !== '3d') {
          try {
            instance.dispose();
          } catch {
            // Ignore secondary disposal failures after synchronous context loss or teardown.
          }
          return;
        }
        renderer3d = instance;
        is3dActive = true;
        syncStageLayers(latestState.cameraMode);
      } catch {
        if (instance) {
          try {
            instance.dispose();
          } catch {
            // Ignore secondary disposal failures after mount error.
          }
        }
        handleWebglFailure();
      }
      return;
    }

    is3dActive = true;
    instance.update(latestState, getAstronomy(latestState));
    syncStageLayers(latestState.cameraMode);
  }

  function ensure3dReady(): void {
    const state = store.getState();
    if (disposed || state.renderMode !== '3d' || !state.webglAvailable) {
      return;
    }

    if (renderer3d) {
      is3dActive = true;
      renderer3d.update(state, getAstronomy(state));
      syncStageLayers(state.cameraMode);
      return;
    }

    if (renderer3dFactory) {
      activate3dWithFactory(renderer3dFactory);
      return;
    }

    if (loadInFlight) {
      return;
    }

    loadInFlight = true;
    load3dRenderer().then(
      (factory) => {
        loadInFlight = false;
        if (disposed) {
          return;
        }
        renderer3dFactory = factory;
        activate3dWithFactory(factory);
      },
      () => {
        loadInFlight = false;
        if (disposed) {
          return;
        }
        const latest = store.getState();
        if (latest.renderMode === '3d' && latest.webglAvailable) {
          handleWebglFailure();
        }
      },
    );
  }

  function stopPlaybackLoop(): void {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameMs = null;
  }

  function tickPlayback(timestamp: number): void {
    rafId = null;
    isTicking = true;
    try {
      const state = store.getState();
      if (disposed || !state.isPlaying || state.reducedMotion) {
        lastFrameMs = null;
        return;
      }
      if (lastFrameMs !== null) {
        const deltaSeconds = Math.min(0.1, Math.max(0, (timestamp - lastFrameMs) / 1000));
        if (deltaSeconds > 0) {
          store.advancePlayback(deltaSeconds);
        }
      }
      lastFrameMs = timestamp;
    } finally {
      isTicking = false;
    }
    const nextState = store.getState();
    if (!disposed && nextState.isPlaying && !nextState.reducedMotion && rafId === null) {
      rafId = window.requestAnimationFrame(tickPlayback);
    } else {
      lastFrameMs = null;
    }
  }

  function syncPlaybackLoop(state: AppState): void {
    if (!disposed && state.isPlaying && !state.reducedMotion) {
      if (rafId === null && !isTicking) {
        lastFrameMs = null;
        rafId = window.requestAnimationFrame(tickPlayback);
      }
    } else {
      stopPlaybackLoop();
    }
  }

  function stopLiveClockTimer(): void {
    if (liveClockTimerId !== null) {
      window.clearInterval(liveClockTimerId);
      liveClockTimerId = null;
    }
  }

  function syncLiveClockTimer(state: AppState): void {
    if (!disposed && state.liveClock) {
      if (liveClockTimerId === null) {
        liveClockTimerId = window.setInterval(() => {
          if (!disposed) {
            store.syncLiveClockTick();
          }
        }, LIVE_CLOCK_INTERVAL_MS);
      }
    } else {
      stopLiveClockTimer();
    }
  }

  function renderAll(state: AppState): void {
    const astronomy = getAstronomy(state);
    controlsUi.update(state, astronomy);
    minimapUi.update(state, astronomy);
    citySearchUi?.update(state, astronomy);
    cityPanelUi.update(state, astronomy);
    scrubberUi.update(state, astronomy);
    timeControlUi?.update(state, astronomy);
    whyDrawerUi.update(state, astronomy);

    if (state.renderMode === '2d' || !state.webglAvailable) {
      teardown3d();
      svg2dRenderer.update(state, astronomy);
    } else if (is3dActive && renderer3d) {
      renderer3d.update(state, astronomy);
      syncStageLayers(state.cameraMode);
    } else {
      syncStageLayers(state.cameraMode);
      svg2dRenderer.update(state, astronomy);
      ensure3dReady();
    }

    syncPlaybackLoop(state);
    syncLiveClockTimer(state);
  }

  const initialState = store.getState();
  renderAll(initialState);

  const unsubscribe = store.subscribe((nextState) => {
    if (disposed) {
      return;
    }
    renderAll(nextState);
  });

  const stopWatchingReducedMotion = watchReducedMotion((reduced) => {
    if (disposed) {
      return;
    }
    store.setReducedMotion(reduced);
  });

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    stopPlaybackLoop();
    stopLiveClockTimer();
    stopWatchingReducedMotion();
    unsubscribe();
    resetViewBtnEl?.removeEventListener('click', handleResetView);
    teardown3d();
    svg2dRenderer.dispose();
    controlsUi.dispose();
    minimapUi.dispose();
    citySearchUi?.dispose();
    cityPanelUi.dispose();
    scrubberUi.dispose();
    timeControlUi?.dispose();
    whyDrawerUi.dispose();
  }

  return { store, dispose };
}

if (typeof document !== 'undefined') {
  const appRoot = document.getElementById('app');
  if (appRoot) {
    bootApp(appRoot);
  }
}
