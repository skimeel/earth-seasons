import { describe, expect, it, vi } from 'vitest';
import { bootApp } from '../src/main';
import type { EarthRenderer } from '../src/renderers/types';

function makeShellRoot(): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = `
    <header><div id="top-controls"></div><button id="why-trigger" type="button">Why I built this</button></header>
    <main>
      <section id="stage"><div id="stage-2d"></div><div id="stage-3d"></div><div id="stage-3d-rays"></div><div id="stage-hud"></div><div id="band-legend"></div></section>
      <aside><div id="minimap-slot"></div><div id="city-search-slot"></div><div id="city-panel"></div></aside>
    </main>
    <footer><div id="scrubber-slot"></div><div id="time-control-slot"></div></footer>
    <div id="why-drawer-slot"></div>
    <div id="live-region" aria-live="polite"></div>
  `;
  return root;
}

describe('progressive 2D-to-3D boot controller', () => {
  it('mounts 2D immediately and hands off latest mid-load state to lazy 3D (Review Focus #2)', async () => {
    let resolve3d!: (fn: () => EarthRenderer) => void;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(() => new Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>((r) => { resolve3d = r; }));

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    // Instant 2D mount on first paint
    expect(root.querySelector('#stage-2d svg[data-renderer="2d"]')).not.toBeNull();

    // User interacts before 3D chunk resolves
    app.store.setTilt(45);
    app.store.setDayOfYear(171.08);

    resolve3d(() => mock3d);
    await Promise.resolve();
    await Promise.resolve();

    expect(mock3d.mount).toHaveBeenCalledTimes(1);
    const [handedState] = (mock3d.update as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(handedState.tiltDeg).toBe(45);
    expect(handedState.dayOfYear).toBe(171.08);
    expect(root.querySelector('#stage')?.classList.contains('stage-3d-ready')).toBe(true);
    app.dispose();
  });

  it('never downloads 3D chunk when reducedMotion is true (Review Focus #4)', () => {
    const load3dRenderer = vi.fn();
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: true, initialRenderMode: '2d' },
    });
    expect(load3dRenderer).not.toHaveBeenCalled();
    expect(app.store.getState().renderMode).toBe('2d');
    app.dispose();
  });

  it('cancels pending 3D swap if user switches to 2D mid-load (Review Focus #2)', async () => {
    let resolve3d!: (fn: () => EarthRenderer) => void;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(() => new Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>((r) => { resolve3d = r; }));

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    app.store.setRenderMode('2d');
    resolve3d(() => mock3d);
    await Promise.resolve();
    await Promise.resolve();

    expect(mock3d.mount).not.toHaveBeenCalled();
    app.dispose();
  });

  it('recovers cleanly to 2D SVG if WebGL context is lost at runtime (Review Focus #4)', async () => {
    let triggerLost: (() => void) | undefined;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(async () => (opts: { onContextLost?: () => void }) => {
      triggerLost = opts.onContextLost;
      return mock3d;
    });

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    await Promise.resolve();
    await Promise.resolve();

    triggerLost?.();
    expect(app.store.getState().renderMode).toBe('2d');
    expect(app.store.getState().webglAvailable).toBe(false);
    expect(mock3d.dispose).toHaveBeenCalled();
    expect(root.querySelector('#stage')?.classList.contains('stage-3d-ready')).toBe(false);
    app.dispose();
  });

  it('reverts cleanly to 2D when lazy 3D chunk import rejects', async () => {
    const load3dRenderer = vi.fn(() => Promise.reject(new Error('Chunk failed to load')));
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(app.store.getState().renderMode).toBe('2d');
    expect(app.store.getState().webglAvailable).toBe(false);
    expect(root.querySelector('#stage')?.classList.contains('stage-3d-ready')).toBe(false);
    app.dispose();
  });

  it('ignores late 3D resolution after dispose and cancels pending animation frame', async () => {
    let resolve3d!: (fn: () => EarthRenderer) => void;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(() => new Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>((r) => { resolve3d = r; }));

    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(42);
    const cafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    app.store.setPlaying(true);
    expect(rafSpy).toHaveBeenCalled();

    app.dispose();
    expect(cafSpy).toHaveBeenCalledWith(42);

    resolve3d(() => mock3d);
    await Promise.resolve();
    await Promise.resolve();

    expect(mock3d.mount).not.toHaveBeenCalled();
    rafSpy.mockRestore();
    cafSpy.mockRestore();
  });

  it('pauses 2D updates while 3D is active and resumes 2D when switched back', async () => {
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(async () => () => mock3d);
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    await Promise.resolve();
    await Promise.resolve();

    const svg = root.querySelector('#stage-2d svg[data-renderer="2d"]')!;
    const beforeLabel = svg.getAttribute('aria-label');

    app.store.setTilt(0);
    expect(mock3d.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ tiltDeg: 0 }),
      expect.objectContaining({ tiltDeg: 0 }),
    );
    expect(svg.getAttribute('aria-label')).toBe(beforeLabel);

    app.store.setRenderMode('2d');
    expect(svg.getAttribute('aria-label')).toContain('0°');
    app.dispose();
  });

  it('routes city focus clicks to the active renderer', async () => {
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(async () => () => mock3d);
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    await Promise.resolve();
    await Promise.resolve();

    const melbourneCard = root.querySelector<HTMLButtonElement>('[data-city-card="melbourne"]')!;
    melbourneCard.click();

    expect(mock3d.focusCity).toHaveBeenCalledWith('melbourne');
    app.dispose();
  });

  it('queues at most one requestAnimationFrame per frame during playback', () => {
    let nextId = 1;
    const pending = new Map<number, FrameRequestCallback>();
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    });
    const cafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      pending.delete(id);
    });

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer: vi.fn(),
      capabilities: { webglAvailable: false, reducedMotion: false, initialRenderMode: '2d' },
    });

    const initialDay = app.store.getState().dayOfYear;
    app.store.setPlaying(true);
    expect(pending.size).toBe(1);

    const timestamps = [100, 116, 132, 148];
    let prevDay = initialDay;
    for (let i = 0; i < timestamps.length; i += 1) {
      const [entry] = pending.entries();
      expect(entry).toBeDefined();
      const [id, cb] = entry;
      pending.delete(id);
      cb(timestamps[i]);
      expect(pending.size).toBe(1);

      const day = app.store.getState().dayOfYear;
      if (i > 0) {
        const delta = ((day - prevDay) + 365) % 365;
        expect(delta).toBeGreaterThan(0);
      }
      prevDay = day;
    }

    app.dispose();
    expect(pending.size).toBe(0);
    rafSpy.mockRestore();
    cafSpy.mockRestore();
  });

  it('reverts cleanly to 2D if 3D mount throws', async () => {
    const mock3d: EarthRenderer = {
      mount: vi.fn(() => {
        throw new Error('WebGL init failed');
      }),
      update: vi.fn(),
      focusCity: vi.fn(),
      dispose: vi.fn(),
    };
    const load3dRenderer = vi.fn(async () => () => mock3d);
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(mock3d.dispose).toHaveBeenCalledTimes(1);
    expect(app.store.getState().webglAvailable).toBe(false);
    expect(app.store.getState().renderMode).toBe('2d');
    expect(root.querySelector('#stage')?.classList.contains('stage-3d-ready')).toBe(false);
    app.dispose();
  });

  it('falls back to 2D when chunk rejects after switching 3d -> 2d -> 3d mid-load', async () => {
    let reject3d!: (err: unknown) => void;
    const load3dRenderer = vi.fn(
      () =>
        new Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>((_resolve, reject) => {
          reject3d = reject;
        }),
    );

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    app.store.setRenderMode('2d');
    app.store.setRenderMode('3d');
    reject3d(new Error('Network error'));
    await Promise.resolve();
    await Promise.resolve();

    expect(app.store.getState().renderMode).toBe('2d');
    expect(app.store.getState().webglAvailable).toBe(false);
    app.dispose();
  });

  it('disposes 3D on switch to 2D and re-mounts from cached factory without re-downloading', async () => {
    const mock3dA: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const mock3dB: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const factory = vi.fn()
      .mockReturnValueOnce(mock3dA)
      .mockReturnValueOnce(mock3dB);
    const load3dRenderer = vi.fn(async () => factory);

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(mock3dA.mount).toHaveBeenCalledTimes(1);
    app.store.setRenderMode('2d');
    expect(mock3dA.dispose).toHaveBeenCalledTimes(1);
    expect(root.querySelector('#stage')?.classList.contains('stage-3d-ready')).toBe(false);

    app.store.setRenderMode('3d');
    expect(load3dRenderer).toHaveBeenCalledTimes(1);
    expect(mock3dB.mount).toHaveBeenCalledTimes(1);
    expect(root.querySelector('#stage')?.classList.contains('stage-3d-ready')).toBe(true);
    app.dispose();
  });

  it('honors explicit 3D toggle even when reducedMotion is true', async () => {
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(async () => () => mock3d);

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: true, initialRenderMode: '2d' },
    });
    expect(load3dRenderer).not.toHaveBeenCalled();

    app.store.setRenderMode('3d');
    await Promise.resolve();
    await Promise.resolve();

    expect(load3dRenderer).toHaveBeenCalledTimes(1);
    expect(mock3d.mount).toHaveBeenCalledTimes(1);
    expect(app.store.getState().renderMode).toBe('3d');
    app.dispose();
  });

  it('recovers cleanly to 2D if onContextLost fires synchronously during mount()', async () => {
    let triggerLost: (() => void) | undefined;
    const mock3d: EarthRenderer = {
      mount: vi.fn(() => {
        triggerLost?.();
      }),
      update: vi.fn(),
      focusCity: vi.fn(),
      dispose: vi.fn(),
    };
    const load3dRenderer = vi.fn(async () => (opts: { onContextLost?: () => void }) => {
      triggerLost = opts.onContextLost;
      return mock3d;
    });

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(mock3d.mount).toHaveBeenCalledTimes(1);
    expect(mock3d.update).not.toHaveBeenCalled();
    expect(mock3d.dispose).toHaveBeenCalledTimes(1);
    expect(app.store.getState().webglAvailable).toBe(false);
    expect(app.store.getState().renderMode).toBe('2d');
    expect(root.querySelector('#stage')?.classList.contains('stage-3d-ready')).toBe(false);
    app.dispose();
  });

  it('sets up a 30s interval when liveClock is active and clears it cleanly on pause or dispose', () => {
    vi.useFakeTimers();
    try {
      const root = makeShellRoot();
      const app = bootApp(root, {
        load3dRenderer: vi.fn(),
        capabilities: { webglAvailable: false, reducedMotion: false, initialRenderMode: '2d' },
      });
      const tickSpy = vi.spyOn(app.store, 'syncLiveClockTick');

      expect(tickSpy).not.toHaveBeenCalled();
      app.store.setLiveClock(true, new Date(Date.UTC(2025, 11, 21, 2, 0, 0)));

      vi.advanceTimersByTime(29_999);
      expect(tickSpy).toHaveBeenCalledTimes(0);

      vi.advanceTimersByTime(1);
      expect(tickSpy).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(30_000);
      expect(tickSpy).toHaveBeenCalledTimes(2);

      // Disabling liveClock clears interval
      app.store.setLiveClock(false);
      vi.advanceTimersByTime(60_000);
      expect(tickSpy).toHaveBeenCalledTimes(2);

      // Re-enabling and disposing clears interval
      app.store.setLiveClock(true, new Date(Date.UTC(2025, 11, 21, 3, 0, 0)));
      app.dispose();
      vi.advanceTimersByTime(60_000);
      expect(tickSpy).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('updates astronomy snapshot when utcHours or pinnedCityIds changes', async () => {
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(async () => () => mock3d);
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    await Promise.resolve();
    await Promise.resolve();

    app.store.setUtcHours(14);
    const [, afterUtcAstro] = (mock3d.update as ReturnType<typeof vi.fn>).mock.calls.at(-1)!;
    expect(afterUtcAstro.utcHours).toBe(14);
    expect(root.querySelector('[data-utc-readout]')?.textContent).toBe('14:00 UTC');

    app.store.addPinnedCity('tokyo');
    const [, afterPinAstro] = (mock3d.update as ReturnType<typeof vi.fn>).mock.calls.at(-1)!;
    expect(afterPinAstro.cities.map((c: { city: { id: string } }) => c.city.id)).toEqual([
      'melbourne',
      'london',
      'jakarta',
      'tokyo',
    ]);
    expect(root.querySelectorAll('[data-city-card]').length).toBe(4);
    app.dispose();
  });

  it('syncs #stage-3d-rays visibility with 3D earth sun-left alignment, orbit mode, and 2D mode', async () => {
    let onAligned: ((aligned: boolean) => void) | undefined;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(
      async () =>
        (opts: { onContextLost?: () => void; onSunLeftAlignedChange?: (aligned: boolean) => void }) => {
          onAligned = opts.onSunLeftAlignedChange;
          return mock3d;
        },
    );

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    const stage = root.querySelector('#stage')!;
    const rays = root.querySelector('#stage-3d-rays')!;

    // Before 3D mounts (showing 2D fallback), rays are hidden
    expect(stage.classList.contains('stage-sun-rays-hidden')).toBe(true);
    expect(rays.getAttribute('data-visible')).toBe('false');

    await Promise.resolve();
    await Promise.resolve();

    // 3D earth mode + sun-left aligned -> visible
    onAligned?.(true);
    expect(stage.classList.contains('stage-3d-ready')).toBe(true);
    expect(stage.classList.contains('stage-sun-rays-hidden')).toBe(false);
    expect(rays.getAttribute('data-visible')).toBe('true');

    // Orbiting away or focusing an off-axis city -> hidden
    onAligned?.(false);
    expect(stage.classList.contains('stage-sun-rays-hidden')).toBe(true);
    expect(rays.getAttribute('data-visible')).toBe('false');

    // Orbit camera mode -> hidden even if aligned callback were true
    onAligned?.(true);
    app.store.setCameraMode('orbit');
    expect(stage.classList.contains('stage-orbit-view')).toBe(true);
    expect(stage.classList.contains('stage-sun-rays-hidden')).toBe(true);
    expect(rays.getAttribute('data-visible')).toBe('false');

    // Back to earth mode then 2D mode -> hidden immediately in 2D
    app.store.setCameraMode('earth');
    expect(stage.classList.contains('stage-sun-rays-hidden')).toBe(false);
    app.store.setRenderMode('2d');
    expect(stage.classList.contains('stage-3d-ready')).toBe(false);
    expect(stage.classList.contains('stage-sun-rays-hidden')).toBe(true);
    expect(rays.getAttribute('data-visible')).toBe('false');

    app.dispose();
  });

  it('never downloads 3D or WebP textures when reducedMotion is true', () => {
    const load3dRenderer = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('Unexpected fetch during reducedMotion boot');
    });
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: true, initialRenderMode: '2d' },
    });
    try {
      expect(load3dRenderer).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(root.querySelector('img[src*="webp"], link[href*="textures"]')).toBeNull();
    } finally {
      app.dispose();
      fetchSpy.mockRestore();
    }
  });

  it('wires #reset-view-btn, #orbit-badges, and active city card toggle-to-reset', async () => {
    let onOffDefault: ((offDefault: boolean) => void) | undefined;
    const resetViewSpy = vi.fn();
    const mock3d: EarthRenderer = {
      mount: vi.fn(),
      update: vi.fn(),
      focusCity: vi.fn(),
      resetView: resetViewSpy,
      dispose: vi.fn(),
    };
    const load3dRenderer = vi.fn(
      async () =>
        (opts: {
          onContextLost?: () => void;
          onSunLeftAlignedChange?: (aligned: boolean) => void;
          onViewOffDefaultChange?: (offDefault: boolean) => void;
        }) => {
          onOffDefault = opts.onViewOffDefaultChange;
          return mock3d;
        },
    );

    const root = document.createElement('div');
    root.innerHTML = `
      <header><div id="top-controls"></div><button id="why-trigger" type="button">Why I built this</button></header>
      <main>
        <section id="stage">
          <div id="stage-2d"></div>
          <div id="stage-3d"></div>
          <div id="stage-3d-rays"></div>
          <button id="reset-view-btn" type="button" hidden>Reset view</button>
          <div id="orbit-badges" hidden>
            <span id="orbit-scale-badge">Not to scale</span>
            <span id="orbit-distance-note">Closest to Sun: Jan 3 (perihelion); farthest: Jul 4 (aphelion)</span>
          </div>
          <div id="stage-hud"></div>
          <div id="band-legend"></div>
        </section>
        <aside><div id="minimap-slot"></div><div id="city-search-slot"></div><div id="city-panel"></div></aside>
      </main>
      <footer><div id="scrubber-slot"></div><div id="time-control-slot"></div></footer>
      <div id="why-drawer-slot"></div>
      <div id="live-region" aria-live="polite"></div>
    `;

    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    const resetBtn = root.querySelector<HTMLButtonElement>('#reset-view-btn')!;
    const orbitBadges = root.querySelector<HTMLElement>('#orbit-badges')!;
    expect(resetBtn.hidden).toBe(true);
    expect(orbitBadges.hidden).toBe(true);

    await Promise.resolve();
    await Promise.resolve();

    // Off-default 3D camera shows Reset view button
    onOffDefault?.(true);
    expect(resetBtn.hidden).toBe(false);
    expect(orbitBadges.hidden).toBe(true);

    // Clicking Reset view clears selectedCity and calls renderer3d.resetView()
    const melbCard = root.querySelector<HTMLButtonElement>('[data-city-card="melbourne"]')!;
    melbCard.click();
    expect(app.store.getState().selectedCity).toBe('melbourne');
    expect(mock3d.focusCity).toHaveBeenCalledWith('melbourne');

    resetBtn.click();
    expect(app.store.getState().selectedCity).toBeNull();
    expect(resetViewSpy).toHaveBeenCalledTimes(1);

    // Clicking an already-selected city card toggles selectedCity to null and calls resetView()
    melbCard.click();
    expect(app.store.getState().selectedCity).toBe('melbourne');
    melbCard.click();
    expect(app.store.getState().selectedCity).toBeNull();
    expect(resetViewSpy).toHaveBeenCalledTimes(2);

    // Orbit mode hides Reset view and shows Orbit badges
    app.store.setCameraMode('orbit');
    expect(resetBtn.hidden).toBe(true);
    expect(orbitBadges.hidden).toBe(false);
    expect(root.querySelector('#orbit-scale-badge')?.textContent).toBe('Not to scale');

    // Switching to 2D hides Orbit badges
    app.store.setRenderMode('2d');
    expect(orbitBadges.hidden).toBe(true);

    app.dispose();
  });

  it('moves focus off #reset-view-btn cleanly on activation or hide and shows Reset view in 2D when cameraMode is orbit', async () => {
    let onOffDefault: ((offDefault: boolean) => void) | undefined;
    const resetViewSpy = vi.fn();
    const mock3d: EarthRenderer = {
      mount: vi.fn(),
      update: vi.fn(),
      focusCity: vi.fn(),
      resetView: resetViewSpy,
      dispose: vi.fn(),
    };
    const load3dRenderer = vi.fn(
      async () =>
        (opts: {
          onContextLost?: () => void;
          onSunLeftAlignedChange?: (aligned: boolean) => void;
          onViewOffDefaultChange?: (offDefault: boolean) => void;
        }) => {
          onOffDefault = opts.onViewOffDefaultChange;
          return mock3d;
        },
    );

    const root = document.createElement('div');
    root.innerHTML = `
      <header><div id="top-controls"></div><button id="why-trigger" type="button">Why I built this</button></header>
      <main>
        <section id="stage">
          <div id="stage-2d"></div>
          <div id="stage-3d"></div>
          <div id="stage-3d-rays"></div>
          <button id="reset-view-btn" type="button" hidden>Reset view</button>
          <div id="orbit-badges" hidden></div>
          <div id="stage-hud"></div>
          <div id="band-legend"></div>
        </section>
        <aside><div id="minimap-slot"></div><div id="city-search-slot"></div><div id="city-panel"></div></aside>
      </main>
      <footer><div id="scrubber-slot"></div><div id="time-control-slot"></div></footer>
      <div id="why-drawer-slot"></div>
      <div id="live-region" aria-live="polite"></div>
    `;
    document.body.append(root);

    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    try {
      await Promise.resolve();
      await Promise.resolve();

      const resetBtn = root.querySelector<HTMLButtonElement>('#reset-view-btn')!;
      const melbCard = root.querySelector<HTMLButtonElement>('[data-city-card="melbourne"]')!;
      const londonCard = root.querySelector<HTMLButtonElement>('[data-city-card="london"]')!;

      // (a1) Activating focused #reset-view-btn after selecting London returns focus to London's card button
      londonCard.click();
      expect(resetBtn.hidden).toBe(false);
      resetBtn.focus();
      expect(document.activeElement).toBe(resetBtn);
      resetBtn.click();
      expect(resetBtn.hidden).toBe(true);
      expect(document.activeElement).toBe(londonCard);
      expect(document.activeElement).not.toBe(document.body);

      // (a2) Activating focused #reset-view-btn when only 3D camera offset is dirty (no city selected)
      // moves focus to the first visible city card fallback and never drops to document.body
      onOffDefault?.(true);
      expect(resetBtn.hidden).toBe(false);
      resetBtn.focus();
      expect(document.activeElement).toBe(resetBtn);
      resetBtn.click();
      onOffDefault?.(false);
      expect(resetBtn.hidden).toBe(true);
      expect(document.activeElement).toBe(melbCard);
      expect(document.activeElement).not.toBe(document.body);

      // (a3) Hiding #reset-view-btn while focused (e.g. entering Orbit mode) moves focus cleanly off it
      onOffDefault?.(true);
      expect(resetBtn.hidden).toBe(false);
      resetBtn.focus();
      expect(document.activeElement).toBe(resetBtn);
      app.store.setCameraMode('orbit');
      expect(resetBtn.hidden).toBe(true);
      expect(document.activeElement).toBe(melbCard);
      expect(document.activeElement).not.toBe(document.body);

      // (b) Switching from 3D Orbit to 2D while a city is selected keeps #reset-view-btn visible
      londonCard.click();
      expect(app.store.getState().cameraMode).toBe('orbit');
      expect(app.store.getState().selectedCity).toBe('london');
      expect(resetBtn.hidden).toBe(true);

      app.store.setRenderMode('2d');
      expect(app.store.getState().cameraMode).toBe('orbit');
      expect(resetBtn.hidden).toBe(false);
    } finally {
      app.dispose();
      root.remove();
    }
  });
});
