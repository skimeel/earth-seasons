# Earth Seasons V2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade Earth Seasons V1 on `feat/v2-realistic-globe` with (1) lazy WebP NASA Blue Marble + Black Marble night-lights shader and updated budget gate, (2) offline ~300-city search with a 4-pin cap, and (3) `utcHours`-coupled globe rotation with live IANA city clocks.

**Architecture:** Extends V1's pure TypeScript engine, store, and dual-renderer setup cleanly. `src/data/worldCities.ts` supplies ~300 compact offline cities with IANA timezones; `src/engine/astronomy.ts` adds live solar elevation, IANA clock formatting, and hemisphere-aware tropical seasons; `src/renderers/webgl3d/EarthScene.ts` adds a custom day/night terminator `ShaderMaterial` that lazily loads local WebP textures after 3D mounts while preserving instant stylized 3D and 2D SVG boot; `src/ui/` adds an accessible city search combobox and a `00:00-24:00 UTC` clock slider.

**Tech Stack:** Vite, Vanilla TypeScript (strict), Three.js (lazy chunk + custom GLSL day/night shader), browser `Intl.DateTimeFormat`, local WebP textures (`public/textures/`), Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-23-earth-seasons-v2-design.md`

## Global Constraints

- **Updated bundle & asset budget:** Entry shell JS `<= 35 KB` gzip (lvl 9); total JS `<= 215 KB` gzip (lvl 9); lazy WebP textures in `dist/textures/*.webp` `<= 320 KB` combined raw; `0` `.png`/`.jpg`/`.jpeg`/`.gif`/`.bmp` files in `dist/`; `0` `<link rel="preload">` references to `/textures/` in `dist/index.html`.
- **Default V2 initial state:** `dayOfYear = 354.44` (Dec 21), `tiltDeg = 23.5`, `utcHours = 2.0` (`02:00 UTC`), `liveClock = false`, `globeStyle = 'satellite'`, `pinnedCityIds = ['melbourne', 'london', 'jakarta']`, `showClimateBands = true`, `cameraMode = 'earth'`, `isPlaying = false`.
- **Zero LCP/fallback regression:** Instant 2D SVG mounts on first paint; lazy WebP textures are NEVER fetched when `renderMode === '2d'` or `reducedMotion === true` at boot.
- **4-pin city cap:** Minimum `1` pinned city, maximum `4` pinned cities, 1-click Reset back to Melbourne, London, Jakarta.
- **IANA clock accuracy:** Format wall-clock times with built-in `Intl.DateTimeFormat` for the scrubbed `dayOfYear` + `utcHours` (reflecting seasonal DST) with graceful fallback if a timezone ID is unsupported.
- **Hallmark, Mobile-Native & copy hygiene:** Zero literal colors or `font-family` outside `:root`, zero `transition: all`, zero `text-transform: uppercase`, zero em dashes or middle dots in rendered copy, `overflow-x: clip`, `100dvh`, `>= 44x44px` mobile hit targets, `touch-action: none` on date/UTC sliders and minimap, `@media (hover: hover)` hover guards.

## Review Focus

1. **UTC wraparound (`23:45 -> 00:00`) & DST transitions across `dayOfYear`:** Stepping `utcHours` past `24` or below `0` must wrap modulo `24` cleanly, and scrubbing `dayOfYear` between Dec and Jun must flip Melbourne (`AEDT` <-> `AEST`) and London (`GMT` <-> `BST`) automatically without throwing on any of the ~300 IANA zones. (Pinned in Task 1 and Task 2)
2. **4-pin cap & dynamic renderer pin synchronization (`svg2d` + `EarthScene`):** Adding a 4th city, removing a pinned city down to 1, or clicking Reset must immediately update city pins and slot colors in both `svg2d.ts` and `EarthScene.ts` without leaking Three.js meshes/geometries or leaving orphaned pins. (Pinned in Task 2, Task 4, and Task 5)
3. **WebP texture load failure & rapid `Stylized | Satellite` / `2D | 3D` switching:** If `/textures/earth-day.webp` or `earth-night.webp` 404s, fails to decode, or resolves after `EarthScene.dispose()` / switching to `2D` or `Stylized`, the app must dispose late-arriving textures cleanly and fall back silently to stylized 3D with zero console crashes. (Pinned in Task 4)
4. **Night-side city focus preserves truthful `utcHours`:** Clicking a city currently on the dark hemisphere (e.g. London at `02:00 UTC`) must rotate the 3D Earth-view camera azimuth around Earth to face that city's live 3D coordinates rather than modifying `utcHours`, so Black Marble city lights appear under the pin and all city clocks stay accurate. (Pinned in Task 3 and Task 4)
5. **Mobile `375x812` layout with 4 pinned cities, search dropdown & UTC slider:** Opening the offline combobox dropdown, pinning 4 cities (including long names like `"Buenos Aires"` or `"Winter (Polar night)"`), and dragging the UTC slider at `375x812` must produce zero horizontal overflow (`scrollWidth <= 375`) and `>= 44px` tap targets. (Pinned in Task 5 and Task 6)

## File Structure (New & Modified vs V1)

```text
earth-seasons/
├── public/textures/
│   ├── earth-day.webp                    # New: 2048x1024 NASA Blue Marble day map (<= 180 KB)
│   └── earth-night.webp                  # New: 2048x1024 NASA Black Marble night lights (<= 140 KB)
├── scripts/
│   └── check-budget.mjs                  # Modify: allow <= 320 KB lazy WebP in dist/textures/, JS <= 215 KB, block preload
├── src/
│   ├── types.ts                          # Modify: CityId=string, country/ianaTz, GlobeStyle, utcHours, liveClock, pinnedCityIds, live clock fields
│   ├── data/
│   │   ├── cities.ts                     # Modify: re-export DEFAULT_CITY_IDS + default 3 cities from worldCities.ts
│   │   └── worldCities.ts                # New: compact ~300-city offline catalog + searchCities(query, limit)
│   ├── engine/
│   │   ├── astronomy.ts                  # Modify: dynamic pinnedCities param, utcHours live solar alt + Day/Twilight/Night + IANA clock formatter + N/S/Equatorial tropics
│   │   └── store.ts                      # Modify: utcHours, liveClock, globeStyle, pinnedCityIds (cap 4 / min 1 / reset)
│   ├── renderers/
│   │   ├── svg2d.ts                      # Modify: render dynamic 1..4 pinned cities with 4 slot color tokens
│   │   └── webgl3d/
│   │       ├── cameraMath.ts             # Modify: add getUtcSpinRad(eclipticLonDeg, utcHours) & getCameraAzimuthOffsetForCity(...)
│   │       ├── earthShader.ts            # New: custom GLSL day/night terminator + Black Marble lights ShaderMaterial factory
│   │       └── EarthScene.ts             # Modify: utcHours-coupled spin, camera-azimuth city focus, dynamic 1..4 pins, lazy WebP load + Stylized|Satellite toggle
│   ├── ui/
│   │   ├── citySearch.ts                 # New: accessible offline 300-city combobox + 4-pin counter + Reset button
│   │   ├── timeControl.ts                # New: accessible 00:00-24:00 UTC slider + "Live now" button
│   │   ├── cityPanel.ts                  # Modify: render 1..4 dynamic cards with live IANA clock, Day/Night badge, and Remove button
│   │   ├── controls.ts                   # Modify: add Stylized|Satellite toggle in top bar
│   │   └── whyDrawer.ts                  # Modify: add V2 notes & NASA Visible Earth / Black Marble attribution
│   ├── main.ts                           # Modify: mount citySearch + timeControl, 30s live-clock timer, pass dynamic pinned cities & utcHours
│   └── styles.css                        # Modify: add combobox, UTC slider, 4th pin token, live clock & Satellite toggle styles
├── index.html                            # Modify: add #city-search-slot and #time-control-slot mount containers
└── tests/
    ├── worldCities.test.ts               # New: catalog size (~300), valid coords/IANA timezones, diacritic-insensitive search ranking
    ├── astronomy.test.ts                 # Modify: utcHours solar alt, IANA DST clocks (Dec vs Jun), N/S/Equatorial tropics, dynamic cities
    ├── store.test.ts                     # Modify: utcHours wrap, liveClock auto-disengage, globeStyle, 4-pin cap / min-1 / reset
    ├── earthScene.math.test.ts           # Modify: getUtcSpinRad solar-noon alignment & night-side camera azimuth city focus
    ├── svg2d.test.ts                     # Modify: 1..4 dynamic pins rendering
    ├── ui.test.ts                        # Modify: citySearch combobox keyboard/4-pin cap, timeControl slider/Live now, Satellite toggle, remove city
    └── boot.test.ts                      # Modify: liveClock interval cleanup and V2 slot boot
```

---

### Task 1: Offline 300-City Catalog, Dynamic Types & Live Clock Astronomy Engine

**Files:**
- Modify: `src/types.ts`
- Create: `src/data/worldCities.ts`
- Modify: `src/data/cities.ts`
- Modify: `src/engine/astronomy.ts`
- Create: `tests/worldCities.test.ts`
- Modify: `tests/astronomy.test.ts`

**Interfaces:**
- Consumes: V1 `src/types.ts`, `src/engine/astronomy.ts`.
- Produces:
  - `src/types.ts`:
    - `export type CityId = string;`
    - `export type GlobeStyle = 'satellite' | 'stylized';`
    - `export type DaylightPhase = 'day' | 'twilight' | 'night';`
    - `CityConfig` adds `country: string; ianaTz: string;`
    - `CitySnapshot` adds `localTimeFormatted: string; timeZoneShort: string; currentSunAltDeg: number; daylightPhase: DaylightPhase;`
    - `AstronomySnapshot` adds `utcHours: number; utcFormatted: string;`
    - `AppState` adds `utcHours: number; liveClock: boolean; globeStyle: GlobeStyle; pinnedCityIds: readonly CityId[];`
  - `src/data/worldCities.ts`:
    - `export const DEFAULT_PINNED_CITY_IDS: readonly CityId[] = ['melbourne', 'london', 'jakarta'];`
    - `export const WORLD_CITIES: readonly CityConfig[]` (>= 280 and <= 340 unique cities)
    - `export function getCityById(id: CityId): CityConfig | undefined`
    - `export function searchCities(query: string, limit?: number): CityConfig[]`
  - `src/engine/astronomy.ts`:
    - `export const DEFAULT_UTC_HOURS = 2.0;`
    - `export function normalizeUtcHours(hours: number): number`
    - `export function formatUtcHours(utcHours: number): string`
    - `export function getLiveSolarElevationDeg(latDeg: number, lonDeg: number, declinationDeg: number, utcHours: number): number`
    - `export function getDaylightPhase(sunAltDeg: number): DaylightPhase`
    - `export function formatCityLocalTime(dayOfYear: number, utcHours: number, ianaTz: string): { time: string; tzShort: string }`
    - `export function computeAstronomy(dayOfYear: number, tiltDeg: TiltAngle, utcHours?: number, cities?: readonly CityConfig[]): AstronomySnapshot` (defaults `utcHours = DEFAULT_UTC_HOURS`, `cities = CITIES` so all existing V1 tests stay 100% compatible!)

- [ ] **Step 1: Write failing tests in `tests/worldCities.test.ts` and extend `tests/astronomy.test.ts`**

In `tests/worldCities.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_PINNED_CITY_IDS, getCityById, searchCities, WORLD_CITIES } from '../src/data/worldCities';

describe('offline world cities catalog', () => {
  it('contains ~300 unique cities with valid coordinates and valid IANA timezones', () => {
    expect(WORLD_CITIES.length).toBeGreaterThanOrEqual(280);
    expect(WORLD_CITIES.length).toBeLessThanOrEqual(340);
    const ids = new Set(WORLD_CITIES.map((c) => c.id));
    expect(ids.size).toBe(WORLD_CITIES.length);

    for (const id of DEFAULT_PINNED_CITY_IDS) {
      expect(getCityById(id)).toBeDefined();
    }
    for (const city of WORLD_CITIES) {
      expect(city.lat).toBeGreaterThanOrEqual(-90);
      expect(city.lat).toBeLessThanOrEqual(90);
      expect(city.lon).toBeGreaterThanOrEqual(-180);
      expect(city.lon).toBeLessThanOrEqual(180);
      expect(() => new Intl.DateTimeFormat('en-AU', { timeZone: city.ianaTz })).not.toThrow();
    }
  });

  it('supports diacritic-insensitive search and ranks city prefix matches ahead of country matches', () => {
    const sao = searchCities('sao paulo');
    expect(sao[0]?.id).toBe('sao-paulo');

    const tok = searchCities('tok');
    expect(tok[0]?.id).toBe('tokyo');

    const jp = searchCities('japan', 10);
    expect(jp.some((c) => c.id === 'tokyo')).toBe(true);
  });
});
```

In `tests/astronomy.test.ts`, add tests covering:
- `normalizeUtcHours` wraps `-0.25 -> 23.75` and `24.5 -> 0.5` cleanly (Review Focus #1).
- `formatCityLocalTime` reflects seasonal DST: Melbourne on Dec 21 at `02:00 UTC` returns `13:00` (`AEDT`/`GMT+11`), and on Jun 21 at `02:00 UTC` returns `12:00` (`AEST`/`GMT+10`); London on Dec 21 at `12:00 UTC` returns `12:00` (`GMT`), and on Jun 21 at `12:00 UTC` returns `13:00` (`BST`/`GMT+1`).
- `getLiveSolarElevationDeg` at Dec 21, `02:00 UTC`: Melbourne (`-37.81, 144.96`) is `day` (`> 65°`), Jakarta (`-6.21, 106.85`) is `day` (`> 35°`), London (`51.51, -0.13`) is `night` (`< -40°`).
- Hemisphere-aware tropical seasons: Bangkok (`+13.75° N`) shows `Wet season` on Jun 21 and `Dry season` on Dec 21 (opposite Jakarta); Singapore (`+1.35° N`) shows `Equatorial`.

- [ ] **Step 2: Run tests to verify RED**

Run: `npx vitest run tests/worldCities.test.ts tests/astronomy.test.ts`
Expected: FAIL because `worldCities.ts` and new astronomy exports do not exist.

- [ ] **Step 3: Implement `src/types.ts`, `src/data/worldCities.ts`, `src/data/cities.ts`, and `src/engine/astronomy.ts`**

- Keep `WORLD_CITIES` stored as a compact tuple literal `[id, name, country, lat, lon, ianaTz]` (~300 globally distributed real cities, including Melbourne, London, Jakarta, Tokyo, Sydney, Auckland, Singapore, Bangkok, Mumbai, Cairo, Nairobi, Cape Town, Reykjavik, Tromso, Svalbard/Longyearbyen, New York, San Francisco, São Paulo, Buenos Aires, Ushuaia, Quito, Honolulu, Anchorage, etc.) hydrated once into `CityConfig[]` (`regionLabel`: `|lat| <= 23.5 ? 'Tropical' : lat >= 0 ? 'North' : 'South'`).
- Cache `Intl.DateTimeFormat` instances in a `Map<string, Intl.DateTimeFormat>` keyed by `ianaTz` so 60 fps scrubbing allocates zero formatters.
- Keep `computeAstronomy(dayOfYear, tiltDeg, utcHours = DEFAULT_UTC_HOURS, cities = CITIES)` backwards-compatible with V1 call sites.

- [ ] **Step 4: Run tests and typecheck to verify GREEN**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 TypeScript errors; all V1 + V2 tests pass.

---

### Task 2: Store Upgrades (`utcHours`, `liveClock`, `globeStyle`, 4-Pin Cap)

**Files:**
- Modify: `src/engine/store.ts`
- Modify: `tests/store.test.ts`

**Interfaces:**
- Consumes: `GlobeStyle`, `CityId` from `src/types.ts`; `DEFAULT_UTC_HOURS`, `normalizeUtcHours` from `src/engine/astronomy.ts`; `DEFAULT_PINNED_CITY_IDS`, `getCityById` from `src/data/worldCities.ts`.
- Produces:
  - `export const MAX_PINNED_CITIES = 4;`
  - `export const MIN_PINNED_CITIES = 1;`
  - New `AppStore` methods:
    - `setUtcHours(hours: number): void` (wraps modulo 24, sets `liveClock: false`)
    - `stepUtcHours(deltaHours: number): void` (wraps modulo 24, sets `liveClock: false`)
    - `setLiveClock(enabled: boolean, now?: Date): void` (when enabled, syncs `dayOfYear` and `utcHours` from `now ?? new Date()` and sets `isPlaying: false`)
    - `syncLiveClockTick(now?: Date): void` (updates `dayOfYear` + `utcHours` only when `state.liveClock` is `true`)
    - `setGlobeStyle(style: GlobeStyle): void`
    - `addPinnedCity(cityId: CityId): boolean` (returns `true` if added; rejects unknown IDs, duplicates, or `length >= 4`)
    - `removePinnedCity(cityId: CityId): boolean` (returns `true` if removed; rejects if `length <= 1`; clears `selectedCity` if removed)
    - `resetPinnedCities(): void` (restores `['melbourne', 'london', 'jakarta']`)
  - Manual date changes (`setDayOfYear`, `stepDayOfYear`, `jumpToSnap`, `setPlaying(true)`) automatically set `liveClock: false`.

- [ ] **Step 1: Write failing tests in `tests/store.test.ts`**

Test:
- Default state includes `utcHours: 2`, `liveClock: false`, `globeStyle: 'satellite'`, `pinnedCityIds: ['melbourne', 'london', 'jakarta']`.
- `stepUtcHours` wraps across `0 <-> 24` cleanly and turns off `liveClock` (Review Focus #1).
- `setLiveClock(true, new Date('2026-06-21T14:30:00Z'))` syncs `dayOfYear` (Jun 21) and `utcHours` (`14.5`) and pauses `isPlaying`; scrubbing date turns `liveClock` back to `false`.
- `addPinnedCity` caps at 4 cities, rejects duplicates/unknown IDs; `removePinnedCity` stops at 1 city minimum and clears `selectedCity` when removing the selected city; `resetPinnedCities` restores the default 3 (Review Focus #2).

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/store.test.ts`
Expected: FAIL because new store methods do not exist.

- [ ] **Step 3: Implement updates in `src/engine/store.ts`**

Implement all new methods atomically using `setState`, keeping V1 methods and invariants intact.

- [ ] **Step 4: Run tests and typecheck to verify GREEN**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 TypeScript errors; all tests pass.

---

### Task 3: `utcHours`-Coupled 3D Spin & Night-Side Camera Focus Math

**Files:**
- Modify: `src/renderers/webgl3d/cameraMath.ts`
- Modify: `tests/earthScene.math.test.ts`

**Interfaces:**
- Consumes: V1 `cameraMath.ts` exports.
- Produces:
  - `export function getUtcSpinRad(eclipticLonDeg: number, utcHours: number): number`
  - `export function getCityFocusCameraAzimuthOffset(cityLonDeg: number, utcHours: number): number` (computes the Earth-view camera `azimuthOffsetRad` needed to face a city's live 3D longitude at `utcHours` without altering Earth's clock!)

- [ ] **Step 1: Write failing tests in `tests/earthScene.math.test.ts`**

Test:
- `getUtcSpinRad(90, 12)` places Greenwich (`lon = 0°`) directly facing the Sun `(-1, 0, 0)` (dot product `=== 1`!).
- `getUtcSpinRad(270, 2.333)` places Melbourne (`lon = 145° E`) directly facing the Sun `(+1, 0, 0)` (dot product `> 0.999`!).
- Increasing `utcHours` from `2` to `3` increases `getUtcSpinRad` by `+15°` (west-to-east rotation).
- `getCityFocusCameraAzimuthOffset` places both a sunlit city (Melbourne at `02:00 UTC`) AND a night-side city (London at `02:00 UTC`) squarely in front of the Sun-relative camera (dot product between rotated city horizontal vector and camera-from-Earth vector `> 0.99`, Review Focus #4!).

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/earthScene.math.test.ts`
Expected: FAIL because `getUtcSpinRad` and `getCityFocusCameraAzimuthOffset` do not exist.

- [ ] **Step 3: Implement `getUtcSpinRad` and `getCityFocusCameraAzimuthOffset` in `src/renderers/webgl3d/cameraMath.ts`**

- `getUtcSpinRad(eclipticLonDeg, utcHours)`:
  ```ts
  const subsolarLonDeg = (12 - utcHours) * 15;
  const rawRad = (eclipticLonDeg + 90 - subsolarLonDeg) * DEG_TO_RAD;
  return Math.atan2(Math.sin(rawRad), Math.cos(rawRad));
  ```
- `getCityFocusCameraAzimuthOffset(cityLonDeg, utcHours)`:
  ```ts
  const hourAngleDeg = cityLonDeg + (utcHours - 12) * 15;
  const rawRad = (hourAngleDeg - 90) * DEG_TO_RAD;
  return Math.atan2(Math.sin(rawRad), Math.cos(rawRad));
  ```
  (Verified: at `angle = eclipticLonRad + azimuthOffsetRad`, the camera horizontal unit vector `(-cos(angle), 0, sin(angle))` equals the rotated city horizontal vector `(-sin(lambda + H), 0, -cos(lambda + H))` for every `(eclipticLonDeg, cityLonDeg, utcHours)`.)

- [ ] **Step 4: Run tests and typecheck to verify GREEN**

Run: `npx tsc --noEmit && npx vitest run tests/earthScene.math.test.ts`
Expected: PASS.

---

### Task 4: Lazy WebP NASA Textures, Day/Night Shader, Dynamic Pins & Updated Budget Gate

**Files:**
- Create: `public/textures/earth-day.webp` (public-domain NASA Blue Marble `2048x1024`, `<= 180 KB`)
- Create: `public/textures/earth-night.webp` (public-domain NASA Black Marble `2048x1024`, `<= 140 KB`)
- Create: `src/renderers/webgl3d/earthShader.ts`
- Modify: `src/renderers/webgl3d/EarthScene.ts`
- Modify: `src/renderers/svg2d.ts`
- Modify: `scripts/check-budget.mjs`
- Modify: `tests/svg2d.test.ts`
- Modify: `tests/earthScene.math.test.ts`

**Interfaces:**
- Consumes: `getUtcSpinRad`, `getCityFocusCameraAzimuthOffset` from `cameraMath.ts`; `AppState.globeStyle`, `AppState.utcHours`, `AppState.pinnedCityIds`, `AstronomySnapshot.cities`.
- Produces:
  - `src/renderers/webgl3d/earthShader.ts`:
    - `export interface SatelliteEarthMaterial { material: ShaderMaterial; setSunDirection(dir: Vec3): void; setTextures(dayTex: Texture, nightTex: Texture): void; dispose(): void; }`
    - `export function createSatelliteEarthMaterial(): SatelliteEarthMaterial`
  - `scripts/check-budget.mjs`: enforces `<= 35 KB` entry shell JS gzip, `<= 215 KB` total JS gzip, `<= 320 KB` combined raw `.webp` in `dist/textures/`, `0` forbidden `.png`/`.jpg`/`.jpeg`/`.gif`/`.bmp` files, and `0` `<link rel="preload">` references to `/textures/` in `dist/index.html`.

- [ ] **Step 1: Source & optimize public-domain NASA Blue Marble + Black Marble into `public/textures/`**

Obtain public-domain NASA Visible Earth Blue Marble (`2048x1024` equirectangular) and NASA Black Marble night lights (`2048x1024` equirectangular), convert to WebP (`cwebp` or Node `sharp`/Python `Pillow` if installed), verify exact dimensions `2048x1024` and combined size `<= 320 KB` raw (`earth-day.webp <= 180 KB`, `earth-night.webp <= 140 KB`). If offline sandbox blocks fetching public-domain NASA assets directly, stop and ask Brian to approve a single `BypassSandbox: true` download command for those two NASA public-domain URLs.

- [ ] **Step 2: Write failing tests in `tests/svg2d.test.ts` and `tests/earthScene.math.test.ts`**

- In `tests/svg2d.test.ts`: verify `svg2d` renders 1, 3, or 4 dynamic pinned cities from `astronomy.cities` (e.g., adding Tokyo as a 4th pin renders 4 `[data-city-pin]` nodes; removing down to Melbourne renders 1; Review Focus #2).
- In `tests/earthScene.math.test.ts`: verify `EarthScene` couples `spinGroup.rotation.y` to `getUtcSpinRad(eclipticLonDeg, state.utcHours)`, updates dynamic pin count cleanly when `pinnedCityIds` changes without leaking geometries/materials, stays cleanly on stylized material if WebP loading fails, and disposes late-loaded textures if `dispose()` ran before load resolved (Review Focus #2 and #3).

- [ ] **Step 3: Implement `earthShader.ts`, update `EarthScene.ts`, `svg2d.ts`, and `scripts/check-budget.mjs`**

- `earthShader.ts`: vertex shader passes `vUv` and normalized world normal `vWorldNormal`; fragment shader computes `ndotl = dot(normalize(vWorldNormal), normalize(uSunDir))`, mixes Blue Marble day (with soft diffuse + subtle limb lighting) across `smoothstep(-0.08, 0.14, ndotl)` into warm twilight rim + deep indigo dark terrain + additive golden Black Marble city lights (`uNightMap`).
- `EarthScene.ts`:
  - Replaces continuous 24s daily spin with `spinGroup.rotation.y = getUtcSpinRad(currentEclipticLonDeg, currentUtcHours)` (smooth 120ms lerp on manual UTC jumps, instant under `reducedMotion`).
  - `focusCity(cityId)` smoothly lerps `userAzimuthOffsetRad` to `getCityFocusCameraAzimuthOffset(city.lon, currentUtcHours)` in `'earth'` mode (never mutating `utcHours`!).
  - Rebuilds/syncs pin group cleanly whenever `pinnedCityIds` signature changes (disposing old pin meshes/materials before swapping; using 4 distinct slot colors matching `:root` tokens).
  - Lazily triggers `TextureLoader` for `/textures/earth-day.webp` and `/textures/earth-night.webp` ONLY after `mount()` when `state.globeStyle === 'satellite'`, guarded against post-`dispose()` resolution and load failure fallback.
- `svg2d.ts`: renders `astronomy.cities` dynamically (1 to 4 pins + latitude tracks + pill widths calculated from name length, matching the 4 slot colors).
- `scripts/check-budget.mjs`: update constants & checks per Global Constraints.

- [ ] **Step 4: Run tests and typecheck to verify GREEN**

Run: `npx tsc --noEmit && npx vitest run`
Expected: PASS.

---

### Task 5: Offline City Search Combobox, UTC Time Control, Dynamic City Cards & V2 Boot Wiring

**Files:**
- Create: `src/ui/citySearch.ts`
- Create: `src/ui/timeControl.ts`
- Modify: `src/ui/cityPanel.ts`
- Modify: `src/ui/controls.ts`
- Modify: `src/ui/whyDrawer.ts`
- Modify: `src/main.ts`
- Modify: `index.html`
- Modify: `src/styles.css`
- Modify: `tests/ui.test.ts`
- Modify: `tests/boot.test.ts`

**Interfaces:**
- Consumes: `searchCities`, `getCityById` from `src/data/worldCities.ts`; V2 `AppStore` actions (`setUtcHours`, `stepUtcHours`, `setLiveClock`, `setGlobeStyle`, `addPinnedCity`, `removePinnedCity`, `resetPinnedCities`).
- Produces:
  - `src/ui/citySearch.ts`: `export function mountCitySearch(container: HTMLElement, store: AppStore): UiComponent`
  - `src/ui/timeControl.ts`: `export function mountTimeControl(container: HTMLElement, store: AppStore): UiComponent`

- [ ] **Step 1: Write failing tests in `tests/ui.test.ts` and `tests/boot.test.ts`**

- In `tests/ui.test.ts`:
  - `citySearch`: typing `"tok"` shows Tokyo in listbox, `ArrowDown` + `Enter` pins Tokyo (4/4), trying to add a 5th city shows cap message and keeps length `4`, clicking `"Reset"` restores Melbourne/London/Jakarta.
  - `cityPanel`: renders 1..4 dynamic cards with live IANA clock (`13:00 AEDT` etc.) and Day/Night status badge; clicking Remove drops a city cleanly; Remove button hides/disables at 1 city remaining.
  - `timeControl`: `role="slider"` supports `ArrowRight` (+15 min), `Shift+ArrowRight` (+1 hr), `ArrowLeft` wrapping `00:00 -> 23:45`, `Home` (`00:00`), `End` (`23:45`), and `"Live now"` toggles `liveClock`.
  - `controls`: `Stylized | Satellite` toggle switches `globeStyle` and disables cleanly in `2D` mode.
- In `tests/boot.test.ts`:
  - Update `makeShellRoot()` with `#city-search-slot` and `#time-control-slot`.
  - Verify `liveClock` sets up a 30s interval and clears it cleanly on `dispose()`.
  - Verify `reducedMotion: true` boot never downloads 3D or WebP textures.

- [ ] **Step 2: Run tests to verify RED**

Run: `npx vitest run tests/ui.test.ts tests/boot.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `citySearch.ts`, `timeControl.ts`, and update `cityPanel.ts`, `controls.ts`, `whyDrawer.ts`, `main.ts`, `index.html`, `styles.css`**

- Keep Hallmark Floor & Mobile-Native rules 100% intact in `src/styles.css` (`:root` tokens only including `--pin-slot-0..3`, zero `transition: all`, zero `text-transform: uppercase`, zero middle dots or em dashes, `overflow-x: clip`, `100dvh`, `>= 44x44px` tap targets on mobile, `touch-action: none` on UTC slider, `@media (hover: hover)`).
- Compact desktop sidebar scroll safety: ensure 4 pinned city cards + minimap + search combobox fit comfortably on `1280x800` (clean scrollable `.city-panel` if needed on shorter viewports without clipping the minimap or scrubber).
- Update `"Why I built this"` drawer with V2 scope choices (lazy WebP Blue Marble + Black Marble vs initial shell budget, offline ~300-city tuple catalog + zero-byte `Intl` IANA clocks, NASA Visible Earth / Earth Observatory public-domain attribution).

- [ ] **Step 4: Run full verification**

Run: `npm run typecheck && npm test && npm run build && npm run check:budget`
Expected: 0 TypeScript errors, all tests pass, budget gate PASS (`<= 35 KB` entry JS, `<= 215 KB` total JS, `<= 320 KB` lazy WebP textures).

---

### Task 6: V2 Browser QA & Design Director Visual Refinement (Desktop + 375x812 Mobile)

**Files:**
- Modify (only if rendered critique finds visual issues): `src/renderers/webgl3d/earthShader.ts`, `src/styles.css`, `src/ui/*`

- [ ] **Step 1: Verify live rendered V2 in browser (`npm run preview`)**

Check across `1280x800` desktop and `375x812` mobile:
1. **Default `Dec 21, 02:00 UTC` Satellite view:** Sunlit Australia/Asia in Blue Marble + glowing European Black Marble night lights under London pin; verify Melbourne `13:00 AEDT` (`Day`), Jakarta `09:00 WIB` (`Day`), London `02:00 GMT` (`Night`).
2. **`Stylized | Satellite` toggle:** Instant switch between procedural stylized globe and Blue Marble + night lights; climate bands remain readable over both.
3. **Offline search + 4-pin cap:** Search `"Tokyo"` and add as 4th pin; verify 4th pin appears on globe and cards, 5th add is blocked cleanly with cap note, click London (night-side) to verify camera orbits around to show glowing Europe without changing clocks, remove a city, and click `"Reset"`.
4. **UTC slider & `"Live now"`:** Drag UTC slider from `02:00` to `14:00` watching Earth rotate smoothly and city clocks + Day/Night badges update live; scrub `Dec 21 -> Jun 21` verifying Melbourne switches `AEDT -> AEST` and London switches `GMT -> BST`.
5. **Mobile `375x812`:** Zero horizontal overflow (`scrollWidth <= 375`) with 4 pinned cities, open combobox dropdown, and `45°` tilt (`"Winter (Polar night)"`), all tap targets `>= 44px`.
6. **2D mode / reduced motion:** Confirm Network requests show zero `/textures/*.webp` fetches in 2D mode.

- [ ] **Step 2: Apply Design Director polish if needed and re-run full gates**

Run: `npm run typecheck && npm test && npm run build && npm run check:budget`
Expected: All gates PASS.
