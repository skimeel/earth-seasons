import { LANDMASSES, type LonLatRing } from '../../data/continents';
import { getClimateBands } from '../../engine/astronomy';
import type { TiltAngle } from '../../types';

const DEFAULT_WIDTH = 1024;
const DEFAULT_HEIGHT = 512;
const POLAR_ICE_LANDMASSES = new Set(['Antarctica', 'Greenland']);

const GRATICULE_LATS = [-60, -30, 0, 30, 60] as const;
const GRATICULE_LONS = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150] as const;

function lonToX(lon: number, width: number): number {
  return ((lon + 180) / 360) * width;
}

function latToY(lat: number, height: number): number {
  return ((90 - lat) / 180) * height;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function traceRing(
  ctx: CanvasRenderingContext2D,
  ring: LonLatRing,
  width: number,
  height: number,
  close = true,
): void {
  if (ring.length === 0) {
    return;
  }
  ctx.beginPath();
  ctx.moveTo(lonToX(ring[0][0], width), latToY(ring[0][1], height));
  for (let i = 1; i < ring.length; i += 1) {
    ctx.lineTo(lonToX(ring[i][0], width), latToY(ring[i][1], height));
  }
  if (close && typeof ctx.closePath === 'function') {
    ctx.closePath();
  }
}

function setDash(ctx: CanvasRenderingContext2D, dash: number[]): void {
  if (typeof ctx.setLineDash === 'function') {
    ctx.setLineDash(dash);
  }
}

function drawHorizontalLine(
  ctx: CanvasRenderingContext2D,
  width: number,
  y: number,
  strokeStyle: string,
  lineWidth: number,
  dash: number[],
): void {
  setDash(ctx, dash);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(width, y);
  ctx.stroke();
}

function drawDiagonalHatch(
  ctx: CanvasRenderingContext2D,
  width: number,
  yTop: number,
  yBot: number,
  step: number,
  strokeStyle: string,
  lineWidth: number,
): void {
  if (yBot <= yTop) {
    return;
  }
  setDash(ctx, []);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;

  const minC = Math.floor(-yBot / step) * step;
  const maxC = width - yTop;
  for (let c = minC; c <= maxC; c += step) {
    let x1 = c + yTop;
    let y1 = yTop;
    if (x1 < 0) {
      x1 = 0;
      y1 = -c;
    }

    let x2 = c + yBot;
    let y2 = yBot;
    if (x2 > width) {
      x2 = width;
      y2 = width - c;
    }

    if (y2 > y1) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
}

export function drawBaseEarthCanvas(
  canvas: HTMLCanvasElement,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
): HTMLCanvasElement {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  const scale = width / DEFAULT_WIDTH;

  ctx.save();

  // Luminous cerulean ocean gently deepening at high latitudes
  if (typeof ctx.createLinearGradient === 'function') {
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
    oceanGrad.addColorStop(0, '#1e4f8a');
    oceanGrad.addColorStop(0.28, '#2765aa');
    oceanGrad.addColorStop(0.5, '#2b6db5');
    oceanGrad.addColorStop(0.72, '#2765aa');
    oceanGrad.addColorStop(1, '#1e4f8a');
    ctx.fillStyle = oceanGrad;
  } else {
    ctx.fillStyle = '#2b6db5';
  }
  ctx.fillRect(0, 0, width, height);

  // Subtle translucent 30° latitude/longitude graticule hairlines
  setDash(ctx, []);
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.13)';
  ctx.lineWidth = Math.max(0.75, 1 * scale);
  for (const lat of GRATICULE_LATS) {
    const y = latToY(lat, height);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  for (const lon of GRATICULE_LONS) {
    const x = lonToX(lon, width);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  const regularLand = LANDMASSES.filter((lm) => !POLAR_ICE_LANDMASSES.has(lm.name));
  const iceLand = LANDMASSES.filter((lm) => POLAR_ICE_LANDMASSES.has(lm.name));

  // Stroke sunlit coastlines underneath fills so abutting Europe/Asia fuse seamlessly
  ctx.strokeStyle = '#a8e4bc';
  ctx.lineWidth = Math.max(1.4, 2.6 * scale);
  ctx.lineJoin = 'round';
  for (const landmass of regularLand) {
    traceRing(ctx, landmass.ring, width, height, true);
    ctx.stroke();
  }

  ctx.fillStyle = '#6bc28a';
  for (const landmass of regularLand) {
    traceRing(ctx, landmass.ring, width, height, true);
    ctx.fill();
  }

  // Warm polar ice caps for Greenland and Antarctica
  ctx.strokeStyle = '#eef5fc';
  ctx.lineWidth = Math.max(1.1, 2 * scale);
  for (const landmass of iceLand) {
    if (landmass.name === 'Antarctica') {
      const coastOnly = landmass.ring.filter(([, lat]) => lat > -89);
      traceRing(ctx, coastOnly, width, height, false);
      ctx.stroke();
    } else {
      traceRing(ctx, landmass.ring, width, height, true);
      ctx.stroke();
    }
  }

  ctx.fillStyle = '#dde8f5';
  for (const landmass of iceLand) {
    traceRing(ctx, landmass.ring, width, height, true);
    ctx.fill();
  }

  ctx.restore();
  return canvas;
}

export function drawClimateBandsCanvas(
  canvas: HTMLCanvasElement,
  tiltDeg: TiltAngle,
  visible: boolean,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
): HTMLCanvasElement {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  ctx.clearRect(0, 0, width, height);
  if (!visible) {
    return canvas;
  }

  const scale = width / DEFAULT_WIDTH;
  const { bands } = getClimateBands(tiltDeg);
  let subtropicalActive = false;
  let subtropicalStatic = false;

  ctx.save();

  for (const band of bands) {
    if (!band.active || band.maxLat <= band.minLat) {
      continue;
    }

    const northTop = latToY(band.maxLat, height);
    const northBot = latToY(band.minLat, height);
    const southTop = latToY(-band.minLat, height);
    const southBot = latToY(-band.maxLat, height);

    const bandColor = band.id === 'tropical' ? '#ff7f36' : band.color;
    const bandAlpha =
      band.id === 'tropical'
        ? band.isStatic
          ? 0.11
          : tiltDeg === 45
            ? 0.18
            : 0.17
        : band.fillAlpha;
    ctx.fillStyle = hexToRgba(bandColor, bandAlpha);
    ctx.fillRect(0, northTop, width, northBot - northTop);
    ctx.fillRect(0, southTop, width, southBot - southTop);

    if (band.id === 'subtropical') {
      subtropicalActive = true;
      subtropicalStatic = band.isStatic;
      // Step divides width evenly (width / 64) so diagonal hatching wraps cleanly at ±180°
      const hatchStep = width / 64;
      const hatchColor = hexToRgba('#fde047', band.isStatic ? 0.3 : 0.48);
      const hatchWidth = Math.max(0.9, 1.35 * scale);
      drawDiagonalHatch(ctx, width, northTop, northBot, hatchStep, hatchColor, hatchWidth);
      drawDiagonalHatch(ctx, width, southTop, southBot, hatchStep, hatchColor, hatchWidth);
    }
  }

  // Solid crisp white Equator (0°)
  drawHorizontalLine(
    ctx,
    width,
    latToY(0, height),
    'rgba(255, 255, 255, 0.92)',
    Math.max(1.25, 1.8 * scale),
    [],
  );

  // Dotted ±35° lines whenever Subtropical is active (both 23.5° and 0°)
  if (subtropicalActive) {
    const subColor = subtropicalStatic ? 'rgba(250, 204, 21, 0.78)' : '#fde047';
    const subWidth = Math.max(1.25, 1.75 * scale);
    drawHorizontalLine(ctx, width, latToY(35, height), subColor, subWidth, [4, 6]);
    drawHorizontalLine(ctx, width, latToY(-35, height), subColor, subWidth, [4, 6]);
  }

  // Seasonal Tropic (±23.5°) and Polar (±66.5°) dashed circles only at 23.5°
  if (tiltDeg === 23.5) {
    const circleWidth = Math.max(1.25, 1.65 * scale);
    drawHorizontalLine(ctx, width, latToY(23.5, height), '#ff9252', Math.max(1.5, 2 * scale), [8, 5]);
    drawHorizontalLine(ctx, width, latToY(-23.5, height), '#ff9252', Math.max(1.5, 2 * scale), [8, 5]);
    drawHorizontalLine(ctx, width, latToY(66.5, height), '#bfdbfe', circleWidth, [8, 5]);
    drawHorizontalLine(ctx, width, latToY(-66.5, height), '#bfdbfe', circleWidth, [8, 5]);
  }

  // Bold dashed ±45° collision lines when Tropics and Polar Circles meet at 45°
  if (tiltDeg === 45) {
    const collisionWidth = Math.max(2.2, 3 * scale);
    drawHorizontalLine(ctx, width, latToY(45, height), '#ff9252', collisionWidth, [10, 5]);
    drawHorizontalLine(ctx, width, latToY(-45, height), '#ff9252', collisionWidth, [10, 5]);
  }

  setDash(ctx, []);
  ctx.restore();
  return canvas;
}
