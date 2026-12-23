import type { AppStore } from '../engine/store';
import type { UiComponent } from './scrubber';

export type { UiComponent } from './scrubber';

const MAX_UTC_HOURS = 23.75;
const STEP_HOURS = 0.25;
const MAX_UTC_STEPS = 95;
const MAX_UTC_MINUTES = 1425;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function mountTimeControl(container: HTMLElement, store: AppStore): UiComponent {
  const root = document.createElement('div');
  root.className = 'time-control';

  const header = document.createElement('div');
  header.className = 'time-control__header';

  const readoutEl = document.createElement('span');
  readoutEl.className = 'time-control__readout tabular-nums';
  readoutEl.setAttribute('data-utc-readout', '');

  const liveBtn = document.createElement('button');
  liveBtn.type = 'button';
  liveBtn.className = 'time-control__live-btn';
  liveBtn.setAttribute('data-live-clock', '');
  liveBtn.setAttribute('aria-pressed', 'false');
  liveBtn.textContent = 'Live now';

  header.append(readoutEl, liveBtn);

  const track = document.createElement('div');
  track.className = 'time-control__track';
  track.setAttribute('data-utc-track', '');
  track.style.touchAction = 'none';

  const rail = document.createElement('div');
  rail.className = 'time-control__rail';

  const progressEl = document.createElement('div');
  progressEl.className = 'time-control__progress';
  progressEl.setAttribute('data-utc-progress', '');

  const thumbPos = document.createElement('div');
  thumbPos.className = 'time-control__thumb-positioner';
  thumbPos.setAttribute('data-utc-thumb-pos', '');

  const thumb = document.createElement('div');
  thumb.className = 'time-control__thumb';
  thumb.setAttribute('role', 'slider');
  thumb.setAttribute('tabindex', '0');
  thumb.setAttribute('aria-label', 'UTC time of day (00:00 to 23:45)');
  thumb.setAttribute('aria-valuemin', '0');
  thumb.setAttribute('aria-valuemax', String(MAX_UTC_MINUTES));
  thumb.setAttribute('aria-valuenow', '330');
  thumb.setAttribute('aria-valuetext', '05:30 UTC');

  thumbPos.append(thumb);
  rail.append(progressEl, thumbPos);
  track.append(rail);

  root.append(header, track);
  container.replaceChildren(root);

  let isDragging = false;
  let activePointerId: number | null = null;

  function setUtcFromClientX(clientX: number): void {
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const quantizedHours = Math.round(ratio * MAX_UTC_STEPS) * STEP_HOURS;
    store.setUtcHours(quantizedHours);
  }

  const onLiveClick = () => {
    store.setLiveClock(!store.getState().liveClock);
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
        // Ignore synthetic events without active pointers.
      }
    }
    thumb.focus({ preventScroll: true });
    setUtcFromClientX(event.clientX);
  };

  const onPointerMove = (event: PointerEvent | MouseEvent) => {
    if (!isDragging) {
      return;
    }
    if (activePointerId !== null && 'pointerId' in event && event.pointerId !== activePointerId) {
      return;
    }
    setUtcFromClientX(event.clientX);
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
    const step = event.shiftKey ? 1 : STEP_HOURS;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        event.preventDefault();
        store.stepUtcHours(-step);
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        event.preventDefault();
        store.stepUtcHours(step);
        break;
      case 'Home':
        event.preventDefault();
        store.setUtcHours(0);
        break;
      case 'End':
        event.preventDefault();
        store.setUtcHours(MAX_UTC_HOURS);
        break;
      default:
        break;
    }
  };

  liveBtn.addEventListener('click', onLiveClick);
  track.addEventListener('pointerdown', onPointerDown as EventListener);
  track.addEventListener('pointermove', onPointerMove as EventListener);
  track.addEventListener('pointerup', finishDrag as EventListener);
  track.addEventListener('pointercancel', finishDrag as EventListener);
  thumb.addEventListener('keydown', onKeyDown);

  return {
    update(state, astronomy) {
      const clampedHours = clamp(astronomy.utcHours, 0, MAX_UTC_HOURS);
      const ratio = clampedHours / MAX_UTC_HOURS;
      const ariaMinutes = clamp(Math.round(astronomy.utcHours * 60), 0, MAX_UTC_MINUTES);

      progressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
      thumbPos.style.transform = `translateX(${(ratio * 100).toFixed(3)}%)`;

      thumb.setAttribute('aria-valuenow', String(ariaMinutes));
      thumb.setAttribute('aria-valuetext', astronomy.utcFormatted);
      readoutEl.textContent = astronomy.utcFormatted;

      liveBtn.setAttribute('aria-pressed', String(state.liveClock));
      liveBtn.setAttribute('data-active', String(state.liveClock));
    },

    dispose() {
      liveBtn.removeEventListener('click', onLiveClick);
      track.removeEventListener('pointerdown', onPointerDown as EventListener);
      track.removeEventListener('pointermove', onPointerMove as EventListener);
      track.removeEventListener('pointerup', finishDrag as EventListener);
      track.removeEventListener('pointercancel', finishDrag as EventListener);
      thumb.removeEventListener('keydown', onKeyDown);
      container.replaceChildren();
    },
  };
}
