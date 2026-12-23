import { describe, expect, it, vi } from 'vitest';
import { computeAstronomy, getEclipticLongitudeDeg } from '../src/engine/astronomy';
import { createStore } from '../src/engine/store';
import { mountCityPanel } from '../src/ui/cityPanel';
import { mountControls } from '../src/ui/controls';
import { mountMinimap } from '../src/ui/minimap';
import { mountScrubber } from '../src/ui/scrubber';
import { mountWhyDrawer } from '../src/ui/whyDrawer';

function mockRect(el: Element, left: number, top: number, width: number, height: number): void {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }),
  });
}

describe('UI controls and accessibility', () => {
  it('supports full keyboard navigation on the Jan-Dec scrubber including wraparound (Review Focus #1)', () => {
    const el = document.createElement('div');
    const store = createStore({ dayOfYear: 0 });
    const comp = mountScrubber(el, store);
    comp.update(store.getState(), computeAstronomy(0, 23.5));

    const slider = el.querySelector<HTMLElement>('[role="slider"]')!;
    expect(slider.getAttribute('aria-valuemin')).toBe('0');
    expect(slider.getAttribute('aria-valuemax')).toBe('364');
    expect(slider.getAttribute('aria-valuetext')).toContain('Jan 1');

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(364);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    expect(store.getState().dayOfYear).toBe(6);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(78.4);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(364);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(0);
    comp.dispose();
  });

  it('toggles Play/Pause action aria-label without setting conflicting aria-pressed', () => {
    const el = document.createElement('div');
    const store = createStore({ dayOfYear: 0, isPlaying: false });
    const comp = mountScrubber(el, store);
    comp.update(store.getState(), computeAstronomy(0, 23.5));

    const playBtn = el.querySelector<HTMLButtonElement>('[data-scrubber-play]')!;
    expect(playBtn.getAttribute('aria-label')).toBe('Play year');
    expect(playBtn.hasAttribute('aria-pressed')).toBe(false);

    playBtn.click();
    expect(store.getState().isPlaying).toBe(true);
    comp.update(store.getState(), computeAstronomy(0, 23.5));
    expect(playBtn.getAttribute('aria-label')).toBe('Pause year');
    expect(playBtn.hasAttribute('aria-pressed')).toBe(false);

    playBtn.click();
    expect(store.getState().isPlaying).toBe(false);
    comp.update(store.getState(), computeAstronomy(0, 23.5));
    expect(playBtn.getAttribute('aria-label')).toBe('Play year');
    expect(playBtn.hasAttribute('aria-pressed')).toBe(false);

    store.setReducedMotion(true);
    comp.update(store.getState(), computeAstronomy(0, 23.5));
    expect(playBtn.disabled).toBe(true);
    expect(playBtn.title).toBe('Autoplay disabled for reduced motion');
    playBtn.click();
    expect(store.getState().isPlaying).toBe(false);

    store.setReducedMotion(false);
    comp.update(store.getState(), computeAstronomy(0, 23.5));
    expect(playBtn.disabled).toBe(false);
    expect(playBtn.title).toBe('');

    comp.dispose();
  });

  it('renders Melbourne, London, and Jakarta cards live and invokes focus callback on click', () => {
    const el = document.createElement('div');
    const store = createStore();
    const onFocus = vi.fn();
    const panel = mountCityPanel(el, store, onFocus);
    panel.update(store.getState(), computeAstronomy(354.44, 23.5));

    expect(el.textContent).toContain('Melbourne');
    expect(el.textContent).toContain('14h 38m');
    expect(el.textContent).toContain('London');
    expect(el.textContent).toContain('7h 35m');
    expect(el.textContent).toContain('Jakarta');
    expect(el.textContent).toContain('12h 22m');

    const melbFill = el.querySelector<HTMLElement>('[data-city-card="melbourne"] [data-city-bar-fill]')!;
    expect(melbFill.style.transform).toMatch(/^scaleX\(/);
    expect(melbFill.style.width).toBe('');

    el.querySelector<HTMLButtonElement>('[data-city-card="jakarta"]')?.click();
    expect(onFocus).toHaveBeenCalledWith('jakarta');
    expect(store.getState().selectedCity).toBe('jakarta');
    panel.dispose();
  });

  it('updates climate legend to show Subtropical squeezed out at 45 deg and announces tilt via aria-live', () => {
    const topBar = document.createElement('div');
    const stageHud = document.createElement('div');
    const legend = document.createElement('div');
    const liveRegion = document.createElement('div');
    const store = createStore();
    const controls = mountControls({ topBar, stageHud, legend, liveRegion }, store);

    controls.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(legend.textContent).toContain('Subtropical');
    expect(legend.textContent).toContain('23.5°-35°');

    topBar.querySelector<HTMLButtonElement>('[data-tilt="45"]')?.click();
    const next = store.getState();
    controls.update(next, computeAstronomy(next.dayOfYear, next.tiltDeg));
    expect(next.tiltDeg).toBe(45);
    expect(legend.textContent).toContain('Squeezed out at 45°');
    expect(liveRegion.textContent).toContain('45°');
    controls.dispose();
  });

  it('opens and closes Why I built this drawer with Esc and restores focus to trigger', () => {
    const container = document.createElement('div');
    const trigger = document.createElement('button');
    document.body.append(trigger, container);
    const store = createStore();
    const drawer = mountWhyDrawer(container, trigger, store);

    store.setWhyOpen(true);
    drawer.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toContain('User goal');
    expect(container.textContent).toContain('V1 scope trade-offs');
    expect(container.textContent).toContain('Performance budget');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    drawer.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(store.getState().whyOpen).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    drawer.dispose();
    trigger.remove();
    container.remove();
  });

  it('syncs minimap Earth|Orbit toggle with store', () => {
    const el = document.createElement('div');
    const store = createStore({ webglAvailable: true, renderMode: '3d' });
    const map = mountMinimap(el, store);
    map.update(store.getState(), computeAstronomy(354.44, 23.5));
    el.querySelector<HTMLButtonElement>('[data-camera-mode="orbit"]')?.click();
    expect(store.getState().cameraMode).toBe('orbit');
    map.dispose();
  });

  it('converts minimap pointer click and drag positions to matching ecliptic dayOfYear with orbit parity', () => {
    const el = document.createElement('div');
    const store = createStore({ webglAvailable: true, renderMode: '3d', dayOfYear: 0 });
    const map = mountMinimap(el, store);
    map.update(store.getState(), computeAstronomy(0, 23.5));

    const svg = el.querySelector<SVGSVGElement>('svg')!;
    mockRect(svg, 0, 0, 176, 164);

    const dispatchPointer = (type: string, x: number, y: number) => {
      svg.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          button: 0,
        }),
      );
    };

    // Mar = bottom (88, 124) => 0 deg => ~78.4
    dispatchPointer('pointerdown', 88, 124);
    expect(store.getState().dayOfYear).toBeCloseTo(78.4, 1);

    // Jun = right (130, 82) => 90 deg => ~171.08
    dispatchPointer('pointerdown', 130, 82);
    expect(store.getState().dayOfYear).toBeCloseTo(171.08, 1);

    // Sep = top (88, 40) => 180 deg => ~264.68
    dispatchPointer('pointerdown', 88, 40);
    expect(store.getState().dayOfYear).toBeCloseTo(264.68, 1);

    // Dec = left (46, 82) => 270 deg => ~354.44
    dispatchPointer('pointerdown', 46, 82);
    expect(store.getState().dayOfYear).toBeCloseTo(354.44, 1);

    // Intermediate 45 deg (bottom-right) should invert accurately without snapping
    const midX = 88 + 42 * Math.SQRT1_2;
    const midY = 82 + 42 * Math.SQRT1_2;
    dispatchPointer('pointerdown', midX, midY);
    expect(getEclipticLongitudeDeg(store.getState().dayOfYear)).toBeCloseTo(45, 0);

    // Orbit button is disabled with tooltip in 2D mode
    store.setRenderMode('2d');
    map.update(store.getState(), computeAstronomy(store.getState().dayOfYear, 23.5));
    const orbitBtn = el.querySelector<HTMLButtonElement>('[data-camera-mode="orbit"]')!;
    expect(orbitBtn.disabled).toBe(true);
    expect(orbitBtn.title).toBe('Orbit camera requires 3D');

    map.dispose();
  });

  it('keeps minimap axis arrow pointing -X scaled by tilt and aligns sightline wedge to 3D Earth camera', () => {
    const el = document.createElement('div');
    const store = createStore({ webglAvailable: true, renderMode: '3d', cameraMode: 'earth' });
    const map = mountMinimap(el, store);

    const axisGroup = el.querySelector<SVGGElement>('[data-axis-group]')!;
    const axisLine = el.querySelector<SVGLineElement>('.minimap__axis-line')!;
    const wedge = el.querySelector<SVGGElement>('[data-sightline-wedge]')!;
    const camDot = el.querySelector<SVGCircleElement>('.minimap__camera-dot')!;

    // 0 deg hides axis arrow
    map.update(store.getState(), computeAstronomy(171.08, 0));
    expect(axisGroup.getAttribute('data-active')).toBe('false');
    expect(axisGroup.getAttribute('opacity')).toBe('0');

    // 23.5 deg points left (-X)
    map.update(store.getState(), computeAstronomy(171.08, 23.5));
    expect(axisGroup.getAttribute('data-active')).toBe('true');
    const len23 = Number(axisGroup.getAttribute('data-axis-length'));
    expect(Number(axisLine.getAttribute('x2'))).toBeLessThan(0);

    // At Jun (90 deg), camera direction (-cos 90, sin 90) = (0, +1) (below Earth)
    expect(Number(camDot.getAttribute('cx'))).toBeCloseTo(0, 1);
    expect(Number(camDot.getAttribute('cy'))).toBeGreaterThan(0);
    expect(wedge.getAttribute('data-visible')).toBe('true');

    // 45 deg still points left (-X) with longer arrow
    map.update(store.getState(), computeAstronomy(354.44, 45));
    expect(Number(axisGroup.getAttribute('data-axis-length'))).toBeGreaterThan(len23);
    expect(Number(axisLine.getAttribute('x2'))).toBeLessThan(0);

    // At Dec (270 deg), camera direction (-cos 270, sin 270) = (0, -1) (above Earth)
    expect(Number(camDot.getAttribute('cx'))).toBeCloseTo(0, 1);
    expect(Number(camDot.getAttribute('cy'))).toBeLessThan(0);

    // Orbit view hides the sightline wedge
    store.setCameraMode('orbit');
    map.update(store.getState(), computeAstronomy(354.44, 45));
    expect(wedge.getAttribute('data-visible')).toBe('false');
    expect(wedge.getAttribute('opacity')).toBe('0');

    map.dispose();
  });

  it('does not spam aria-live region during continuous day scrubbing, only on discrete transitions', () => {
    const topBar = document.createElement('div');
    const stageHud = document.createElement('div');
    const legend = document.createElement('div');
    const liveRegion = document.createElement('div');
    const store = createStore({ dayOfYear: 10, webglAvailable: true, renderMode: '3d' });
    const controls = mountControls({ topBar, stageHud, legend, liveRegion }, store);

    controls.update(store.getState(), computeAstronomy(10, 23.5));
    expect(liveRegion.textContent).toBe('');

    for (const day of [11, 12, 15, 20, 40, 110, 140]) {
      store.setDayOfYear(day);
      controls.update(store.getState(), computeAstronomy(day, 23.5));
    }
    expect(liveRegion.textContent).toBe('');

    // Snapping to a milestone announces it
    store.setDayOfYear(171.08);
    controls.update(store.getState(), computeAstronomy(171.08, 23.5));
    expect(liveRegion.textContent).toContain('June Solstice');

    // Camera mode transition announces it
    store.setCameraMode('orbit');
    controls.update(store.getState(), computeAstronomy(171.08, 23.5));
    expect(liveRegion.textContent).toContain('Orbit');

    // Render mode transition announces it
    store.setRenderMode('2d');
    controls.update(store.getState(), computeAstronomy(171.08, 23.5));
    expect(liveRegion.textContent).toContain('2D');

    controls.dispose();
  });

  it('keeps DOM element identity and keyboard focus stable across updates', () => {
    const scrubberEl = document.createElement('div');
    document.body.append(scrubberEl);
    const store = createStore({ dayOfYear: 100 });
    const scrubber = mountScrubber(scrubberEl, store);
    scrubber.update(store.getState(), computeAstronomy(100, 23.5));

    const sliderBefore = scrubberEl.querySelector<HTMLElement>('[role="slider"]')!;
    sliderBefore.focus();
    store.setDayOfYear(120);
    scrubber.update(store.getState(), computeAstronomy(120, 23.5));

    expect(scrubberEl.querySelector('[role="slider"]')).toBe(sliderBefore);
    expect(document.activeElement).toBe(sliderBefore);

    scrubber.dispose();
    scrubberEl.remove();
  });

  it('cleans up DOM and window listeners on dispose()', () => {
    const scrubberEl = document.createElement('div');
    const minimapEl = document.createElement('div');
    const cityEl = document.createElement('div');
    const topBar = document.createElement('div');
    const stageHud = document.createElement('div');
    const legend = document.createElement('div');
    const liveRegion = document.createElement('div');
    const drawerEl = document.createElement('div');
    const trigger = document.createElement('button');
    document.body.append(trigger, drawerEl);

    const store = createStore({ dayOfYear: 10, webglAvailable: true, renderMode: '3d', whyOpen: true });
    const onFocus = vi.fn();

    const scrubber = mountScrubber(scrubberEl, store);
    const minimap = mountMinimap(minimapEl, store);
    const cityPanel = mountCityPanel(cityEl, store, onFocus);
    const controls = mountControls({ topBar, stageHud, legend, liveRegion }, store);
    const drawer = mountWhyDrawer(drawerEl, trigger, store);

    const slider = scrubberEl.querySelector<HTMLElement>('[role="slider"]')!;
    const svg = minimapEl.querySelector<SVGSVGElement>('svg')!;
    const cityBtn = cityEl.querySelector<HTMLButtonElement>('[data-city-card="london"]')!;
    const tiltBtn = topBar.querySelector<HTMLButtonElement>('[data-tilt="45"]')!;
    mockRect(svg, 0, 0, 176, 164);

    drawer.update(store.getState(), computeAstronomy(10, 23.5));

    scrubber.dispose();
    minimap.dispose();
    cityPanel.dispose();
    controls.dispose();
    drawer.dispose();

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(10);

    svg.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 130, clientY: 82, button: 0 }));
    expect(store.getState().dayOfYear).toBe(10);

    cityBtn.click();
    expect(onFocus).not.toHaveBeenCalled();

    tiltBtn.click();
    expect(store.getState().tiltDeg).toBe(23.5);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(store.getState().whyOpen).toBe(true);

    trigger.click();
    expect(store.getState().whyOpen).toBe(true);

    trigger.remove();
    drawerEl.remove();
  });
});
