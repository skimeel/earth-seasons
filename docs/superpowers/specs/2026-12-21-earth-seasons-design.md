# Earth Seasons Interactive Explorer: Design Spec

**Date:** 2026-12-21
**Owner:** Brian
**Status:** Approved

## 1. Intent and Why

This is a standalone, playful interactive portfolio app explaining why Earth has seasons. Most people misremember seasons as coming from Earth moving closer to or farther from the Sun; the app corrects that mental model within 10 seconds through direct manipulation of Earth's year-long orbit and axial tilt.

It serves two audiences at once:
1. **Curious visitors:** an immediately playable visual explainer showing how a 23.5° tilt drives opposite hemisphere seasons, daylight swings, and climate bands.
2. **Hiring managers for Product Manager, Product Owner, and Consultant roles:** a concrete proof of product scoping, UX clarity, and performance-budget discipline, surfaced cleanly via a compact collapsible "Why I built this" note.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Make the cause of seasons visually obvious within seconds of landing.
- Keep all controls synchronized in real time: scrubbing the year, toggling axial tilt, toggling climate bands, and switching camera views all update the globe, orbit minimap, and city readouts together.
- Deliver a fast, responsive standalone static web app that feels crisp on desktop and mobile.
- Showcase deliberate product trade-offs and performance discipline without cluttering the core experience.

### Non-Goals (V1 Cuts)
- Custom city search, geolocation, or arbitrary user-picked coordinates.
- Real-time clock/timezone simulation or animated 24-hour sun tracking.
- Photorealistic NASA/satellite Earth textures, cloud layers, or starfield shaders.
- Exaggerated elliptical orbit mechanics (perihelion/aphelion distance visualization).
- Audio/sound effects, user accounts, persistence, or any backend service.

### Anti-Goals (Failure Modes Even If Technically Working)
- **Slow initial load or janky scrubbing:** exceeding the performance budget or dropping frames while dragging the year slider undermines the PM credibility note.
- **Northern-Hemisphere bias:** labeling June as "Summer Solstice" or defaulting only to Northern Hemisphere framing alienates Southern Hemisphere visitors (especially in Melbourne).
- **Unreadable tilt or city pins:** rendering Earth so small in an orbital scene that visitors cannot read the day/night shadow line, axial tilt rod, or climate bands.
- **Cluttered essay UI:** making the "Why I built this" note dominate the viewport instead of staying collapsed and optional.

## 3. Approaches Considered

| Option | Est. JS (gzip) | Trade-off | Decision |
|---|---|---|---|
| **1. Vite + Vanilla TypeScript + Three.js** | ~140-170 KB (lazy 3D chunk; <35 KB initial shell) | Manual DOM bindings for HUD (small surface: ~5 controls); best performance-budget story | **Selected** |
| **2. Vite + React + TypeScript + Three.js** | ~195-225 KB (~280 KB with R3F) | Easy to embed in an existing React portfolio, but adds unnecessary runtime weight for a single-screen standalone app | Rejected |
| **3. Vite + TypeScript + 2D Canvas/SVG only** | ~20-35 KB | Ultra-light and needs no fallback, but lacks true interactive 3D camera orbit | Rejected for primary view; used as the 2D fallback |

## 4. Architecture and Rendering Strategy

### Standalone Static Site
- Built with **Vite + Vanilla TypeScript** (strict mode), zero UI framework, zero backend.
- Deployable as static files to any static host (Cloudflare Pages, Vercel, Netlify, GitHub Pages).
- Unit tests via **Vitest** covering pure astronomy math, state transitions, snapping, climate band calculation, and fallback selection.

### Dual-Renderer Progressive Loading
- **Initial shell (<= 35 KB gzipped):** HTML, CSS, pure astronomy engine, UI controls, orbital minimap, and the interactive 2D SVG Earth renderer.
- **Lazy 3D engine (~140-160 KB gzipped):** Three.js scene loaded via dynamic `import()` only when 3D mode is active.
- **Boot and progressive upgrade flow:**
  1. First paint immediately mounts the interactive 2D SVG Earth (sunlight from the left, matching 3D framing) so the app is playable right away and hits `< 1.5s` LCP on 4G.
  2. If WebGL is available and `prefers-reduced-motion: reduce` is NOT set, Three.js loads asynchronously in the background, initializes with the live state (preserving any mid-load user drags), and crossfades (~200ms opacity transition) over the 2D SVG stage. Once faded in, the 2D SVG layer suspends updates until needed.
  3. If WebGL context creation fails/is unavailable OR `prefers-reduced-motion: reduce` is enabled, the app stays on the interactive 2D SVG renderer and never downloads Three.js.
  4. Provide an unobtrusive `2D / 3D` mode toggle in the UI (disabled if WebGL is unavailable) so users can manually switch and reviewers can inspect the fallback directly.

### Performance Budget
- **Initial shell JS:** <= 35 KB gzipped.
- **Total JS including lazy Three.js chunk:** <= 200 KB gzipped.
- **External media assets:** 0 network image/texture downloads (globe texture and climate overlays generated on offscreen `<canvas>` from embedded lightweight vector continent polygons).
- **LCP target:** < 1.5s on simulated 4G.
- **Interaction target:** 60 fps scrubbing on desktop and modern mobile; zero layout shift (CLS = 0).

## 5. Astronomy and Simulation Model

All visual layers and city readouts consume a single deterministic pure-TypeScript astronomy module (`src/astronomy.ts`).

### Calendar and Ecliptic Longitude
- State uses continuous `dayOfYear` in `[0, 365)` (where `0` = Jan 1, `364` = Dec 31; wraps cleanly at 365).
- Default initial state on page load: **December Solstice (Dec 21)**, `tiltDeg = 23.5`, `showClimateBands = true`, `cameraMode = 'earth'`, `isPlaying = false` (paused on a dramatic solstice pose so visitors immediately see Southern Hemisphere summer / Northern Hemisphere winter and can start dragging or press Play). *(Agent call: starting on Dec 21 rather than Jan 1 showcases Melbourne summer and London winter at maximum visual contrast immediately on load.)*
- Solar ecliptic longitude `lambda` uses a 1-term eccentricity correction (`e = 0.0167`, 0-indexed perihelion day `2` = Jan 3, perihelion longitude `282.8°`) so all four real calendar anchors align with exact `0° / 90° / 180° / 270°` milestones:

| Snap Marker | Calendar Label | Exact `dayOfYear` (0-indexed) | Ecliptic Longitude `lambda` |
|---|---|---|---|
| March Equinox | Mar 20 | `78.4` | `0°` |
| June Solstice | Jun 21 | `171.08` | `90°` |
| September Equinox | Sep 22 | `264.68` | `180°` |
| December Solstice | Dec 21 | `354.44` | `270°` |

- Naming is strictly hemisphere-neutral: **March Equinox**, **June Solstice**, **September Equinox**, **December Solstice**.

### Solar Declination, Noon Sun Angle, and Daylight
- **Solar declination:** `delta = asin(sin(tilt) * sin(lambda))`.
- **Noon solar elevation angle** at latitude `lat` (North positive, South negative):
  `noonAngle = clamp(90 - abs(lat - delta), 0, 90)` degrees.
- **Geometric daylight duration:**
  `cosH0 = clamp(-tan(lat) * tan(delta), -1, 1)`
  `daylightHours = (24 / pi) * acos(cosH0)`
  - Pure geometric sunrise/sunset (omits atmospheric refraction) so 0° tilt and both equinoxes read cleanly as `12h 00m` and align exactly with the 3D day/night terminator. This simplification is documented in the "Why I built this" note.
  - Clamping produces exact `24h 00m` (midnight sun) and `0h 00m` (polar night) when `tilt = 45°` pushes London past the shifted polar circle.

### Cities (Fixed V1 Set)
All three cities are always rendered live side-by-side so visitors can compare opposite hemispheres and immediately see how flat tropical daylight stays across the year (~44-minute total annual swing in Jakarta vs ~5h 16m in Melbourne and ~8h 50m in London at 23.5° tilt):

| City | Latitude | Longitude | Role | Annual Daylight Swing (23.5° tilt) |
|---|---|---|---|---|
| **Melbourne** | `-37.81°` (37.8° S) | `144.96° E` | Southern Temperate | `9h 22m` to `14h 38m` |
| **London** | `+51.51°` (51.5° N) | `-0.13° W` | Northern Temperate (high contrast swing vs Melbourne) | `7h 35m` to `16h 25m` |
| **Jakarta** | `-6.21°` (6.2° S) | `106.85° E` | Tropical (nearly flat daylight year-round) | `11h 38m` to `12h 22m` |

*(Note: Tokyo at 35.7° N is an easy configuration swap in `src/data/cities.ts` if Brian later prefers a near-mirror latitude to Melbourne.)*

### Season Classification
- **`tiltDeg = 0`:** All three cities display **"No seasons"** (constant 12h 00m daylight all year).
- **`tiltDeg = 23.5` or `45`:**
  - **Melbourne (South):** `lambda` `[0°, 90°)` Autumn, `[90°, 180°)` Winter, `[180°, 270°)` Spring, `[270°, 360°)` Summer.
  - **London (North):** `lambda` `[0°, 90°)` Spring, `[90°, 180°)` Summer, `[180°, 270°)` Autumn, `[270°, 360°)` Winter. If `daylightHours === 24`, append **" (Midnight sun)"**; if `daylightHours === 0`, append **" (Polar night)"**.
  - **Jakarta (Tropical):** Driven by monsoons rather than four temperate seasons: **Wet season** (Nov-Mar, `dayOfYear >= 304 || dayOfYear < 90`), **Dry season** (May-Sep, `120 <= dayOfYear < 273`), **Transition** (Apr and Oct).

### Dynamic Climate Band Boundaries (Driven by Axial Tilt)
Climate band overlays recalculate live when "Break the tilt" changes, driven by a single `getClimateBands(tiltDeg)` helper shared by the 3D overlay texture, the 2D SVG renderer, and the HTML legend. Distinct hues plus boundary stroke patterns keep Tropical, Subtropical, and Temperate easy to tell apart (including for color-vision-deficient visitors):

| Tilt | Tropical | Subtropical | Temperate | Polar (context) | Visual & Legend Treatment |
|---|---|---|---|---|---|
| **`23.5°` (Earth)** | `0°–23.5°` N/S (warm coral `#f97316`, dashed `±23.5°` Tropic lines) | `23.5°–35°` N/S (distinct golden-ochre `#eab308`, subtle diagonal hatch + dotted `±35°` boundary) | `35°–66.5°` N/S (fresh teal `#14b8a6`, dashed `±66.5°` Polar Circles) | `66.5°–90°` N/S (ice blue `#93c5fd`) | Active seasonal boundaries with solid white Equator line (`0°`). |
| **`0°` (No tilt)** | `0°–23.5°` N/S (muted coral, static insolation belt) | `23.5°–35°` N/S (muted gold with dotted `±35°` boundary, static belt) | `35°–66.5°` N/S (muted teal, static belt) | `66.5°–90°` N/S (muted ice blue) | Seasonal Tropic/Polar dashed lines hide; legend reads *"Fixed latitude zones (no seasonal shift)"*. Subtropical stays visually distinct from Tropical and Temperate. |
| **`45°` (Extreme)** | `0°–45°` N/S (strong coral, expanded overhead-sun zone; includes Melbourne) | `0°` width (squeezed out) | `0°` width (squeezed out) | `45°–90°` N/S (strong ice blue, midnight sun / polar night; includes London) | Bold dashed `±45°` collision line where expanded Tropics (`±45°`) meet lowered Polar Circles (`±45°`). Legend explicitly marks Subtropical and Temperate as *"Squeezed out at 45°"* so their absence is taught clearly. |

## 6. Visual Design and Interactive Controls

### Layout Sketch (Desktop, Single Viewport)
```text
+-----------------------------------------------------------------------------+
| Earth Seasons     [Tilt: 0° | 23.5° | 45°]   [Bands: On]   [Why I built]    |
+--------------------------------------------------------+--------------------+
|                                                        | [Top-Down Orbit]   |
|                                                        |  (draggable ring)  |
|                3D Tilted Earth Stage                   |  [Earth | Orbit]   |
|     - Stylized canvas-rendered continents              +--------------------+
|     - Visible tilted axis rod + vertical 0° guide      | City Comparison    |
|     - Crisp day/night shadow terminator                |                    |
|     - Dynamic Tropical / Subtropical / Temperate bands | Melbourne (South)  |
|     - 3 pinned markers: Melbourne, London, Jakarta     |  14h 38m | 75.7°   |
|     - Subtle North / South hemisphere lean badges      |  Summer            |
|                                                        |                    |
|   [1-line dynamic takeaway for current date & tilt]    | London (North)     |
|                                                        |   7h 35m | 15.0°   |
|                                                        |  Winter            |
|                                                        |                    |
|                                                        | Jakarta (Tropical) |
|                                                        |  12h 22m | 72.7°   |
|                                                        |  Wet season        |
+--------------------------------------------------------+--------------------+
| [Play]  Jan ----●Mar-----●Jun-----●Sep-----●Dec      Dec 21 · Dec Solstice  |
+-----------------------------------------------------------------------------+
```

### Mobile Layout (< 768px)
- Stacks cleanly in vertical scroll order: compact top bar (title + `Why I built` trigger), square interactive Earth stage (~45-50vh) with corner orbit minimap and `Earth | Orbit` toggle, Jan-Dec scrubber with snap markers, `Tilt (0° / 23.5° / 45°)` and `Bands` controls, and the 3-city comparison cards.
- Touch dragging on the scrubber never fights vertical scrolling (`touch-action: none` on the scrubber track and minimap ring).

### 3D Scene Mechanics (Right-Handed Y-Up)
- **Coordinate alignment:** Earth orbits counter-clockwise viewed from `+Y` at position `(R * sin(lambda), 0, R * cos(lambda))`. Earth's axial tilt container rotates by `rotation.z = +tiltRad`, keeping the North Pole fixed along `(-sin(tilt), cos(tilt), 0)` in world space throughout the year. The Sun-to-Earth unit vector `(-sin(lambda), 0, -cos(lambda))` dotted with the North Pole equals `sin(tilt) * sin(lambda) = sin(delta)`, matching the astronomy engine identically.
- **Stylized Earth rendering:**
  - Base landmass texture drawn onto an offscreen `1024x512` `<canvas>` from embedded simplified vector continent polygons (covering all continents plus UK, Australia/Tasmania, and Java/Sumatra so all three cities land cleanly on recognizable landmasses).
  - Separate transparent overlay `<canvas>` on a `1.006` radius sphere renders Equator, Tropical/Subtropical/Temperate/Polar bands, and dashed latitude boundary rings, redrawn only when `tiltDeg` or `showClimateBands` changes.
  - Visible axial rod piercing both poles, a subtle dashed vertical `0°` reference line (anchored to the Earth center along `+Y/-Y`), and a tilt-angle arc fixed in the world `XY` tilt plane (so at solstices it shows full `0° / 23.5° / 45°` spread and visibly foreshortens at equinoxes as the axis points toward/away from the viewer).
  - Subtle left-edge incoming sun-ray arrows in Earth view reinforce that sunlight enters from the left.
  - Gentle daily Earth spin (~24s per rotation) paused automatically if `prefers-reduced-motion` is on; clicking a city card smoothly rotates Earth's spin angle so that city faces the visible front-left sunlit quadrant (30° left of camera center).
  - Directional sunlight creates a sharp, readable day/night terminator with cool blue night-side ambient fill so continents remain softly visible in darkness.
- **Camera modes:**
  - **Earth view (default, Sun-relative camera):** Camera sits along base direction `(-cos(lambda), sin(12°), sin(lambda))` from Earth so sunlight always enters from the left and the day/night shadow terminator stays legible on every date, including March and September Equinoxes (slicing straight pole-to-pole). User `OrbitControls` drags store a relative azimuth/polar offset on top of the Sun-relative base angle, so manual orbiting and year scrubbing compose cleanly without fighting each other. The synced top-down orbit minimap shows a subtle camera sightline cone rotating around Earth while Earth's axis arrow stays fixed in one direction, making axial parallelism unmistakable.
  - **Full orbit view (fixed inertial camera):** Smoothly transitions (~600ms ease-out, shortest-path azimuth interpolation) to a fixed elevated bird's-eye view showing the glowing Sun at center, orbital path ring with solstice/equinox markers, and an oversized tilted Earth revolving around it with a fixed-direction axis.

### 2D SVG Fallback Renderer
- Same state interface as the 3D renderer (`update(state)` and `dispose()`).
- Uses the exact same Sun-relative framing (sunlight always entering from the left, matching 3D Earth view for a seamless progressive upgrade crossfade) with:
  - Incoming left-edge parallel sunlight arrows
  - Tilted axis rod (projected with exact solar declination `delta` lean so June leans left, December leans right, and equinoxes stand upright with a subtle toward/away pole indicator) and vertical `0°` reference line
  - Curved Equator and dynamic climate band fills (Tropical, Subtropical, Temperate)
  - Vertical day/night shadow terminator driven directly by the Sun-relative geometry
  - Projected latitude tracks and pins for Melbourne, London, and Jakarta showing the sunlit vs dark portion of each city's latitude circle!

### Controls and Interactions
1. **Jan-Dec Year Scrubber:**
   - Custom accessible slider (`role="slider"`, keyboard arrow support, `Home`/`End`, pointer drag) spanning `0..365` with month ticks (`Jan`..`Dec`).
   - Four labeled snap markers (March Equinox, June Solstice, September Equinox, December Solstice).
   - Magnetic snap within `±3` days while dragging, plus clickable marker buttons to jump directly to any solstice or equinox.
   - `Play / Pause` button advances the year smoothly (~18 seconds per full orbit).
2. **Synced Top-Down Orbit Minimap:**
   - Interactive SVG ring showing Sun, orbital track, four seasonal dots, and Earth with a fixed-direction tilt indicator arrow.
   - Clicking or dragging along the ring updates `dayOfYear` identically to the bottom scrubber.
3. **"Break the Tilt" Segmented Control:**
   - Three options: `0°` (No tilt), `23.5°` (Earth), `45°` (Extreme).
   - Smoothly animates Earth's axial tilt transition (~350ms) and updates climate bands, city readouts, and the 1-line dynamic takeaway immediately.
4. **Climate Band Overlay Toggle + Compact Legend:**
   - Toggle on/off (`showClimateBands`, default `true`).
   - Shows Northern vs Southern hemisphere orientation relative to the Sun (e.g., *"South leaning toward Sun · North leaning away"*) and the active zone boundaries.
5. **Live City Comparison Panel:**
   - Three cards: **Melbourne** (South), **London** (North), **Jakarta** (Tropical).
   - Each card displays: daylight duration (`14h 37m`) with a 24-hour visual daylight/night bar, solar noon angle (`75.7°`) with a mini sun-elevation arc icon, and season badge.
   - Clicking a card highlights that city's pin and rotates it toward the camera in 3D view.
6. **Collapsible "Why I built this" Note:**
   - Collapsed by default; toggled via a compact top-bar button (`aria-expanded`, `Esc` to close, focus-managed slide-over drawer or modal sheet so it never causes layout shift on the main canvas).
   - Concise, skimmable three-part structure written in plain PM/Consultant language:
     1. **User goal:** Correct the distance-vs-tilt misconception in under 10 seconds with hands-on "Break the tilt" experimentation.
     2. **V1 scope trade-offs:** Clear "Built" vs "Cut on purpose" list explaining why custom city search, photorealistic textures, and hourly timezones were deferred.
     3. **Performance & engineering budget:** Concrete targets (`<35 KB` initial shell, `<200 KB` total JS with lazy Three.js, zero texture fetches, geometric daylight model trade-off, automatic 2D SVG fallback).

### Accessibility and Motion Hygiene
- **Keyboard-accessible year scrubber:** Semantic `role="slider"` with `tabindex="0"`, `aria-label`, `aria-valuemin="0"`, `aria-valuemax="364"`, `aria-valuenow`, and human-readable `aria-valuetext` (e.g., `"Dec 21, December Solstice"`). Supports `ArrowLeft`/`ArrowRight` (±1 day), `Shift+ArrowLeft`/`Shift+ArrowRight` (±7 days), `PageUp`/`PageDown` (next/previous solstice or equinox snap marker), and `Home`/`End` (Jan 1 / Dec 31). Visible `:focus-visible` outlines on every interactive control.
- **Screen-reader hygiene:** Polite `aria-live="polite"` announcer updates only on discrete state transitions (snap-marker jumps, tilt toggles, camera/renderer switches), avoiding continuous chatter during scrubbing. The "Why I built this" drawer manages focus on open, closes on `Escape` or backdrop click, and returns focus to its trigger button.
- **Reduced-motion hygiene:** Respects `prefers-reduced-motion: reduce` both on load and on live OS changes: stays on the 2D SVG renderer without downloading Three.js, disables continuous Earth spin and camera/tilt lerp animations (instant state transitions), and disables CSS transitions.
- **Mobile layout hygiene (`< 768px`):** Verified at `375x812` portrait for zero horizontal overflow, minimum `44x44px` touch targets on scrubber thumb, snap markers, and tilt controls, `touch-action: none` on draggable surfaces (scrubber and minimap), zero layout shift (`CLS = 0`), and legible 3-city comparison cards even with longer badges like `"Winter (Polar night)"`.

## 7. What Is Left to the Builder

- Exact color tokens, typography pairing (system-ui + tabular numerals `font-variant-numeric: tabular-nums` required for flicker-free live numbers), spacing, and subtle micro-interactions, keeping a playful, crisp editorial feel (warm daylight accents against a deep navy/indigo space backdrop).
- Exact simplified GeoJSON/polygon vertex coordinates for the embedded stylized continents (must clearly show Australia/Victoria, Great Britain, and Java/Indonesia at accurate lon/lat so pins sit on land).
- Exact Three.js shader/material setup for the stylized day/night terminator and subtle atmospheric rim glow, staying within the `<= 200 KB` gzipped total JS budget.
- Exact copy polish for the 1-line dynamic stage takeaways and the "Why I built this" drawer, following plain conversational English with no jargon.
