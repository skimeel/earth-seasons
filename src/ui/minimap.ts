import { SNAP_MARKERS, getEclipticLongitudeDeg, normalizeDayOfYear } from '../engine/astronomy';
import type { AppStore } from '../engine/store';
import type { CameraMode } from '../types';
import type { UiComponent } from './scrubber';

export type { UiComponent } from './scrubber';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW_WIDTH = 176;
const VIEW_HEIGHT = 164;
const CX = 88;
const CY = 82;
const ORBIT_R = 42;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const WEDGE_RADIUS = 22;
const WEDGE_HALF_ANGLE_RAD = 0.35;
const CAMERA_DOT_DIST = 19;

const MARKER_LABELS: Record<string, { x: number; y: number; anchor: 'start' | 'middle' | 'end' }> = {
  'mar-equinox': { x: 88, y: 152, anchor: 'middle' },
  'jun-solstice': { x: 143, y: 85, anchor: 'start' },
  'sep-equinox': { x: 88, y: 19, anchor: 'middle' },
  'dec-solstice': { x: 25, y: 85, anchor: 'end' },
};

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, String(value));
    }
  }
  return el;
}

function getOrbitPoint(lonRad: number): { x: number; y: number } {
  return {
    x: CX + ORBIT_R * Math.sin(lonRad),
    y: CY + ORBIT_R * Math.cos(lonRad),
  };
}

function invertEclipticLongitudeDeg(targetLonDeg: number): number {
  const normalizedTarget = ((targetLonDeg % 360) + 360) % 360;
  let day = normalizeDayOfYear(78.4 + normalizedTarget * (365 / 360));
  for (let i = 0; i < 10; i += 1) {
    const current = getEclipticLongitudeDeg(day);
    const errorDeg = ((((normalizedTarget - current) + 180) % 360) + 360) % 360 - 180;
    day = normalizeDayOfYear(day + errorDeg * (365 / 360));
    if (Math.abs(errorDeg) < 1e-6) {
      break;
    }
  }
  return day;
}

export function mountMinimap(container: HTMLElement, store: AppStore): UiComponent {
  const root = document.createElement('div');
  root.className = 'minimap';

  const svg = createSvgEl('svg', {
    class: 'minimap__svg',
    viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
    role: 'img',
    'aria-label': 'Orbital position minimap. Click or drag to move Earth along its orbit.',
  });
  svg.style.touchAction = 'none';

  const orbitRing = createSvgEl('circle', {
    class: 'minimap__orbit',
    cx: CX,
    cy: CY,
    r: ORBIT_R,
    fill: 'none',
  });

  const sunHalo = createSvgEl('circle', {
    class: 'minimap__sun-halo',
    cx: CX,
    cy: CY,
    r: 17,
  });
  const sunGlow = createSvgEl('circle', {
    class: 'minimap__sun-glow',
    cx: CX,
    cy: CY,
    r: 11,
  });
  const sunCore = createSvgEl('circle', {
    class: 'minimap__sun-core',
    cx: CX,
    cy: CY,
    r: 7,
  });

  const markersGroup = createSvgEl('g', { class: 'minimap__markers' });
  const markerDots = new Map<string, SVGCircleElement>();

  for (const marker of SNAP_MARKERS) {
    const pt = getOrbitPoint(marker.eclipticLonDeg * DEG_TO_RAD);
    const dot = createSvgEl('circle', {
      class: 'minimap__marker-dot',
      cx: pt.x.toFixed(2),
      cy: pt.y.toFixed(2),
      r: 3,
      'data-minimap-marker': marker.id,
    });
    const labelPos = MARKER_LABELS[marker.id] ?? { x: pt.x, y: pt.y, anchor: 'middle' };
    const label = createSvgEl('text', {
      class: 'minimap__marker-label',
      x: labelPos.x,
      y: labelPos.y,
      'text-anchor': labelPos.anchor,
    });
    label.textContent = marker.shortLabel;
    markerDots.set(marker.id, dot);
    markersGroup.append(dot, label);
  }

  const earthGroup = createSvgEl('g', {
    class: 'minimap__earth-group',
    'data-minimap-earth': '',
  });

  const wedgeGroup = createSvgEl('g', {
    class: 'minimap__wedge-group',
    'data-sightline-wedge': '',
  });
  const wedgePath = createSvgEl('path', {
    class: 'minimap__wedge',
  });
  const cameraDot = createSvgEl('circle', {
    class: 'minimap__camera-dot',
    r: 2.2,
  });
  wedgeGroup.append(wedgePath, cameraDot);

  const earthDot = createSvgEl('circle', {
    class: 'minimap__earth',
    cx: 0,
    cy: 0,
    r: 6,
  });

  const axisGroup = createSvgEl('g', {
    class: 'minimap__axis-group',
    'data-axis-group': '',
    'data-axis-dir': '-1',
  });
  const axisLine = createSvgEl('line', {
    class: 'minimap__axis-line',
    x1: 0,
    y1: 0,
    x2: -14,
    y2: 0,
  });
  const axisHead = createSvgEl('polygon', {
    class: 'minimap__axis-head',
    points: '-18,0 -12,-3.2 -12,3.2',
  });
  axisGroup.append(axisLine, axisHead);

  earthGroup.append(wedgeGroup, earthDot, axisGroup);
  svg.append(orbitRing, sunHalo, sunGlow, sunCore, markersGroup, earthGroup);

  const cameraPill = document.createElement('div');
  cameraPill.className = 'minimap__camera-pill';
  cameraPill.setAttribute('role', 'group');
  cameraPill.setAttribute('aria-label', 'Camera view');

  const earthBtn = document.createElement('button');
  earthBtn.type = 'button';
  earthBtn.className = 'minimap__camera-btn';
  earthBtn.setAttribute('data-camera-mode', 'earth');
  earthBtn.setAttribute('aria-pressed', 'true');
  earthBtn.textContent = 'Earth';

  const orbitBtn = document.createElement('button');
  orbitBtn.type = 'button';
  orbitBtn.className = 'minimap__camera-btn';
  orbitBtn.setAttribute('data-camera-mode', 'orbit');
  orbitBtn.setAttribute('aria-pressed', 'false');
  orbitBtn.textContent = 'Orbit';

  cameraPill.append(earthBtn, orbitBtn);
  root.append(svg, cameraPill);
  container.replaceChildren(root);

  let isDragging = false;
  let activePointerId: number | null = null;

  function setDayFromPointer(clientX: number, clientY: number): void {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const sx = ((clientX - rect.left) / rect.width) * VIEW_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * VIEW_HEIGHT;
    const dx = sx - CX;
    const dy = sy - CY;
    if (Math.hypot(dx, dy) < 2) {
      return;
    }
    const lonRad = Math.atan2(dx, dy);
    const targetLonDeg = (((lonRad * RAD_TO_DEG) % 360) + 360) % 360;
    const day = invertEclipticLongitudeDeg(targetLonDeg);
    store.setDayOfYear(day, { snap: true });
  }

  const onPointerDown = (event: PointerEvent | MouseEvent) => {
    if (event.button !== 0 && ('pointerType' in event ? event.pointerType === 'mouse' : true)) {
      return;
    }
    isDragging = true;
    activePointerId = 'pointerId' in event ? event.pointerId : null;
    if (activePointerId !== null && typeof svg.setPointerCapture === 'function') {
      try {
        svg.setPointerCapture(activePointerId);
      } catch {
        // Ignore synthetic events without active pointers.
      }
    }
    setDayFromPointer(event.clientX, event.clientY);
  };

  const onPointerMove = (event: PointerEvent | MouseEvent) => {
    if (!isDragging) {
      return;
    }
    if (activePointerId !== null && 'pointerId' in event && event.pointerId !== activePointerId) {
      return;
    }
    setDayFromPointer(event.clientX, event.clientY);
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
      typeof svg.hasPointerCapture === 'function' &&
      typeof svg.releasePointerCapture === 'function' &&
      svg.hasPointerCapture(activePointerId)
    ) {
      svg.releasePointerCapture(activePointerId);
    }
    isDragging = false;
    activePointerId = null;
  };

  const handleCameraClick = (mode: CameraMode) => {
    if (mode === 'orbit' && store.getState().renderMode !== '3d') {
      return;
    }
    store.setCameraMode(mode);
  };

  const onEarthClick = () => handleCameraClick('earth');
  const onOrbitClick = () => handleCameraClick('orbit');

  svg.addEventListener('pointerdown', onPointerDown as EventListener);
  svg.addEventListener('pointermove', onPointerMove as EventListener);
  svg.addEventListener('pointerup', finishDrag as EventListener);
  svg.addEventListener('pointercancel', finishDrag as EventListener);
  earthBtn.addEventListener('click', onEarthClick);
  orbitBtn.addEventListener('click', onOrbitClick);

  return {
    update(state, astronomy) {
      const lonRad = astronomy.eclipticLonDeg * DEG_TO_RAD;
      const pt = getOrbitPoint(lonRad);
      earthGroup.setAttribute('transform', `translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})`);

      if (astronomy.tiltDeg === 0) {
        axisGroup.setAttribute('opacity', '0');
        axisGroup.setAttribute('data-active', 'false');
        axisGroup.setAttribute('data-axis-length', '0');
      } else {
        const shaftLen = astronomy.tiltDeg === 45 ? 14 : 10;
        const tipX = -(shaftLen + 4);
        const baseX = -shaftLen + 2;
        axisLine.setAttribute('x2', String(-shaftLen));
        axisHead.setAttribute('points', `${tipX},0 ${baseX},-3.2 ${baseX},3.2`);
        axisGroup.setAttribute('opacity', '1');
        axisGroup.setAttribute('data-active', 'true');
        axisGroup.setAttribute('data-axis-length', String(Math.abs(tipX)));
      }

      const camDirX = -Math.cos(lonRad);
      const camDirY = Math.sin(lonRad);
      const camAngle = Math.atan2(camDirY, camDirX);
      const p1x = WEDGE_RADIUS * Math.cos(camAngle - WEDGE_HALF_ANGLE_RAD);
      const p1y = WEDGE_RADIUS * Math.sin(camAngle - WEDGE_HALF_ANGLE_RAD);
      const p2x = WEDGE_RADIUS * Math.cos(camAngle + WEDGE_HALF_ANGLE_RAD);
      const p2y = WEDGE_RADIUS * Math.sin(camAngle + WEDGE_HALF_ANGLE_RAD);
      wedgePath.setAttribute(
        'd',
        `M 0 0 L ${p1x.toFixed(2)} ${p1y.toFixed(2)} A ${WEDGE_RADIUS} ${WEDGE_RADIUS} 0 0 1 ${p2x.toFixed(2)} ${p2y.toFixed(2)} Z`,
      );
      cameraDot.setAttribute('cx', (camDirX * CAMERA_DOT_DIST).toFixed(2));
      cameraDot.setAttribute('cy', (camDirY * CAMERA_DOT_DIST).toFixed(2));

      const is2d = state.renderMode === '2d';
      const showWedge = state.cameraMode === 'earth' || is2d;
      wedgeGroup.setAttribute('opacity', showWedge ? '1' : '0');
      wedgeGroup.setAttribute('data-visible', String(showWedge));

      const activeSnapId = astronomy.activeSnap?.id ?? null;
      for (const [id, dot] of markerDots.entries()) {
        dot.setAttribute('data-active', String(id === activeSnapId));
      }

      cameraPill.setAttribute('data-disabled-2d', String(is2d));
      cameraPill.title = is2d ? 'Orbit camera requires 3D' : '';

      earthBtn.setAttribute('aria-pressed', String(showWedge));
      orbitBtn.disabled = is2d;
      orbitBtn.title = is2d ? 'Orbit camera requires 3D' : 'View full orbital plane';
      orbitBtn.setAttribute('aria-pressed', String(!is2d && state.cameraMode === 'orbit'));
    },

    dispose() {
      svg.removeEventListener('pointerdown', onPointerDown as EventListener);
      svg.removeEventListener('pointermove', onPointerMove as EventListener);
      svg.removeEventListener('pointerup', finishDrag as EventListener);
      svg.removeEventListener('pointercancel', finishDrag as EventListener);
      earthBtn.removeEventListener('click', onEarthClick);
      orbitBtn.removeEventListener('click', onOrbitClick);
      container.replaceChildren();
    },
  };
}
