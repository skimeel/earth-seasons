import type { AppStore } from '../engine/store';
import type { CityConfig, CityId, DaylightPhase } from '../types';
import type { UiComponent } from './scrubber';

export type { UiComponent } from './scrubber';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEG_TO_RAD = Math.PI / 180;
const ARC_VX = 6;
const ARC_VY = 16;
const ARC_R = 13;

const PHASE_LABELS: Record<DaylightPhase, string> = {
  day: 'Day',
  twilight: 'Twilight',
  night: 'Night',
};

interface CityCardRefs {
  row: HTMLDivElement;
  mainBtn: HTMLButtonElement;
  removeBtn: HTMLButtonElement;
  nameEl: HTMLSpanElement;
  regionEl: HTMLSpanElement;
  clockEl: HTMLSpanElement;
  phaseEl: HTMLSpanElement;
  daylightEl: HTMLSpanElement;
  barFillEl: HTMLSpanElement;
  sunRayEl: SVGLineElement;
  sunDotEl: SVGCircleElement;
  angleEl: HTMLSpanElement;
  seasonEl: HTMLSpanElement;
  focusHandler: () => void;
  removeHandler: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createCloseIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'city-card__remove-icon');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M3.25 3.25 10.75 10.75M10.75 3.25 3.25 10.75');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}

function createElevationArc(): {
  svg: SVGSVGElement;
  sunRay: SVGLineElement;
  sunDot: SVGCircleElement;
} {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 28 24');
  svg.setAttribute('width', '26');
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
  sunRay.setAttribute('opacity', '1');

  const sunDot = document.createElementNS(SVG_NS, 'circle');
  sunDot.setAttribute('class', 'city-card__arc-sun');
  sunDot.setAttribute('cx', String(ARC_VX + ARC_R));
  sunDot.setAttribute('cy', String(ARC_VY));
  sunDot.setAttribute('r', '2.4');

  svg.append(horizon, guide, sunRay, sunDot);
  return { svg, sunRay, sunDot };
}

function createCard(
  city: CityConfig,
  store: AppStore,
  onFocusCity: (id: CityId) => void,
  onResetView: (() => void) | undefined,
  onBeforeRemove: (row: HTMLDivElement) => void,
  onRemoveFailed: () => void,
): CityCardRefs {
  const row = document.createElement('div');
  row.className = 'city-card';
  row.setAttribute('data-city-card-row', city.id);
  row.setAttribute('data-selected', 'false');

  const mainBtn = document.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = 'city-card__main';
  mainBtn.setAttribute('data-city-card', city.id);
  mainBtn.setAttribute('aria-pressed', 'false');

  const header = document.createElement('span');
  header.className = 'city-card__header';

  const nameEl = document.createElement('span');
  nameEl.className = 'city-card__name';
  nameEl.textContent = city.name;

  const regionEl = document.createElement('span');
  regionEl.className = 'city-card__region';
  regionEl.textContent = city.regionLabel;
  header.append(nameEl, regionEl);

  const metaRow = document.createElement('span');
  metaRow.className = 'city-card__meta';

  const clockEl = document.createElement('span');
  clockEl.className = 'city-card__clock tabular-nums';
  clockEl.setAttribute('data-city-clock', '');

  const phaseEl = document.createElement('span');
  phaseEl.className = 'city-card__phase';
  phaseEl.setAttribute('data-city-phase', 'day');

  metaRow.append(clockEl, phaseEl);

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

  const barMidpointEl = document.createElement('span');
  barMidpointEl.className = 'city-card__bar-midpoint';
  barMidpointEl.setAttribute('data-bar-midpoint', '12h');
  barMidpointEl.setAttribute('aria-hidden', 'true');
  bar.append(barFillEl, barMidpointEl);

  const footer = document.createElement('span');
  footer.className = 'city-card__footer';

  const elevation = document.createElement('span');
  elevation.className = 'city-card__elevation';

  const { svg: arcSvg, sunRay: sunRayEl, sunDot: sunDotEl } = createElevationArc();

  const noonLabelEl = document.createElement('span');
  noonLabelEl.className = 'city-card__noon-label';
  noonLabelEl.textContent = 'Noon sun';

  const angleEl = document.createElement('span');
  angleEl.className = 'city-card__angle tabular-nums';
  angleEl.setAttribute('data-city-angle', '');
  elevation.append(arcSvg, noonLabelEl, angleEl);

  const seasonEl = document.createElement('span');
  seasonEl.className = 'city-card__season';
  seasonEl.setAttribute('data-city-season', '');

  footer.append(elevation, seasonEl);
  mainBtn.append(header, metaRow, daylightRow, bar, footer);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'city-card__remove';
  removeBtn.setAttribute('data-remove-city', city.id);
  removeBtn.setAttribute('aria-label', `Remove ${city.name}`);
  removeBtn.append(createCloseIcon());

  const focusHandler = () => {
    if (store.getState().selectedCity === city.id) {
      if (onResetView) {
        onResetView();
      } else {
        store.selectCity(null);
      }
      return;
    }
    store.selectCity(city.id);
    onFocusCity(city.id);
  };
  const removeHandler = () => {
    onBeforeRemove(row);
    const removed = store.removePinnedCity(city.id);
    if (!removed) {
      onRemoveFailed();
    }
  };

  mainBtn.addEventListener('click', focusHandler);
  removeBtn.addEventListener('click', removeHandler);

  row.append(mainBtn, removeBtn);

  return {
    row,
    mainBtn,
    removeBtn,
    nameEl,
    regionEl,
    clockEl,
    phaseEl,
    daylightEl,
    barFillEl,
    sunRayEl,
    sunDotEl,
    angleEl,
    seasonEl,
    focusHandler,
    removeHandler,
  };
}

export function mountCityPanel(
  container: HTMLElement,
  store: AppStore,
  onFocusCity: (id: CityId) => void,
  onResetView?: () => void,
): UiComponent {
  const root = document.createElement('div');
  root.className = 'city-panel';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'City comparison');

  const cards = new Map<CityId, CityCardRefs>();
  let pendingFocusIndex: number | null = null;
  container.replaceChildren(root);

  const onBeforeRemove = (row: HTMLDivElement) => {
    const idx = Array.prototype.indexOf.call(root.children, row);
    pendingFocusIndex = idx >= 0 ? idx : null;
  };
  const onRemoveFailed = () => {
    pendingFocusIndex = null;
  };

  return {
    update(state, astronomy) {
      const activeIds = new Set(astronomy.cities.map((snap) => snap.city.id));
      let removedAny = false;
      for (const [id, refs] of cards.entries()) {
        if (!activeIds.has(id)) {
          refs.mainBtn.removeEventListener('click', refs.focusHandler);
          refs.removeBtn.removeEventListener('click', refs.removeHandler);
          refs.row.remove();
          cards.delete(id);
          removedAny = true;
        }
      }

      const isOnlyCity = astronomy.cities.length <= 1;

      astronomy.cities.forEach((snap, index) => {
        const cityId = snap.city.id;
        let refs = cards.get(cityId);
        if (!refs) {
          refs = createCard(
            snap.city,
            store,
            onFocusCity,
            onResetView,
            onBeforeRemove,
            onRemoveFailed,
          );
          cards.set(cityId, refs);
        }

        const slotIndex = Math.min(index, 3);
        refs.row.setAttribute('data-slot-index', String(slotIndex));

        if (root.children[index] !== refs.row) {
          root.insertBefore(refs.row, root.children[index] ?? null);
        }

        const selected = state.selectedCity === cityId;
        refs.row.setAttribute('data-selected', String(selected));
        refs.mainBtn.setAttribute('aria-pressed', String(selected));
        refs.mainBtn.setAttribute('data-selected', String(selected));

        refs.removeBtn.hidden = isOnlyCity;
        refs.removeBtn.disabled = isOnlyCity;

        refs.nameEl.textContent = snap.city.name;
        refs.regionEl.textContent = snap.city.regionLabel;

        const clockText = `${snap.localTimeFormatted} ${snap.timeZoneShort}`;
        const phaseLabel = PHASE_LABELS[snap.daylightPhase];
        refs.clockEl.textContent = clockText;
        refs.phaseEl.textContent = phaseLabel;
        refs.phaseEl.setAttribute('data-city-phase', snap.daylightPhase);

        refs.daylightEl.textContent = snap.daylightFormatted;
        const ratio = clamp(snap.daylightHours / 24, 0, 1);
        refs.barFillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;

        const isBelowHorizon = snap.signedNoonAngleDeg < -0.05;
        if (isBelowHorizon) {
          const belowFactor = clamp(Math.abs(snap.signedNoonAngleDeg) / 45, 0, 1);
          const sx = ARC_VX + ARC_R * Math.cos(belowFactor * 0.45);
          const sy = ARC_VY + 3.2 + belowFactor * 1.8;
          refs.sunRayEl.setAttribute('x2', String(ARC_VX + ARC_R));
          refs.sunRayEl.setAttribute('y2', String(ARC_VY));
          refs.sunRayEl.setAttribute('opacity', '0');
          refs.sunRayEl.setAttribute('data-below-horizon', 'true');
          refs.sunDotEl.setAttribute('cx', sx.toFixed(2));
          refs.sunDotEl.setAttribute('cy', sy.toFixed(2));
          refs.sunDotEl.setAttribute('data-below-horizon', 'true');
        } else {
          const elevRad = clamp(snap.noonAngleDeg, 0, 90) * DEG_TO_RAD;
          const sx = ARC_VX + ARC_R * Math.cos(elevRad);
          const sy = ARC_VY - ARC_R * Math.sin(elevRad);
          refs.sunRayEl.setAttribute('x2', sx.toFixed(2));
          refs.sunRayEl.setAttribute('y2', sy.toFixed(2));
          refs.sunRayEl.setAttribute('opacity', '1');
          refs.sunRayEl.setAttribute('data-below-horizon', 'false');
          refs.sunDotEl.setAttribute('cx', sx.toFixed(2));
          refs.sunDotEl.setAttribute('cy', sy.toFixed(2));
          refs.sunDotEl.setAttribute('data-below-horizon', 'false');
        }

        const angleText = snap.noonAngleFormatted;
        refs.angleEl.textContent = angleText;
        refs.angleEl.setAttribute('data-below-horizon', String(isBelowHorizon));
        refs.seasonEl.textContent = snap.seasonLabel;
        refs.mainBtn.setAttribute(
          'aria-label',
          `${snap.city.name}, ${snap.city.regionLabel}, ${clockText}, ${phaseLabel}. Daylight ${snap.daylightFormatted}, noon sun ${angleText}, ${snap.seasonLabel}`,
        );
      });

      if (removedAny && pendingFocusIndex !== null && astronomy.cities.length > 0) {
        const targetIndex = Math.min(pendingFocusIndex, astronomy.cities.length - 1);
        const targetId = astronomy.cities[targetIndex].city.id;
        pendingFocusIndex = null;
        cards.get(targetId)?.mainBtn.focus({ preventScroll: true });
      }
    },

    dispose() {
      for (const refs of cards.values()) {
        refs.mainBtn.removeEventListener('click', refs.focusHandler);
        refs.removeBtn.removeEventListener('click', refs.removeHandler);
      }
      cards.clear();
      container.replaceChildren();
    },
  };
}
