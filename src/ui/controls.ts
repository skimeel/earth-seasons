import type { AppStore } from '../engine/store';
import type { BandId, CameraMode, GlobeStyle, RenderMode, SnapMarker, TiltAngle } from '../types';
import type { UiComponent } from './scrubber';

export type { UiComponent } from './scrubber';

export interface ControlsContainers {
  topBar: HTMLElement;
  stageHud: HTMLElement;
  legend: HTMLElement;
  liveRegion: HTMLElement;
}

const TILT_OPTIONS: readonly TiltAngle[] = [0, 23.5, 45];
const BAND_IDS: readonly BandId[] = ['tropical', 'subtropical', 'temperate', 'polar'];

interface LegendItemRefs {
  item: HTMLDivElement;
  swatch: HTMLSpanElement;
  label: HTMLSpanElement;
  range: HTMLSpanElement;
}

export function mountControls(containers: ControlsContainers, store: AppStore): UiComponent {
  const { topBar, stageHud, legend, liveRegion } = containers;

  // Top bar
  const topRoot = document.createElement('div');
  topRoot.className = 'controls';

  const tiltGroup = document.createElement('div');
  tiltGroup.className = 'controls__tilt';
  tiltGroup.setAttribute('role', 'radiogroup');
  tiltGroup.setAttribute('aria-label', 'Break the tilt');

  const tiltLabel = document.createElement('span');
  tiltLabel.className = 'controls__label';
  tiltLabel.textContent = 'Break the tilt';
  tiltGroup.append(tiltLabel);

  const tiltButtons = new Map<TiltAngle, HTMLButtonElement>();
  const tiltHandlers = new Map<HTMLButtonElement, () => void>();
  const tiltKeyHandlers = new Map<HTMLButtonElement, (event: KeyboardEvent) => void>();

  TILT_OPTIONS.forEach((tilt, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'controls__tilt-btn tabular-nums';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('data-tilt', String(tilt));
    btn.setAttribute('aria-checked', String(tilt === 23.5));
    btn.tabIndex = tilt === 23.5 ? 0 : -1;
    btn.textContent = `${tilt}°`;

    const onClick = () => {
      store.setTilt(tilt);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      let nextIndex = -1;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIndex = (index + 1) % TILT_OPTIONS.length;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (index - 1 + TILT_OPTIONS.length) % TILT_OPTIONS.length;
      }
      if (nextIndex === -1) {
        return;
      }
      event.preventDefault();
      const nextTilt = TILT_OPTIONS[nextIndex];
      store.setTilt(nextTilt);
      tiltButtons.get(nextTilt)?.focus();
    };

    btn.addEventListener('click', onClick);
    btn.addEventListener('keydown', onKeyDown);
    tiltButtons.set(tilt, btn);
    tiltHandlers.set(btn, onClick);
    tiltKeyHandlers.set(btn, onKeyDown);
    tiltGroup.append(btn);
  });

  const climateToggle = document.createElement('button');
  climateToggle.type = 'button';
  climateToggle.className = 'controls__toggle';
  climateToggle.setAttribute('data-climate-toggle', '');
  climateToggle.setAttribute('aria-pressed', 'true');
  climateToggle.textContent = 'Climate bands';

  const onClimateToggle = () => {
    store.toggleClimateBands();
  };
  climateToggle.addEventListener('click', onClimateToggle);

  const styleGroup = document.createElement('div');
  styleGroup.className = 'controls__globe-style';
  styleGroup.setAttribute('role', 'group');
  styleGroup.setAttribute('aria-label', 'Globe style');

  const btnStylized = document.createElement('button');
  btnStylized.type = 'button';
  btnStylized.className = 'controls__mode-btn';
  btnStylized.setAttribute('data-globe-style', 'stylized');
  btnStylized.setAttribute('aria-pressed', 'false');
  btnStylized.textContent = 'Stylized';

  const btnSatellite = document.createElement('button');
  btnSatellite.type = 'button';
  btnSatellite.className = 'controls__mode-btn';
  btnSatellite.setAttribute('data-globe-style', 'satellite');
  btnSatellite.setAttribute('aria-pressed', 'true');
  btnSatellite.textContent = 'Satellite';

  const onStylizedClick = () => {
    if (store.getState().renderMode !== '3d') {
      return;
    }
    store.setGlobeStyle('stylized');
  };
  const onSatelliteClick = () => {
    if (store.getState().renderMode !== '3d') {
      return;
    }
    store.setGlobeStyle('satellite');
  };
  btnStylized.addEventListener('click', onStylizedClick);
  btnSatellite.addEventListener('click', onSatelliteClick);

  styleGroup.append(btnStylized, btnSatellite);

  const renderGroup = document.createElement('div');
  renderGroup.className = 'controls__render-mode';
  renderGroup.setAttribute('role', 'group');
  renderGroup.setAttribute('aria-label', 'Render mode');

  const btn2d = document.createElement('button');
  btn2d.type = 'button';
  btn2d.className = 'controls__mode-btn';
  btn2d.setAttribute('data-render-mode', '2d');
  btn2d.setAttribute('aria-pressed', 'true');
  btn2d.textContent = '2D';

  const btn3d = document.createElement('button');
  btn3d.type = 'button';
  btn3d.className = 'controls__mode-btn';
  btn3d.setAttribute('data-render-mode', '3d');
  btn3d.setAttribute('aria-pressed', 'false');
  btn3d.textContent = '3D';

  const on2dClick = () => store.setRenderMode('2d');
  const on3dClick = () => {
    if (!store.getState().webglAvailable) {
      return;
    }
    store.setRenderMode('3d');
  };
  btn2d.addEventListener('click', on2dClick);
  btn3d.addEventListener('click', on3dClick);

  renderGroup.append(btn2d, btn3d);
  topRoot.append(tiltGroup, climateToggle, styleGroup, renderGroup);
  topBar.replaceChildren(topRoot);

  // Stage HUD
  const hudRoot = document.createElement('div');
  hudRoot.className = 'stage-hud';

  const thesisEl = document.createElement('p');
  thesisEl.className = 'stage-hud__thesis';
  thesisEl.setAttribute('data-stage-thesis', '');
  thesisEl.textContent = "Seasons come from Earth's axial tilt rather than distance to the Sun.";

  const dynamicRow = document.createElement('div');
  dynamicRow.className = 'stage-hud__dynamic';

  const leanEl = document.createElement('p');
  leanEl.className = 'stage-hud__lean';
  leanEl.setAttribute('data-hemisphere-lean', '');

  const takeawayEl = document.createElement('p');
  takeawayEl.className = 'stage-hud__takeaway';
  takeawayEl.setAttribute('data-takeaway', '');

  dynamicRow.append(leanEl, takeawayEl);
  hudRoot.append(thesisEl, dynamicRow);
  stageHud.replaceChildren(hudRoot);

  // Climate legend
  const legendRoot = document.createElement('div');
  legendRoot.className = 'legend';
  legendRoot.setAttribute('aria-label', 'Climate bands legend');

  const legendList = document.createElement('div');
  legendList.className = 'legend__list';

  const legendItems = new Map<BandId, LegendItemRefs>();
  for (const id of BAND_IDS) {
    const item = document.createElement('div');
    item.className = 'legend__item';
    item.setAttribute('data-band-id', id);

    const swatch = document.createElement('span');
    swatch.className = `legend__swatch band-swatch band-swatch--${id}`;
    swatch.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.className = 'legend__label';
    label.setAttribute('data-band-label', '');

    const range = document.createElement('span');
    range.className = 'legend__range tabular-nums';
    range.setAttribute('data-band-range', '');

    item.append(swatch, label, range);
    legendList.append(item);
    legendItems.set(id, { item, swatch, label, range });
  }

  const legendNote = document.createElement('p');
  legendNote.className = 'legend__note';
  legendNote.setAttribute('data-legend-note', '');

  legendRoot.append(legendList, legendNote);
  legend.replaceChildren(legendRoot);

  // Live region attributes
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');

  let initialized = false;
  let prevTiltDeg: TiltAngle | null = null;
  let prevSnapId: SnapMarker['id'] | null = null;
  let prevCameraMode: CameraMode | null = null;
  let prevRenderMode: RenderMode | null = null;
  let prevGlobeStyle: GlobeStyle | null = null;

  return {
    update(state, astronomy) {
      for (const [tilt, btn] of tiltButtons.entries()) {
        const active = state.tiltDeg === tilt;
        btn.setAttribute('aria-checked', String(active));
        btn.setAttribute('data-active', String(active));
        btn.tabIndex = active ? 0 : -1;
      }

      climateToggle.setAttribute('aria-pressed', String(state.showClimateBands));
      climateToggle.setAttribute('data-active', String(state.showClimateBands));

      const is2d = state.renderMode === '2d';
      styleGroup.setAttribute('data-disabled-2d', String(is2d));
      styleGroup.title = is2d ? 'Satellite view requires 3D' : '';
      btnStylized.disabled = is2d;
      btnSatellite.disabled = is2d;
      btnStylized.setAttribute('aria-pressed', String(state.globeStyle === 'stylized'));
      btnSatellite.setAttribute('aria-pressed', String(state.globeStyle === 'satellite'));
      btnStylized.title = is2d ? 'Satellite view requires 3D' : 'Show stylized globe';
      btnSatellite.title = is2d ? 'Satellite view requires 3D' : 'Show NASA satellite imagery';

      btn2d.setAttribute('aria-pressed', String(is2d));
      btn3d.setAttribute('aria-pressed', String(!is2d));
      btn3d.disabled = !state.webglAvailable;
      btn3d.title = state.webglAvailable ? 'Switch to 3D globe' : '3D view requires WebGL';

      leanEl.textContent = astronomy.hemisphereLean;
      takeawayEl.textContent = astronomy.takeaway;

      legendRoot.hidden = !state.showClimateBands;
      legendRoot.setAttribute('data-visible', String(state.showClimateBands));
      for (const band of astronomy.climateBands) {
        const refs = legendItems.get(band.id);
        if (!refs) {
          continue;
        }
        refs.label.textContent = band.label;
        refs.range.textContent = band.active ? `${band.minLat}°-${band.maxLat}°` : 'Squeezed out at 45°';
        refs.swatch.classList.toggle('band-swatch--static', band.isStatic);
        refs.swatch.classList.toggle('band-swatch--inactive', !band.active);
        refs.item.classList.toggle('legend__item--inactive', !band.active);
        refs.item.setAttribute('data-active', String(band.active));
      }
      legendNote.textContent = astronomy.bandsLegendNote;

      const currentSnapId = astronomy.activeSnap?.id ?? null;
      if (!initialized) {
        initialized = true;
        prevTiltDeg = state.tiltDeg;
        prevSnapId = currentSnapId;
        prevCameraMode = state.cameraMode;
        prevRenderMode = state.renderMode;
        prevGlobeStyle = state.globeStyle;
        return;
      }

      const announcements: string[] = [];
      if (state.tiltDeg !== prevTiltDeg) {
        if (state.tiltDeg === 45) {
          announcements.push('Axial tilt set to 45°. Subtropical and Temperate bands squeezed out');
        } else {
          announcements.push(`Axial tilt set to ${state.tiltDeg}°`);
        }
        prevTiltDeg = state.tiltDeg;
      }
      if (currentSnapId !== prevSnapId) {
        if (astronomy.activeSnap) {
          announcements.push(`${astronomy.activeSnap.label}, ${astronomy.activeSnap.dateLabel}`);
        }
        prevSnapId = currentSnapId;
      }
      if (state.cameraMode !== prevCameraMode) {
        announcements.push(`Camera view set to ${state.cameraMode === 'orbit' ? 'Orbit' : 'Earth'}`);
        prevCameraMode = state.cameraMode;
      }
      if (state.renderMode !== prevRenderMode) {
        announcements.push(`Renderer set to ${state.renderMode === '3d' ? '3D' : '2D'}`);
        prevRenderMode = state.renderMode;
      }
      if (state.globeStyle !== prevGlobeStyle) {
        announcements.push(`Globe style set to ${state.globeStyle === 'satellite' ? 'Satellite' : 'Stylized'}`);
        prevGlobeStyle = state.globeStyle;
      }

      if (announcements.length > 0) {
        liveRegion.textContent = announcements.join('. ');
      }
    },

    dispose() {
      for (const [btn, handler] of tiltHandlers.entries()) {
        btn.removeEventListener('click', handler);
      }
      for (const [btn, handler] of tiltKeyHandlers.entries()) {
        btn.removeEventListener('keydown', handler);
      }
      tiltHandlers.clear();
      tiltKeyHandlers.clear();
      climateToggle.removeEventListener('click', onClimateToggle);
      btnStylized.removeEventListener('click', onStylizedClick);
      btnSatellite.removeEventListener('click', onSatelliteClick);
      btn2d.removeEventListener('click', on2dClick);
      btn3d.removeEventListener('click', on3dClick);
      topBar.replaceChildren();
      stageHud.replaceChildren();
      legend.replaceChildren();
    },
  };
}
