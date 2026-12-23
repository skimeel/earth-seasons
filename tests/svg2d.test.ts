import { describe, expect, it } from 'vitest';
import { computeAstronomy, SNAP_MARKERS } from '../src/engine/astronomy';
import { createStore } from '../src/engine/store';
import { createSvg2dRenderer } from '../src/renderers/svg2d';

const DEC_SOLSTICE = SNAP_MARKERS.find((m) => m.id === 'dec-solstice')!.dayOfYear;
const JUN_SOLSTICE = SNAP_MARKERS.find((m) => m.id === 'jun-solstice')!.dayOfYear;
const MAR_EQUINOX = SNAP_MARKERS.find((m) => m.id === 'mar-equinox')!.dayOfYear;

describe('2D SVG Earth renderer', () => {
  it('mounts SVG with left-side sun rays, tilted axis rod, 0 deg guide, and 3 city pins', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    const state = createStore().getState();
    renderer.mount(container);
    renderer.update(state, computeAstronomy(state.dayOfYear, state.tiltDeg));

    expect(container.querySelector('svg[data-renderer="2d"]')).not.toBeNull();
    expect(container.querySelector('[data-part="sun-rays"]')).not.toBeNull();
    const rayGrad = container.querySelector('linearGradient[id$="ray-grad"]');
    expect(rayGrad).not.toBeNull();
    expect(rayGrad?.getAttribute('gradientUnits')).toBe('userSpaceOnUse');
    expect(rayGrad?.getAttribute('x1')).toBe('24');
    expect(rayGrad?.getAttribute('y1')).toBe('0');
    expect(rayGrad?.getAttribute('x2')).toBe('86');
    expect(rayGrad?.getAttribute('y2')).toBe('0');
    expect(container.querySelector('[data-part="axis-rod"]')).not.toBeNull();
    expect(container.querySelector('[data-part="zero-guide"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-city-pin]').length).toBe(3);
    expect(container.querySelector('[data-city-pin="jakarta"]')).not.toBeNull();
    renderer.dispose();
  });

  it('renders distinct Subtropical band at 23.5 and 0 deg, and hides it at 45 deg or when bands are off', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    renderer.mount(container);

    const s23 = createStore({ tiltDeg: 23.5, showClimateBands: true }).getState();
    renderer.update(s23, computeAstronomy(s23.dayOfYear, 23.5));
    expect(container.querySelectorAll('[data-band="subtropical"]').length).toBe(2); // N and S
    expect(container.querySelector('[data-boundary="subtropical-35"]')).not.toBeNull();
    const hatchPattern = container.querySelector('pattern[id$="subtropical-hatch"]');
    const hatchLine = hatchPattern?.querySelector('line');
    expect(hatchPattern).not.toBeNull();
    expect(hatchLine).not.toBeNull();
    const tileWidth = Number(hatchPattern?.getAttribute('width'));
    const x1 = Number(hatchLine?.getAttribute('x1'));
    const x2 = Number(hatchLine?.getAttribute('x2'));
    const halfStroke = Number(hatchLine?.getAttribute('stroke-width')) / 2;
    expect(tileWidth).toBe(8);
    expect(x1).toBe(4);
    expect(x2).toBe(4);
    expect(x1 - halfStroke).toBeGreaterThanOrEqual(0);
    expect(x1 + halfStroke).toBeLessThanOrEqual(tileWidth);

    const s0 = createStore({ tiltDeg: 0, showClimateBands: true }).getState();
    renderer.update(s0, computeAstronomy(s0.dayOfYear, 0));
    expect(container.querySelectorAll('[data-band="subtropical"]').length).toBe(2);
    expect(container.querySelector('[data-boundary="tropic-seasonal"]')).toBeNull();

    const s45 = createStore({ tiltDeg: 45, showClimateBands: true }).getState();
    renderer.update(s45, computeAstronomy(s45.dayOfYear, 45));
    expect(container.querySelectorAll('[data-band="subtropical"]').length).toBe(0);
    expect(container.querySelectorAll('[data-band="temperate"]').length).toBe(0);
    expect(container.querySelector('[data-boundary="collision-45"]')).not.toBeNull();

    const sOff = createStore({ tiltDeg: 23.5, showClimateBands: false }).getState();
    renderer.update(sOff, computeAstronomy(sOff.dayOfYear, 23.5));
    expect(container.querySelectorAll('[data-band]').length).toBe(0);
    renderer.dispose();
  });

  it('rotates Earth and axis using apparent Sun-relative tilt and shows equinox pole ring only at equinoxes', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    renderer.mount(container);

    const getRotateAngle = (selector: string): number => {
      const transform = container.querySelector(selector)?.getAttribute('transform') ?? '';
      const match = /rotate\((-?\d+(?:\.\d+)?),\s*280,\s*210\)/.exec(transform);
      expect(match).not.toBeNull();
      return Number(match![1]);
    };

    const sDec = createStore({ dayOfYear: DEC_SOLSTICE, tiltDeg: 23.5 }).getState();
    renderer.update(sDec, computeAstronomy(DEC_SOLSTICE, 23.5));
    expect(getRotateAngle('[data-part="earth-tilted"]')).toBeCloseTo(23.5, 0);
    expect(getRotateAngle('[data-part="axis-rod"]')).toBeCloseTo(23.5, 0);
    expect(container.querySelector('[data-part="equinox-pole-ring"]')?.getAttribute('display')).toBe('none');
    expect(container.querySelector('[data-part="tilt-arc"]')?.getAttribute('display')).not.toBe('none');

    const sJun = createStore({ dayOfYear: JUN_SOLSTICE, tiltDeg: 23.5 }).getState();
    renderer.update(sJun, computeAstronomy(JUN_SOLSTICE, 23.5));
    expect(getRotateAngle('[data-part="earth-tilted"]')).toBeCloseTo(-23.5, 0);
    expect(getRotateAngle('[data-part="axis-rod"]')).toBeCloseTo(-23.5, 0);

    const sEq = createStore({ dayOfYear: MAR_EQUINOX, tiltDeg: 23.5 }).getState();
    renderer.update(sEq, computeAstronomy(MAR_EQUINOX, 23.5));
    expect(getRotateAngle('[data-part="earth-tilted"]')).toBeCloseTo(0, 0);
    expect(container.querySelector('[data-part="equinox-pole-ring"]')?.getAttribute('display')).not.toBe('none');
    expect(container.querySelector('[data-part="tilt-arc"]')?.getAttribute('display')).toBe('none');

    const sZero = createStore({ dayOfYear: MAR_EQUINOX, tiltDeg: 0 }).getState();
    renderer.update(sZero, computeAstronomy(MAR_EQUINOX, 0));
    expect(container.querySelector('[data-part="equinox-pole-ring"]')?.getAttribute('display')).toBe('none');

    renderer.dispose();
  });

  it('highlights the focused city pin and keeps DOM nodes deduplicated across repeated updates', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    const store = createStore();
    renderer.mount(container);

    const initialState = store.getState();
    renderer.update(initialState, computeAstronomy(initialState.dayOfYear, initialState.tiltDeg));
    expect(container.querySelectorAll('[data-city-pin][data-focused="true"]').length).toBe(0);

    renderer.focusCity('london');
    expect(container.querySelector('[data-city-pin="london"]')?.getAttribute('data-focused')).toBe('true');
    expect(container.querySelector('[data-city-pin="melbourne"]')?.getAttribute('data-focused')).toBe('false');
    expect(
      container.querySelector('[data-city-pin="london"] [data-part="focus-ring"]')?.getAttribute('display'),
    ).not.toBe('none');

    // Repeated update with unchanged selectedCity keeps imperative focusCity highlight and avoids duplicating defs/nodes.
    for (let i = 0; i < 5; i += 1) {
      store.stepDayOfYear(30);
      const s = store.getState();
      renderer.update(s, computeAstronomy(s.dayOfYear, s.tiltDeg));
    }

    expect(container.querySelector('[data-city-pin="london"]')?.getAttribute('data-focused')).toBe('true');
    expect(container.querySelectorAll('svg[data-renderer="2d"]').length).toBe(1);
    expect(container.querySelectorAll('defs').length).toBe(1);
    expect(container.querySelectorAll('pattern').length).toBe(1);
    expect(container.querySelectorAll('clipPath').length).toBe(1);
    expect(container.querySelectorAll('[data-city-pin]').length).toBe(3);
    expect(container.querySelectorAll('[data-band]').length).toBe(8); // 4 active bands x N/S

    // State change to selectedCity overrides focus.
    store.selectCity('melbourne');
    const sMel = store.getState();
    renderer.update(sMel, computeAstronomy(sMel.dayOfYear, sMel.tiltDeg));
    expect(container.querySelector('[data-city-pin="melbourne"]')?.getAttribute('data-focused')).toBe('true');
    expect(container.querySelector('[data-city-pin="london"]')?.getAttribute('data-focused')).toBe('false');

    renderer.dispose();
  });

  it('uses crisp sentence-case labels, no SMIL animations, and removes the SVG on dispose', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    const state = createStore().getState();
    renderer.mount(container);
    renderer.update(state, computeAstronomy(state.dayOfYear, state.tiltDeg));

    expect(container.querySelector('animate, animateTransform, animateMotion')).toBeNull();
    const cityLabels = Array.from(container.querySelectorAll('[data-city-pin] text')).map((el) =>
      el.textContent?.trim(),
    );
    expect(cityLabels).toEqual(['Melbourne', 'London', 'Jakarta']);
    expect(container.textContent).not.toContain('·');

    // Uses unique defs IDs when two renderers mount side-by-side.
    const secondContainer = document.createElement('div');
    const secondRenderer = createSvg2dRenderer();
    secondRenderer.mount(secondContainer);
    const clipA = container.querySelector('clipPath')?.getAttribute('id');
    const clipB = secondContainer.querySelector('clipPath')?.getAttribute('id');
    expect(clipA).toBeTruthy();
    expect(clipB).toBeTruthy();
    expect(clipA).not.toBe(clipB);

    secondRenderer.dispose();
    expect(secondContainer.querySelector('svg')).toBeNull();

    renderer.dispose();
    renderer.dispose(); // idempotent
    expect(container.querySelector('svg')).toBeNull();
  });
});
