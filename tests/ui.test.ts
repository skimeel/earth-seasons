import { describe, expect, it, vi } from 'vitest';
import { computeAstronomy, getEclipticLongitudeDeg } from '../src/engine/astronomy';
import { createStore } from '../src/engine/store';
import { mountCityPanel } from '../src/ui/cityPanel';
import { mountCitySearch } from '../src/ui/citySearch';
import { mountControls } from '../src/ui/controls';
import { mountMinimap } from '../src/ui/minimap';
import { mountScrubber } from '../src/ui/scrubber';
import { mountTimeControl } from '../src/ui/timeControl';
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
    el.querySelector<HTMLButtonElement>('[data-city-card="jakarta"]')?.click();
    expect(store.getState().selectedCity).toBeNull();
    expect(onFocus).toHaveBeenCalledTimes(1);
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

  it('opens and closes Why I built this drawer with credible PM copy, Tab trap, Esc, and focus restore', () => {
    const container = document.createElement('div');
    const trigger = document.createElement('button');
    document.body.append(trigger, container);
    const store = createStore();
    const drawer = mountWhyDrawer(container, trigger, store);

    store.setWhyOpen(true);
    drawer.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const text = container.textContent ?? '';
    expect(text).toContain('Hypothesis');
    expect(text).toContain('interactive prototype');
    expect(text).toContain('Key product decisions');
    expect(container.querySelectorAll('.why-drawer__list > li').length).toBe(4);
    expect(text).toContain('00:00 to 23:45 UTC');
    expect(text).not.toContain('00:00 to 24:00');
    expect(text).not.toContain('—');
    expect(text).not.toContain('·');
    expect(text).not.toContain('→');
    expect(text).toContain('Shipped performance budget');
    expect(text).toContain('30.3 KB');
    expect(text).toContain('35 KB');
    expect(text).toContain('172.0 KB');
    expect(text).toContain('215 KB');
    expect(text).toContain('214.6 KB');
    expect(text).toContain('320 KB');
    expect(text).toContain('Imagery and portfolio');
    expect(text).toContain('NASA Visible Earth Blue Marble');
    expect(text).toContain('NASA Earth Observatory Black Marble');

    const closeBtn = container.querySelector<HTMLButtonElement>('[data-why-close]')!;
    const portfolioLink = container.querySelector<HTMLAnchorElement>('a.why-drawer__link')!;
    expect(portfolioLink.getAttribute('href')).toBe('https://brianwiseso.me');
    expect(portfolioLink.getAttribute('target')).toBe('_blank');
    expect(portfolioLink.getAttribute('rel')).toBe('noopener noreferrer');
    expect(portfolioLink.textContent).toBe('More work at brianwiseso.me');

    // Tab trap cycles between closeBtn and portfolioLink
    expect(document.activeElement).toBe(closeBtn);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true }));
    expect(document.activeElement).toBe(portfolioLink);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(document.activeElement).toBe(closeBtn);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    drawer.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(store.getState().whyOpen).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    drawer.dispose();
    trigger.remove();
    container.remove();
  });

  it('shows Noon sun label, 12h midpoint tick, below-horizon polar night arc, and deselect reset on city cards', () => {
    const el = document.createElement('div');
    const store = createStore({ dayOfYear: 354.44, tiltDeg: 45 });
    const onFocus = vi.fn();
    const onReset = vi.fn(() => {
      store.selectCity(null);
    });
    const panel = mountCityPanel(el, store, onFocus, onReset);
    const astro45 = computeAstronomy(354.44, 45);
    panel.update(store.getState(), astro45);

    const melbRow = el.querySelector<HTMLElement>('[data-city-card-row="melbourne"]')!;
    const londonRow = el.querySelector<HTMLElement>('[data-city-card-row="london"]')!;

    // Noon sun label and 12h midpoint tick on every card
    expect(melbRow.querySelector('.city-card__noon-label')?.textContent).toBe('Noon sun');
    expect(londonRow.querySelector('.city-card__noon-label')?.textContent).toBe('Noon sun');
    expect(el.querySelectorAll('.city-card__bar [data-bar-midpoint="12h"]').length).toBe(3);

    // London polar night at 45 deg Dec Solstice
    const londonAngle = londonRow.querySelector<HTMLElement>('[data-city-angle]')!;
    expect(londonAngle.textContent).toBe('6.5° below horizon');
    expect(londonAngle.getAttribute('data-below-horizon')).toBe('true');

    const londonHorizonY = Number(
      londonRow.querySelector<SVGLineElement>('.city-card__arc-horizon')!.getAttribute('y1'),
    );
    const londonSunDot = londonRow.querySelector<SVGCircleElement>('.city-card__arc-sun')!;
    const londonSunRay = londonRow.querySelector<SVGLineElement>('.city-card__arc-ray')!;
    expect(Number(londonSunDot.getAttribute('cy'))).toBeGreaterThan(londonHorizonY);
    expect(londonSunDot.getAttribute('data-below-horizon')).toBe('true');
    expect(londonSunRay.getAttribute('opacity')).toBe('0');

    // Melbourne above horizon
    const melbAngle = melbRow.querySelector<HTMLElement>('[data-city-angle]')!;
    const melbSnap = astro45.cities.find((c) => c.city.id === 'melbourne')!;
    expect(melbAngle.textContent).toBe(melbSnap.noonAngleFormatted);
    expect(melbAngle.getAttribute('data-below-horizon')).toBe('false');
    const melbHorizonY = Number(
      melbRow.querySelector<SVGLineElement>('.city-card__arc-horizon')!.getAttribute('y1'),
    );
    const melbSunDot = melbRow.querySelector<SVGCircleElement>('.city-card__arc-sun')!;
    const melbSunRay = melbRow.querySelector<SVGLineElement>('.city-card__arc-ray')!;
    expect(Number(melbSunDot.getAttribute('cy'))).toBeLessThanOrEqual(melbHorizonY);
    expect(melbSunRay.getAttribute('opacity')).toBe('1');

    // Clicking an already-selected city card clears selection and invokes onResetView
    const melbBtn = melbRow.querySelector<HTMLButtonElement>('[data-city-card="melbourne"]')!;
    melbBtn.click();
    expect(store.getState().selectedCity).toBe('melbourne');
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledWith('melbourne');
    expect(onReset).not.toHaveBeenCalled();

    melbBtn.click();
    expect(store.getState().selectedCity).toBeNull();
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledTimes(1);

    panel.dispose();
  });

  it('displays persistent stage thesis in stage HUD', () => {
    const topBar = document.createElement('div');
    const stageHud = document.createElement('div');
    const legend = document.createElement('div');
    const liveRegion = document.createElement('div');
    const store = createStore();
    const controls = mountControls({ topBar, stageHud, legend, liveRegion }, store);

    controls.update(store.getState(), computeAstronomy(354.44, 23.5));
    const thesis = stageHud.querySelector<HTMLElement>('[data-stage-thesis]')!;
    expect(thesis).toBeTruthy();
    expect(thesis.textContent).toBe(
      "Seasons come from Earth's axial tilt rather than distance to the Sun.",
    );
    expect(thesis.textContent).not.toContain('—');
    controls.dispose();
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
    const timeEl = document.createElement('div');
    const minimapEl = document.createElement('div');
    const searchEl = document.createElement('div');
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
    const timeControl = mountTimeControl(timeEl, store);
    const minimap = mountMinimap(minimapEl, store);
    const citySearch = mountCitySearch(searchEl, store);
    const cityPanel = mountCityPanel(cityEl, store, onFocus);
    const controls = mountControls({ topBar, stageHud, legend, liveRegion }, store);
    const drawer = mountWhyDrawer(drawerEl, trigger, store);

    const astro = computeAstronomy(10, 23.5);
    citySearch.update(store.getState(), astro);
    cityPanel.update(store.getState(), astro);
    timeControl.update(store.getState(), astro);
    drawer.update(store.getState(), astro);

    const slider = scrubberEl.querySelector<HTMLElement>('[role="slider"]')!;
    const utcSlider = timeEl.querySelector<HTMLElement>('[role="slider"]')!;
    const svg = minimapEl.querySelector<SVGSVGElement>('svg')!;
    const cityBtn = cityEl.querySelector<HTMLButtonElement>('[data-city-card="london"]')!;
    const tiltBtn = topBar.querySelector<HTMLButtonElement>('[data-tilt="45"]')!;
    const styleBtn = topBar.querySelector<HTMLButtonElement>('[data-globe-style="stylized"]')!;
    const searchInput = searchEl.querySelector<HTMLInputElement>('[role="combobox"]')!;
    mockRect(svg, 0, 0, 176, 164);

    scrubber.dispose();
    timeControl.dispose();
    minimap.dispose();
    citySearch.dispose();
    cityPanel.dispose();
    controls.dispose();
    drawer.dispose();

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(10);

    utcSlider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store.getState().utcHours).toBe(5.5);

    svg.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 130, clientY: 82, button: 0 }));
    expect(store.getState().dayOfYear).toBe(10);

    searchInput.value = 'tok';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(searchInput.getAttribute('aria-expanded')).toBe('false');

    cityBtn.click();
    expect(onFocus).not.toHaveBeenCalled();

    tiltBtn.click();
    expect(store.getState().tiltDeg).toBe(23.5);

    styleBtn.click();
    expect(store.getState().globeStyle).toBe('satellite');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(store.getState().whyOpen).toBe(true);

    trigger.click();
    expect(store.getState().whyOpen).toBe(true);

    trigger.remove();
    drawerEl.remove();
  });

  it('supports offline city search combobox pinning up to 4 cities, cap message, and reset', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const store = createStore();
    const search = mountCitySearch(el, store);
    search.update(store.getState(), computeAstronomy(354.44, 23.5, 2));

    const input = el.querySelector<HTMLInputElement>('[role="combobox"]')!;
    const listbox = el.querySelector<HTMLElement>('[role="listbox"]')!;
    const resetBtn = el.querySelector<HTMLButtonElement>('[data-city-reset]')!;

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-controls')).toBe(listbox.id);
    expect(el.textContent).toContain('3 / 4 cities');
    expect(resetBtn.hidden).toBe(true);

    // Search "tok" -> Tokyo appears; ArrowDown + Enter pins Tokyo (4/4)
    input.value = 'tok';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(listbox.textContent).toContain('Tokyo');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    const activeId = input.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    const activeEl = el.querySelector<HTMLElement>(`#${activeId}`);
    expect(activeEl?.getAttribute('data-city-option')).toBe('tokyo');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    search.update(store.getState(), computeAstronomy(354.44, 23.5, 2));

    expect(store.getState().pinnedCityIds).toEqual(['melbourne', 'london', 'jakarta', 'tokyo']);
    expect(el.textContent).toContain('4 / 4 cities');
    expect(resetBtn.hidden).toBe(false);
    expect(input.value).toBe('');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(el.textContent).toContain('4 of 4 pinned; remove one to add another');
    const statusEl = el.querySelector<HTMLElement>('[data-city-search-status]')!;
    expect(statusEl.hidden).toBe(false);

    // Already-pinned result shows Pinned badge, is non-clickable, and cap banner moves inside open listbox
    input.value = 'melb';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const openCapBanner = listbox.querySelector<HTMLElement>('[data-city-cap-banner]')!;
    expect(openCapBanner).toBeTruthy();
    expect(openCapBanner.getAttribute('role')).toBe('presentation');
    expect(openCapBanner.textContent).toBe('4 of 4 pinned; remove one to add another');
    expect(statusEl.hidden).toBe(true);
    const melbOption = el.querySelector<HTMLElement>('[data-city-option="melbourne"]')!;
    expect(melbOption.textContent).toContain('Pinned');
    expect(melbOption.getAttribute('aria-disabled')).toBe('true');
    melbOption.click();
    expect(store.getState().pinnedCityIds.length).toBe(4);

    // Trying to add a 5th city shows cap banner inside listbox, skips banner on ArrowDown, and keeps length 4
    input.value = 'paris';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(listbox.querySelector('[data-city-cap-banner]')?.textContent).toBe(
      '4 of 4 pinned; remove one to add another',
    );
    expect(statusEl.hidden).toBe(true);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    search.update(store.getState(), computeAstronomy(354.44, 23.5, 2));
    expect(store.getState().pinnedCityIds.length).toBe(4);
    expect(store.getState().pinnedCityIds).not.toContain('paris');
    expect(listbox.querySelector('[data-city-cap-banner]')?.textContent).toBe(
      '4 of 4 pinned; remove one to add another',
    );

    // Escape closes listbox and restores external status line
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(statusEl.hidden).toBe(false);

    // Outside click closes listbox
    input.value = 'syd';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('true');
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('false');

    // Clicking Reset restores Melbourne/London/Jakarta, clears query, closes listbox, and returns focus to search input
    input.value = 'paris';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(listbox.hidden).toBe(false);
    resetBtn.focus();
    resetBtn.click();
    search.update(store.getState(), computeAstronomy(354.44, 23.5, 2));
    expect(store.getState().pinnedCityIds).toEqual(['melbourne', 'london', 'jakarta']);
    expect(input.value).toBe('');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(listbox.hidden).toBe(true);
    expect(el.textContent).toContain('3 / 4 cities');
    expect(resetBtn.hidden).toBe(true);
    expect(document.activeElement).toBe(input);

    search.dispose();
    expect(el.children.length).toBe(0);
    el.remove();
  });

  it('renders 1..4 dynamic city cards with live IANA clocks, phase badges, valid buttons, and remove guards', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const store = createStore({ dayOfYear: 354.44, utcHours: 2 });
    const onFocus = vi.fn();
    const panel = mountCityPanel(el, store, onFocus);

    const initialAstro = computeAstronomy(354.44, 23.5, 2);
    panel.update(store.getState(), initialAstro);

    // Valid HTML5: no nested button inside button
    expect(el.querySelector('button button')).toBeNull();

    // Slot indices and live IANA clocks + phase badges
    const melbRow = el.querySelector<HTMLElement>('[data-slot-index="0"]')!;
    const melbCardBtn = melbRow.querySelector<HTMLButtonElement>('[data-city-card="melbourne"]')!;
    expect(melbRow.textContent).toContain('13:00 AEDT');
    expect(melbRow.querySelector('[data-city-phase]')?.getAttribute('data-city-phase')).toBe('day');
    expect(el.textContent).toContain('02:00 GMT');
    expect(el.querySelector('[data-city-card-row="london"] [data-city-phase]')?.getAttribute('data-city-phase')).toBe('night');

    // Focus preservation across live clock updates
    melbCardBtn.focus();
    store.setUtcHours(3);
    panel.update(store.getState(), computeAstronomy(354.44, 23.5, 3));
    expect(el.querySelector('[data-city-card="melbourne"]')).toBe(melbCardBtn);
    expect(document.activeElement).toBe(melbCardBtn);
    expect(melbRow.textContent).toContain('14:00 AEDT');

    // Remove drops a city cleanly down to 1 remaining, keeping focus on adjacent city card button
    const jakartaRemoveBtn = el.querySelector<HTMLButtonElement>('[data-remove-city="jakarta"]')!;
    jakartaRemoveBtn.focus();
    jakartaRemoveBtn.click();
    expect(store.getState().pinnedCityIds).toEqual(['melbourne', 'london']);
    const afterTwo = store.getState();
    panel.update(
      afterTwo,
      computeAstronomy(
        afterTwo.dayOfYear,
        afterTwo.tiltDeg,
        afterTwo.utcHours,
        initialAstro.cities.filter((c) => c.city.id !== 'jakarta').map((c) => c.city),
      ),
    );
    expect(el.querySelectorAll('[data-city-card]').length).toBe(2);
    expect(document.activeElement).toBe(el.querySelector('[data-city-card="london"]'));

    const londonRemoveBtn = el.querySelector<HTMLButtonElement>('[data-remove-city="london"]')!;
    londonRemoveBtn.focus();
    londonRemoveBtn.click();
    const afterOne = store.getState();
    expect(afterOne.pinnedCityIds).toEqual(['melbourne']);
    panel.update(
      afterOne,
      computeAstronomy(afterOne.dayOfYear, afterOne.tiltDeg, afterOne.utcHours, [initialAstro.cities[0].city]),
    );
    expect(el.querySelectorAll('[data-city-card]').length).toBe(1);
    expect(document.activeElement).toBe(el.querySelector('[data-city-card="melbourne"]'));
    const lastRemoveBtn = el.querySelector<HTMLButtonElement>('[data-remove-city="melbourne"]')!;
    expect(lastRemoveBtn.hidden).toBe(true);
    expect(lastRemoveBtn.disabled).toBe(true);

    panel.dispose();
    el.remove();
  });

  it('initializes UTC slider ARIA to 05:30 UTC and 00:00 to 23:45 range', () => {
    const el = document.createElement('div');
    const store = createStore();
    const tc = mountTimeControl(el, store);
    const slider = el.querySelector<HTMLElement>('[role="slider"]')!;
    expect(slider.getAttribute('aria-label')).toBe('UTC time of day (00:00 to 23:45)');
    expect(slider.getAttribute('aria-valuenow')).toBe('330');
    expect(slider.getAttribute('aria-valuetext')).toBe('05:30 UTC');

    tc.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(slider.getAttribute('aria-valuenow')).toBe('330');
    expect(slider.getAttribute('aria-valuetext')).toBe('05:30 UTC');
    tc.dispose();
  });

  it('controls UTC time of day with keyboard wraparound and Live now toggle', () => {
    const el = document.createElement('div');
    const store = createStore({ dayOfYear: 354.44, utcHours: 2, liveClock: false });
    const tc = mountTimeControl(el, store);
    tc.update(store.getState(), computeAstronomy(354.44, 23.5, 2));

    const slider = el.querySelector<HTMLElement>('[role="slider"]')!;
    const liveBtn = el.querySelector<HTMLButtonElement>('[data-live-clock]')!;
    expect(slider.getAttribute('aria-valuemin')).toBe('0');
    expect(slider.getAttribute('aria-valuemax')).toBe('1425');
    expect(slider.getAttribute('aria-valuenow')).toBe('120');
    expect(slider.getAttribute('aria-valuetext')).toBe('02:00 UTC');
    expect(el.textContent).toContain('02:00 UTC');
    expect(liveBtn.getAttribute('aria-pressed')).toBe('false');

    // ArrowRight: +15 min
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store.getState().utcHours).toBeCloseTo(2.25, 4);

    // Shift+ArrowRight: +1 hr
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    expect(store.getState().utcHours).toBeCloseTo(3.25, 4);

    // Home: 00:00
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(store.getState().utcHours).toBe(0);

    // ArrowLeft wraps 00:00 -> 23:45
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(store.getState().utcHours).toBeCloseTo(23.75, 4);

    // End: 23:45
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(store.getState().utcHours).toBeCloseTo(23.75, 4);

    // Pointer clicks/drags measure rail (not padded track) so edges map to 00:00 and 23:45
    const track = el.querySelector<HTMLElement>('[data-utc-track]')!;
    const rail = el.querySelector<HTMLElement>('.time-control__rail')!;
    mockRect(track, 0, 0, 220, 30);
    mockRect(rail, 10, 12, 200, 5);

    track.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 15, button: 0 }));
    expect(store.getState().utcHours).toBe(0);

    track.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 210, clientY: 15, button: 0 }));
    expect(store.getState().utcHours).toBeCloseTo(23.75, 4);

    track.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 210, clientY: 15, button: 0 }));

    // Live now toggles liveClock
    liveBtn.click();
    expect(store.getState().liveClock).toBe(true);
    tc.update(store.getState(), computeAstronomy(store.getState().dayOfYear, 23.5, store.getState().utcHours));
    expect(liveBtn.getAttribute('aria-pressed')).toBe('true');

    liveBtn.click();
    expect(store.getState().liveClock).toBe(false);
    tc.update(store.getState(), computeAstronomy(store.getState().dayOfYear, 23.5, store.getState().utcHours));
    expect(liveBtn.getAttribute('aria-pressed')).toBe('false');

    tc.dispose();
    expect(el.children.length).toBe(0);
  });

  it('switches Stylized | Satellite globeStyle in 3D and disables cleanly in 2D', () => {
    const topBar = document.createElement('div');
    const stageHud = document.createElement('div');
    const legend = document.createElement('div');
    const liveRegion = document.createElement('div');
    const store = createStore({ webglAvailable: true, renderMode: '3d', globeStyle: 'satellite' });
    const controls = mountControls({ topBar, stageHud, legend, liveRegion }, store);

    controls.update(store.getState(), computeAstronomy(354.44, 23.5, 2));
    const stylizedBtn = topBar.querySelector<HTMLButtonElement>('[data-globe-style="stylized"]')!;
    const satelliteBtn = topBar.querySelector<HTMLButtonElement>('[data-globe-style="satellite"]')!;

    expect(stylizedBtn.disabled).toBe(false);
    expect(satelliteBtn.disabled).toBe(false);
    expect(satelliteBtn.getAttribute('aria-pressed')).toBe('true');
    expect(stylizedBtn.getAttribute('aria-pressed')).toBe('false');

    stylizedBtn.click();
    expect(store.getState().globeStyle).toBe('stylized');
    controls.update(store.getState(), computeAstronomy(354.44, 23.5, 2));
    expect(stylizedBtn.getAttribute('aria-pressed')).toBe('true');
    expect(satelliteBtn.getAttribute('aria-pressed')).toBe('false');
    expect(liveRegion.textContent).toContain('Stylized');

    store.setRenderMode('2d');
    controls.update(store.getState(), computeAstronomy(354.44, 23.5, 2));
    expect(stylizedBtn.disabled).toBe(true);
    expect(satelliteBtn.disabled).toBe(true);
    expect(stylizedBtn.title).toBe('Satellite view requires 3D');
    expect(satelliteBtn.title).toBe('Satellite view requires 3D');

    stylizedBtn.click();
    satelliteBtn.click();
    expect(store.getState().globeStyle).toBe('stylized');

    controls.dispose();
  });
});
