import { describe, expect, it, vi } from 'vitest';
import { CITIES } from '../src/data/cities';
import { isPointOnLand, LANDMASSES } from '../src/data/continents';
import { drawBaseEarthCanvas, drawClimateBandsCanvas } from '../src/renderers/webgl3d/textures';

function createMockContext() {
  const clearRect = vi.fn();
  const fillRect = vi.fn();
  const beginPath = vi.fn();
  const moveTo = vi.fn();
  const lineTo = vi.fn();
  const closePath = vi.fn();
  const fill = vi.fn();
  const stroke = vi.fn();
  const setLineDash = vi.fn();
  const save = vi.fn();
  const restore = vi.fn();
  const addColorStop = vi.fn();
  const createLinearGradient = vi.fn(() => ({ addColorStop }));

  const strokes: Array<{
    strokeStyle: string;
    lineWidth: number;
    dash: number[];
    segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  }> = [];

  let currentDash: number[] = [];
  let lastMove: { x: number; y: number } | null = null;
  let currentSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  const ctx = {
    clearRect,
    fillRect,
    beginPath: vi.fn(() => {
      beginPath();
      currentSegments = [];
      lastMove = null;
    }),
    moveTo: vi.fn((x: number, y: number) => {
      moveTo(x, y);
      lastMove = { x, y };
    }),
    lineTo: vi.fn((x: number, y: number) => {
      lineTo(x, y);
      if (lastMove) {
        currentSegments.push({ x1: lastMove.x, y1: lastMove.y, x2: x, y2: y });
      }
      lastMove = { x, y };
    }),
    closePath,
    fill,
    stroke: vi.fn(() => {
      stroke();
      strokes.push({
        strokeStyle: String(ctx.strokeStyle),
        lineWidth: ctx.lineWidth,
        dash: [...currentDash],
        segments: [...currentSegments],
      });
    }),
    setLineDash: vi.fn((dash: number[]) => {
      setLineDash(dash);
      currentDash = [...dash];
    }),
    save,
    restore,
    createLinearGradient,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
  };

  return { ctx, clearRect, fillRect, fill, stroke, setLineDash, strokes, createLinearGradient };
}

function createFakeCanvas(ctx: ReturnType<typeof createMockContext>['ctx']): HTMLCanvasElement {
  return {
    width: 0,
    height: 0,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
}

describe('stylized continents and procedural textures', () => {
  it('places Melbourne, London, and Jakarta squarely on stylized landmasses (and open ocean off land)', () => {
    expect(LANDMASSES.length).toBeGreaterThanOrEqual(9);
    const totalPoints = LANDMASSES.reduce((sum, lm) => sum + lm.ring.length, 0);
    expect(totalPoints).toBeGreaterThanOrEqual(180);
    expect(totalPoints).toBeLessThanOrEqual(280);

    for (const city of CITIES) {
      expect(isPointOnLand(city.lon, city.lat), `${city.name} should sit on land`).toBe(true);
      // Verify cities sit solidly inside polygons, not barely grazing a coast vertex
      const offsets: Array<[number, number]> = [
        [0.4, 0],
        [-0.4, 0],
        [0, 0.3],
        [0, -0.3],
      ];
      for (const [dlon, dlat] of offsets) {
        expect(
          isPointOnLand(city.lon + dlon, city.lat + dlat),
          `${city.name} offset (${dlon}, ${dlat}) should sit inside land`,
        ).toBe(true);
      }
    }

    // Representative interiors of major landmasses
    expect(isPointOnLand(-100, 45)).toBe(true); // North America
    expect(isPointOnLand(-42, 72)).toBe(true); // Greenland
    expect(isPointOnLand(-60, -15)).toBe(true); // South America
    expect(isPointOnLand(15, 50)).toBe(true); // Europe
    expect(isPointOnLand(20, 5)).toBe(true); // Africa
    expect(isPointOnLand(95, 50)).toBe(true); // Asia
    expect(isPointOnLand(139, 36)).toBe(true); // Japan
    expect(isPointOnLand(101, 0)).toBe(true); // Sumatra
    expect(isPointOnLand(134, -25)).toBe(true); // Australia interior
    expect(isPointOnLand(147, -42)).toBe(true); // Tasmania
    expect(isPointOnLand(172, -42)).toBe(true); // New Zealand South Island
    expect(isPointOnLand(0, -80)).toBe(true); // Antarctica

    // Open oceans should be off land
    expect(isPointOnLand(-140, 0)).toBe(false); // Central Pacific ocean
    expect(isPointOnLand(-30, 25)).toBe(false); // Mid Atlantic ocean
    expect(isPointOnLand(80, -30)).toBe(false); // Indian ocean
    expect(isPointOnLand(160, -30)).toBe(false); // Tasman Sea
    expect(isPointOnLand(124, -13)).toBe(false); // Timor Sea
  });

  it('draws distinct climate band layers at 23.5 deg and clears canvas when hidden', () => {
    const clearRect = vi.fn();
    const fillRect = vi.fn();
    const setLineDash = vi.fn();
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        clearRect,
        fillRect,
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        setLineDash,
        save: vi.fn(),
        restore: vi.fn(),
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
      }),
    } as unknown as HTMLCanvasElement;

    drawClimateBandsCanvas(fakeCanvas, 23.5, true, 512, 256);
    expect(clearRect).toHaveBeenCalledTimes(1);
    expect(fillRect.mock.calls.length).toBeGreaterThanOrEqual(8); // 4 active bands x N/S

    fillRect.mockClear();
    drawClimateBandsCanvas(fakeCanvas, 23.5, false, 512, 256);
    expect(fillRect).not.toHaveBeenCalled();
  });

  it('renders subtropical hatch and expected boundary lines for 0, 23.5, and 45 deg tilts', () => {
    const height = 360;
    const width = 720;
    const latToY = (lat: number) => ((90 - lat) / 180) * height;

    // 23.5 deg: equator + dashed +-23.5, dotted +-35 [4, 6], dashed +-66.5 + hatch inside +-23.5..35
    const mock23 = createMockContext();
    drawClimateBandsCanvas(createFakeCanvas(mock23.ctx), 23.5, true, width, height);
    expect(mock23.fillRect).toHaveBeenCalledTimes(8);

    const horizontalYs23 = mock23.strokes
      .flatMap((s) => s.segments)
      .filter((seg) => Math.abs(seg.y1 - seg.y2) < 0.01 && seg.x1 === 0 && seg.x2 === width)
      .map((seg) => Math.round(seg.y1 * 10) / 10);

    for (const expectedLat of [0, 23.5, -23.5, 35, -35, 66.5, -66.5]) {
      expect(horizontalYs23).toContain(Math.round(latToY(expectedLat) * 10) / 10);
    }

    const dotted35_23 = mock23.strokes.filter(
      (s) => s.dash.length === 2 && s.dash[0] === 4 && s.dash[1] === 6,
    );
    expect(dotted35_23.length).toBe(2);

    const diagonalHatch23 = mock23.strokes
      .flatMap((s) => s.segments)
      .filter((seg) => Math.abs(seg.y2 - seg.y1) > 1 && Math.abs(seg.x2 - seg.x1) > 1);
    expect(diagonalHatch23.length).toBeGreaterThan(20);
    // Every hatch segment must stay clipped inside N or S subtropical strip
    for (const seg of diagonalHatch23) {
      const inNorth =
        seg.y1 >= latToY(35) - 0.01 &&
        seg.y2 >= latToY(35) - 0.01 &&
        seg.y1 <= latToY(23.5) + 0.01 &&
        seg.y2 <= latToY(23.5) + 0.01;
      const inSouth =
        seg.y1 >= latToY(-23.5) - 0.01 &&
        seg.y2 >= latToY(-23.5) - 0.01 &&
        seg.y1 <= latToY(-35) + 0.01 &&
        seg.y2 <= latToY(-35) + 0.01;
      expect(inNorth || inSouth).toBe(true);
    }

    // 0 deg: 8 static strips, dotted +-35 present, seasonal +-23.5 and +-66.5 hidden
    const mock0 = createMockContext();
    drawClimateBandsCanvas(createFakeCanvas(mock0.ctx), 0, true, width, height);
    expect(mock0.fillRect).toHaveBeenCalledTimes(8);
    const horizontalYs0 = mock0.strokes
      .flatMap((s) => s.segments)
      .filter((seg) => Math.abs(seg.y1 - seg.y2) < 0.01 && seg.x1 === 0 && seg.x2 === width)
      .map((seg) => Math.round(seg.y1 * 10) / 10);
    expect(horizontalYs0).toContain(Math.round(latToY(0) * 10) / 10);
    expect(horizontalYs0).toContain(Math.round(latToY(35) * 10) / 10);
    expect(horizontalYs0).toContain(Math.round(latToY(-35) * 10) / 10);
    expect(horizontalYs0).not.toContain(Math.round(latToY(23.5) * 10) / 10);
    expect(horizontalYs0).not.toContain(Math.round(latToY(66.5) * 10) / 10);

    // 45 deg: 4 active strips (Tropical & Polar N/S), no hatch, bold dashed +-45 collision lines
    const mock45 = createMockContext();
    drawClimateBandsCanvas(createFakeCanvas(mock45.ctx), 45, true, width, height);
    expect(mock45.fillRect).toHaveBeenCalledTimes(4);
    const diagonalHatch45 = mock45.strokes
      .flatMap((s) => s.segments)
      .filter((seg) => Math.abs(seg.y2 - seg.y1) > 1 && Math.abs(seg.x2 - seg.x1) > 1);
    expect(diagonalHatch45.length).toBe(0);

    const horizontalYs45 = mock45.strokes
      .flatMap((s) => s.segments)
      .filter((seg) => Math.abs(seg.y1 - seg.y2) < 0.01 && seg.x1 === 0 && seg.x2 === width)
      .map((seg) => Math.round(seg.y1 * 10) / 10);
    expect(horizontalYs45).toContain(Math.round(latToY(0) * 10) / 10);
    expect(horizontalYs45).toContain(Math.round(latToY(45) * 10) / 10);
    expect(horizontalYs45).toContain(Math.round(latToY(-45) * 10) / 10);
    expect(horizontalYs45).not.toContain(Math.round(latToY(35) * 10) / 10);
  });

  it('draws base earth equirectangular canvas with ocean, graticule, and all landmasses', () => {
    const mock = createMockContext();
    const canvas = createFakeCanvas(mock.ctx);
    const returned = drawBaseEarthCanvas(canvas, 1024, 512);

    expect(returned).toBe(canvas);
    expect(canvas.width).toBe(1024);
    expect(canvas.height).toBe(512);
    expect(mock.createLinearGradient).toHaveBeenCalledTimes(1);
    expect(mock.fillRect).toHaveBeenCalledWith(0, 0, 1024, 512);
    expect(mock.fill).toHaveBeenCalledTimes(LANDMASSES.length);
  });
});
