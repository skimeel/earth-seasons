import type { AppStore } from '../engine/store';
import type { UiComponent } from './scrubber';

export type { UiComponent } from './scrubber';

const SVG_NS = 'http://www.w3.org/2000/svg';
let nextDrawerId = 1;

function createCloseIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'why-drawer__close-icon');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M3.75 3.75 12.25 12.25M12.25 3.75 3.75 12.25');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}

function createSection(title: string, paragraphs: string[]): HTMLElement {
  const section = document.createElement('section');
  section.className = 'why-drawer__section';

  const heading = document.createElement('h3');
  heading.className = 'why-drawer__heading';
  heading.textContent = title;
  section.append(heading);

  for (const text of paragraphs) {
    const p = document.createElement('p');
    p.className = 'why-drawer__copy';
    p.textContent = text;
    section.append(p);
  }
  return section;
}

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(root.querySelectorAll<HTMLElement>(selector));
}

export function mountWhyDrawer(
  container: HTMLElement,
  triggerEl: HTMLButtonElement,
  store: AppStore,
): UiComponent {
  const uid = `why-drawer-${nextDrawerId++}`;
  const dialogId = `${uid}-dialog`;
  const titleId = `${uid}-title`;

  triggerEl.setAttribute('aria-haspopup', 'dialog');
  triggerEl.setAttribute('aria-controls', dialogId);
  triggerEl.setAttribute('aria-expanded', 'false');

  const root = document.createElement('div');
  root.className = 'why-drawer';
  root.setAttribute('data-why-drawer', '');
  root.hidden = true;
  root.toggleAttribute('inert', true);
  root.setAttribute('aria-hidden', 'true');

  const backdrop = document.createElement('div');
  backdrop.className = 'why-drawer__backdrop';
  backdrop.setAttribute('data-why-backdrop', '');
  backdrop.setAttribute('aria-hidden', 'true');

  const panel = document.createElement('aside');
  panel.id = dialogId;
  panel.className = 'why-drawer__panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', titleId);
  panel.tabIndex = -1;

  const header = document.createElement('div');
  header.className = 'why-drawer__header';

  const title = document.createElement('h2');
  title.id = titleId;
  title.className = 'why-drawer__title';
  title.textContent = 'Why I built this';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'why-drawer__close';
  closeBtn.setAttribute('data-why-close', '');
  closeBtn.setAttribute('aria-label', 'Close Why I built this drawer');
  closeBtn.append(createCloseIcon());

  header.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'why-drawer__body';

  body.append(
    createSection('User goal', [
      'Correct the distance-versus-tilt misconception in under 10 seconds with hands-on "Break the tilt" experiments and opposite-hemisphere comparison across Melbourne, London, and Jakarta.',
    ]),
    createSection('V1 scope trade-offs', [
      'Built: 3D tilted Earth with a synced orbital minimap, Jan to Dec scrubber with solstice and equinox snaps, dynamic climate bands, three contrasting cities, 0°, 23.5°, and 45° tilt toggle, and a 2D SVG fallback.',
      'Cut on purpose: custom city search, photorealistic textures, live hourly timezones, and backend analytics.',
    ]),
    createSection('Performance budget', [
      'Target <= 35 KB gzipped initial 2D shell, <= 200 KB gzipped total JS with lazy Three.js loading, zero external image downloads, and under 1.5s 4G LCP.',
      'Uses a geometric daylight model that omits atmospheric refraction so 0° tilt and equinoxes align cleanly at 12h 00m. Falls back automatically to 2D on WebGL failure or reduced motion.',
    ]),
  );

  panel.append(header, body);
  root.append(backdrop, panel);
  container.replaceChildren(root);

  const onTriggerClick = () => {
    store.setWhyOpen(!store.getState().whyOpen);
  };

  const onCloseClick = () => {
    store.setWhyOpen(false);
  };

  const onBackdropClick = () => {
    store.setWhyOpen(false);
  };

  const onWindowKeyDown = (event: KeyboardEvent) => {
    if (!store.getState().whyOpen) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      store.setWhyOpen(false);
      return;
    }
    if (event.key === 'Tab') {
      const focusable = getFocusableElements(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  triggerEl.addEventListener('click', onTriggerClick);
  closeBtn.addEventListener('click', onCloseClick);
  backdrop.addEventListener('click', onBackdropClick);
  window.addEventListener('keydown', onWindowKeyDown);

  let wasOpen = false;

  return {
    update(state) {
      const isOpen = state.whyOpen;
      triggerEl.setAttribute('aria-expanded', String(isOpen));
      root.hidden = !isOpen;
      root.toggleAttribute('inert', !isOpen);
      root.setAttribute('aria-hidden', String(!isOpen));

      if (isOpen && !wasOpen) {
        if (closeBtn.isConnected) {
          closeBtn.focus({ preventScroll: true });
        }
      } else if (!isOpen && wasOpen) {
        if (triggerEl.isConnected) {
          triggerEl.focus({ preventScroll: true });
        }
      }

      wasOpen = isOpen;
    },

    dispose() {
      triggerEl.removeEventListener('click', onTriggerClick);
      closeBtn.removeEventListener('click', onCloseClick);
      backdrop.removeEventListener('click', onBackdropClick);
      window.removeEventListener('keydown', onWindowKeyDown);
      container.replaceChildren();
    },
  };
}
