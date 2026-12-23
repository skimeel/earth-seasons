import { describe, expect, it } from 'vitest';
import { getCityById } from '../src/data/worldCities';
import { computeAstronomy, SNAP_MARKERS } from '../src/engine/astronomy';
import { createStore } from '../src/engine/store';
import { createSvg2dRenderer } from '../src/renderers/svg2d';
import type { CityConfig } from '../src/types';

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
    const sunLabel = container.querySelector('[data-part="sun-rays"] [data-part="sun-label"]');
    expect(sunLabel).not.toBeNull();
    expect(sunLabel?.textContent?.trim()).toBe('Sun');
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

  it('dynamically renders 1 to 4 pinned cities from astronomy.cities with slot colors and safe pill widths', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    renderer.mount(container);

    const melbourne = getCityById('melbourne')!;
    const london = getCityById('london')!;
    const jakarta = getCityById('jakarta')!;
    const tokyo = getCityById('tokyo')!;
    const longCity = getCityById('bandar-seri-begawan')!;

    const renderCities = (cities: CityConfig[]) => {
      const state = createStore({ pinnedCityIds: cities.map((c) => c.id) }).getState();
      renderer.update(state, computeAstronomy(state.dayOfYear, state.tiltDeg, state.utcHours, cities));
    };

    // 4 pinned cities (adding Tokyo)
    renderCities([melbourne, london, jakarta, tokyo]);
    expect(container.querySelectorAll('[data-city-pin]').length).toBe(4);
    expect(container.querySelectorAll('[data-city-track]').length).toBe(4);
    expect(container.querySelector('[data-city-pin="tokyo"]')).not.toBeNull();

    const slotColors = [
      'var(--pin-slot-0, #fbbf24)',
      'var(--pin-slot-1, #38bdf8)',
      'var(--pin-slot-2, #fb923c)',
      'var(--pin-slot-3, #a78bfa)',
    ];
    ['melbourne', 'london', 'jakarta', 'tokyo'].forEach((id, idx) => {
      const track = container.querySelector(`[data-city-track="${id}"]`);
      expect(track?.getAttribute('stroke')).toBe(slotColors[idx]);
    });

    // Long city name fits cleanly within viewBox="0 0 520 420"
    renderCities([melbourne, longCity]);
    expect(container.querySelectorAll('[data-city-pin]').length).toBe(2);
    const longPin = container.querySelector('[data-city-pin="bandar-seri-begawan"]')!;
    const longPill = longPin.querySelector('rect')!;
    const pillWidth = Number(longPill.getAttribute('width'));
    expect(pillWidth).toBeGreaterThanOrEqual(Math.max(54, longCity.name.length * 7.2 + 16) - 0.1);
    const transform = longPin.getAttribute('transform') ?? '';
    const translateMatch = /translate\((-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\)/.exec(transform);
    expect(translateMatch).not.toBeNull();
    const pinX = Number(translateMatch![1]);
    const pillX = Number(longPill.getAttribute('x'));
    expect(pinX + pillX).toBeGreaterThanOrEqual(0);
    expect(pinX + pillX + pillWidth).toBeLessThanOrEqual(520);

    // 1 pinned city (removing down to Melbourne)
    renderCities([melbourne]);
    expect(container.querySelectorAll('[data-city-pin]').length).toBe(1);
    expect(container.querySelectorAll('[data-city-track]').length).toBe(1);
    expect(container.querySelector('[data-city-pin="melbourne"]')).not.toBeNull();
    expect(container.querySelector('[data-city-pin="tokyo"]')).toBeNull();
    expect(container.querySelector('[data-city-pin="london"]')).toBeNull();
    expect(container.querySelector('[data-city-pin="jakarta"]')).toBeNull();

    renderer.dispose();
  });

  it('slides city pins horizontally by utcHours hour angle, crosses terminator at sunrise/sunset, flips pills, and keeps labels upright', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    renderer.mount(container);

    const melbourne = getCityById('melbourne')!;
    const parsePinTransform = (selector: string) => {
      const transform = container.querySelector(selector)?.getAttribute('transform') ?? '';
      const tMatch = /translate\((-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\)/.exec(transform);
      const rMatch = /rotate\((-?\d+(?:\.\d+)?)\)/.exec(transform);
      expect(tMatch).not.toBeNull();
      return {
        x: Number(tMatch![1]),
        y: Number(tMatch![2]),
        rotate: rMatch ? Number(rMatch[1]) : 0,
      };
    };

    const renderAtUtc = (dayOfYear: number, utcHours: number) => {
      const state = createStore({ dayOfYear, tiltDeg: 23.5, utcHours, pinnedCityIds: ['melbourne'] }).getState();
      const astro = computeAstronomy(dayOfYear, 23.5, utcHours, [melbourne]);
      renderer.update(state, astro);
      return astro;
    };

    const noonUtc = 12 - melbourne.lon / 15; // ~2.336 UTC -> H = 0
    const halfChord = 135 * Math.cos((melbourne.lat * Math.PI) / 180);

    // Equinox solar noon: far left sunlit side, front hemisphere, pill flipped right
    renderAtUtc(MAR_EQUINOX, noonUtc);
    const noonPin = parsePinTransform('[data-city-pin="melbourne"]');
    const noonEl = container.querySelector('[data-city-pin="melbourne"]')!;
    expect(noonPin.x).toBeCloseTo(280 - halfChord, 0);
    expect(noonEl.getAttribute('data-hemisphere-side')).toBe('front');
    expect(noonEl.getAttribute('opacity')).toBe('1');
    expect(Number(noonEl.querySelector('rect')?.getAttribute('x'))).toBeGreaterThan(0);

    // Equinox sunset (H = +90 deg): crosses vertical terminator x = 280 on front hemisphere
    renderAtUtc(MAR_EQUINOX, noonUtc + 6);
    const sunsetPin = parsePinTransform('[data-city-pin="melbourne"]');
    const sunsetEl = container.querySelector('[data-city-pin="melbourne"]')!;
    expect(Math.abs(sunsetPin.x - 280)).toBeLessThan(2);
    expect(sunsetEl.getAttribute('data-hemisphere-side')).toBe('front');
    expect(sunsetEl.getAttribute('opacity')).toBe('1');

    // Equinox midnight (H = +180 deg): far right night side, pill flipped left
    renderAtUtc(MAR_EQUINOX, noonUtc + 12);
    const midnightPin = parsePinTransform('[data-city-pin="melbourne"]');
    const midnightEl = container.querySelector('[data-city-pin="melbourne"]')!;
    expect(midnightPin.x).toBeCloseTo(280 + halfChord, 0);
    expect(Number(midnightEl.querySelector('rect')?.getAttribute('x'))).toBeLessThan(0);

    // Equinox sunrise (H = -90 deg): crosses terminator on back hemisphere with translucent cue
    renderAtUtc(MAR_EQUINOX, noonUtc + 18);
    const sunrisePin = parsePinTransform('[data-city-pin="melbourne"]');
    const sunriseEl = container.querySelector('[data-city-pin="melbourne"]')!;
    expect(Math.abs(sunrisePin.x - 280)).toBeLessThan(2);
    expect(sunriseEl.getAttribute('data-hemisphere-side')).toBe('back');
    expect(Number(sunriseEl.getAttribute('opacity'))).toBeCloseTo(0.72, 2);

    // June Solstice: tilted pin group counter-rotates by -apparentTiltDeg so pill stays upright,
    // and screen X matches CX - R * sin(currentSunAltDeg)
    const junAstro = renderAtUtc(JUN_SOLSTICE, 4);
    const tiltedGroup = container.querySelector('[data-part="earth-tilted"]')!;
    const parentRotateMatch = /rotate\((-?\d+(?:\.\d+)?),\s*280,\s*210\)/.exec(
      tiltedGroup.getAttribute('transform') ?? '',
    );
    expect(parentRotateMatch).not.toBeNull();
    const apparentTiltDeg = Number(parentRotateMatch![1]);
    const junPin = parsePinTransform('[data-city-pin="melbourne"]');
    expect(junPin.rotate).toBeCloseTo(-apparentTiltDeg, 1);

    const theta = (apparentTiltDeg * Math.PI) / 180;
    const screenX = 280 + (junPin.x - 280) * Math.cos(theta) - (junPin.y - 210) * Math.sin(theta);
    const expectedScreenX = 280 - 135 * Math.sin((junAstro.cities[0].currentSunAltDeg * Math.PI) / 180);
    expect(screenX).toBeCloseTo(expectedScreenX, 0);

    renderer.dispose();
  });
});
