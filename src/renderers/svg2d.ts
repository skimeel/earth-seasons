import type { AppState, AstronomySnapshot, BandId, CityConfig, CityId } from '../types';
import type { EarthRenderer } from './types';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEG_TO_RAD = Math.PI / 180;

const VIEW_WIDTH = 520;
const VIEW_HEIGHT = 420;
const CX = 280;
const CY = 210;
const R = 135;
const AXIS_HALF_LEN = 160;
const AXIS_LABEL_DIST = 176;
const TILT_ARC_RADIUS = 148;
const TILT_ARC_LABEL_RADIUS = 158;
const SUN_RAY_YS = [114, 162, 210, 258, 306] as const;

const PIN_SLOT_FALLBACKS = ['#fbbf24', '#38bdf8', '#fb923c', '#a78bfa'] as const;

function pinSlotColor(slotIndex: number): string {
  const idx = slotIndex % PIN_SLOT_FALLBACKS.length;
  return `var(--pin-slot-${idx}, ${PIN_SLOT_FALLBACKS[idx]})`;
}

function computePillWidth(name: string): number {
  return Math.max(54, Math.ceil(name.length * 7.2 + 16));
}

let nextInstanceId = 1;

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    setAttrs(el, attrs);
  }
  return el;
}

function setAttrs(el: Element, attrs: Record<string, string | number>): void {
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
}

function formatDeg(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}°` : `${rounded.toFixed(1)}°`;
}

function latToY(latDeg: number): number {
  return CY - R * Math.sin(latDeg * DEG_TO_RAD);
}

function latHalfChord(latDeg: number): number {
  return R * Math.cos(latDeg * DEG_TO_RAD);
}

interface BandPairNodes {
  northGroup: SVGGElement;
  southGroup: SVGGElement;
  northFill: SVGRectElement;
  southFill: SVGRectElement;
  northHatch: SVGRectElement | null;
  southHatch: SVGRectElement | null;
}

interface BoundaryPairNodes {
  north: SVGLineElement;
  south: SVGLineElement;
}

interface CityNodes {
  city: CityConfig;
  slotIndex: number;
  accent: string;
  pillWidth: number;
  track: SVGLineElement;
  pinGroup: SVGGElement;
  focusRing: SVGGElement;
  focusHalo: SVGCircleElement;
  pinDot: SVGCircleElement;
  centerDot: SVGCircleElement;
  pill: SVGRectElement;
  label: SVGTextElement;
}

export function createSvg2dRenderer(): EarthRenderer {
  const uid = `earth2d-${nextInstanceId++}`;
  const ids = {
    clip: `${uid}-globe-clip`,
    ocean: `${uid}-ocean`,
    halo: `${uid}-halo`,
    penumbra: `${uid}-penumbra`,
    subtropicalHatch: `${uid}-subtropical-hatch`,
    rayGrad: `${uid}-ray-grad`,
  };

  let containerEl: HTMLElement | null = null;
  let svgEl: SVGSVGElement | null = null;
  let earthTiltedGroup: SVGGElement | null = null;
  let climateBandsGroup: SVGGElement | null = null;
  let climateBoundariesGroup: SVGGElement | null = null;
  let tracksGroupEl: SVGGElement | null = null;
  let pinsTiltedGroup: SVGGElement | null = null;
  let axisRodGroup: SVGGElement | null = null;
  let northCapGroup: SVGGElement | null = null;
  let southCapGroup: SVGGElement | null = null;
  let tiltArcGroup: SVGGElement | null = null;
  let tiltArcPath: SVGPathElement | null = null;
  let tiltArcLabel: SVGTextElement | null = null;
  let equinoxRingGroup: SVGGElement | null = null;
  let equatorLine: SVGLineElement | null = null;

  let bandNodes = new Map<BandId, BandPairNodes>();
  let boundaryNodes = new Map<string, BoundaryPairNodes>();
  let cityNodes = new Map<CityId, CityNodes>();

  let focusedCity: CityId | null = null;
  let lastStateCity: CityId | null | undefined = undefined;

  function applyFocusStyles(): void {
    for (const [cityId, nodes] of cityNodes.entries()) {
      const isFocused = cityId === focusedCity;
      nodes.pinGroup.setAttribute('data-focused', isFocused ? 'true' : 'false');
      nodes.focusRing.setAttribute('display', isFocused ? 'inline' : 'none');
      nodes.pinDot.setAttribute('r', isFocused ? '4.4' : '3.8');
      nodes.pill.setAttribute(
        'stroke',
        isFocused ? nodes.accent : 'rgba(148, 163, 184, 0.28)',
      );
      nodes.pill.setAttribute('stroke-width', isFocused ? '1.3' : '0.8');
      nodes.track.setAttribute('stroke-opacity', isFocused ? '1' : '0.68');
      nodes.track.setAttribute('stroke-width', isFocused ? '2' : '1.15');
    }
  }

  function createCityNodes(city: CityConfig, slotIndex: number): CityNodes {
    const y = latToY(city.lat);
    const dx = latHalfChord(city.lat);
    const accent = pinSlotColor(slotIndex);
    const pillWidth = computePillWidth(city.name);

    const track = createSvgEl('line', {
      'data-city-track': city.id,
      x1: (CX - dx).toFixed(2),
      x2: (CX + dx).toFixed(2),
      y1: y.toFixed(2),
      y2: y.toFixed(2),
      stroke: accent,
      'stroke-opacity': 0.68,
      'stroke-width': 1.15,
    });

    const pinGroup = createSvgEl('g', {
      'data-city-pin': city.id,
      'data-slot': String(slotIndex),
      'data-focused': 'false',
      'data-hemisphere-side': 'front',
      opacity: '1',
      transform: `translate(${CX}, ${y.toFixed(2)}) rotate(0)`,
    });

    const focusRing = createSvgEl('g', {
      'data-part': 'focus-ring',
      display: 'none',
    });
    const focusHalo = createSvgEl('circle', {
      cx: 0,
      cy: 0,
      r: 12.5,
      fill: accent,
      'fill-opacity': 0.22,
    });
    focusRing.appendChild(focusHalo);
    focusRing.appendChild(
      createSvgEl('circle', {
        cx: 0,
        cy: 0,
        r: 9,
        fill: 'none',
        stroke: '#fef08a',
        'stroke-width': 1.8,
      }),
    );
    pinGroup.appendChild(focusRing);

    pinGroup.appendChild(
      createSvgEl('circle', {
        cx: 0,
        cy: 0,
        r: 5.4,
        fill: '#080d1e',
        'fill-opacity': 0.9,
      }),
    );

    const pinDot = createSvgEl('circle', {
      cx: 0,
      cy: 0,
      r: 3.8,
      fill: accent,
    });
    pinGroup.appendChild(pinDot);

    const centerDot = createSvgEl('circle', {
      cx: 0,
      cy: 0,
      r: 1.3,
      fill: '#f8fafc',
    });
    pinGroup.appendChild(centerDot);

    const pill = createSvgEl('rect', {
      x: -(pillWidth + 12),
      y: -9,
      width: pillWidth,
      height: 18,
      rx: 5,
      fill: 'rgba(8, 13, 30, 0.84)',
      stroke: 'rgba(148, 163, 184, 0.28)',
      'stroke-width': 0.8,
    });
    pinGroup.appendChild(pill);

    const label = createSvgEl('text', {
      x: -(pillWidth / 2 + 12),
      y: 3.6,
      fill: '#f1f5f9',
      'font-size': 11,
      'font-weight': 500,
      'font-family': 'ui-sans-serif, system-ui, -apple-system, sans-serif',
      'text-anchor': 'middle',
    });
    label.textContent = city.name;
    pinGroup.appendChild(label);

    return {
      city,
      slotIndex,
      accent,
      pillWidth,
      track,
      pinGroup,
      focusRing,
      focusHalo,
      pinDot,
      centerDot,
      pill,
      label,
    };
  }

  function syncCityNodes(cities: readonly CityConfig[]): void {
    if (!tracksGroupEl || !pinsTiltedGroup) {
      return;
    }
    const nextIds = new Set<CityId>(cities.map((c) => c.id));
    for (const [id, existing] of cityNodes.entries()) {
      if (!nextIds.has(id)) {
        existing.track.remove();
        existing.pinGroup.remove();
        cityNodes.delete(id);
      }
    }

    const desiredTracks: Element[] = [];
    const desiredPins: Element[] = [];

    cities.forEach((city, slotIndex) => {
      const accent = pinSlotColor(slotIndex);
      let nodes = cityNodes.get(city.id);
      if (!nodes) {
        nodes = createCityNodes(city, slotIndex);
        cityNodes.set(city.id, nodes);
      } else if (nodes.slotIndex !== slotIndex || nodes.city.name !== city.name) {
        nodes.city = city;
        nodes.slotIndex = slotIndex;
        nodes.accent = accent;
        nodes.pillWidth = computePillWidth(city.name);
        nodes.track.setAttribute('stroke', accent);
        nodes.pinGroup.setAttribute('data-slot', String(slotIndex));
        nodes.focusHalo.setAttribute('fill', accent);
        nodes.pill.setAttribute('width', String(nodes.pillWidth));
        nodes.label.textContent = city.name;
      }
      desiredTracks.push(nodes.track);
      desiredPins.push(nodes.pinGroup);
    });

    setGroupChildren(tracksGroupEl, desiredTracks);
    setGroupChildren(pinsTiltedGroup, desiredPins);
  }

  function buildDefs(svg: SVGSVGElement): void {
    const defs = createSvgEl('defs');

    const clipPath = createSvgEl('clipPath', { id: ids.clip });
    clipPath.appendChild(createSvgEl('circle', { cx: CX, cy: CY, r: R }));
    defs.appendChild(clipPath);

    const ocean = createSvgEl('radialGradient', {
      id: ids.ocean,
      cx: '32%',
      cy: '44%',
      r: '72%',
    });
    ocean.appendChild(createSvgEl('stop', { offset: '0%', 'stop-color': '#256091' }));
    ocean.appendChild(createSvgEl('stop', { offset: '56%', 'stop-color': '#133256' }));
    ocean.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': '#0b1930' }));
    defs.appendChild(ocean);

    const halo = createSvgEl('radialGradient', {
      id: ids.halo,
      cx: '38%',
      cy: '50%',
      r: '56%',
    });
    halo.appendChild(createSvgEl('stop', { offset: '62%', 'stop-color': 'rgba(251, 191, 36, 0.14)' }));
    halo.appendChild(createSvgEl('stop', { offset: '82%', 'stop-color': 'rgba(56, 189, 248, 0.08)' }));
    halo.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': 'rgba(15, 23, 42, 0)' }));
    defs.appendChild(halo);

    const penumbra = createSvgEl('linearGradient', {
      id: ids.penumbra,
      x1: '0%',
      y1: '0%',
      x2: '100%',
      y2: '0%',
    });
    penumbra.appendChild(createSvgEl('stop', { offset: '0%', 'stop-color': 'rgba(8, 13, 30, 0)' }));
    penumbra.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': 'rgba(8, 13, 30, 0.62)' }));
    defs.appendChild(penumbra);

    const rayGrad = createSvgEl('linearGradient', {
      id: ids.rayGrad,
      gradientUnits: 'userSpaceOnUse',
      x1: 24,
      y1: 0,
      x2: 86,
      y2: 0,
    });
    rayGrad.appendChild(createSvgEl('stop', { offset: '0%', 'stop-color': '#f59e0b', 'stop-opacity': '0.28' }));
    rayGrad.appendChild(createSvgEl('stop', { offset: '75%', 'stop-color': '#fbbf24', 'stop-opacity': '0.92' }));
    rayGrad.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': '#fde68a', 'stop-opacity': '1' }));
    defs.appendChild(rayGrad);

    const pattern = createSvgEl('pattern', {
      id: ids.subtropicalHatch,
      width: 8,
      height: 8,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    });
    pattern.appendChild(
      createSvgEl('line', {
        x1: 4,
        y1: 0,
        x2: 4,
        y2: 8,
        stroke: '#fde047',
        'stroke-width': 1.5,
      }),
    );
    defs.appendChild(pattern);

    svg.appendChild(defs);
  }

  function buildSunRays(): SVGGElement {
    const group = createSvgEl('g', {
      'data-part': 'sun-rays',
      'aria-hidden': 'true',
    });

    const sunLabel = createSvgEl('text', {
      'data-part': 'sun-label',
      x: 24,
      y: 90,
      fill: '#fde68a',
      'fill-opacity': 0.88,
      'font-size': 12.5,
      'font-weight': 600,
      'font-family': 'ui-sans-serif, system-ui, -apple-system, sans-serif',
      'text-anchor': 'start',
    });
    sunLabel.textContent = 'Sun';
    group.appendChild(sunLabel);

    SUN_RAY_YS.forEach((y, index) => {
      const isCenter = index === 2;
      const isInner = index === 1 || index === 3;
      const opacity = isCenter ? 1 : isInner ? 0.86 : 0.7;
      const ray = createSvgEl('g', { opacity });
      ray.appendChild(
        createSvgEl('line', {
          x1: 24,
          y1: y,
          x2: 86,
          y2: y,
          stroke: `url(#${ids.rayGrad})`,
          'stroke-width': isCenter ? 2.2 : 1.8,
          'stroke-linecap': 'round',
        }),
      );
      ray.appendChild(
        createSvgEl('polygon', {
          points: `85,${y - 4.5} 95,${y} 85,${y + 4.5}`,
          fill: '#fbbf24',
        }),
      );
      group.appendChild(ray);
    });

    return group;
  }

  function buildZeroGuide(): SVGGElement {
    const group = createSvgEl('g', {
      'data-part': 'zero-guide',
      'aria-hidden': 'true',
    });
    group.appendChild(
      createSvgEl('line', {
        x1: CX,
        y1: 28,
        x2: CX,
        y2: 394,
        stroke: 'rgba(203, 213, 225, 0.38)',
        'stroke-width': 1.15,
        'stroke-dasharray': '4 5',
      }),
    );
    const zeroText = createSvgEl('text', {
      x: CX + 7,
      y: 22,
      fill: 'rgba(226, 232, 240, 0.92)',
      'font-size': 11,
      'font-weight': 500,
      'font-family': 'ui-sans-serif, system-ui, -apple-system, sans-serif',
      'text-anchor': 'start',
    });
    zeroText.textContent = '0°';
    group.appendChild(zeroText);
    return group;
  }

  function buildBandPair(bandId: BandId): BandPairNodes {
    const createSide = (hemisphere: 'north' | 'south') => {
      const g = createSvgEl('g', {
        'data-band': bandId,
        'data-hemisphere': hemisphere,
      });
      const fillRect = createSvgEl('rect', {
        x: CX - R - 2,
        width: R * 2 + 4,
      });
      g.appendChild(fillRect);

      let hatchRect: SVGRectElement | null = null;
      if (bandId === 'subtropical') {
        hatchRect = createSvgEl('rect', {
          x: CX - R - 2,
          width: R * 2 + 4,
          fill: `url(#${ids.subtropicalHatch})`,
        });
        g.appendChild(hatchRect);
      }
      return { g, fillRect, hatchRect };
    };

    const north = createSide('north');
    const south = createSide('south');
    return {
      northGroup: north.g,
      southGroup: south.g,
      northFill: north.fillRect,
      southFill: south.fillRect,
      northHatch: north.hatchRect,
      southHatch: south.hatchRect,
    };
  }

  function buildBoundaryPair(
    boundaryId: string,
    latDeg: number,
    attrs: Record<string, string | number>,
  ): BoundaryPairNodes {
    const dx = latHalfChord(latDeg);
    const yNorth = latToY(latDeg);
    const ySouth = latToY(-latDeg);

    const north = createSvgEl('line', {
      'data-boundary': boundaryId,
      'data-hemisphere': 'north',
      x1: (CX - dx).toFixed(2),
      x2: (CX + dx).toFixed(2),
      y1: yNorth.toFixed(2),
      y2: yNorth.toFixed(2),
      ...attrs,
    });

    const south = createSvgEl('line', {
      'data-boundary': boundaryId,
      'data-hemisphere': 'south',
      x1: (CX - dx).toFixed(2),
      x2: (CX + dx).toFixed(2),
      y1: ySouth.toFixed(2),
      y2: ySouth.toFixed(2),
      ...attrs,
    });

    return { north, south };
  }

  function buildPoleCap(labelText: 'N' | 'S'): SVGGElement {
    const group = createSvgEl('g', { 'data-pole-cap': labelText });
    group.appendChild(
      createSvgEl('circle', {
        cx: 0,
        cy: 0,
        r: 10,
        fill: '#0f172a',
        stroke: 'rgba(226, 232, 240, 0.85)',
        'stroke-width': 1.25,
      }),
    );
    const text = createSvgEl('text', {
      x: 0,
      y: 3.8,
      fill: '#f8fafc',
      'font-size': 10.5,
      'font-weight': 600,
      'font-family': 'ui-sans-serif, system-ui, -apple-system, sans-serif',
      'text-anchor': 'middle',
    });
    text.textContent = labelText;
    group.appendChild(text);
    return group;
  }

  function setGroupChildren(group: SVGGElement, desired: Element[]): void {
    const desiredSet = new Set<Element>(desired);
    for (const child of Array.from(group.children)) {
      if (!desiredSet.has(child)) {
        group.removeChild(child);
      }
    }
    for (const el of desired) {
      if (el.parentNode !== group) {
        group.appendChild(el);
      }
    }
  }

  function mount(container: HTMLElement): void {
    if (svgEl) {
      dispose();
    }

    containerEl = container;
    const svg = createSvgEl('svg', {
      'data-renderer': '2d',
      viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': 'Earth axial tilt and sunlight diagram',
      width: '100%',
      height: '100%',
    });
    svg.style.display = 'block';
    svg.style.maxWidth = '100%';
    svg.style.height = 'auto';

    buildDefs(svg);

    // 1. Subtle ambient globe halo
    svg.appendChild(
      createSvgEl('circle', {
        cx: CX,
        cy: CY,
        r: R + 32,
        fill: `url(#${ids.halo})`,
        'aria-hidden': 'true',
      }),
    );

    // 2. Left-side parallel solar rays
    svg.appendChild(buildSunRays());

    // 3. Vertical 0 deg reference line
    svg.appendChild(buildZeroGuide());

    // 4. Clipped Earth sphere
    const globeClip = createSvgEl('g', {
      'clip-path': `url(#${ids.clip})`,
    });

    globeClip.appendChild(
      createSvgEl('circle', {
        cx: CX,
        cy: CY,
        r: R,
        fill: `url(#${ids.ocean})`,
      }),
    );

    const tilted = createSvgEl('g', {
      'data-part': 'earth-tilted',
      transform: `rotate(0, ${CX}, ${CY})`,
    });

    // Subtle spherical graticule meridians
    const graticule = createSvgEl('g', {
      'data-part': 'graticule',
      fill: 'none',
      stroke: 'rgba(186, 230, 253, 0.09)',
      'stroke-width': 0.9,
      'aria-hidden': 'true',
    });
    graticule.appendChild(createSvgEl('ellipse', { cx: CX, cy: CY, rx: 52, ry: R }));
    graticule.appendChild(createSvgEl('ellipse', { cx: CX, cy: CY, rx: 102, ry: R }));
    graticule.appendChild(createSvgEl('line', { x1: CX, y1: CY - R, x2: CX, y2: CY + R }));
    tilted.appendChild(graticule);

    // Climate bands container (reconciled without duplication)
    const bandsGroup = createSvgEl('g', { 'data-part': 'climate-bands' });
    tilted.appendChild(bandsGroup);

    // Boundary lines container
    const boundariesGroup = createSvgEl('g', { 'data-part': 'climate-boundaries' });
    const equator = createSvgEl('line', {
      'data-boundary': 'equator',
      x1: CX - R,
      x2: CX + R,
      y1: CY,
      y2: CY,
      stroke: 'rgba(255, 255, 255, 0.82)',
      'stroke-width': 1.35,
    });
    boundariesGroup.appendChild(equator);
    tilted.appendChild(boundariesGroup);

    // City latitude tracks (inside tilted group) & unclipped tilted pins overlay (above night shadow)
    const tracksGroup = createSvgEl('g', { 'data-part': 'city-tracks' });
    const pinsGroup = createSvgEl('g', {
      'data-part': 'city-pins',
      transform: `rotate(0, ${CX}, ${CY})`,
    });

    bandNodes = new Map<BandId, BandPairNodes>([
      ['tropical', buildBandPair('tropical')],
      ['subtropical', buildBandPair('subtropical')],
      ['temperate', buildBandPair('temperate')],
      ['polar', buildBandPair('polar')],
    ]);

    boundaryNodes = new Map<string, BoundaryPairNodes>([
      [
        'tropic-seasonal',
        buildBoundaryPair('tropic-seasonal', 23.5, {
          stroke: '#fdba74',
          'stroke-width': 1.3,
          'stroke-dasharray': '5 3',
        }),
      ],
      [
        'polar-seasonal',
        buildBoundaryPair('polar-seasonal', 66.5, {
          stroke: '#bfdbfe',
          'stroke-width': 1.3,
          'stroke-dasharray': '5 3',
        }),
      ],
      [
        'subtropical-35-seasonal',
        buildBoundaryPair('subtropical-35', 35, {
          stroke: '#fde047',
          'stroke-width': 1.5,
          'stroke-dasharray': '1.6 3.4',
          'stroke-linecap': 'round',
        }),
      ],
      [
        'subtropical-35-static',
        buildBoundaryPair('subtropical-35', 35, {
          stroke: 'rgba(250, 204, 21, 0.72)',
          'stroke-width': 1.25,
          'stroke-dasharray': '1.6 3.4',
          'stroke-linecap': 'round',
        }),
      ],
      [
        'static-23.5',
        buildBoundaryPair('static-23.5', 23.5, {
          stroke: 'rgba(226, 232, 240, 0.34)',
          'stroke-width': 0.9,
        }),
      ],
      [
        'static-66.5',
        buildBoundaryPair('static-66.5', 66.5, {
          stroke: 'rgba(226, 232, 240, 0.34)',
          'stroke-width': 0.9,
        }),
      ],
      [
        'collision-45',
        buildBoundaryPair('collision-45', 45, {
          stroke: '#fef08a',
          'stroke-width': 2.1,
          'stroke-dasharray': '7 4',
        }),
      ],
    ]);

    cityNodes = new Map<CityId, CityNodes>();

    tilted.appendChild(tracksGroup);
    globeClip.appendChild(tilted);

    // Subtle soft penumbra feather seamlessly meeting the right-half night shadow rect
    globeClip.appendChild(
      createSvgEl('rect', {
        x: CX - 5,
        y: CY - R - 5,
        width: 5,
        height: R * 2 + 10,
        fill: `url(#${ids.penumbra})`,
        'aria-hidden': 'true',
      }),
    );

    // Unrotated right-half night shadow rect clipped to the Earth circle
    globeClip.appendChild(
      createSvgEl('rect', {
        'data-part': 'night-shadow',
        x: CX,
        y: CY - R - 5,
        width: 140,
        height: R * 2 + 10,
        fill: 'rgba(8, 13, 30, 0.62)',
        'aria-hidden': 'true',
      }),
    );

    // Delicate warm limb highlight along sunlit left rim
    globeClip.appendChild(
      createSvgEl('path', {
        d: `M ${CX} ${CY - R} A ${R} ${R} 0 0 0 ${CX} ${CY + R}`,
        fill: 'none',
        stroke: 'rgba(253, 224, 71, 0.34)',
        'stroke-width': 2.2,
        'aria-hidden': 'true',
      }),
    );

    svg.appendChild(globeClip);

    // 5. Outer crisp globe rim ring
    svg.appendChild(
      createSvgEl('circle', {
        cx: CX,
        cy: CY,
        r: R,
        fill: 'none',
        stroke: 'rgba(186, 230, 253, 0.28)',
        'stroke-width': 1.25,
        'aria-hidden': 'true',
      }),
    );

    // 6. Tilt-angle arc indicator between 0 deg guide and tilted axis
    const arcGroup = createSvgEl('g', {
      'data-part': 'tilt-arc',
      display: 'none',
      'aria-hidden': 'true',
    });
    const arcPath = createSvgEl('path', {
      fill: 'none',
      stroke: 'rgba(253, 224, 71, 0.85)',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
    });
    const arcLabel = createSvgEl('text', {
      fill: '#fde68a',
      stroke: '#080d1e',
      'stroke-width': 3,
      'paint-order': 'stroke',
      'font-size': 10.5,
      'font-weight': 600,
      'font-family': 'ui-sans-serif, system-ui, -apple-system, sans-serif',
      'text-anchor': 'middle',
    });
    arcGroup.appendChild(arcPath);
    arcGroup.appendChild(arcLabel);
    svg.appendChild(arcGroup);

    // 7. Equinox pole-ring indicator (visible when tiltDeg > 0 and declinationDeg ≈ 0)
    const eqRing = createSvgEl('g', {
      'data-part': 'equinox-pole-ring',
      display: 'none',
      'aria-hidden': 'true',
    });
    eqRing.appendChild(
      createSvgEl('ellipse', {
        cx: CX,
        cy: CY - R,
        rx: 20,
        ry: 6.5,
        fill: 'rgba(253, 224, 71, 0.08)',
        stroke: 'rgba(253, 224, 71, 0.8)',
        'stroke-width': 1.3,
        'stroke-dasharray': '3 2.5',
      }),
    );
    eqRing.appendChild(
      createSvgEl('circle', {
        cx: CX,
        cy: CY - R,
        r: 2.6,
        fill: '#fde68a',
      }),
    );
    svg.appendChild(eqRing);

    // 8. Axial rod piercing North and South poles + upright N/S caps
    const rodGroup = createSvgEl('g', {
      'data-part': 'axis-rod',
      transform: `rotate(0, ${CX}, ${CY})`,
      'aria-hidden': 'true',
    });
    rodGroup.appendChild(
      createSvgEl('line', {
        x1: CX,
        y1: CY - AXIS_HALF_LEN,
        x2: CX,
        y2: CY + AXIS_HALF_LEN,
        stroke: 'rgba(226, 232, 240, 0.9)',
        'stroke-width': 1.8,
        'stroke-linecap': 'round',
      }),
    );
    rodGroup.appendChild(
      createSvgEl('circle', { cx: CX, cy: CY - R, r: 2.4, fill: '#f8fafc' }),
    );
    rodGroup.appendChild(
      createSvgEl('circle', { cx: CX, cy: CY + R, r: 2.4, fill: '#f8fafc' }),
    );
    svg.appendChild(rodGroup);

    const nCap = buildPoleCap('N');
    const sCap = buildPoleCap('S');
    nCap.setAttribute('transform', `translate(${CX}, ${CY - AXIS_LABEL_DIST})`);
    sCap.setAttribute('transform', `translate(${CX}, ${CY + AXIS_LABEL_DIST})`);
    svg.appendChild(nCap);
    svg.appendChild(sCap);

    // 9. City pins overlay (unrotated, always crisp above night shadow)
    svg.appendChild(pinsGroup);

    containerEl.appendChild(svg);

    svgEl = svg;
    earthTiltedGroup = tilted;
    climateBandsGroup = bandsGroup;
    climateBoundariesGroup = boundariesGroup;
    tracksGroupEl = tracksGroup;
    pinsTiltedGroup = pinsGroup;
    axisRodGroup = rodGroup;
    northCapGroup = nCap;
    southCapGroup = sCap;
    tiltArcGroup = arcGroup;
    tiltArcPath = arcPath;
    tiltArcLabel = arcLabel;
    equinoxRingGroup = eqRing;
    equatorLine = equator;

    applyFocusStyles();
  }

  function update(state: AppState, astronomy: AstronomySnapshot): void {
    if (
      !svgEl ||
      !earthTiltedGroup ||
      !climateBandsGroup ||
      !climateBoundariesGroup ||
      !axisRodGroup ||
      !northCapGroup ||
      !southCapGroup ||
      !tiltArcGroup ||
      !tiltArcPath ||
      !tiltArcLabel ||
      !equinoxRingGroup ||
      !equatorLine
    ) {
      return;
    }

    if (state.selectedCity !== lastStateCity) {
      lastStateCity = state.selectedCity;
      focusedCity = state.selectedCity;
    }

    const apparentTiltDeg =
      Math.abs(astronomy.declinationDeg) < 1e-6 ? 0 : -astronomy.declinationDeg;
    const apparentTiltRad = apparentTiltDeg * DEG_TO_RAD;
    const sinA = Math.sin(apparentTiltRad);
    const cosA = Math.cos(apparentTiltRad);
    const rotateTransform = `rotate(${apparentTiltDeg.toFixed(2)}, ${CX}, ${CY})`;

    earthTiltedGroup.setAttribute('transform', rotateTransform);
    pinsTiltedGroup?.setAttribute('transform', rotateTransform);
    axisRodGroup.setAttribute('transform', rotateTransform);

    // Keep N and S pole cap labels strictly upright along the rotated axis
    northCapGroup.setAttribute(
      'transform',
      `translate(${(CX + AXIS_LABEL_DIST * sinA).toFixed(2)}, ${(CY - AXIS_LABEL_DIST * cosA).toFixed(2)})`,
    );
    southCapGroup.setAttribute(
      'transform',
      `translate(${(CX - AXIS_LABEL_DIST * sinA).toFixed(2)}, ${(CY + AXIS_LABEL_DIST * cosA).toFixed(2)})`,
    );

    // Accessible summary label
    svgEl.setAttribute(
      'aria-label',
      `${astronomy.dateLabel}, ${formatDeg(astronomy.tiltDeg)} axial tilt. ${astronomy.hemisphereLean}. Sunlight arrives from the left.`,
    );

    // Tilt-angle arc between 0 deg vertical guide and tilted axis
    if (Math.abs(apparentTiltDeg) >= 1.5) {
      const startX = CX;
      const startY = CY - TILT_ARC_RADIUS;
      const endX = CX + TILT_ARC_RADIUS * sinA;
      const endY = CY - TILT_ARC_RADIUS * cosA;
      const sweepFlag = apparentTiltDeg > 0 ? 1 : 0;
      tiltArcPath.setAttribute(
        'd',
        `M ${startX.toFixed(2)} ${startY.toFixed(2)} A ${TILT_ARC_RADIUS} ${TILT_ARC_RADIUS} 0 0 ${sweepFlag} ${endX.toFixed(2)} ${endY.toFixed(2)}`,
      );

      const midRad = apparentTiltRad / 2;
      tiltArcLabel.setAttribute('x', (CX + TILT_ARC_LABEL_RADIUS * Math.sin(midRad)).toFixed(2));
      tiltArcLabel.setAttribute('y', (CY - TILT_ARC_LABEL_RADIUS * Math.cos(midRad) + 3.5).toFixed(2));
      tiltArcLabel.textContent = formatDeg(Math.abs(apparentTiltDeg));
      tiltArcGroup.setAttribute('display', 'inline');
    } else {
      tiltArcGroup.setAttribute('display', 'none');
    }

    // Equinox toward/away pole ring indicator when tilted but declination ≈ 0
    const showEquinoxRing = astronomy.tiltDeg > 0 && Math.abs(astronomy.declinationDeg) < 1.5;
    equinoxRingGroup.setAttribute('display', showEquinoxRing ? 'inline' : 'none');

    // Reconcile active climate bands (north & south)
    const desiredBands: Element[] = [];
    if (state.showClimateBands) {
      for (const band of astronomy.climateBands) {
        if (!band.active || band.maxLat <= band.minLat) {
          continue;
        }
        const pair = bandNodes.get(band.id);
        if (!pair) {
          continue;
        }

        const northTop = latToY(band.maxLat);
        const northBot = latToY(band.minLat);
        const height = northBot - northTop;
        const southTop = latToY(-band.minLat);

        setAttrs(pair.northFill, {
          y: northTop.toFixed(2),
          height: height.toFixed(2),
          fill: band.color,
          'fill-opacity': band.fillAlpha,
        });
        setAttrs(pair.southFill, {
          y: southTop.toFixed(2),
          height: height.toFixed(2),
          fill: band.color,
          'fill-opacity': band.fillAlpha,
        });

        if (pair.northHatch && pair.southHatch) {
          const hatchOpacity = band.isStatic ? 0.24 : 0.4;
          setAttrs(pair.northHatch, {
            y: northTop.toFixed(2),
            height: height.toFixed(2),
            opacity: hatchOpacity,
          });
          setAttrs(pair.southHatch, {
            y: southTop.toFixed(2),
            height: height.toFixed(2),
            opacity: hatchOpacity,
          });
        }

        desiredBands.push(pair.northGroup, pair.southGroup);
      }
    }
    setGroupChildren(climateBandsGroup, desiredBands);

    // Reconcile boundary lines (equator always present)
    equatorLine.setAttribute(
      'stroke',
      state.showClimateBands ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.46)',
    );
    const desiredBoundaries: Element[] = [equatorLine];

    if (state.showClimateBands) {
      if (astronomy.tiltDeg === 23.5) {
        const tropic = boundaryNodes.get('tropic-seasonal');
        const sub = boundaryNodes.get('subtropical-35-seasonal');
        const polar = boundaryNodes.get('polar-seasonal');
        if (tropic) desiredBoundaries.push(tropic.north, tropic.south);
        if (sub) desiredBoundaries.push(sub.north, sub.south);
        if (polar) desiredBoundaries.push(polar.north, polar.south);
      } else if (astronomy.tiltDeg === 0) {
        const static23 = boundaryNodes.get('static-23.5');
        const sub = boundaryNodes.get('subtropical-35-static');
        const static66 = boundaryNodes.get('static-66.5');
        if (static23) desiredBoundaries.push(static23.north, static23.south);
        if (sub) desiredBoundaries.push(sub.north, sub.south);
        if (static66) desiredBoundaries.push(static66.north, static66.south);
      } else if (astronomy.tiltDeg === 45) {
        const collision = boundaryNodes.get('collision-45');
        if (collision) desiredBoundaries.push(collision.north, collision.south);
      }
    }
    setGroupChildren(climateBoundariesGroup, desiredBoundaries);

    // Dynamically reconcile 1..4 pinned city tracks & markers from astronomy.cities
    syncCityNodes(astronomy.cities.map((c) => c.city));

    // Slide each pin along its tilted latitude chord by utcHours hour angle
    // so screen X matches CX - R * sin(sunAlt) and crosses the vertical shadow line at sunrise/sunset.
    const counterRotateDeg = (-apparentTiltDeg).toFixed(2);
    for (const nodes of cityNodes.values()) {
      const hourAngleDeg = nodes.city.lon + (astronomy.utcHours - 12) * 15;
      const wrappedHourAngleDeg = ((((hourAngleDeg + 180) % 360) + 360) % 360) - 180;
      const hourAngleRad = hourAngleDeg * DEG_TO_RAD;
      const halfChord = latHalfChord(nodes.city.lat);
      const dx = -halfChord * Math.cos(hourAngleRad);
      const dy = latToY(nodes.city.lat) - CY;

      const isFront = Math.sin(hourAngleRad) >= 0;
      nodes.pinGroup.setAttribute('data-hour-angle', wrappedHourAngleDeg.toFixed(1));
      nodes.pinGroup.setAttribute('data-hemisphere-side', isFront ? 'front' : 'back');
      nodes.pinGroup.setAttribute('opacity', isFront ? '1' : '0.72');
      nodes.pinGroup.setAttribute(
        'transform',
        `translate(${(CX + dx).toFixed(2)}, ${(CY + dy).toFixed(2)}) rotate(${counterRotateDeg})`,
      );

      // Solid dot on front side; translucent hollow cue on back side
      if (isFront) {
        nodes.pinDot.setAttribute('fill', nodes.accent);
        nodes.pinDot.setAttribute('stroke', 'none');
        nodes.pinDot.removeAttribute('stroke-width');
        nodes.centerDot.setAttribute('display', 'inline');
      } else {
        nodes.pinDot.setAttribute('fill', '#080d1e');
        nodes.pinDot.setAttribute('stroke', nodes.accent);
        nodes.pinDot.setAttribute('stroke-width', '1.8');
        nodes.centerDot.setAttribute('display', 'none');
      }

      // Compute screen X to flip pill left vs right and prevent clipping outside viewBox
      const screenX = CX + dx * cosA - dy * sinA;
      const pillWidth = nodes.pillWidth;
      let placeRight: boolean;
      if (screenX < CX - 50) {
        placeRight = screenX + 12 + pillWidth <= VIEW_WIDTH - 6;
      } else if (screenX > CX + 30) {
        placeRight = screenX - 12 - pillWidth < 6;
      } else {
        const leftFitsClear = screenX - 12 - pillWidth >= 100;
        const rightFits = screenX + 12 + pillWidth <= VIEW_WIDTH - 6;
        placeRight = leftFitsClear ? false : rightFits;
      }

      let pillX = placeRight ? 12 : -(pillWidth + 12);
      const minPillX = 6 - screenX;
      const maxPillX = VIEW_WIDTH - 6 - pillWidth - screenX;
      if (pillX < minPillX) {
        pillX = minPillX;
      }
      if (pillX > maxPillX) {
        pillX = maxPillX;
      }

      nodes.pill.setAttribute('x', pillX.toFixed(2));
      nodes.label.setAttribute('x', (pillX + pillWidth / 2).toFixed(2));
    }

    applyFocusStyles();
  }

  function focusCity(cityId: CityId): void {
    focusedCity = cityId;
    applyFocusStyles();
  }

  function dispose(): void {
    if (svgEl && svgEl.parentNode) {
      svgEl.parentNode.removeChild(svgEl);
    } else if (svgEl && containerEl && containerEl.contains(svgEl)) {
      containerEl.removeChild(svgEl);
    }
    svgEl = null;
    containerEl = null;
    earthTiltedGroup = null;
    climateBandsGroup = null;
    climateBoundariesGroup = null;
    tracksGroupEl = null;
    pinsTiltedGroup = null;
    axisRodGroup = null;
    northCapGroup = null;
    southCapGroup = null;
    tiltArcGroup = null;
    tiltArcPath = null;
    tiltArcLabel = null;
    equinoxRingGroup = null;
    equatorLine = null;
    bandNodes.clear();
    boundaryNodes.clear();
    cityNodes.clear();
    focusedCity = null;
    lastStateCity = undefined;
  }

  return {
    mount,
    update,
    focusCity,
    dispose,
  };
}
