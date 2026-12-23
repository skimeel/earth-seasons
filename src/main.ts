import { computeAstronomy } from './engine/astronomy';
import {
  type CapabilitySnapshot,
  detectCapabilities,
  watchReducedMotion,
} from './engine/capabilities';
import { type AppStore, createStore } from './engine/store';
import { createSvg2dRenderer } from './renderers/svg2d';
import type { EarthRenderer } from './renderers/types';
import type { AppState, AstronomySnapshot } from './types';
import { mountCityPanel } from './ui/cityPanel';
import { mountControls } from './ui/controls';
import { mountMinimap } from './ui/minimap';
import { mountScrubber } from './ui/scrubber';
import { mountWhyDrawer } from './ui/whyDrawer';

export interface BootDeps {
  load3dRenderer?: () => Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>;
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
  const stageHudEl = requireElement<HTMLElement>(root, '#stage-hud');
  const bandLegendEl = requireElement<HTMLElement>(root, '#band-legend');
  const minimapSlotEl = requireElement<HTMLElement>(root, '#minimap-slot');
  const cityPanelEl = requireElement<HTMLElement>(root, '#city-panel');
  const scrubberSlotEl = requireElement<HTMLElement>(root, '#scrubber-slot');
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
  let renderer3dFactory: ((opts: { onContextLost?: () => void }) => EarthRenderer) | null = null;
  let is3dActive = false;
  let loadInFlight = false;
  let isTicking = false;
  let rafId: number | null = null;
  let lastFrameMs: number | null = null;

  const svg2dRenderer = createSvg2dRenderer();
  svg2dRenderer.mount(stage2dEl);

  function getActiveRenderer(): EarthRenderer {
    return is3dActive && renderer3d ? renderer3d : svg2dRenderer;
  }

  let cachedDay = Number.NaN;
  let cachedTilt = Number.NaN;
  let cachedAstronomy: AstronomySnapshot | null = null;

  function getAstronomy(state: AppState): AstronomySnapshot {
    if (
      cachedAstronomy &&
      state.dayOfYear === cachedDay &&
      state.tiltDeg === cachedTilt
    ) {
      return cachedAstronomy;
    }
    cachedDay = state.dayOfYear;
    cachedTilt = state.tiltDeg;
    cachedAstronomy = computeAstronomy(state.dayOfYear, state.tiltDeg);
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
  const cityPanelUi = mountCityPanel(cityPanelEl, store, (cityId) => {
    getActiveRenderer().focusCity(cityId);
  });
  const scrubberUi = mountScrubber(scrubberSlotEl, store);
  const whyDrawerUi = mountWhyDrawer(whyDrawerSlotEl, whyTriggerEl, store);

  function syncStageLayers(cameraMode: AppState['cameraMode']): void {
    stageEl.classList.toggle('stage-3d-ready', is3dActive);
    stage2dEl.classList.toggle('stage-layer--hidden', is3dActive);
    stageEl.classList.toggle('stage-orbit-view', is3dActive && cameraMode === 'orbit');
  }

  function teardown3d(): void {
    is3dActive = false;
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
    factory: (opts: { onContextLost?: () => void }) => EarthRenderer,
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
        instance = factory({ onContextLost: handleWebglFailure });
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

  function renderAll(state: AppState): void {
    const astronomy = getAstronomy(state);
    controlsUi.update(state, astronomy);
    minimapUi.update(state, astronomy);
    cityPanelUi.update(state, astronomy);
    scrubberUi.update(state, astronomy);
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
    stopWatchingReducedMotion();
    unsubscribe();
    teardown3d();
    svg2dRenderer.dispose();
    controlsUi.dispose();
    minimapUi.dispose();
    cityPanelUi.dispose();
    scrubberUi.dispose();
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
