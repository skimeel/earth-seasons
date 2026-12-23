# Earth Seasons V3 PR 1 (UX & Credibility) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver V3 PR 1 UX and credibility upgrades on `feat/v3-ux-credibility`: Reset view + active city toggle, `05:30 UTC` default with 3D pin labels / neutral pole caps / Sun label / Orbit labels & scale badge, clearer city cards (`Noon sun`, below-horizon elevation, `12h` daylight bar tick, qualified tropical seasons), distance-vs-tilt stage thesis + perihelion/aphelion Orbit note, credible `"Why I built this"` copy with actual shipped sizes and `https://brianwiseso.me` link, unoccluded 4/4 search cap banner, and consistent `00:00 to 23:45 UTC` copy.

**Architecture:** Builds incrementally on V2 (`6b1e347`) with zero new runtime dependencies. Astronomy math adds signed solar-noon elevation and refined tropical labels; `EarthScene.ts` adds a projected HTML/CSS 3D label overlay (front-hemisphere culled), neutral N/S caps, larger Sun in Orbit view, and `resetView()`; UI modules tighten card labels, combobox cap visibility, stage thesis, and PM credibility copy while preserving Hallmark Floor, Mobile-Native, and performance budgets.

**Tech Stack:** Vite, Vanilla TypeScript (strict), Three.js (lazy chunk), CSS custom properties, Vitest + jsdom.

## Global Constraints

- **Budgets:** Entry shell JS `<= 35 KB` gzip (lvl 9); total JS `<= 215 KB` gzip (lvl 9); lazy WebP textures `<= 320 KB` raw; `0` forbidden images; `0` texture preloads.
- **V3 defaults:** `DEFAULT_DAY_OF_YEAR = 354.44` (Dec 21), `DEFAULT_UTC_HOURS = 5.5` (`05:30 UTC`, placing Melbourne at `16:30 AEDT` and Jakarta at `12:30 GMT+7` squarely on the front sunlit hemisphere).
- **Hallmark Floor & Mobile-Native:** Zero literal colors or `font-family` past `:root`, zero `transition: all`, zero `text-transform: uppercase`, zero em dashes or middle dots in rendered copy, zero glued arrows (`->` or unicode arrows) on links, `overflow-x: clip`, `100dvh`, `>= 44x44px` touch targets on `< 768px` and coarse-pointer tablets, `@media (hover: hover)` hover guards.
- **No git commits (Option 2):** Leave working tree clean for local commit after final review.

## Review Focus

1. **Back-hemisphere 3D pin label occlusion:** Projected 3D city labels must hide smoothly when a city rotates behind Earth (`dot(pinWorldNormal, toCamera) < 0.05`) so labels never float awkwardly across the opposite continent or clutter the globe. (Pinned in Task 2)
2. **Reset view visibility and active-card toggle symmetry:** Dragging the 3D camera, zooming, OR clicking a city card must surface `"Reset view"`; clicking `"Reset view"` OR clicking the active city card a second time must clear `selectedCity` and smoothly return to default Sun-left framing (`azimuthOffset = 0`). (Pinned in Task 2 and Task 3)
3. **Signed negative polar-night noon elevation (`-6.5°`):** At `45°` Dec Solstice, London's noon elevation (`-6.51°`) must display `"6.5° below horizon"` (never `0.0°` or `-6.5° below horizon` double-negative) while `noonAngleDeg` stays non-negative for any angle consumers and the mini arc shows the sun dot beneath the horizon. (Pinned in Task 1 and Task 3)
4. **4/4 cap notice visible with dropdown open:** When 4 cities are pinned and the visitor focuses or types in the search box, the cap notice must render inside the open dropdown list so the floating listbox never occludes it. (Pinned in Task 3)
5. **Desktop `1280x800` & Mobile `375x812` fit with new card metadata and stage overlays:** Adding `"Noon sun"`, `"6.5° below horizon"`, the `12h` bar tick, the stage thesis line, `"Reset view"`, and Orbit badges must keep all 4 city cards fitting cleanly inside `1280x800` and produce zero horizontal overflow at `375x812`. (Pinned in Task 3 and Task 4)

---

### Task 1: Astronomy Engine (`05:30 UTC` Default, Signed Noon Elevation & Qualified Tropical Seasons)

**Files:**
- Modify: `src/types.ts`
- Modify: `src/engine/astronomy.ts`
- Modify: `tests/astronomy.test.ts`
- Modify: `tests/store.test.ts`
- Modify: `tests/ui.test.ts`
- Modify: `tests/earthScene.math.test.ts`

**Interfaces:**
- Consumes: V2 `src/types.ts`, `src/engine/astronomy.ts`.
- Produces:
  - `src/types.ts`: `CitySnapshot` adds `signedNoonAngleDeg: number; noonAngleFormatted: string;`
  - `src/engine/astronomy.ts`:
    - `export const DEFAULT_UTC_HOURS = 5.5;`
    - `export function getSignedNoonSunAngleDeg(latDeg: number, declinationDeg: number): number` (`Math.min(90, 90 - Math.abs(latDeg - declinationDeg))`, unclamped below `0`)
    - `export function formatNoonSunAngle(signedAngleDeg: number): string` (`>= 0`: `${signedAngleDeg.toFixed(1)}°`; `< 0`: `${Math.abs(signedAngleDeg).toFixed(1)}° below horizon`)
    - Updated tropical `getSeasonLabel`: `'Equatorial (steady)'` (`|lat| < 4`), `'High-sun (wet)'` / `'Lower-sun (dry)'` / `'Transition'` (`4 <= |lat| <= 23.5`).

- [ ] **Step 1: Update & add failing tests** in `tests/astronomy.test.ts`, `tests/store.test.ts`, `tests/ui.test.ts`, `tests/earthScene.math.test.ts`:
  - Assert `DEFAULT_UTC_HOURS === 5.5` (`05:30 UTC`).
  - Assert London at `45°` Dec Solstice has `signedNoonAngleDeg` close to `-6.51` and `noonAngleFormatted === '6.5° below horizon'`, while Melbourne has `signedNoonAngleDeg` close to `82.8` and `noonAngleFormatted === '82.8°'`.
  - Assert Jakarta shows `'High-sun (wet)'` on Dec 21 and `'Lower-sun (dry)'` on Jun 21; Bangkok shows `'High-sun (wet)'` on Jun 21 and `'Lower-sun (dry)'` on Dec 21; Singapore shows `'Equatorial (steady)'`.
  - Update V2 `02:00 UTC` default expectations in `store.test.ts` / `ui.test.ts` / `earthScene.math.test.ts` where they asserted the old default (`2.0` -> `5.5`).
- [ ] **Step 2: Run `npx vitest run tests/astronomy.test.ts` to verify RED**
- [ ] **Step 3: Implement `src/types.ts` and `src/engine/astronomy.ts`**
- [ ] **Step 4: Run `npx tsc --noEmit && npx vitest run` to verify GREEN**

---

### Task 2: 3D Labels, Neutral Pole Caps, Sun Ray Label, Orbit Scale/Labels & Reset View

**Files:**
- Modify: `src/renderers/types.ts`
- Modify: `src/renderers/webgl3d/EarthScene.ts`
- Modify: `src/renderers/svg2d.ts`
- Modify: `index.html`
- Modify: `src/main.ts`
- Modify: `src/styles.css`
- Modify: `tests/earthScene.math.test.ts`
- Modify: `tests/svg2d.test.ts`
- Modify: `tests/boot.test.ts`

**Interfaces:**
- Consumes: Task 1 exports, `EarthRenderer` in `src/renderers/types.ts`.
- Produces:
  - `src/renderers/types.ts`: `EarthRenderer` adds `resetView?(): void;`
  - `src/renderers/webgl3d/EarthScene.ts`:
    - `createWebgl3dRenderer(opts?: { onContextLost?: () => void; onSunLeftAlignedChange?: (aligned: boolean) => void; onViewOffDefaultChange?: (offDefault: boolean) => void; loadSatelliteTextures?: ... })`
    - Neutral N/S pole caps (`0xe2e8f0` / `0xcbd5e1`) instead of yellow/blue.
    - Orbit view Sun radius `2.6` vs Orbit-scaled Earth (`ORBIT_EARTH_SCALE = 1.25`, radius `2.0`) so Sun is visibly larger than Earth.
    - Lightweight projected HTML overlay (`[data-3d-labels]` inside the 3D container) rendering:
      - In `'earth'` mode: pinned city name pills (culled when `dot(pinNormalWorld, toCamera) < 0.05`) + neutral `N` and `S` pole tags.
      - In `'orbit'` mode: `Mar`, `Jun`, `Sep`, `Dec` labels at the 4 orbital milestone markers + subtle `Jan 3 (closest)` and `Jul 4 (farthest)` perihelion/aphelion markers & labels on the orbital ring!
    - `resetView()` smoothly eases back to default Sun-left framing (`azimuthOffset = 0`, `elevation = EARTH_DEFAULT_ELEVATION_RAD`, `distance = EARTH_DEFAULT_DISTANCE`; instant if `reducedMotion`).
  - `src/renderers/svg2d.ts` & `index.html`: crisp `"Sun"` label beside left-edge incoming sun rays in both 2D and 3D views.
  - `src/main.ts`: wires `Reset view` trigger button (`#reset-view-btn` in `#stage`), shows it whenever `is3dActive && cameraMode === 'earth' && (isViewOffDefault || state.selectedCity !== null)` (and when `selectedCity !== null` in 2D mode to clear highlight), wires active-card toggle-to-reset, and shows `"Not to scale"` badge (`#orbit-scale-badge`) + perihelion/aphelion note (`#orbit-distance-note`) in `'orbit'` mode.

- [ ] **Step 1: Write failing tests** in `tests/earthScene.math.test.ts`, `tests/svg2d.test.ts`, and `tests/boot.test.ts`:
  - `earthScene.math.test.ts`: verify `resetView()` eases/snaps camera back to `azimuthOffset = 0` and notifies `onViewOffDefaultChange(false)`; verify Sun mesh radius > `EARTH_RADIUS * ORBIT_EARTH_SCALE`; verify neutral pole caps (distinct from city pin colors) and projected label DOM creation + back-hemisphere culling + Orbit `Mar`/`Jun`/`Sep`/`Dec` labels.
  - `svg2d.test.ts`: verify `"Sun"` label renders beside `[data-part="sun-rays"]`.
  - `boot.test.ts`: verify clicking `#reset-view-btn` clears `selectedCity` and calls `renderer3d.resetView()`, and clicking an already-selected city card toggles `selectedCity` to `null` and calls `resetView()`.
- [ ] **Step 2: Run `npx vitest run tests/earthScene.math.test.ts tests/svg2d.test.ts tests/boot.test.ts` to verify RED**
- [ ] **Step 3: Implement changes across `types.ts`, `EarthScene.ts`, `svg2d.ts`, `index.html`, `main.ts`, and `styles.css`**
- [ ] **Step 4: Run `npx tsc --noEmit && npx vitest run` to verify GREEN**

---

### Task 3: City Card Clarity, Stage Thesis, Search Dropdown Cap Fix, UTC Copy Fix & Credible `"Why I built this"`

**Files:**
- Modify: `src/ui/cityPanel.ts`
- Modify: `src/ui/controls.ts`
- Modify: `src/ui/citySearch.ts`
- Modify: `src/ui/timeControl.ts`
- Modify: `src/ui/whyDrawer.ts`
- Modify: `src/styles.css`
- Modify: `tests/ui.test.ts`

**Interfaces:**
- Consumes: Task 1 `signedNoonAngleDeg`, `noonAngleFormatted`, `DEFAULT_UTC_HOURS = 5.5`; Task 2 `onResetView` callback in `mountCityPanel(container, store, onFocusCity, onResetView?)`.
- Produces:
  - `src/ui/cityPanel.ts`:
    - Visible `"Noon sun"` label next to solar-noon readout (`city.noonAngleFormatted`, showing `"6.5° below horizon"` during polar night and placing the sun dot below the horizon line in the mini arc SVG).
    - Subtle 50% vertical `12h` midpoint tick mark (`data-bar-midpoint="12h"`) inside `.city-card__bar`.
    - Clicking an already-selected city card calls `store.selectCity(null)` and `onResetView?.()` instead of re-focusing.
  - `src/ui/controls.ts`: persistent crisp 1-line stage thesis (`"Seasons come from Earth's axial tilt rather than distance to the Sun."`) in `#stage-hud`.
  - `src/ui/citySearch.ts`: renders cap notice inside the top of `[role="listbox"]` (`data-city-cap-banner`, `role="presentation"`) whenever `pinnedCityIds.length >= MAX_PINNED_CITIES` and the dropdown is open, so the floating listbox never hides the cap message; keeps inline `statusEl` visible only when the dropdown is closed.
  - `src/ui/timeControl.ts`: align default `aria-valuenow="330"` / `aria-valuetext="05:30 UTC"` and `aria-label="UTC time of day (00:00 to 23:45)"` cleanly with the 15-minute `00:00 to 23:45 UTC` slider range.
  - `src/ui/whyDrawer.ts`: rewrite concisely with:
    - Honest hypothesis framing (`Hypothesis` / `User goal` framing without claiming proven learning outcomes).
    - 4 crisp `Decision` / `Why` bullets covering lazy 3D+WebP behind 2D SVG shell, offline 300-city tuples + zero-byte `Intl` clocks, geometric daylight without refraction, and `"Break the tilt"` + 4-city cap.
    - Actual shipped sizes (`29.2 KB` entry shell, `169.7 KB` total JS, `214.6 KB` lazy WebP, verified against `check-budget.mjs` after V3 build in Task 4).
    - Consistent `00:00 to 23:45 UTC` wording and NASA Visible Earth / Earth Observatory attribution.
    - Clean link back to `https://brianwiseso.me` (`target="_blank" rel="noopener noreferrer"`, zero glued arrow).

- [ ] **Step 1: Write failing tests in `tests/ui.test.ts`**:
  - Verify city cards render `"Noon sun"`, show `"6.5° below horizon"` for London at `45°` Dec Solstice, include `[data-bar-midpoint="12h"]`, and toggle off + call `onResetView` when clicking the already-selected card.
  - Verify stage HUD displays `"Seasons come from Earth's axial tilt rather than distance to the Sun."`.
  - Verify at 4/4 pinned cities with search open, `[role="listbox"]` contains the visible cap notice (`[data-city-cap-banner]`) and hides the occluded external status line while open.
  - Verify `timeControl` matches `00:00 to 23:45` and defaults to `05:30 UTC`.
  - Verify `"Why I built this"` includes hypothesis framing, `Decision` / `Why` trade-off items, shipped sizes, consistent `00:00 to 23:45 UTC` copy, and `<a href="https://brianwiseso.me">` with `rel="noopener noreferrer"`.
- [ ] **Step 2: Run `npx vitest run tests/ui.test.ts` to verify RED**
- [ ] **Step 3: Implement updates in `cityPanel.ts`, `controls.ts`, `citySearch.ts`, `timeControl.ts`, `whyDrawer.ts`, `main.ts`, and `styles.css`**
- [ ] **Step 4: Run `npx tsc --noEmit && npx vitest run && npm run build && npm run check:budget` to verify GREEN**

---

### Task 4: Exact Shipped-Size Sync, Live Browser QA (`1280x800` & `375x812`) & Design Director Polish

**Files:**
- Modify (as needed): `src/ui/whyDrawer.ts` (sync exact V3 shipped KB figures to `check-budget.mjs`), `src/styles.css`, `src/renderers/webgl3d/EarthScene.ts`

- [ ] **Step 1: Sync exact V3 shipped bundle figures in `src/ui/whyDrawer.ts`** to match `npm run check:budget` output (to 0.1 KB) and re-run `npm run typecheck && npm test && npm run build && npm run check:budget`.
- [ ] **Step 2: Run live browser QA (`npm run preview`) at `1280x800` and `375x812`**:
  - Desktop `1280x800` default `Dec 21, 05:30 UTC`: confirm Melbourne (`16:30 AEDT`) and Jakarta (`12:30 GMT+7`) both face front on the sunlit globe with crisp 3D pin labels, neutral N/S caps, `"Sun"` label, stage thesis, `"Noon sun"` labels, and `12h` daylight ticks.
  - Click London card -> camera orbits to night side + `"Reset view"` appears -> click London again (or `"Reset view"`) -> returns cleanly to default Sun-left view.
  - Switch to `45°` tilt -> confirm London reads `"Noon sun 6.5° below horizon"`.
  - Switch to `Orbit` view -> confirm Sun > Earth, `Mar`/`Jun`/`Sep`/`Dec` labels, `"Not to scale"` badge, and `Jan 3` perihelion / `Jul 4` aphelion note.
  - Pin 4th city (`Tokyo`) + open search dropdown -> confirm 4/4 cap notice renders cleanly inside the open dropdown AND all 4 cards fit inside `1280x800` sidebar.
  - Open `"Why I built this"` -> confirm exact shipped sizes, `Decision -> Why` bullets, hypothesis framing, and `https://brianwiseso.me` link.
  - Mobile `375x812`: zero horizontal overflow (`maxRight <= 375`), all tap targets `>= 44x44px`, clean readability across `23.5°`, `45°`, 4 cities, and open dropdown.
- [ ] **Step 3: Apply Design Director polish pass if visual critique spots any defect, re-verify screenshots, and run final gates** (`npm run typecheck && npm test && npm run build && npm run check:budget`).
