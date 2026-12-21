# Earth Seasons Interactive Explorer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a fast, playful, standalone interactive web app that visualizes Earth's yearly orbit and axial tilt (0° / 23.5° / 45°) to explain seasons, climate zones, and live daylight differences across Melbourne, London, and Jakarta.

**Architecture:** Pure TypeScript astronomy engine and reactive store feed a dual-renderer stage: an instant 2D SVG Earth (`<= 35 KB` gzipped initial shell) mounts on first paint and progressively crossfades into a lazy-loaded Three.js 3D globe (`<= 200 KB` gzipped total JS) when WebGL is available and reduced-motion is off. Both renderers share identical Sun-relative left-lit framing in Earth view, synced with a draggable top-down orbit minimap, accessible Jan-Dec scrubber, live 3-city comparison cards, and a collapsible PM/Consultant "Why I built this" drawer.

**Tech Stack:** Vite, Vanilla TypeScript (strict), Three.js (lazy dynamic import), CSS custom properties, Vitest + jsdom. Zero UI framework, zero backend, zero external texture downloads.

**Spec:** `docs/superpowers/specs/2026-12-21-earth-seasons-design.md`

## Global Constraints

- **Bundle budget:** Initial shell JS `<= 35 KB` gzipped; total JS including lazy Three.js chunk `<= 200 KB` gzipped; `0` external image or texture network fetches (continents and climate bands rendered from embedded vectors onto offscreen `<canvas>`).
- **Performance targets:** `< 1.5s` LCP on simulated 4G, 60 fps scrubbing, `CLS = 0`.
- **Default initial state:** `dayOfYear = 354.44` (Dec 21, December Solstice), `tiltDeg = 23.5`, `showClimateBands = true`, `cameraMode = 'earth'`, `isPlaying = false`.
- **Hemisphere-neutral naming:** Snap markers MUST be labeled `March Equinox` (Mar 20), `June Solstice` (Jun 21), `September Equinox` (Sep 22), and `December Solstice` (Dec 21). Never use "Summer Solstice" or "Winter Solstice".
- **Fixed V1 cities:** `Melbourne (-37.81°, 144.96° E)`, `London (+51.51°, -0.13° W)`, and `Jakarta (-6.21°, 106.85° E)`, always shown live side-by-side with `font-variant-numeric: tabular-nums`.
- **Tilt presets:** Exactly `0`, `23.5`, and `45` degrees.
- **Climate band distinction:** At `23.5°`, Tropical (`0°–23.5°`, coral `#f97316`), Subtropical (`23.5°–35°`, gold `#eab308` with subtle diagonal hatch + dotted `±35°` boundary), Temperate (`35°–66.5°`, teal `#14b8a6`), Polar (`66.5°–90°`, ice blue `#93c5fd`). At `0°`, keep all four as muted static latitude insolation belts (Subtropical stays distinct with dotted `±35°` boundary; seasonal Tropic/Polar dashed lines hide). At `45°`, Expanded Tropical (`0°–45°`) and Expanded Polar (`45°–90°`) collide on a bold dashed `±45°` line while Subtropical and Temperate collapse to `0°` width and appear in the legend as `"Squeezed out at 45°"`.
- **Accessibility and motion hygiene:** Keyboard-accessible `role="slider"` scrubber (`ArrowLeft`/`ArrowRight` ±1d, `Shift+Arrow` ±7d, `PageUp`/`PageDown` snap jumps, `Home`/`End` Jan 1 / Dec 31), visible `:focus-visible` outlines, throttled `aria-live="polite"` for discrete transitions only, focus-managed `Why I built this` drawer (`Esc` closes and restores focus), `prefers-reduced-motion: reduce` keeps 2D SVG without loading Three.js and disables spin/lerp animations, mobile (`< 768px`) has `>= 44x44px` touch targets, `touch-action: none` on draggable tracks, and zero horizontal overflow at `375px`.
- **Copy tone:** Plain, specific, conversational English. No em dashes, no jargon.

## Review Focus

1. **Year-boundary wraparound (`Dec 31 <-> Jan 1`):** Scrubbing past `364.9`, stepping backward from `0` via `ArrowLeft`, or letting playback wrap across year-end must wrap cleanly modulo `365` with valid month/day labels and never produce `NaN` or negative days. (Pinned in Task 2 and Task 6)
2. **Mid-load user interaction before lazy 3D resolves:** Dragging the scrubber, toggling `45°` tilt, or switching manually to `2D` while Three.js is still downloading must preserve the latest state on 3D handoff or cancel the pending 3D swap cleanly. (Pinned in Task 7)
3. **Floating-point `acos` overshoot at 45° polar extremes:** `-tan(lat) * tan(delta)` for London (`+51.51°`) at `45°` tilt reaches `±1.258`, and values near `±1` must clamp strictly to `[-1, 1]` so daylight returns exact `24h 00m` ("Summer (Midnight sun)") and `0h 00m` ("Winter (Polar night)") with `0.0°` noon elevation, never `NaN` or negative angles. (Pinned in Task 1)
4. **Live `prefers-reduced-motion` toggle and `webglcontextlost`:** Runtime OS reduced-motion activation or WebGL context loss must fall back cleanly to the interactive 2D SVG renderer without blanking the stage or leaving orphaned animation frames. (Pinned in Task 2 and Task 7)
5. **Mobile portrait overflow and touch-scroll contention (`375px`):** Touch dragging the scrubber or orbit minimap must set `touch-action: none`, and long badges (`"Winter (Polar night)"`) or opening `"Why I built this"` at `375x812` must never trigger horizontal scroll or layout shift. (Pinned in Task 6 and Task 8)

## File Structure

```text
earth-seasons/
├── index.html                        # Semantic HTML shell and zero-CLS mount slots
├── package.json                      # Vite, TypeScript, Three.js, Vitest, jsdom
├── tsconfig.json                     # Strict TypeScript compiler config
├── vite.config.ts                    # Vite build & Vitest jsdom config
├── scripts/
│   └── check-budget.mjs              # Build gate verifying <= 35 KB shell & <= 200 KB total JS gzip
├── src/
│   ├── types.ts                      # Core domain types shared across engine, renderers, and UI
│   ├── main.ts                       # Progressive boot controller: instant 2D SVG -> lazy 3D crossfade
│   ├── styles.css                    # Design tokens, desktop 1-viewport & mobile <768px layouts, reduced-motion CSS
│   ├── data/
│   │   ├── cities.ts                 # Fixed V1 cities: Melbourne, London, Jakarta
│   │   └── continents.ts             # Compact embedded vector landmass polygons (continents, GB, Australia/Tas, Java/Sumatra)
│   ├── engine/
│   │   ├── astronomy.ts              # Pure solar math, daylight, seasons, dynamic climate bands, stage takeaway copy
│   │   ├── store.ts                  # Reactive app state, mod-365 wrap, ±3d magnetic snap, playback tick
│   │   └── capabilities.ts           # WebGL probe, prefers-reduced-motion watcher, initial renderer choice
│   ├── renderers/
│   │   ├── types.ts                  # Common EarthRenderer interface for 2D SVG and 3D WebGL
│   │   ├── svg2d.ts                  # Instant Sun-relative left-lit 2D SVG globe & fallback renderer
│   │   └── webgl3d/
│   │       ├── cameraMath.ts         # Pure 3D coordinate, Sun-relative azimuth, orbit lerp, and city-focus spin math
│   │       ├── textures.ts           # Offscreen 1024x512 canvas generators for base continents & dynamic climate bands
│   │       └── EarthScene.ts         # Lazy-loaded Three.js stage (Sun, orbit ring, tilted Earth, bands, pins, controls)
│   └── ui/
│       ├── scrubber.ts               # Keyboard & pointer Jan-Dec slider, snap buttons, Play/Pause
│       ├── minimap.ts                # Draggable top-down SVG orbit ring, fixed-axis arrow, camera cone, Earth|Orbit toggle
│       ├── cityPanel.ts              # Live Melbourne, London, Jakarta cards with daylight bar, noon arc, season badge
│       ├── controls.ts               # Break-the-Tilt segmented buttons, Climate Bands toggle + legend, 2D/3D switch, live region
│       └── whyDrawer.ts              # Collapsible PM/Consultant "Why I built this" drawer with focus management
└── tests/
    ├── astronomy.test.ts             # Math, daylight, season, and dynamic climate band assertions
    ├── store.test.ts                 # Wraparound, magnetic snap, playback, and state transition tests
    ├── capabilities.test.ts          # WebGL / reduced-motion detection and live media-query change tests
    ├── svg2d.test.ts                 # 2D SVG band rendering at 0°/23.5°/45°, pins, and toggle behavior
    ├── textures.test.ts              # Landmass hit verification for Melbourne/London/Jakarta & band redraw caching
    ├── earthScene.math.test.ts       # Pure 3D dot-product, camera azimuth, shortest-path lerp, and city spin tests
    ├── ui.test.ts                    # Keyboard scrubber, ARIA attributes, city cards, legend, and Why drawer tests
    └── boot.test.ts                  # Instant 2D boot, mid-load state preservation, 2D cancel, and WebGL-loss recovery
```

---

### Task 1: Project Scaffolding, Core Types, Cities & Astronomy Engine

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `src/types.ts`
- Create: `src/data/cities.ts`
- Create: `src/engine/astronomy.ts`
- Test: `tests/astronomy.test.ts`

**Interfaces:**
- Consumes: none (foundation layer).
- Produces:
  - `src/types.ts`:
    - `export type TiltAngle = 0 | 23.5 | 45;`
    - `export type CameraMode = 'earth' | 'orbit';`
    - `export type RenderMode = '2d' | '3d';`
    - `export type CityId = 'melbourne' | 'london' | 'jakarta';`
    - `export type BandId = 'tropical' | 'subtropical' | 'temperate' | 'polar';`
    - `export interface CityConfig { id: CityId; name: string; lat: number; lon: number; regionLabel: string; isTropical: boolean; }`
    - `export interface SnapMarker { id: 'mar-equinox' | 'jun-solstice' | 'sep-equinox' | 'dec-solstice'; label: string; shortLabel: string; dateLabel: string; dayOfYear: number; eclipticLonDeg: number; }`
    - `export interface ClimateBandSpec { id: BandId; label: string; minLat: number; maxLat: number; active: boolean; isStatic: boolean; color: string; fillAlpha: number; borderStyle: 'dashed' | 'dotted' | 'none'; note: string; }`
    - `export interface CitySnapshot { city: CityConfig; daylightHours: number; daylightFormatted: string; noonAngleDeg: number; seasonLabel: string; }`
    - `export interface AstronomySnapshot { dayOfYear: number; dateLabel: string; eclipticLonDeg: number; declinationDeg: number; tiltDeg: TiltAngle; activeSnap: SnapMarker | null; hemisphereLean: string; takeaway: string; climateBands: ClimateBandSpec[]; bandsLegendNote: string; cities: CitySnapshot[]; }`
    - `export interface AppState { dayOfYear: number; tiltDeg: TiltAngle; showClimateBands: boolean; cameraMode: CameraMode; renderMode: RenderMode; isPlaying: boolean; selectedCity: CityId | null; reducedMotion: boolean; webglAvailable: boolean; whyOpen: boolean; }`
  - `src/data/cities.ts`:
    - `export const CITIES: readonly CityConfig[]` (Melbourne `-37.81, 144.96`, London `+51.51, -0.13`, Jakarta `-6.21, 106.85`)
  - `src/engine/astronomy.ts`:
    - `export const SNAP_MARKERS: readonly SnapMarker[]`
    - `export const DEFAULT_DAY_OF_YEAR = 354.44;`
    - `export function normalizeDayOfYear(day: number): number`
    - `export function getEclipticLongitudeDeg(dayOfYear: number): number`
    - `export function getSolarDeclinationDeg(dayOfYear: number, tiltDeg: TiltAngle): number`
    - `export function getNoonSunAngleDeg(latDeg: number, declinationDeg: number): number`
    - `export function getDaylightHours(latDeg: number, declinationDeg: number): number`
    - `export function formatDaylight(hours: number): string`
    - `export function formatDayOfYear(dayOfYear: number): string`
    - `export function getClimateBands(tiltDeg: TiltAngle): { bands: ClimateBandSpec[]; legendNote: string }`
    - `export function computeAstronomy(dayOfYear: number, tiltDeg: TiltAngle): AstronomySnapshot`

- [ ] **Step 1: Scaffold `package.json`, `tsconfig.json`, and `vite.config.ts`**

Create `package.json` with dependencies `three` and devDependencies `typescript`, `vite`, `@types/three`, `vitest`, `jsdom`, plus scripts `dev`, `build`, `preview`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`), and `check:budget` (`node scripts/check-budget.mjs`). Configure `tsconfig.json` with `"strict": true`, `"target": "ES2022"`, `"moduleResolution": "bundler"`, `"noUnusedLocals": true`, `"noUnusedParameters": true`. Configure `vite.config.ts` with `test: { environment: 'jsdom' }`. Run `npm install`.

- [ ] **Step 2: Create `src/types.ts` and `src/data/cities.ts`**

Define all exported types listed in Interfaces above. In `src/data/cities.ts`, export `CITIES` with exact coordinates:
- `melbourne`: `lat: -37.81`, `lon: 144.96`, `regionLabel: 'South'`, `isTropical: false`
- `london`: `lat: 51.51`, `lon: -0.13`, `regionLabel: 'North'`, `isTropical: false`
- `jakarta`: `lat: -6.21`, `lon: 106.85`, `regionLabel: 'Tropical'`, `isTropical: true`
Include a 1-line comment noting Tokyo (`35.7, 139.7`) as an easy future swap for London.

- [ ] **Step 3: Write the failing test in `tests/astronomy.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  computeAstronomy,
  formatDaylight,
  formatDayOfYear,
  getClimateBands,
  getDaylightHours,
  getEclipticLongitudeDeg,
  getNoonSunAngleDeg,
  SNAP_MARKERS,
} from '../src/engine/astronomy';

describe('astronomy engine', () => {
  it('aligns all four hemisphere-neutral snap markers to 0, 90, 180, 270 deg', () => {
    expect(SNAP_MARKERS.map((m) => m.label)).toEqual([
      'March Equinox',
      'June Solstice',
      'September Equinox',
      'December Solstice',
    ]);
    for (const marker of SNAP_MARKERS) {
      const lon = getEclipticLongitudeDeg(marker.dayOfYear);
      const diff = Math.min(Math.abs(lon - marker.eclipticLonDeg), 360 - Math.abs(lon - marker.eclipticLonDeg));
      expect(diff).toBeLessThan(0.1);
      expect(formatDayOfYear(marker.dayOfYear)).toBe(marker.dateLabel);
    }
  });

  it('computes exact geometric daylight and noon angles at 23.5 deg Dec Solstice', () => {
    const snap = computeAstronomy(354.44, 23.5);
    const byId = Object.fromEntries(snap.cities.map((c) => [c.city.id, c]));
    expect(byId.melbourne.daylightFormatted).toBe('14h 38m');
    expect(byId.melbourne.noonAngleDeg).toBeCloseTo(75.7, 1);
    expect(byId.melbourne.seasonLabel).toBe('Summer');

    expect(byId.london.daylightFormatted).toBe('7h 35m');
    expect(byId.london.noonAngleDeg).toBeCloseTo(15.0, 1);
    expect(byId.london.seasonLabel).toBe('Winter');

    expect(byId.jakarta.daylightFormatted).toBe('12h 22m');
    expect(byId.jakarta.noonAngleDeg).toBeCloseTo(72.7, 1);
    expect(byId.jakarta.seasonLabel).toBe('Wet season');
  });

  it('keeps Jakarta daylight nearly flat across the year (~44 min swing at 23.5 deg)', () => {
    const jun = computeAstronomy(171.08, 23.5).cities.find((c) => c.city.id === 'jakarta')!;
    const dec = computeAstronomy(354.44, 23.5).cities.find((c) => c.city.id === 'jakarta')!;
    expect(jun.daylightFormatted).toBe('11h 38m');
    expect(jun.seasonLabel).toBe('Dry season');
    expect(dec.daylightFormatted).toBe('12h 22m');
    expect(Math.round((dec.daylightHours - jun.daylightHours) * 60)).toBe(44);
  });

  it('produces 12h 00m daylight and No seasons everywhere at 0 deg tilt', () => {
    for (const day of [78.4, 171.08, 264.68, 354.44]) {
      const snap = computeAstronomy(day, 0);
      for (const c of snap.cities) {
        expect(c.daylightFormatted).toBe('12h 00m');
        expect(c.seasonLabel).toBe('No seasons');
      }
    }
  });

  it('clamps 45 deg polar extremes cleanly without NaN or negative noon angles (Review Focus #3)', () => {
    const jun = computeAstronomy(171.08, 45);
    const dec = computeAstronomy(354.44, 45);
    const londonJun = jun.cities.find((c) => c.city.id === 'london')!;
    const londonDec = dec.cities.find((c) => c.city.id === 'london')!;
    const melbDec = dec.cities.find((c) => c.city.id === 'melbourne')!;

    expect(londonJun.daylightHours).toBe(24);
    expect(londonJun.daylightFormatted).toBe('24h 00m');
    expect(londonJun.seasonLabel).toBe('Summer (Midnight sun)');
    expect(londonDec.daylightHours).toBe(0);
    expect(londonDec.daylightFormatted).toBe('0h 00m');
    expect(londonDec.noonAngleDeg).toBe(0);
    expect(londonDec.seasonLabel).toBe('Winter (Polar night)');
    expect(melbDec.daylightFormatted).toBe('18h 47m');
    expect(Number.isNaN(getDaylightHours(89.9, 45))).toBe(false);
    expect(getNoonSunAngleDeg(51.51, -45)).toBe(0);
    expect(formatDaylight(24)).toBe('24h 00m');
  });

  it('defines distinct Subtropical band rules at 0, 23.5, and 45 deg tilt', () => {
    const normal = getClimateBands(23.5);
    expect(normal.bands.find((b) => b.id === 'subtropical')).toMatchObject({
      minLat: 23.5,
      maxLat: 35,
      active: true,
      isStatic: false,
      borderStyle: 'dotted',
    });

    const zero = getClimateBands(0);
    expect(zero.bands.find((b) => b.id === 'subtropical')).toMatchObject({
      minLat: 23.5,
      maxLat: 35,
      active: true,
      isStatic: true,
      borderStyle: 'dotted',
    });
    expect(zero.legendNote).toContain('no seasonal shift');

    const extreme = getClimateBands(45);
    expect(extreme.bands.find((b) => b.id === 'tropical')).toMatchObject({ minLat: 0, maxLat: 45, active: true });
    expect(extreme.bands.find((b) => b.id === 'subtropical')).toMatchObject({ active: false });
    expect(extreme.bands.find((b) => b.id === 'temperate')).toMatchObject({ active: false });
    expect(extreme.bands.find((b) => b.id === 'polar')).toMatchObject({ minLat: 45, maxLat: 90, active: true });
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run tests/astronomy.test.ts`
Expected: FAIL because `../src/engine/astronomy` does not exist.

- [ ] **Step 5: Implement `src/engine/astronomy.ts`**

Implement all exported functions and `SNAP_MARKERS` using these exact formulas:
- `normalizeDayOfYear(day)`: `((day % 365) + 365) % 365` (return `0` if `!Number.isFinite(day)`).
- `getEclipticLongitudeDeg(dayOfYear)`:
  ```ts
  const d = normalizeDayOfYear(dayOfYear);
  const M = ((2 * Math.PI) / 365) * (d - 2);
  const lon = 282.8 + M * (180 / Math.PI) + 2 * 0.0167 * Math.sin(M) * (180 / Math.PI);
  return ((lon % 360) + 360) % 360;
  ```
- `getSolarDeclinationDeg(dayOfYear, tiltDeg)`: `asin(sin(tiltRad) * sin(lonRad))` in degrees.
- `getNoonSunAngleDeg(latDeg, declinationDeg)`: `Math.max(0, Math.min(90, 90 - Math.abs(latDeg - declinationDeg)))`.
- `getDaylightHours(latDeg, declinationDeg)`: clamp `-Math.tan(latRad) * Math.tan(decRad)` to `[-1, 1]` before `(24 / Math.PI) * Math.acos(cosH0)`.
- `formatDaylight(hours)`: round total minutes `Math.round(hours * 60)`, format `${h}h ${String(m).padStart(2, '0')}m`.
- `formatDayOfYear(dayOfYear)`: map `Math.floor(normalizeDayOfYear(dayOfYear))` against non-leap month lengths `[31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]` into `'Jan 1'`..`'Dec 31'`.
- `SNAP_MARKERS`: `78.4` (`Mar 20`, `0°`), `171.08` (`Jun 21`, `90°`), `264.68` (`Sep 22`, `180°`), `354.44` (`Dec 21`, `270°`).
- `getClimateBands(tiltDeg)`: implement the exact `0°`, `23.5°`, and `45°` table from the spec (`#f97316` Tropical, `#eab308` Subtropical with `borderStyle: 'dotted'`, `#14b8a6` Temperate, `#93c5fd` Polar).
- Season classification and plain-English `hemisphereLean` + `takeaway` strings per spec (zero em dashes).

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run tests/astronomy.test.ts`
Expected: PASS (all 6 test cases green).

- [ ] **Step 7: Commit**

```bash
git init && git add package.json package-lock.json tsconfig.json vite.config.ts src/types.ts src/data/cities.ts src/engine/astronomy.ts tests/astronomy.test.ts
git commit -m "feat: scaffold project and add astronomy engine"
```

---

### Task 2: Reactive State Store, Snap Logic & Capability Detection

**Files:**
- Create: `src/engine/store.ts`
- Create: `src/engine/capabilities.ts`
- Test: `tests/store.test.ts`
- Test: `tests/capabilities.test.ts`

**Interfaces:**
- Consumes: `AppState`, `CameraMode`, `CityId`, `RenderMode`, `TiltAngle` from `src/types.ts`; `DEFAULT_DAY_OF_YEAR`, `SNAP_MARKERS`, `normalizeDayOfYear` from `src/engine/astronomy.ts`.
- Produces:
  - `src/engine/store.ts`:
    - `export const SNAP_RADIUS_DAYS = 3;`
    - `export const YEAR_PLAYBACK_SECONDS = 18;`
    - `export interface AppStore { getState(): AppState; subscribe(listener: (state: AppState, prev: AppState) => void): () => void; setDayOfYear(day: number, opts?: { snap?: boolean }): void; stepDayOfYear(deltaDays: number): void; jumpToSnap(direction: 1 | -1): void; setTilt(tilt: TiltAngle): void; toggleClimateBands(): void; setCameraMode(mode: CameraMode): void; setRenderMode(mode: RenderMode): void; setPlaying(playing: boolean): void; togglePlaying(): void; advancePlayback(deltaSeconds: number): void; selectCity(cityId: CityId | null): void; setReducedMotion(reduced: boolean): void; setWebglAvailable(available: boolean): void; setWhyOpen(open: boolean): void; }`
    - `export function createStore(initial?: Partial<AppState>): AppStore`
  - `src/engine/capabilities.ts`:
    - `export interface CapabilitySnapshot { webglAvailable: boolean; reducedMotion: boolean; initialRenderMode: RenderMode; }`
    - `export function detectWebGL(): boolean`
    - `export function detectCapabilities(overrides?: { webglAvailable?: boolean; reducedMotion?: boolean }): CapabilitySnapshot`
    - `export function watchReducedMotion(onChange: (reduced: boolean) => void): () => void`

- [ ] **Step 1: Write failing tests in `tests/store.test.ts` and `tests/capabilities.test.ts`**

In `tests/store.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/engine/store';

describe('app store', () => {
  it('defaults to Dec 21, 23.5 deg tilt, bands on, earth view, paused', () => {
    const s = createStore().getState();
    expect(s.dayOfYear).toBeCloseTo(354.44, 2);
    expect(s.tiltDeg).toBe(23.5);
    expect(s.showClimateBands).toBe(true);
    expect(s.cameraMode).toBe('earth');
    expect(s.isPlaying).toBe(false);
  });

  it('wraps dayOfYear cleanly across Dec 31 and Jan 1 (Review Focus #1)', () => {
    const store = createStore({ dayOfYear: 0 });
    store.stepDayOfYear(-1);
    expect(store.getState().dayOfYear).toBe(364);
    store.stepDayOfYear(2);
    expect(store.getState().dayOfYear).toBe(1);
    store.setDayOfYear(364.5);
    store.advancePlayback(1); // +20.28 days
    expect(store.getState().dayOfYear).toBeGreaterThan(19);
    expect(store.getState().dayOfYear).toBeLessThan(21);
  });

  it('magnetically snaps within +/- 3 days of solstices and equinoxes when snap=true', () => {
    const store = createStore();
    store.setDayOfYear(169, { snap: true });
    expect(store.getState().dayOfYear).toBe(171.08);
    store.setDayOfYear(165, { snap: true });
    expect(store.getState().dayOfYear).toBe(165);
  });

  it('cycles snap markers forward and backward across year wrap with jumpToSnap', () => {
    const store = createStore({ dayOfYear: 354.44 });
    store.jumpToSnap(1);
    expect(store.getState().dayOfYear).toBe(78.4);
    store.jumpToSnap(-1);
    expect(store.getState().dayOfYear).toBe(354.44);
  });

  it('switches to 2D and pauses playback when reducedMotion turns on (Review Focus #4)', () => {
    const store = createStore({ renderMode: '3d', isPlaying: true, webglAvailable: true });
    const listener = vi.fn();
    store.subscribe(listener);
    store.setReducedMotion(true);
    expect(store.getState().renderMode).toBe('2d');
    expect(store.getState().isPlaying).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
```

In `tests/capabilities.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { detectCapabilities, watchReducedMotion } from '../src/engine/capabilities';

describe('capabilities', () => {
  it('chooses 3d only when WebGL is available and reducedMotion is false', () => {
    expect(detectCapabilities({ webglAvailable: true, reducedMotion: false }).initialRenderMode).toBe('3d');
    expect(detectCapabilities({ webglAvailable: false, reducedMotion: false }).initialRenderMode).toBe('2d');
    expect(detectCapabilities({ webglAvailable: true, reducedMotion: true }).initialRenderMode).toBe('2d');
  });

  it('notifies listener when prefers-reduced-motion media query changes', () => {
    let handler: ((e: MediaQueryListEvent) => void) | undefined;
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => { handler = fn; },
      removeEventListener: vi.fn(),
    }));
    const onChange = vi.fn();
    const stop = watchReducedMotion(onChange);
    handler?.({ matches: true } as MediaQueryListEvent);
    expect(onChange).toHaveBeenCalledWith(true);
    stop();
    vi.unstubAllGlobals();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/store.test.ts tests/capabilities.test.ts`
Expected: FAIL because `store.ts` and `capabilities.ts` do not exist.

- [ ] **Step 3: Implement `src/engine/store.ts` and `src/engine/capabilities.ts`**

- In `src/engine/store.ts`: use circular distance `Math.min(diff, 365 - diff)` for magnetic snapping within `SNAP_RADIUS_DAYS = 3`; `advancePlayback(deltaSeconds)` advances by `(365 / YEAR_PLAYBACK_SECONDS) * deltaSeconds` wrapped modulo `365`; `setRenderMode('3d')` ignores requests if `!state.webglAvailable`; `setReducedMotion(true)` sets `reducedMotion: true`, `renderMode: '2d'`, `isPlaying: false` in a single atomic notification; `setWebglAvailable(false)` forces `renderMode: '2d'`.
- In `src/engine/capabilities.ts`: `detectWebGL()` creates a throwaway `<canvas>`, tries `webgl2` then `webgl` inside `try/catch`, releases context via `WEBGL_lose_context` if present, returns boolean. `watchReducedMotion` subscribes to `matchMedia('(prefers-reduced-motion: reduce)')` with cleanup function.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/store.test.ts tests/capabilities.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/engine/store.ts src/engine/capabilities.ts tests/store.test.ts tests/capabilities.test.ts
git commit -m "feat: add reactive store, snap logic, and capability detection"
```

---

### Task 3: Interactive 2D SVG Earth Renderer (Instant Shell & Fallback)

**Files:**
- Create: `src/renderers/types.ts`
- Create: `src/renderers/svg2d.ts`
- Test: `tests/svg2d.test.ts`

**Interfaces:**
- Consumes: `AppState`, `AstronomySnapshot`, `CityId` from `src/types.ts`; `computeAstronomy` from `src/engine/astronomy.ts`.
- Produces:
  - `src/renderers/types.ts`:
    - `export interface EarthRenderer { mount(container: HTMLElement): void; update(state: AppState, astronomy: AstronomySnapshot): void; focusCity(cityId: CityId): void; dispose(): void; }`
  - `src/renderers/svg2d.ts`:
    - `export function createSvg2dRenderer(): EarthRenderer`

- [ ] **Step 1: Write failing test in `tests/svg2d.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { computeAstronomy } from '../src/engine/astronomy';
import { createStore } from '../src/engine/store';
import { createSvg2dRenderer } from '../src/renderers/svg2d';

describe('2D SVG Earth renderer', () => {
  it('mounts SVG with left-side sun rays, tilted axis rod, 0 deg guide, and 3 city pins', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    const state = createStore().getState();
    renderer.mount(container);
    renderer.update(state, computeAstronomy(state.dayOfYear, state.tiltDeg));

    expect(container.querySelector('svg[data-renderer="2d"]')).not.toBeNull();
    expect(container.querySelector('[data-part="sun-rays"]')).not.toBeNull();
    expect(container.querySelector('[data-part="axis-rod"]')).not.toBeNull();
    expect(container.querySelector('[data-part="zero-guide"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-city-pin]').length).toBe(3);
    expect(container.querySelector('[data-city-pin="jakarta"]')).not.toBeNull();
    renderer.dispose();
  });

  it('renders distinct Subtropical band at 23.5 and 0 deg, and hides it at 45 deg or when bands are off', () => {
    const container = document.createElement('div');
    const renderer = createSvg2dRenderer();
    renderer.mount(container);

    const s23 = createStore({ tiltDeg: 23.5, showClimateBands: true }).getState();
    renderer.update(s23, computeAstronomy(s23.dayOfYear, 23.5));
    expect(container.querySelectorAll('[data-band="subtropical"]').length).toBe(2); // N and S
    expect(container.querySelector('[data-boundary="subtropical-35"]')).not.toBeNull();

    const s0 = createStore({ tiltDeg: 0, showClimateBands: true }).getState();
    renderer.update(s0, computeAstronomy(s0.dayOfYear, 0));
    expect(container.querySelectorAll('[data-band="subtropical"]').length).toBe(2);
    expect(container.querySelector('[data-boundary="tropic-seasonal"]')).toBeNull();

    const s45 = createStore({ tiltDeg: 45, showClimateBands: true }).getState();
    renderer.update(s45, computeAstronomy(s45.dayOfYear, 45));
    expect(container.querySelectorAll('[data-band="subtropical"]').length).toBe(0);
    expect(container.querySelectorAll('[data-band="temperate"]').length).toBe(0);
    expect(container.querySelector('[data-boundary="collision-45"]')).not.toBeNull();

    const sOff = createStore({ tiltDeg: 23.5, showClimateBands: false }).getState();
    renderer.update(sOff, computeAstronomy(sOff.dayOfYear, 23.5));
    expect(container.querySelectorAll('[data-band]').length).toBe(0);
    renderer.dispose();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/svg2d.test.ts`
Expected: FAIL because `svg2d.ts` does not exist.

- [ ] **Step 3: Create `src/renderers/types.ts` and implement `src/renderers/svg2d.ts`**

Build a crisp, responsive `viewBox="0 0 520 420"` SVG centered on the globe (`cx=280, cy=210, r=135`) using the exact Sun-relative left-lit framing that matches 3D Earth view:
- Left edge (`x=24..95`): 5 subtle warm amber parallel sun-ray arrows (`data-part="sun-rays"`).
- Vertical dashed `0°` reference line (`data-part="zero-guide"`).
- Clipped circular Earth (`<clipPath>`): ocean base gradient + tilted `<g transform="rotate(apparentTiltDeg, 280, 210)">` where `apparentTiltDeg = -astronomy.declinationDeg` (verify: at Dec Solstice `declination = -23.5°`, `rotate(+23.5°)` tilts North Pole right/away from left-side Sun and South Pole left/toward Sun; at Jun Solstice `declination = +23.5°`, `rotate(-23.5°)` tilts North Pole left/toward Sun; at Equinoxes `declination = 0°`, upright with small toward/away pole indicator!).
- Inside the tilted clipped group:
  - Active climate bands from `astronomy.climateBands` rendered symmetrically for North and South (`data-band="<id>"`), using an SVG `<pattern>` diagonal hatch on `subtropical` plus crisp dotted `±35°` lines (`data-boundary="subtropical-35"`), dashed `±23.5°` Tropic and `±66.5°` Polar lines when `tiltDeg === 23.5` (`data-boundary="tropic-seasonal"`), bold dashed `±45°` lines when `tiltDeg === 45` (`data-boundary="collision-45"`), and solid white Equator line (`0°`).
  - Horizontal latitude track lines for Melbourne (`-37.81°`), London (`+51.51°`), and Jakarta (`-6.21°`) with highlighted pins (`data-city-pin="<id>"`) and labels so the sunlit left portion vs shadowed right portion of each city's latitude band visually demonstrates daylight hours!
- Unrotated right-half night shadow rect (`x=280`, width `140`, `rgba(8, 13, 30, 0.62)`) clipped to the Earth circle so the vertical terminator always splits sunlight (left) from night (right).
- Axial rod (`data-part="axis-rod"`) piercing North and South poles with `N` and `S` caps, plus `focusCity(cityId)` adding a highlight ring around the selected city pin.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/svg2d.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderers/types.ts src/renderers/svg2d.ts tests/svg2d.test.ts
git commit -m "feat: add interactive 2D SVG Earth renderer"
```

---

### Task 4: Stylized Continent Vectors & Procedural Globe Textures

**Files:**
- Create: `src/data/continents.ts`
- Create: `src/renderers/webgl3d/textures.ts`
- Test: `tests/textures.test.ts`

**Interfaces:**
- Consumes: `ClimateBandSpec`, `TiltAngle` from `src/types.ts`; `CITIES` from `src/data/cities.ts`; `getClimateBands` from `src/engine/astronomy.ts`.
- Produces:
  - `src/data/continents.ts`:
    - `export type LonLatRing = readonly (readonly [number, number])[];`
    - `export interface LandmassPolygon { name: string; ring: LonLatRing; }`
    - `export const LANDMASSES: readonly LandmassPolygon[]`
    - `export function isPointOnLand(lon: number, lat: number): boolean`
  - `src/renderers/webgl3d/textures.ts`:
    - `export function drawBaseEarthCanvas(canvas: HTMLCanvasElement, width?: number, height?: number): HTMLCanvasElement`
    - `export function drawClimateBandsCanvas(canvas: HTMLCanvasElement, tiltDeg: TiltAngle, visible: boolean, width?: number, height?: number): HTMLCanvasElement`

- [ ] **Step 1: Write failing test in `tests/textures.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';
import { CITIES } from '../src/data/cities';
import { isPointOnLand, LANDMASSES } from '../src/data/continents';
import { drawClimateBandsCanvas } from '../src/renderers/webgl3d/textures';

describe('stylized continents and procedural textures', () => {
  it('places Melbourne, London, and Jakarta squarely on stylized landmasses (and open ocean off land)', () => {
    expect(LANDMASSES.length).toBeGreaterThanOrEqual(9);
    for (const city of CITIES) {
      expect(isPointOnLand(city.lon, city.lat), `${city.name} should sit on land`).toBe(true);
    }
    expect(isPointOnLand(-140, 0)).toBe(false); // Central Pacific ocean
    expect(isPointOnLand(-30, 25)).toBe(false); // Mid Atlantic ocean
  });

  it('draws distinct climate band layers at 23.5 deg and clears canvas when hidden', () => {
    const fillRect = vi.fn();
    const clearRect = vi.fn();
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/textures.test.ts`
Expected: FAIL because `continents.ts` and `textures.ts` do not exist.

- [ ] **Step 3: Implement `src/data/continents.ts` and `src/renderers/webgl3d/textures.ts`**

- In `src/data/continents.ts`: include clean simplified polygons (roughly 180-280 total coordinate pairs, `< 6 KB` raw, `< 2 KB` gzipped) for North America, Greenland, South America, Europe, Great Britain (covering London `-0.13, 51.51`), Africa, Asia, Japan, Sumatra + Java (covering Jakarta `106.85, -6.21`), Australia mainland (covering Melbourne `144.96, -37.81`) + Tasmania, New Zealand, and Antarctica. Implement ray-casting `isPointOnLand(lon, lat)`.
- In `src/renderers/webgl3d/textures.ts`:
  - `drawBaseEarthCanvas`: paints `1024x512` equirectangular map (`x = ((lon + 180) / 360) * width`, `y = ((90 - lat) / 180) * height`), deep cerulean ocean `#2563a6` with soft polar ice gradient, warm sage landmasses `#5ea97a` with crisp subtle coastlines `#83c79b`, and soft snow tint `#e6eff8` for Antarctica/Greenland.
  - `drawClimateBandsCanvas`: clears `1024x512` transparent canvas; if `visible`, reads `getClimateBands(tiltDeg)`, fills N and S horizontal strips for every active band, overlays a subtle repeating diagonal stripe stroke inside the `subtropical` strip so it stays visually unmistakable against coral Tropical and teal Temperate, draws solid Equator (`0°`), dotted `±35°` lines when Subtropical is active, dashed seasonal Tropic/Polar lines at `23.5°`, and bold dashed `±45°` collision lines at `45°`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/textures.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/data/continents.ts src/renderers/webgl3d/textures.ts tests/textures.test.ts
git commit -m "feat: add stylized continent vectors and procedural canvas textures"
```

---

### Task 5: Lazy-Loaded 3D Three.js Earth & Orbit Scene

**Files:**
- Create: `src/renderers/webgl3d/cameraMath.ts`
- Create: `src/renderers/webgl3d/EarthScene.ts`
- Test: `tests/earthScene.math.test.ts`

**Interfaces:**
- Consumes: `AppState`, `AstronomySnapshot`, `CityId`, `TiltAngle` from `src/types.ts`; `CITIES` from `src/data/cities.ts`; `EarthRenderer` from `src/renderers/types.ts`; `drawBaseEarthCanvas`, `drawClimateBandsCanvas` from `src/renderers/webgl3d/textures.ts`.
- Produces:
  - `src/renderers/webgl3d/cameraMath.ts`:
    - `export const ORBIT_RADIUS = 11;`
    - `export const EARTH_RADIUS = 1.6;`
    - `export interface Vec3 { x: number; y: number; z: number; }`
    - `export function getEarthOrbitPosition(eclipticLonDeg: number, radius?: number): Vec3`
    - `export function getSunDirectionFromEarth(eclipticLonDeg: number): Vec3`
    - `export function getNorthPoleDirection(tiltDeg: number): Vec3`
    - `export function getSunRelativeCameraPosition(earthPos: Vec3, eclipticLonDeg: number, distance: number, elevationRad: number, azimuthOffsetRad?: number): Vec3`
    - `export function latLonToSpherePoint(latDeg: number, lonDeg: number, radius: number): Vec3`
    - `export function getTargetSpinForCity(cityLonDeg: number, eclipticLonDeg: number): number`
    - `export function lerpAngleShortest(fromRad: number, toRad: number, t: number): number`
  - `src/renderers/webgl3d/EarthScene.ts`:
    - `export function createWebgl3dRenderer(opts?: { onContextLost?: () => void }): EarthRenderer`

- [ ] **Step 1: Write failing test in `tests/earthScene.math.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  getEarthOrbitPosition,
  getNorthPoleDirection,
  getSunDirectionFromEarth,
  getSunRelativeCameraPosition,
  getTargetSpinForCity,
  latLonToSpherePoint,
  lerpAngleShortest,
} from '../src/renderers/webgl3d/cameraMath';

describe('3D coordinate and Sun-relative camera math', () => {
  it('matches analytical sin(delta) = sin(tilt) * sin(lambda) across the full orbit', () => {
    for (const tilt of [0, 23.5, 45]) {
      for (const lon of [0, 45, 90, 180, 270, 315]) {
        const sun = getSunDirectionFromEarth(lon);
        const pole = getNorthPoleDirection(tilt);
        const dot = sun.x * pole.x + sun.y * pole.y + sun.z * pole.z;
        const expected = Math.sin((tilt * Math.PI) / 180) * Math.sin((lon * Math.PI) / 180);
        expect(dot).toBeCloseTo(expected, 6);
      }
    }
  });

  it('positions Sun-relative Earth camera perpendicular to sunlight so Sun stays on screen left', () => {
    // At Jun Solstice (90 deg): Earth is at (+R, 0, 0), Sun direction is (-1, 0, 0).
    // Camera at (+R, 0, +d) looks along -Z so -X (Sun) is on the left.
    const earthJun = getEarthOrbitPosition(90, 10);
    const camJun = getSunRelativeCameraPosition(earthJun, 90, 5, 0, 0);
    expect(camJun.x).toBeCloseTo(10, 5);
    expect(camJun.z).toBeCloseTo(5, 5);

    // At Dec Solstice (270 deg): Earth is at (-R, 0, 0), Sun direction is (+1, 0, 0).
    // Camera at (-R, 0, -d) looks along +Z so +X (Sun) is on the left.
    const earthDec = getEarthOrbitPosition(270, 10);
    const camDec = getSunRelativeCameraPosition(earthDec, 270, 5, 0, 0);
    expect(camDec.x).toBeCloseTo(-10, 5);
    expect(camDec.z).toBeCloseTo(-5, 5);
  });

  it('interpolates angles across the +/- pi seam along the shortest path', () => {
    const res = lerpAngleShortest(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(Math.abs(Math.abs(res) - Math.PI)).toBeLessThan(0.01);
  });

  it('maps city coordinates onto sphere radius matching Three.js SphereGeometry UVs', () => {
    const prime = latLonToSpherePoint(0, 0, 1.6);
    expect(prime.x).toBeCloseTo(1.6, 5);
    expect(prime.z).toBeCloseTo(0, 5);

    const east90 = latLonToSpherePoint(0, 90, 1.6);
    expect(east90.x).toBeCloseTo(0, 5);
    expect(east90.z).toBeCloseTo(-1.6, 5);

    const p = latLonToSpherePoint(-37.81, 144.96, 1.6);
    expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1.6, 5);
    expect(p.y).toBeLessThan(0); // Southern hemisphere
    expect(Number.isFinite(getTargetSpinForCity(144.96, 270))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/earthScene.math.test.ts`
Expected: FAIL because `cameraMath.ts` does not exist.

- [ ] **Step 3: Implement `src/renderers/webgl3d/cameraMath.ts`**

Use exact right-handed Y-up coordinates matching the spec:
- `getEarthOrbitPosition(lonDeg, r = ORBIT_RADIUS)`: `{ x: r * Math.sin(rad), y: 0, z: r * Math.cos(rad) }`.
- `getSunDirectionFromEarth(lonDeg)`: `{ x: -Math.sin(rad), y: 0, z: -Math.cos(rad) }`.
- `getNorthPoleDirection(tiltDeg)`: `{ x: -Math.sin(tRad), y: Math.cos(tRad), z: 0 }` (matches `tiltGroup.rotation.z = +tRad`).
- `getSunRelativeCameraPosition(earthPos, lonDeg, dist, elevRad, azOffset = 0)`:
  - Base horizontal camera direction from Earth: `(-Math.cos(rad), 0, Math.sin(rad))`, rotated around `+Y` by `azOffset`, elevated by `elevRad`.
- `latLonToSpherePoint(latDeg, lonDeg, radius)`: matches Three.js `SphereGeometry` UV convention (`phi = (90 - latDeg) * DEG`, `theta = (lonDeg + 180) * DEG`, `x = -r * sin(phi) * cos(theta)`, `y = r * cos(phi)`, `z = r * sin(phi) * sin(theta)`).
- `getTargetSpinForCity(cityLonDeg, eclipticLonDeg)`: returns Y-rotation bringing the city's local meridian `30°` toward the sunlit left side of the Sun-relative camera.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/earthScene.math.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement `src/renderers/webgl3d/EarthScene.ts`**

Import only needed Three.js symbols (tree-shakeable named imports from `'three'` plus `OrbitControls` from `'three/examples/jsm/controls/OrbitControls.js'`) to keep the lazy chunk `<= 160 KB` gzipped:
- **Scene hierarchy:**
  - Sun mesh at `(0, 0, 0)` (warm glowing sphere + subtle additive halo) + orbital path `LineLoop` at `ORBIT_RADIUS` + 4 solstice/equinox marker spheres along the orbit.
  - `earthOrbitGroup` positioned at `getEarthOrbitPosition(eclipticLonDeg)`:
    - Dashed vertical `0°` reference line along `Y` (`-2.4` to `+2.4`).
    - Tilt-angle arc in the world `XY` plane updating smoothly with animated tilt angle (`350ms` ease-out, instant when `reducedMotion`).
    - `tiltGroup` with `rotation.z = +currentTiltRad`:
      - Axial rod (`CylinderGeometry`, poles sticking out cleanly with N/S tip markers).
      - `spinGroup` rotating slowly (~24s/rev; paused when `reducedMotion`, smoothly targeting `getTargetSpinForCity` when `focusCity` is called):
        - Base Earth `SphereGeometry(EARTH_RADIUS, 48, 32)` with `CanvasTexture` from `drawBaseEarthCanvas` and `MeshStandardMaterial` (roughness `0.85`, metalness `0.05`) lit by a strong `DirectionalLight` tracking the Sun-to-Earth vector (`intensity 2.8`) + subtle cool indigo `AmbientLight` (`#3b4d7a`, `intensity 0.35`) so the night side stays readable while preserving a sharp day/night shadow line.
        - Climate overlay sphere (`EARTH_RADIUS * 1.008`) with transparent `CanvasTexture` from `drawClimateBandsCanvas`, redrawn only when `tiltDeg` or `showClimateBands` changes.
        - Three raised city pin meshes (`Melbourne`, `London`, `Jakarta`) placed with `latLonToSpherePoint`, plus subtle pulsing ring on the selected city.
- **Camera & OrbitControls:**
  - `Earth` mode: tracks `earthOrbitGroup.position`, applying `getSunRelativeCameraPosition` plus user `OrbitControls` relative azimuth/polar offset (pan disabled, distance clamped `[3.6, 8.5]`).
  - `Orbit` mode: smoothly lerps (`600ms` ease-out using `lerpAngleShortest`, instant if `reducedMotion`) to fixed elevated overview `(0, 14.5, 22)` targeting `(0, 0, 0)` with Sun visible at center and tilted Earth scaled `1.55x` so tilt stays obvious in Full Orbit view.
- **Lifecycle & resilience:** `ResizeObserver` updates renderer size/aspect cleanly (capped `devicePixelRatio` at `2`); attaches `webglcontextlost` listener calling `opts?.onContextLost?.()` and halting `requestAnimationFrame`; `dispose()` cancels animation frame, disconnects `ResizeObserver`, disposes all geometries, materials, textures, and controls.

- [ ] **Step 6: Verify TypeScript compilation and tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 TypeScript errors; all unit tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/renderers/webgl3d/cameraMath.ts src/renderers/webgl3d/EarthScene.ts tests/earthScene.math.test.ts
git commit -m "feat: add lazy-loaded 3D Three.js Earth and orbit scene"
```

---

### Task 6: Accessible HUD Controls, Scrubber, Minimap, City Cards & "Why I Built This" Drawer

**Files:**
- Create: `src/ui/scrubber.ts`
- Create: `src/ui/minimap.ts`
- Create: `src/ui/cityPanel.ts`
- Create: `src/ui/controls.ts`
- Create: `src/ui/whyDrawer.ts`
- Test: `tests/ui.test.ts`

**Interfaces:**
- Consumes: `AppState`, `AstronomySnapshot`, `CityId` from `src/types.ts`; `AppStore` from `src/engine/store.ts`; `SNAP_MARKERS` from `src/engine/astronomy.ts`.
- Produces:
  - `export interface UiComponent { update(state: AppState, astronomy: AstronomySnapshot): void; dispose(): void; }`
  - `src/ui/scrubber.ts`: `export function mountScrubber(container: HTMLElement, store: AppStore): UiComponent`
  - `src/ui/minimap.ts`: `export function mountMinimap(container: HTMLElement, store: AppStore): UiComponent`
  - `src/ui/cityPanel.ts`: `export function mountCityPanel(container: HTMLElement, store: AppStore, onFocusCity: (id: CityId) => void): UiComponent`
  - `src/ui/controls.ts`: `export function mountControls(containers: { topBar: HTMLElement; stageHud: HTMLElement; legend: HTMLElement; liveRegion: HTMLElement }, store: AppStore): UiComponent`
  - `src/ui/whyDrawer.ts`: `export function mountWhyDrawer(container: HTMLElement, triggerEl: HTMLButtonElement, store: AppStore): UiComponent`

- [ ] **Step 1: Write failing tests in `tests/ui.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';
import { computeAstronomy } from '../src/engine/astronomy';
import { createStore } from '../src/engine/store';
import { mountCityPanel } from '../src/ui/cityPanel';
import { mountControls } from '../src/ui/controls';
import { mountMinimap } from '../src/ui/minimap';
import { mountScrubber } from '../src/ui/scrubber';
import { mountWhyDrawer } from '../src/ui/whyDrawer';

describe('UI controls and accessibility', () => {
  it('supports full keyboard navigation on the Jan-Dec scrubber including wraparound (Review Focus #1)', () => {
    const el = document.createElement('div');
    const store = createStore({ dayOfYear: 0 });
    const comp = mountScrubber(el, store);
    comp.update(store.getState(), computeAstronomy(0, 23.5));

    const slider = el.querySelector<HTMLElement>('[role="slider"]')!;
    expect(slider.getAttribute('aria-valuemin')).toBe('0');
    expect(slider.getAttribute('aria-valuemax')).toBe('364');
    expect(slider.getAttribute('aria-valuetext')).toContain('Jan 1');

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(364);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    expect(store.getState().dayOfYear).toBe(6);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(78.4);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(364);

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(store.getState().dayOfYear).toBe(0);
    comp.dispose();
  });

  it('renders Melbourne, London, and Jakarta cards live and invokes focus callback on click', () => {
    const el = document.createElement('div');
    const store = createStore();
    const onFocus = vi.fn();
    const panel = mountCityPanel(el, store, onFocus);
    panel.update(store.getState(), computeAstronomy(354.44, 23.5));

    expect(el.textContent).toContain('Melbourne');
    expect(el.textContent).toContain('14h 38m');
    expect(el.textContent).toContain('London');
    expect(el.textContent).toContain('7h 35m');
    expect(el.textContent).toContain('Jakarta');
    expect(el.textContent).toContain('12h 22m');

    el.querySelector<HTMLButtonElement>('[data-city-card="jakarta"]')?.click();
    expect(onFocus).toHaveBeenCalledWith('jakarta');
    expect(store.getState().selectedCity).toBe('jakarta');
    panel.dispose();
  });

  it('updates climate legend to show Subtropical squeezed out at 45 deg and announces tilt via aria-live', () => {
    const topBar = document.createElement('div');
    const stageHud = document.createElement('div');
    const legend = document.createElement('div');
    const liveRegion = document.createElement('div');
    const store = createStore();
    const controls = mountControls({ topBar, stageHud, legend, liveRegion }, store);

    controls.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(legend.textContent).toContain('Subtropical');
    expect(legend.textContent).toContain('23.5°-35°');

    topBar.querySelector<HTMLButtonElement>('[data-tilt="45"]')?.click();
    const next = store.getState();
    controls.update(next, computeAstronomy(next.dayOfYear, next.tiltDeg));
    expect(next.tiltDeg).toBe(45);
    expect(legend.textContent).toContain('Squeezed out at 45°');
    expect(liveRegion.textContent).toContain('45°');
    controls.dispose();
  });

  it('opens and closes Why I built this drawer with Esc and restores focus to trigger', () => {
    const container = document.createElement('div');
    const trigger = document.createElement('button');
    document.body.append(trigger, container);
    const store = createStore();
    const drawer = mountWhyDrawer(container, trigger, store);

    store.setWhyOpen(true);
    drawer.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toContain('User goal');
    expect(container.textContent).toContain('V1 scope trade-offs');
    expect(container.textContent).toContain('Performance budget');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    drawer.update(store.getState(), computeAstronomy(354.44, 23.5));
    expect(store.getState().whyOpen).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    drawer.dispose();
    trigger.remove();
    container.remove();
  });

  it('syncs minimap Earth|Orbit toggle with store', () => {
    const el = document.createElement('div');
    const store = createStore({ webglAvailable: true, renderMode: '3d' });
    const map = mountMinimap(el, store);
    map.update(store.getState(), computeAstronomy(354.44, 23.5));
    el.querySelector<HTMLButtonElement>('[data-camera-mode="orbit"]')?.click();
    expect(store.getState().cameraMode).toBe('orbit');
    map.dispose();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui.test.ts`
Expected: FAIL because UI modules do not exist.

- [ ] **Step 3: Implement `src/ui/scrubber.ts`, `src/ui/minimap.ts`, `src/ui/cityPanel.ts`, `src/ui/controls.ts`, and `src/ui/whyDrawer.ts`**

- `src/ui/scrubber.ts`: Play/Pause button (`aria-label`), Jan-Dec track (`touch-action: none`) with month ticks, 4 clickable solstice/equinox snap buttons (`Mar 20`, `Jun 21`, `Sep 22`, `Dec 21`), draggable thumb with `role="slider"`, `tabindex="0"`, `aria-valuemin="0"`, `aria-valuemax="364"`, `aria-valuenow`, `aria-valuetext`, pointer capture dragging (`snap: true`), and keyboard support (`ArrowLeft`/`ArrowRight` ±1d, `Shift+Arrow` ±7d, `PageUp`/`PageDown` `jumpToSnap(1/-1)`, `Home` -> `0`, `End` -> `364`).
- `src/ui/minimap.ts`: Interactive top-down SVG (`viewBox="0 0 156 156"`, `touch-action: none`) with glowing Sun center, orbital ring, 4 labeled dots (`Mar`, `Jun`, `Sep`, `Dec`), Earth dot with fixed-direction axis arrow (proving axial parallelism), subtle rotating camera sightline wedge in Earth view, pointer drag/click converting angle to `dayOfYear` (inverse of `getEclipticLongitudeDeg` or binary search in 12 iterations), plus `Earth | Orbit` camera pill (disabled in 2D mode with tooltip `"Orbit camera requires 3D"`).
- `src/ui/cityPanel.ts`: Three `<button>` cards (`data-city-card="melbourne|london|jakarta"`) displaying city name + region pill (`South`, `North`, `Tropical`), live formatted daylight (`14h 38m`) with 24h daylight/night proportion bar, noon sun elevation (`75.7°`) with mini SVG elevation arc, and season badge. Numbers use `.tabular-nums`. Clicking selects the city and invokes `onFocusCity`.
- `src/ui/controls.ts`:
  - Top bar: `"Break the tilt"` segmented radio/button group (`0°`, `23.5°`, `45°` with `data-tilt`), `"Climate bands"` toggle button (`aria-pressed`), and unobtrusive `2D / 3D` toggle (disabled if `!state.webglAvailable`).
  - Stage HUD: hemisphere lean badge (`astronomy.hemisphereLean`) + 1-line dynamic takeaway (`astronomy.takeaway`).
  - Climate legend: renders swatches from `astronomy.climateBands` with range labels formatted as `${b.minLat}°-${b.maxLat}°`, matching Subtropical's diagonal hatch + gold swatch at `23.5°` and `0°`, and marking Subtropical & Temperate as `"Squeezed out at 45°"` when `tiltDeg === 45`.
  - Live region: `aria-live="polite"` updating only when `tiltDeg`, `activeSnap`, `cameraMode`, or `renderMode` changes (never during continuous dragging).
- `src/ui/whyDrawer.ts`: Slide-over panel (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`), collapsed by default; binds a click listener on `triggerEl` to toggle `store.setWhyOpen(!store.getState().whyOpen)` and syncs `aria-expanded`. Closes on close button, backdrop click, or `Escape`, restoring focus to `triggerEl`. Concise 3-section content (plain PM/Consultant copy, zero em dashes):
  1. **User goal:** Correct the distance-vs-tilt misconception in under 10 seconds with hands-on "Break the tilt" experimentation and opposite-hemisphere comparison (Melbourne, London, Jakarta).
  2. **V1 scope trade-offs:** Built (3D tilted Earth + synced minimap, Jan-Dec scrubber with snaps, dynamic climate bands, 3 contrasting cities, 0°/23.5°/45° toggle, 2D SVG fallback) vs cut on purpose (custom city search, photorealistic textures, live hourly timezones, backend/analytics).
  3. **Performance budget:** `<= 35 KB` gzipped initial 2D shell, `<= 200 KB` gzipped total JS with lazy Three.js, zero external image downloads, `< 1.5s` 4G LCP target, geometric daylight model (omits atmospheric refraction so `0°` tilt and equinoxes align cleanly at `12h 00m`), automatic 2D fallback on WebGL failure or reduced-motion.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/ui.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/scrubber.ts src/ui/minimap.ts src/ui/cityPanel.ts src/ui/controls.ts src/ui/whyDrawer.ts tests/ui.test.ts
git commit -m "feat: add accessible scrubber, minimap, city cards, controls, and why drawer"
```

---

### Task 7: App Shell, Responsive Styling & Progressive 2D-to-3D Boot Wiring

**Files:**
- Create: `index.html`
- Create: `src/styles.css`
- Create: `src/main.ts`
- Test: `tests/boot.test.ts`

**Interfaces:**
- Consumes: `createStore` from `src/engine/store.ts`; `computeAstronomy` from `src/engine/astronomy.ts`; `detectCapabilities`, `watchReducedMotion` from `src/engine/capabilities.ts`; `EarthRenderer` from `src/renderers/types.ts`; `createSvg2dRenderer` from `src/renderers/svg2d.ts`; lazy `import('./renderers/webgl3d/EarthScene')`; all UI mount functions from `src/ui/*`.
- Produces:
  - `src/main.ts`:
    - `export interface BootDeps { load3dRenderer?: () => Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>; capabilities?: CapabilitySnapshot; }`
    - `export function bootApp(root: HTMLElement, deps?: BootDeps): { store: AppStore; dispose: () => void }`

- [ ] **Step 1: Write failing test in `tests/boot.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';
import { bootApp } from '../src/main';
import type { EarthRenderer } from '../src/renderers/types';

function makeShellRoot(): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = `
    <header><div id="top-controls"></div><button id="why-trigger" type="button">Why I built this</button></header>
    <main>
      <section id="stage"><div id="stage-2d"></div><div id="stage-3d"></div><div id="stage-hud"></div><div id="band-legend"></div></section>
      <aside><div id="minimap-slot"></div><div id="city-panel"></div></aside>
    </main>
    <footer id="scrubber-slot"></footer>
    <div id="why-drawer-slot"></div>
    <div id="live-region" aria-live="polite"></div>
  `;
  return root;
}

describe('progressive 2D-to-3D boot controller', () => {
  it('mounts 2D immediately and hands off latest mid-load state to lazy 3D (Review Focus #2)', async () => {
    let resolve3d!: (fn: () => EarthRenderer) => void;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(() => new Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>((r) => { resolve3d = r; }));

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    // Instant 2D mount on first paint
    expect(root.querySelector('#stage-2d svg[data-renderer="2d"]')).not.toBeNull();

    // User interacts before 3D chunk resolves
    app.store.setTilt(45);
    app.store.setDayOfYear(171.08);

    resolve3d(() => mock3d);
    await Promise.resolve();
    await Promise.resolve();

    expect(mock3d.mount).toHaveBeenCalledTimes(1);
    const [handedState] = (mock3d.update as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(handedState.tiltDeg).toBe(45);
    expect(handedState.dayOfYear).toBe(171.08);
    app.dispose();
  });

  it('never downloads 3D chunk when reducedMotion is true (Review Focus #4)', () => {
    const load3dRenderer = vi.fn();
    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: true, initialRenderMode: '2d' },
    });
    expect(load3dRenderer).not.toHaveBeenCalled();
    expect(app.store.getState().renderMode).toBe('2d');
    app.dispose();
  });

  it('cancels pending 3D swap if user switches to 2D mid-load (Review Focus #2)', async () => {
    let resolve3d!: (fn: () => EarthRenderer) => void;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(() => new Promise<(opts: { onContextLost?: () => void }) => EarthRenderer>((r) => { resolve3d = r; }));

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });

    app.store.setRenderMode('2d');
    resolve3d(() => mock3d);
    await Promise.resolve();
    await Promise.resolve();

    expect(mock3d.mount).not.toHaveBeenCalled();
    app.dispose();
  });

  it('recovers cleanly to 2D SVG if WebGL context is lost at runtime (Review Focus #4)', async () => {
    let triggerLost: (() => void) | undefined;
    const mock3d: EarthRenderer = { mount: vi.fn(), update: vi.fn(), focusCity: vi.fn(), dispose: vi.fn() };
    const load3dRenderer = vi.fn(async () => (opts: { onContextLost?: () => void }) => {
      triggerLost = opts.onContextLost;
      return mock3d;
    });

    const root = makeShellRoot();
    const app = bootApp(root, {
      load3dRenderer,
      capabilities: { webglAvailable: true, reducedMotion: false, initialRenderMode: '3d' },
    });
    await Promise.resolve();
    await Promise.resolve();

    triggerLost?.();
    expect(app.store.getState().renderMode).toBe('2d');
    expect(app.store.getState().webglAvailable).toBe(false);
    expect(mock3d.dispose).toHaveBeenCalled();
    app.dispose();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/boot.test.ts`
Expected: FAIL because `src/main.ts` does not exist.

- [ ] **Step 3: Create `index.html`, `src/styles.css`, and `src/main.ts`**

- `index.html`: Clean semantic page with viewport meta, title `Earth Seasons: Interactive Axial Tilt Explorer`, fixed skeleton layout containers (`#top-controls`, `#why-trigger`, `#stage`, `#stage-2d`, `#stage-3d`, `#stage-hud`, `#band-legend`, `#minimap-slot`, `#city-panel`, `#scrubber-slot`, `#why-drawer-slot`, `#live-region`), loading `<script type="module" src="/src/main.ts">`.
- `src/styles.css`:
  - Deep navy space theme (`#0b1020` canvas, `#131b31` elevated cards, `#e8eefc` text, warm amber `#fbbf24` solar accents, coral `#f97316` / gold `#eab308` / teal `#14b8a6` / ice `#93c5fd` band tokens).
  - Desktop (`>= 768px`): single-viewport CSS grid (`height: 100dvh; overflow: hidden`) matching the approved layout sketch (top bar, main 3D/2D stage + right sidebar with minimap & 3 city cards, bottom scrubber bar).
  - Mobile (`< 768px`): vertical flow, stage capped at `min(48vh, 380px)`, zero horizontal overflow (`overflow-x: clip`, `min-width: 0` on all grid/flex children), `min-height: 44px; min-width: 44px` touch targets on controls, `touch-action: none` on scrubber track and minimap SVG, and flexible wrapping on city season badges so `"Winter (Polar night)"` never overflows `375px`.
  - `.tabular-nums { font-variant-numeric: tabular-nums; }`, visible `:focus-visible` `2px solid #fbbf24` rings, 200ms opacity crossfade class `.stage-3d-ready`, and `@media (prefers-reduced-motion: reduce)` disabling all CSS transitions/animations.
- `src/main.ts`:
  - `bootApp(root, deps)` detects capabilities (or uses injected `deps.capabilities`), creates store, mounts `createSvg2dRenderer()` immediately into `#stage-2d`, mounts all 5 UI components, wires `watchReducedMotion`, and runs playback `requestAnimationFrame` loop only when `isPlaying && !reducedMotion`.
  - When `renderMode === '3d'`, lazily calls `load3dRenderer` (default `() => import('./renderers/webgl3d/EarthScene').then((m) => m.createWebgl3dRenderer)`). Before mounting, verifies the app is still in `'3d'` mode and not disposed; mounts 3D with the live `store.getState()`, applies `.stage-3d-ready` for the 200ms crossfade, and pauses 2D SVG updates while 3D is active. If `onContextLost` fires or dynamic import rejects, disposes 3D cleanly and reverts store to `webglAvailable: false, renderMode: '2d'`.
  - Auto-bootstraps on `#app` only when running in the browser (`if (typeof document !== 'undefined' && document.getElementById('app'))`).

- [ ] **Step 4: Run tests and typecheck**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 TypeScript errors; all tests across all 7 test suites pass.

- [ ] **Step 5: Commit**

```bash
git add index.html src/styles.css src/main.ts tests/boot.test.ts
git commit -m "feat: wire responsive shell and progressive 2D-to-3D boot"
```

---

### Task 8: Performance Budget Enforcement, Accessibility & Mobile Verification

**Files:**
- Create: `scripts/check-budget.mjs`

**Interfaces:**
- Consumes: Production Vite bundle in `dist/assets/*.js`, `dist/assets/*.css`, and `index.html`.
- Produces: Executable budget gate script (`npm run check:budget`) exiting `0` when all budgets pass and non-zero with exact byte counts on violation.

- [ ] **Step 1: Create `scripts/check-budget.mjs`**

Read `dist/index.html` to identify the entry JS file and measure every `.js` file in `dist/assets/` with Node's `zlib.gzipSync`:
- Assert entry shell chunk gzip size `<= 35 * 1024` bytes (`35 KB`).
- Assert sum of all `.js` chunks gzip size `<= 200 * 1024` bytes (`200 KB`).
- Assert zero `.png`, `.jpg`, `.jpeg`, `.webp`, or `.ktx2` texture files exist in `dist/assets/`.
- Print a clear size breakdown table (entry shell KB, lazy 3D chunk KB, total JS KB) and exit `1` if any budget is exceeded.

- [ ] **Step 2: Run full build, tests, typecheck, and bundle budget gate**

Run: `npm run typecheck && npm test && npm run build && npm run check:budget`
Expected:
- Typecheck passes with 0 errors.
- All Vitest suites pass.
- Vite emits separate entry shell and lazy `EarthScene` Three.js chunk.
- `check:budget` prints entry shell `<= 35 KB` gzip, total JS `<= 200 KB` gzip, 0 image textures, and exits `0`.

- [ ] **Step 3: Run manual/browser verification checklist on `npm run preview`**

Verify every user-facing behavior against the spec in a real browser:
1. **Default load (`Dec 21`, `23.5°`):** Melbourne reads `14h 38m / 75.7° / Summer`, London reads `7h 35m / 15.0° / Winter`, Jakarta reads `12h 22m / 72.7° / Wet season`. Progressive 2D-to-3D upgrade shows no layout shift (`CLS = 0`).
2. **Scrubber + snaps + minimap:** Dragging Jan-Dec smoothly moves Earth and snaps within `±3` days of Mar 20, Jun 21, Sep 22, Dec 21. Dragging the top-down orbit minimap stays in lockstep, and `Earth | Orbit` transitions cleanly.
3. **Break the tilt (`0°` / `23.5°` / `45°`):**
   - `0°`: All 3 cities read `12h 00m / No seasons`; Subtropical stays visually distinct as a muted static band with dotted `±35°` boundary.
   - `23.5°`: Tropical (coral), Subtropical (gold + hatch + dotted `±35°`), and Temperate (teal) are clearly distinct on both 3D globe and 2D SVG.
   - `45°`: Tropics and Polar Circles collide on dashed `±45°`; Subtropical and Temperate show `"Squeezed out at 45°"` in legend; London hits `24h 00m (Midnight sun)` on Jun 21 and `0h 00m (Polar night)` on Dec 21.
4. **Keyboard & reduced-motion hygiene:** Tab through every control verifying `:focus-visible` rings; operate scrubber via `ArrowLeft`/`ArrowRight`, `Shift+Arrow`, `PageUp`/`PageDown`, `Home`/`End`; open and `Escape`-close `"Why I built this"` verifying focus returns to trigger; emulate `prefers-reduced-motion: reduce` and confirm Network tab never requests the lazy Three.js chunk.
5. **Mobile portrait check (`375x812`, Review Focus #5):** Confirm `document.documentElement.scrollWidth <= window.innerWidth` on `23.5°`, `45°` (`"Winter (Polar night)"`), and with `"Why I built this"` open; confirm touch targets `>= 44px` and dragging scrubber/minimap does not scroll the page.

- [ ] **Step 4: Commit budget script**

```bash
git add scripts/check-budget.mjs
git commit -m "chore: add bundle and asset budget verification script"
```
