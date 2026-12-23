import { CITIES } from '../data/cities';
import type { AppStore } from '../engine/store';
import type { CityId } from '../types';
import type { UiComponent } from './scrubber';

export type { UiComponent } from './scrubber';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEG_TO_RAD = Math.PI / 180;
const ARC_VX = 6;
const ARC_VY = 19;
const ARC_R = 15;

interface CityCardRefs {
  button: HTMLButtonElement;
  daylightEl: HTMLSpanElement;
  barFillEl: HTMLSpanElement;
  sunRayEl: SVGLineElement;
  sunDotEl: SVGCircleElement;
  angleEl: HTMLSpanElement;
  seasonEl: HTMLSpanElement;
  clickHandler: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createElevationArc(): {
  svg: SVGSVGElement;
  sunRay: SVGLineElement;
  sunDot: SVGCircleElement;
} {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 28 22');
  svg.setAttribute('width', '28');
  svg.setAttribute('height', '22');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'city-card__arc');

  const horizon = document.createElementNS(SVG_NS, 'line');
  horizon.setAttribute('class', 'city-card__arc-horizon');
  horizon.setAttribute('x1', '2');
  horizon.setAttribute('y1', String(ARC_VY));
  horizon.setAttribute('x2', '25');
  horizon.setAttribute('y2', String(ARC_VY));

  const guide = document.createElementNS(SVG_NS, 'path');
  guide.setAttribute('class', 'city-card__arc-guide');
  guide.setAttribute('d', `M ${ARC_VX + ARC_R} ${ARC_VY} A ${ARC_R} ${ARC_R} 0 0 0 ${ARC_VX} ${ARC_VY - ARC_R}`);
  guide.setAttribute('fill', 'none');

  const sunRay = document.createElementNS(SVG_NS, 'line');
  sunRay.setAttribute('class', 'city-card__arc-ray');
  sunRay.setAttribute('x1', String(ARC_VX));
  sunRay.setAttribute('y1', String(ARC_VY));
  sunRay.setAttribute('x2', String(ARC_VX + ARC_R));
  sunRay.setAttribute('y2', String(ARC_VY));

  const sunDot = document.createElementNS(SVG_NS, 'circle');
  sunDot.setAttribute('class', 'city-card__arc-sun');
  sunDot.setAttribute('cx', String(ARC_VX + ARC_R));
  sunDot.setAttribute('cy', String(ARC_VY));
  sunDot.setAttribute('r', '2.5');

  svg.append(horizon, guide, sunRay, sunDot);
  return { svg, sunRay, sunDot };
}

export function mountCityPanel(
  container: HTMLElement,
  store: AppStore,
  onFocusCity: (id: CityId) => void,
): UiComponent {
  const root = document.createElement('div');
  root.className = 'city-panel';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'City comparison');

  const cards = new Map<CityId, CityCardRefs>();

  for (const city of CITIES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `city-card city-card--${city.id}`;
    button.setAttribute('data-city-card', city.id);
    button.setAttribute('aria-pressed', 'false');

    const header = document.createElement('span');
    header.className = 'city-card__header';

    const nameEl = document.createElement('span');
    nameEl.className = 'city-card__name';
    nameEl.textContent = city.name;

    const regionEl = document.createElement('span');
    regionEl.className = `city-card__region city-card__region--${city.id}`;
    regionEl.textContent = city.regionLabel;
    header.append(nameEl, regionEl);

    const daylightRow = document.createElement('span');
    daylightRow.className = 'city-card__daylight-row';

    const metricLabel = document.createElement('span');
    metricLabel.className = 'city-card__metric-label';
    metricLabel.textContent = 'Daylight';

    const daylightEl = document.createElement('span');
    daylightEl.className = 'city-card__daylight tabular-nums';
    daylightEl.setAttribute('data-city-daylight', '');
    daylightRow.append(metricLabel, daylightEl);

    const bar = document.createElement('span');
    bar.className = 'city-card__bar';
    bar.setAttribute('aria-hidden', 'true');

    const barFillEl = document.createElement('span');
    barFillEl.className = 'city-card__bar-fill';
    barFillEl.setAttribute('data-city-bar-fill', '');
    barFillEl.style.transformOrigin = 'left center';
    bar.append(barFillEl);

    const footer = document.createElement('span');
    footer.className = 'city-card__footer';

    const elevation = document.createElement('span');
    elevation.className = 'city-card__elevation';

    const { svg: arcSvg, sunRay: sunRayEl, sunDot: sunDotEl } = createElevationArc();

    const angleEl = document.createElement('span');
    angleEl.className = 'city-card__angle tabular-nums';
    angleEl.setAttribute('data-city-angle', '');
    elevation.append(arcSvg, angleEl);

    const seasonEl = document.createElement('span');
    seasonEl.className = 'city-card__season';
    seasonEl.setAttribute('data-city-season', '');

    footer.append(elevation, seasonEl);
    button.append(header, daylightRow, bar, footer);

    const clickHandler = () => {
      store.selectCity(city.id);
      onFocusCity(city.id);
    };
    button.addEventListener('click', clickHandler);

    cards.set(city.id, {
      button,
      daylightEl,
      barFillEl,
      sunRayEl,
      sunDotEl,
      angleEl,
      seasonEl,
      clickHandler,
    });
    root.append(button);
  }

  container.replaceChildren(root);

  return {
    update(state, astronomy) {
      for (const snap of astronomy.cities) {
        const refs = cards.get(snap.city.id);
        if (!refs) {
          continue;
        }
        const selected = state.selectedCity === snap.city.id;
        refs.button.setAttribute('aria-pressed', String(selected));
        refs.button.setAttribute('data-selected', String(selected));

        refs.daylightEl.textContent = snap.daylightFormatted;
        const ratio = clamp(snap.daylightHours / 24, 0, 1);
        refs.barFillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;

        const elevRad = clamp(snap.noonAngleDeg, 0, 90) * DEG_TO_RAD;
        const sx = ARC_VX + ARC_R * Math.cos(elevRad);
        const sy = ARC_VY - ARC_R * Math.sin(elevRad);
        refs.sunRayEl.setAttribute('x2', sx.toFixed(2));
        refs.sunRayEl.setAttribute('y2', sy.toFixed(2));
        refs.sunDotEl.setAttribute('cx', sx.toFixed(2));
        refs.sunDotEl.setAttribute('cy', sy.toFixed(2));

        const angleText = `${snap.noonAngleDeg.toFixed(1)}°`;
        refs.angleEl.textContent = angleText;
        refs.seasonEl.textContent = snap.seasonLabel;
        refs.button.setAttribute(
          'aria-label',
          `${snap.city.name}, ${snap.city.regionLabel}. Daylight ${snap.daylightFormatted}, noon sun ${angleText}, ${snap.seasonLabel}`,
        );
      }
    },

    dispose() {
      for (const refs of cards.values()) {
        refs.button.removeEventListener('click', refs.clickHandler);
      }
      cards.clear();
      container.replaceChildren();
    },
  };
}
