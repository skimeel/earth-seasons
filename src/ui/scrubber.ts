import { SNAP_MARKERS } from '../engine/astronomy';
import type { AppStore } from '../engine/store';
import type { AppState, AstronomySnapshot } from '../types';

export interface UiComponent {
  update(state: AppState, astronomy: AstronomySnapshot): void;
  dispose(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_DAY_INDEX = 364;
const MONTH_START_DAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334] as const;
const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createIcon(pathData: string, className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', pathData);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

export function mountScrubber(container: HTMLElement, store: AppStore): UiComponent {
  const root = document.createElement('div');
  root.className = 'scrubber';

  const header = document.createElement('div');
  header.className = 'scrubber__header';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'scrubber__play-btn';
  playBtn.setAttribute('data-scrubber-play', '');
  playBtn.setAttribute('aria-label', 'Play year');

  const playIcon = createIcon('M4.5 2.75L13 8l-8.5 5.25V2.75Z', 'scrubber__play-icon');
  const pauseIcon = createIcon('M3.5 2.75h3v10.5h-3V2.75Zm6 0h3v10.5h-3V2.75Z', 'scrubber__pause-icon');
  pauseIcon.style.display = 'none';
  playBtn.append(playIcon, pauseIcon);

  const readout = document.createElement('div');
  readout.className = 'scrubber__readout';

  const dateEl = document.createElement('span');
  dateEl.className = 'scrubber__date tabular-nums';
  dateEl.setAttribute('data-scrubber-date', '');

  const milestoneEl = document.createElement('span');
  milestoneEl.className = 'scrubber__milestone';
  milestoneEl.setAttribute('data-scrubber-milestone', '');
  milestoneEl.hidden = true;

  readout.append(dateEl, milestoneEl);
  header.append(playBtn, readout);

  const timeline = document.createElement('div');
  timeline.className = 'scrubber__timeline';

  const track = document.createElement('div');
  track.className = 'scrubber__track';
  track.setAttribute('data-scrubber-track', '');
  track.style.touchAction = 'none';

  const rail = document.createElement('div');
  rail.className = 'scrubber__rail';

  const progressEl = document.createElement('div');
  progressEl.className = 'scrubber__progress';
  progressEl.setAttribute('data-scrubber-progress', '');

  const ticks = document.createElement('div');
  ticks.className = 'scrubber__ticks';
  ticks.setAttribute('aria-hidden', 'true');
  for (const startDay of MONTH_START_DAYS) {
    const tick = document.createElement('span');
    tick.className = 'scrubber__tick';
    tick.style.left = `${((startDay / MAX_DAY_INDEX) * 100).toFixed(3)}%`;
    ticks.append(tick);
  }

  const snapDots = document.createElement('div');
  snapDots.className = 'scrubber__snap-dots';
  snapDots.setAttribute('aria-hidden', 'true');
  const snapDotMap = new Map<string, HTMLSpanElement>();
  for (const marker of SNAP_MARKERS) {
    const dot = document.createElement('span');
    dot.className = 'scrubber__snap-dot';
    dot.setAttribute('data-snap-dot', marker.id);
    dot.style.left = `${((marker.dayOfYear / MAX_DAY_INDEX) * 100).toFixed(3)}%`;
    snapDotMap.set(marker.id, dot);
    snapDots.append(dot);
  }

  const thumbPos = document.createElement('div');
  thumbPos.className = 'scrubber__thumb-positioner';
  thumbPos.setAttribute('data-scrubber-thumb-pos', '');

  const thumb = document.createElement('div');
  thumb.className = 'scrubber__thumb';
  thumb.setAttribute('role', 'slider');
  thumb.setAttribute('tabindex', '0');
  thumb.setAttribute('aria-label', 'Day of year');
  thumb.setAttribute('aria-valuemin', '0');
  thumb.setAttribute('aria-valuemax', String(MAX_DAY_INDEX));
  thumb.setAttribute('aria-valuenow', '0');
  thumb.setAttribute('aria-valuetext', 'Jan 1');

  thumbPos.append(thumb);
  rail.append(progressEl, ticks, snapDots, thumbPos);
  track.append(rail);

  const monthsRow = document.createElement('div');
  monthsRow.className = 'scrubber__months';
  monthsRow.setAttribute('aria-hidden', 'true');
  for (const label of MONTH_LABELS) {
    const span = document.createElement('span');
    span.className = 'scrubber__month';
    span.textContent = label;
    monthsRow.append(span);
  }

  timeline.append(track, monthsRow);

  const snapsRow = document.createElement('div');
  snapsRow.className = 'scrubber__snaps';
  snapsRow.setAttribute('role', 'group');
  snapsRow.setAttribute('aria-label', 'Solstice and equinox markers');

  const snapButtons = new Map<string, HTMLButtonElement>();
  const snapClickHandlers = new Map<HTMLButtonElement, () => void>();

  for (const marker of SNAP_MARKERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'scrubber__snap-btn';
    btn.setAttribute('data-snap-id', marker.id);
    btn.setAttribute('data-snapped', 'false');
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', `${marker.label} (${marker.dateLabel})`);
    btn.textContent = marker.dateLabel;

    const handler = () => {
      store.setDayOfYear(marker.dayOfYear);
    };
    btn.addEventListener('click', handler);
    snapButtons.set(marker.id, btn);
    snapClickHandlers.set(btn, handler);
    snapsRow.append(btn);
  }

  root.append(header, timeline, snapsRow);
  container.replaceChildren(root);

  let isDragging = false;
  let activePointerId: number | null = null;

  function setDayFromClientX(clientX: number): void {
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    store.setDayOfYear(ratio * MAX_DAY_INDEX, { snap: true });
  }

  const onPlayClick = () => {
    store.togglePlaying();
  };

  const onPointerDown = (event: PointerEvent | MouseEvent) => {
    if (event.button !== 0 && ('pointerType' in event ? event.pointerType === 'mouse' : true)) {
      return;
    }
    isDragging = true;
    activePointerId = 'pointerId' in event ? event.pointerId : null;
    if (activePointerId !== null && typeof track.setPointerCapture === 'function') {
      try {
        track.setPointerCapture(activePointerId);
      } catch {
        // Ignore browsers or synthetic events that reject pointer capture.
      }
    }
    thumb.focus({ preventScroll: true });
    setDayFromClientX(event.clientX);
  };

  const onPointerMove = (event: PointerEvent | MouseEvent) => {
    if (!isDragging) {
      return;
    }
    if (activePointerId !== null && 'pointerId' in event && event.pointerId !== activePointerId) {
      return;
    }
    setDayFromClientX(event.clientX);
  };

  const finishDrag = (event: PointerEvent | MouseEvent) => {
    if (!isDragging) {
      return;
    }
    if (activePointerId !== null && 'pointerId' in event && event.pointerId !== activePointerId) {
      return;
    }
    if (
      activePointerId !== null &&
      typeof track.hasPointerCapture === 'function' &&
      typeof track.releasePointerCapture === 'function' &&
      track.hasPointerCapture(activePointerId)
    ) {
      track.releasePointerCapture(activePointerId);
    }
    isDragging = false;
    activePointerId = null;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 7 : 1;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        event.preventDefault();
        store.stepDayOfYear(-step);
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        event.preventDefault();
        store.stepDayOfYear(step);
        break;
      case 'PageUp':
        event.preventDefault();
        store.jumpToSnap(1);
        break;
      case 'PageDown':
        event.preventDefault();
        store.jumpToSnap(-1);
        break;
      case 'Home':
        event.preventDefault();
        store.setDayOfYear(0);
        break;
      case 'End':
        event.preventDefault();
        store.setDayOfYear(MAX_DAY_INDEX);
        break;
      default:
        break;
    }
  };

  playBtn.addEventListener('click', onPlayClick);
  track.addEventListener('pointerdown', onPointerDown as EventListener);
  track.addEventListener('pointermove', onPointerMove as EventListener);
  track.addEventListener('pointerup', finishDrag as EventListener);
  track.addEventListener('pointercancel', finishDrag as EventListener);
  thumb.addEventListener('keydown', onKeyDown);

  return {
    update(state, astronomy) {
      const clampedDay = clamp(astronomy.dayOfYear, 0, MAX_DAY_INDEX);
      const ratio = clampedDay / MAX_DAY_INDEX;

      progressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
      thumbPos.style.transform = `translateX(${(ratio * 100).toFixed(3)}%)`;

      thumb.setAttribute('aria-valuenow', String(Math.round(clampedDay)));
      const valueText = astronomy.activeSnap
        ? `${astronomy.dateLabel}, ${astronomy.activeSnap.label}`
        : astronomy.dateLabel;
      thumb.setAttribute('aria-valuetext', valueText);

      dateEl.textContent = astronomy.dateLabel;
      if (astronomy.activeSnap) {
        milestoneEl.textContent = astronomy.activeSnap.label;
        milestoneEl.hidden = false;
      } else {
        milestoneEl.textContent = '';
        milestoneEl.hidden = true;
      }

      playBtn.disabled = state.reducedMotion;
      playBtn.title = state.reducedMotion ? 'Autoplay disabled for reduced motion' : '';
      playBtn.setAttribute('aria-label', state.isPlaying ? 'Pause year' : 'Play year');
      playBtn.setAttribute('data-playing', String(state.isPlaying));
      playIcon.style.display = state.isPlaying ? 'none' : '';
      pauseIcon.style.display = state.isPlaying ? '' : 'none';

      const activeSnapId = astronomy.activeSnap?.id ?? null;
      for (const [id, btn] of snapButtons.entries()) {
        const isActive = id === activeSnapId;
        btn.setAttribute('data-snapped', String(isActive));
        btn.setAttribute('aria-pressed', String(isActive));
      }
      for (const [id, dot] of snapDotMap.entries()) {
        dot.setAttribute('data-active', String(id === activeSnapId));
      }
    },

    dispose() {
      playBtn.removeEventListener('click', onPlayClick);
      track.removeEventListener('pointerdown', onPointerDown as EventListener);
      track.removeEventListener('pointermove', onPointerMove as EventListener);
      track.removeEventListener('pointerup', finishDrag as EventListener);
      track.removeEventListener('pointercancel', finishDrag as EventListener);
      thumb.removeEventListener('keydown', onKeyDown);
      for (const [btn, handler] of snapClickHandlers.entries()) {
        btn.removeEventListener('click', handler);
      }
      snapClickHandlers.clear();
      container.replaceChildren();
    },
  };
}
