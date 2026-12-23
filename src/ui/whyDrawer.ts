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

function createDecisionList(
  title: string,
  items: readonly { label: string; detail: string }[],
): HTMLElement {
  const section = document.createElement('section');
  section.className = 'why-drawer__section';

  const heading = document.createElement('h3');
  heading.className = 'why-drawer__heading';
  heading.textContent = title;
  section.append(heading);

  const list = document.createElement('ul');
  list.className = 'why-drawer__list';
  for (const item of items) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = `${item.label} `;
    li.append(strong, document.createTextNode(item.detail));
    list.append(li);
  }
  section.append(list);
  return section;
}

function createAttributionSection(): HTMLElement {
  const section = createSection('Imagery and portfolio', [
    'Satellite day and night textures use public-domain NASA Visible Earth Blue Marble and NASA Earth Observatory Black Marble imagery.',
  ]);
  const linkParagraph = document.createElement('p');
  linkParagraph.className = 'why-drawer__copy';
  const link = document.createElement('a');
  link.className = 'why-drawer__link';
  link.href = 'https://brianwiseso.me';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'More work at brianwiseso.me';
  linkParagraph.append(link);
  section.append(linkParagraph);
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
    createSection('Hypothesis', [
      "Letting visitors break Earth's axial tilt (0°, 23.5°, 45°) and compare live daylight across opposite hemispheres should make the cause of seasons clear faster than a static textbook diagram. This V3 build is an interactive prototype to validate that mental model with real visitors.",
    ]),
    createDecisionList('Key product decisions', [
      {
        label: 'Instant 2D shell with lazy 3D and WebP:',
        detail:
          'First paint renders an interactive 2D SVG globe (~30 KB gzip), then upgrades to Three.js and NASA satellite maps only on WebGL devices without reduced motion.',
      },
      {
        label: 'Offline 300-city catalog and built-in Intl clocks:',
        detail:
          'Avoids external geocoding APIs, latency, and rate limits while showing real seasonal DST times across up to 4 pinned cities.',
      },
      {
        label: 'Geometric daylight model (no refraction):',
        detail:
          'Omits atmospheric refraction (~7 to 15 min) so 0° tilt and equinoxes read cleanly at 12h 00m and align with the visual terminator.',
      },
      {
        label: 'Break the tilt, 4-city cap, and 00:00 to 23:45 UTC clock:',
        detail:
          "Lets visitors toggle 0°, 23.5°, and 45° tilt while keeping Melbourne, London, Jakarta, and one chosen city scannable at 1280x800 and 375x812.",
      },
    ]),
    createSection('Shipped performance budget', [
      'Shipped sizes (gzip level 9 / raw WebP): 30.3 KB / 35 KB entry shell JS, 172.0 KB / 215 KB total JS (including lazy Three.js and 300 offline cities), and 214.6 KB / 320 KB lazy WebP textures skipped in 2D and reduced-motion modes.',
    ]),
    createAttributionSection(),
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
