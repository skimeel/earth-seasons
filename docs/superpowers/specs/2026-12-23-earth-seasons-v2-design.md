# Earth Seasons V2 (Realistic Globe, City Search & Live Clocks): Design Spec

**Date:** 2026-12-23
**Owner:** Brian
**Branch:** `feat/v2-realistic-globe` (branched from V1 baseline `feat/v1-earth-seasons`)
**Status:** Draft (pending V2 execution approval)

## 1. Intent and Scope

V2 builds directly on the V1 interactive explorer without regressing first-paint speed or accessibility. It adds three high-impact upgrades that deepen hands-on exploration:
1. **Realistic lazy WebP globe (`Stylized | Satellite`):** NASA Blue Marble (day) + Black Marble (night city lights) blended dynamically across the 3D daylight terminator, kept lazy-loaded behind V1's instant 2D SVG shell and procedural 3D globe.
2. **Offline ~300-city search with a 4-pin cap:** Visitors start with Melbourne, London, and Jakarta and can add a 4th city or swap/remove any city (1 minimum, 4 maximum, plus 1-click Reset) using an instant offline combobox.
3. **`utcHours`-coupled globe rotation and live IANA city clocks:** A compact `00:00-24:00 UTC` slider (plus `"Live now"` sync) rotates Earth accurately at `15°/hour` around its tilted axis while each city card shows its real wall-clock time, timezone abbreviation, DST offset for the scrubbed calendar date, and live Day/Night status.

### Non-Goals (Deferred Beyond V2)
- Dynamic cloud layers, bump/normal maps, or 4K+ textures (kept out to stay within the `<= 320 KB` lazy WebP budget).
- Geolocation permission prompts or external geocoding / weather APIs (stays 100% offline static).
- URL-shareable custom city states or user persistence across sessions.

## 2. Pillar 1: Lazy WebP Blue Marble + Night Lights + Budget Gate

### Assets & Sourcing
- Local public-domain equirectangular `2048x1024` WebP files in `public/textures/`:
  - `public/textures/earth-day.webp`: NASA Visible Earth Blue Marble Next Generation (target `~120-180 KB`).
  - `public/textures/earth-night.webp`: NASA Earth Observatory Black Marble city lights (target `~80-120 KB`).
- Attribution added cleanly to the `"Why I built this"` drawer.

### Progressive Loading & Blending
- `globeStyle: 'satellite' | 'stylized'` in `AppState`, defaulting to `'satellite'`.
- First paint still renders V1's instant `<= 35 KB` 2D SVG shell.
- Lazy 3D `EarthScene` mounts immediately with V1's procedural stylized canvas globe (zero blank sphere while images download).
- Once 3D is mounted and `globeStyle === 'satellite'`, `EarthScene` lazily loads `/textures/earth-day.webp` and `/textures/earth-night.webp` via `TextureLoader` (`SRGBColorSpace`). Textures are **never** requested on 2D fallback or `prefers-reduced-motion: reduce` boot.
- Custom lightweight Three.js `ShaderMaterial` blends day and night across `ndotl = dot(normalize(vWorldNormal), normalize(uSunDir))`:
  - Smooth twilight transition `smoothstep(-0.08, 0.14, ndotl)`.
  - Sunlit hemisphere renders Blue Marble with subtle directional shading and gentle ocean specular sheen.
  - Twilight strip gets a thin warm amber atmospheric tint.
  - Dark hemisphere renders deep indigo night terrain plus glowing golden Black Marble city lights (`earth-night.webp`).
- Climate band overlay sphere (`EARTH_RADIUS * 1.008`) continues to work over both `Satellite` and `Stylized` looks.
- Top bar adds a compact `Stylized | Satellite` toggle (disabled in 2D mode). If either WebP fails to load, `EarthScene` silently stays on the procedural stylized material without breaking 3D.

### Updated Performance Budget (`scripts/check-budget.mjs`)
| Metric | V1 Limit | V2 Limit | Notes |
|---|---|---|---|
| Entry shell JS (gzip lvl 9) | `<= 35 KB` | `<= 35 KB` | Unchanged; instant 2D shell |
| Total JS (gzip lvl 9) | `<= 200 KB` | `<= 215 KB` | Accommodates ~6-8 KB offline 300-city catalog + V2 UI |
| Lazy WebP textures (`dist/textures/*.webp`, raw) | `0` | `<= 320 KB` | Strictly `.webp` inside `dist/textures/`; `.png`/`.jpg`/`.jpeg`/`.gif`/`.bmp` remain forbidden; zero eager `<link rel="preload">` in `dist/index.html` |

## 3. Pillar 2: Offline ~300-City Search & 4-Pin Cap

### Offline Catalog (`src/data/worldCities.ts`)
- Broaden `CityId` from union literal to `string`; add `country: string` and `ianaTz: string` to `CityConfig`.
- Compact tuple array of ~300 global cities covering all continents, latitudes from Svalbard/Reykjavik to Ushuaia/Invercargill, and every major timezone (`<= 8 KB` gzipped).
- Default pinned set stays `['melbourne', 'london', 'jakarta']`.
- Generalize `getSeasonLabel` in `src/engine/astronomy.ts` for any city latitude:
  - Extratropical (`|lat| > 23.5°`): Northern/Southern 4 seasons + `(Midnight sun)` / `(Polar night)` when `daylightHours >= 24` or `<= 0`.
  - Southern Tropics (`-23.5° <= lat <= -4°`, including Jakarta): Wet (Nov-Mar), Dry (May-Sep), Transition (Apr/Oct).
  - Northern Tropics (`+4° <= lat <= +23.5°`, e.g., Bangkok, Mumbai, Mexico City): Wet (May-Sep), Dry (Nov-Mar), Transition (Apr/Oct).
  - Equatorial (`|lat| < 4°`, e.g., Singapore, Quito, Nairobi): `"Equatorial"` (near-constant daylight year-round).

### 4-Pin Cap & Accessible Combobox
- Store manages `pinnedCityIds: readonly CityId[]` (`min 1`, `max 4`), with `addPinnedCity(id)`, `removePinnedCity(id)`, and `resetPinnedCities()`.
- Accessible combobox (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `ArrowDown`/`ArrowUp`/`Enter`/`Escape`) sits cleanly atop the city comparison panel.
- Diacritic-insensitive search matches city name and country (prefix matches ranked above substring matches; already-pinned cities flagged `"Pinned"`).
- Displays `3 / 4 cities` badge and a compact `"Reset"` button whenever `pinnedCityIds` differs from the default 3.
- At 4 pinned cities, search remains browsable with clear inline guidance (`"4 of 4 pinned; remove a city to add another"`) and disables adding until a slot opens.
- Each city card has a compact remove button (`aria-label="Remove <City>"`, hidden when only 1 city remains) and receives one of 4 `:root` pin accent colors synced across the city cards, 2D SVG latitude tracks/pins, and 3D Earth pins.

## 4. Pillar 3: `utcHours`-Coupled Globe Rotation & Live IANA City Clocks

### Astronomical Rotation Formula
- `AppState` adds `utcHours: number` (`[0, 24)`, wrapping modulo 24) and `liveClock: boolean` (default `false`).
- Default landing state: `dayOfYear = 354.44` (Dec 21), `tiltDeg = 23.5`, **`utcHours = 2.0`** (`02:00 UTC` = `13:00 AEDT` summer midday in Melbourne, `09:00 WIB` morning in Jakarta, `02:00 GMT` glowing winter night lights across London and Europe).
- Exact Earth spin angle coupling `utcHours` to Three.js `SphereGeometry` UVs and `cameraMath.ts`:
  ```ts
  // Subsolar longitude = (12 - utcHours) * 15 deg
  // Sun direction = (-sin(lambda), 0, -cos(lambda))
  getUtcSpinRad(eclipticLonDeg, utcHours) =
    normalizeAngleRad((eclipticLonDeg + 90 - (12 - utcHours) * 15) * DEG_TO_RAD)
  ```
  Verified: as `utcHours` increases `0 -> 24`, Earth spins eastward (`+15°/hr` counter-clockwise from `+Y`), putting `0°` Greenwich directly under the Sun at `12:00 UTC` and `145°E` Melbourne directly under the Sun at `02:20 UTC`.
- Replaces V1's decorative continuous 24s daily spin: Earth's rotation is strictly coupled to `utcHours`. When `isPlaying` (year playback) runs, `utcHours` stays locked so visitors watch seasonal terminator drift cleanly without distracting daily spin blur.
- **City focus behavior:** Clicking a city card smoothly rotates the 3D Earth-view **camera azimuth offset** to face that city's live 3D position at the current `utcHours` (never faking the clock!), so clicking a night-side city like London at `02:00 UTC` rotates the camera around to inspect its glowing city lights!

### Live IANA Clocks & Instantaneous Solar Elevation
- Uses built-in `Intl.DateTimeFormat` (zero extra JS bytes) on a reference `2026` UTC timestamp built from `(dayOfYear, utcHours)` so DST rules match the scrubbed calendar date (e.g. Melbourne shows `AEDT` in Dec and `AEST` in Jun; London shows `GMT` in Dec and `BST` in Jun).
- Computes live solar elevation `currentSunAltDeg` at `(dayOfYear, utcHours, lat, lon)`:
  `sin(alt) = sin(lat)*sin(delta) + cos(lat)*cos(delta)*cos((utcHours - 12)*15° + lon)`
  Classifies live status as `'Day'` (`alt >= 0°`), `'Twilight'` (`-6° <= alt < 0°`), or `'Night'` (`alt < -6°`) on each city card.
- Compact `00:00-24:00 UTC` slider (`role="slider"`, `ArrowLeft`/`ArrowRight` ±15 min, `Shift+Arrow` ±1 hr, `Home`/`End`) plus a `"Live now"` button (sets current real UTC date + time and refreshes every 30s; disengages automatically if the user scrubs date or UTC time manually).

## 5. Craft, Accessibility & Mobile Hygiene

- Preserves every V1 Hallmark Floor, Frontend Design, Emil Design Eng, and Mobile-Native invariant (`:root` tokens only, zero `transition: all`, zero `text-transform: uppercase`, zero em dashes or middle dots in rendered copy, `overflow-x: clip`, `100dvh`, `>= 44x44px` touch targets, `touch-action: none` on both date and UTC sliders, `@media (hover: hover)`, and full keyboard navigation).
- Rendered browser QA at `1280x800` and `375x812` verifies realistic day/night lighting, 4-city card layout without overflow, combobox dropdown usability on mobile, and zero WebP requests under `reducedMotion` / 2D mode.
