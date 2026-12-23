import { describe, expect, it, vi } from 'vitest';
import { bootApp } from '../src/main';
import type { EarthRenderer } from '../src/renderers/types';

function makeShellRoot(): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = `
    <header><div id="top-controls"></div><button id="why-trigger" type="button">Why I built this</button></header>
    <main>
      <section id="stage"><div id="stage-2d"></div><div id="stage-3d"></div><div id="stage-hud"></div><div id="band-legend"></div></section>
      <aside><div id="minimap-slot"></div><div id="city-panel"></div></aside>
    </main>
    <footer id="scrubber-slot"></footer>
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
});
