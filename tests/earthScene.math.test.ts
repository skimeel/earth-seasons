import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCityById } from '../src/data/worldCities';
import { computeAstronomy, getEclipticLongitudeDeg } from '../src/engine/astronomy';
import type { AppState, CityConfig } from '../src/types';
import {
  EARTH_RADIUS,
  ORBIT_RADIUS,
  getCityFocusCameraAzimuthOffset,
  getEarthOrbitPosition,
  getNorthPoleDirection,
  getSunDirectionFromEarth,
  getSunRelativeCameraPosition,
  getTargetSpinForCity,
  getUtcSpinRad,
  latLonToSpherePoint,
  lerpAngleShortest,
} from '../src/renderers/webgl3d/cameraMath';

function dot(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function rotateAroundY(
  p: { x: number; y: number; z: number },
  angleRad: number,
): { x: number; y: number; z: number } {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: p.x * c + p.z * s,
    y: p.y,
    z: -p.x * s + p.z * c,
  };
}

describe('3D coordinate and Sun-relative camera math', () => {
  it('exports expected scene radius constants', () => {
    expect(ORBIT_RADIUS).toBe(11);
    expect(EARTH_RADIUS).toBe(1.6);
  });

  it('matches analytical sin(delta) = sin(tilt) * sin(lambda) across the full orbit', () => {
    for (const tilt of [0, 23.5, 45]) {
      for (const lon of [0, 45, 90, 180, 270, 315]) {
        const sun = getSunDirectionFromEarth(lon);
        const pole = getNorthPoleDirection(tilt);
        const value = dot(sun, pole);
        const expected = Math.sin((tilt * Math.PI) / 180) * Math.sin((lon * Math.PI) / 180);
        expect(value).toBeCloseTo(expected, 6);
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

    // Verify Sun stays on screen left on all 4 cardinal dates including both equinoxes.
    for (const lon of [0, 90, 180, 270, 37, 212]) {
      const earth = getEarthOrbitPosition(lon, ORBIT_RADIUS);
      const cam = getSunRelativeCameraPosition(earth, lon, 6, 0, 0);
      const forward = {
        x: (earth.x - cam.x) / 6,
        y: (earth.y - cam.y) / 6,
        z: (earth.z - cam.z) / 6,
      };
      // screenLeft = up x forward = (0, 1, 0) x (fx, fy, fz) = (fz, 0, -fx)
      const screenLeft = { x: forward.z, y: 0, z: -forward.x };
      const sunDir = getSunDirectionFromEarth(lon);
      expect(dot(screenLeft, sunDir)).toBeCloseTo(1, 6);
    }
  });

  it('applies azimuthOffsetRad and elevationRad relative to the Sun-relative camera base', () => {
    const earth = getEarthOrbitPosition(90, 10); // (+10, 0, 0)
    const elevated = getSunRelativeCameraPosition(earth, 90, 10, Math.PI / 6, 0);
    expect(elevated.y).toBeCloseTo(5, 5);
    expect(elevated.z).toBeCloseTo(10 * Math.cos(Math.PI / 6), 5);

    const orbited = getSunRelativeCameraPosition(earth, 90, 10, 0, Math.PI / 6);
    expect(orbited.x).toBeCloseTo(10 + 10 * Math.sin(Math.PI / 6), 5);
    expect(orbited.z).toBeCloseTo(10 * Math.cos(Math.PI / 6), 5);
    expect(orbited.y).toBeCloseTo(0, 5);
  });

  it('interpolates angles across the +/- pi seam along the shortest path', () => {
    const res = lerpAngleShortest(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(Math.abs(Math.abs(res) - Math.PI)).toBeLessThan(0.01);

    const res2 = lerpAngleShortest(-Math.PI + 0.1, Math.PI - 0.1, 0.5);
    expect(Math.abs(Math.abs(res2) - Math.PI)).toBeLessThan(0.01);

    expect(lerpAngleShortest(0, Math.PI / 2, 0.25)).toBeCloseTo(Math.PI / 8, 6);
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

  it('rotates any city 30 deg toward the sunlit front-left side of the camera with getTargetSpinForCity', () => {
    const cityLons = [144.96, -0.13, 106.85, -74, 180];
    const eclipticLons = [0, 45, 90, 180, 270, 330];

    for (const cityLon of cityLons) {
      for (const eclipticLon of eclipticLons) {
        const spinRad = getTargetSpinForCity(cityLon, eclipticLon);
        // Test on equator so dot products against horizontal camera/sun vectors equal cos(30) and cos(60)
        const localPoint = latLonToSpherePoint(0, cityLon, 1);
        const worldPoint = rotateAroundY(localPoint, spinRad);

        const earth = getEarthOrbitPosition(eclipticLon, ORBIT_RADIUS);
        const cam = getSunRelativeCameraPosition(earth, eclipticLon, 1, 0, 0);
        const camDir = {
          x: cam.x - earth.x,
          y: cam.y - earth.y,
          z: cam.z - earth.z,
        };
        const sunDir = getSunDirectionFromEarth(eclipticLon);

        expect(dot(worldPoint, camDir)).toBeCloseTo(Math.cos(Math.PI / 6), 5);
        expect(dot(worldPoint, sunDir)).toBeCloseTo(Math.sin(Math.PI / 6), 5);
      }
    }
  });
});

describe('V2 utcHours-coupled 3D spin and night-side city focus math', () => {
  it('rotates Greenwich onto (-1, 0, 0) at 12:00 UTC on June Solstice', () => {
    const spinRad = getUtcSpinRad(90, 12);
    const localGreenwich = latLonToSpherePoint(0, 0, 1);
    const worldGreenwich = rotateAroundY(localGreenwich, spinRad);
    expect(dot(worldGreenwich, { x: -1, y: 0, z: 0 })).toBe(1);
  });

  it('rotates Melbourne (lon 145 E) onto (+1, 0, 0) at 02:20 UTC (2.3333333) on Dec Solstice', () => {
    const spinRad = getUtcSpinRad(270, 2.3333333);
    const localMelbourne = latLonToSpherePoint(0, 145, 1);
    const worldMelbourne = rotateAroundY(localMelbourne, spinRad);
    expect(dot(worldMelbourne, { x: 1, y: 0, z: 0 })).toBeGreaterThan(0.9999);
  });

  it('increases getUtcSpinRad by +15 deg per +1 utcHours (wrapped across +/- pi, eastward)', () => {
    const expectedDelta = (15 * Math.PI) / 180;
    for (const eclipticLon of [0, 90, 180, 270, 315]) {
      for (let hour = 0; hour < 24; hour += 1) {
        const a = getUtcSpinRad(eclipticLon, hour);
        const b = getUtcSpinRad(eclipticLon, hour + 1);
        expect(a).toBeGreaterThanOrEqual(-Math.PI);
        expect(a).toBeLessThanOrEqual(Math.PI);
        expect(b).toBeGreaterThanOrEqual(-Math.PI);
        expect(b).toBeLessThanOrEqual(Math.PI);
        const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
        expect(delta).toBeCloseTo(expectedDelta, 6);
      }
    }
  });

  it('aligns Sun-relative camera azimuth with rotated city horizontal vector for sunlit, night-side, and arbitrary cases', () => {
    const horizontalUnit = (v: { x: number; y: number; z: number }) => {
      const len = Math.hypot(v.x, v.z);
      return { x: v.x / len, y: 0, z: v.z / len };
    };

    const verifyAlignment = (eclipticLonDeg: number, cityLatDeg: number, cityLonDeg: number, utcHours: number) => {
      const spinRad = getUtcSpinRad(eclipticLonDeg, utcHours);
      const localCity = latLonToSpherePoint(cityLatDeg, cityLonDeg, 1);
      const worldCityHoriz = horizontalUnit(rotateAroundY(localCity, spinRad));

      const azimuthOffset = getCityFocusCameraAzimuthOffset(cityLonDeg, utcHours);
      const earthPos = getEarthOrbitPosition(eclipticLonDeg, ORBIT_RADIUS);
      const camPos = getSunRelativeCameraPosition(earthPos, eclipticLonDeg, 1, 0, azimuthOffset);
      const camDir = {
        x: camPos.x - earthPos.x,
        y: camPos.y - earthPos.y,
        z: camPos.z - earthPos.z,
      };

      expect(dot(worldCityHoriz, camDir)).toBeGreaterThan(0.9999);
    };

    // Sunlit city: Melbourne at 02:00 UTC on Dec Solstice (eclipticLon = 270)
    verifyAlignment(270, -37.81, 144.96, 2);
    // Night-side city: London at 02:00 UTC on Dec Solstice (eclipticLon = 270)
    verifyAlignment(270, 51.51, -0.13, 2);

    // Arbitrary combinations across ecliptic longitudes, city longitudes, and UTC hours
    for (const eclipticLon of [0, 37, 90, 180, 270, 323]) {
      for (const cityLon of [-122.42, -74.01, -0.13, 106.85, 144.96, 174.76]) {
        for (const utcHours of [0, 2.3333333, 6.5, 12, 18.75, 23.5]) {
          verifyAlignment(eclipticLon, 15, cityLon, utcHours);
        }
      }
    }
  });
});

describe('EarthScene transition cancellation and dispose/remount', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.doUnmock('three');
    vi.doUnmock('three/examples/jsm/controls/OrbitControls.js');
    vi.doUnmock('../src/renderers/webgl3d/textures');
    vi.resetModules();
  });

  function makeState(overrides: Partial<AppState> = {}): AppState {
    return {
      dayOfYear: 171.08,
      utcHours: 2,
      liveClock: false,
      tiltDeg: 23.5,
      showClimateBands: true,
      cameraMode: 'earth',
      renderMode: '3d',
      globeStyle: 'satellite',
      isPlaying: false,
      selectedCity: null,
      pinnedCityIds: ['melbourne', 'london', 'jakarta'],
      reducedMotion: false,
      webglAvailable: true,
      whyOpen: false,
      ...overrides,
    };
  }

  it('snaps scale and target cleanly when cancelling a camera mode transition', async () => {
    const { resolveCancelledCameraTransition } = await import(
      '../src/renderers/webgl3d/EarthScene'
    );
    const earthPos = { x: 11, y: 0, z: 0 };

    const orbitCancel = resolveCancelledCameraTransition(
      { targetMode: 'orbit', toScale: 1.55 },
      earthPos,
    );
    expect(orbitCancel).toEqual({ scale: 1.55, target: { x: 0, y: 0, z: 0 } });

    const earthCancel = resolveCancelledCameraTransition(
      { targetMode: 'earth', toScale: 1 },
      earthPos,
    );
    expect(earthCancel).toEqual({ scale: 1, target: earthPos });
  });

  it('snaps Earth scale/target on mid-transition drag and resets climate caches on dispose/remount', async () => {
    vi.resetModules();

    let nowMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const rafHolder: { cb: ((ts: number) => void) | null } = { cb: null };
    vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void) => {
      rafHolder.cb = cb;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {
      rafHolder.cb = null;
    });

    const actualThree = await vi.importActual<typeof import('three')>('three');
    const createdScenes: InstanceType<typeof actualThree.Scene>[] = [];
    const createdControls: Array<{
      target: InstanceType<typeof actualThree.Vector3>;
      minDistance: number;
      maxDistance: number;
      minPolarAngle: number;
      maxPolarAngle: number;
      update: ReturnType<typeof vi.fn>;
      dispose: ReturnType<typeof vi.fn>;
      emit: (event: string) => void;
    }> = [];
    const drawClimateSpy = vi.fn();

    vi.doMock('three', () => ({
      ...actualThree,
      WebGLRenderer: class MockWebGLRenderer {
        domElement = document.createElement('canvas');
        outputColorSpace = '';
        setClearColor = vi.fn();
        setPixelRatio = vi.fn();
        setSize = vi.fn();
        dispose = vi.fn();
        render = vi.fn((scene: InstanceType<typeof actualThree.Scene>) => {
          if (!createdScenes.includes(scene)) {
            createdScenes.push(scene);
          }
        });
      },
    }));

    vi.doMock('three/examples/jsm/controls/OrbitControls.js', () => ({
      OrbitControls: class MockOrbitControls {
        camera: InstanceType<typeof actualThree.PerspectiveCamera>;
        target = new actualThree.Vector3();
        enablePan = true;
        enableDamping = false;
        dampingFactor = 0.05;
        minDistance = 0;
        maxDistance = Infinity;
        minPolarAngle = 0;
        maxPolarAngle = Math.PI;
        private listeners = new Map<string, Set<() => void>>();
        update = vi.fn();
        dispose = vi.fn();
        constructor(camera: InstanceType<typeof actualThree.PerspectiveCamera>) {
          this.camera = camera;
          createdControls.push(this);
        }
        addEventListener(event: string, fn: () => void): void {
          const set = this.listeners.get(event) ?? new Set();
          set.add(fn);
          this.listeners.set(event, set);
        }
        removeEventListener(event: string, fn: () => void): void {
          this.listeners.get(event)?.delete(fn);
        }
        emit(event: string): void {
          for (const fn of this.listeners.get(event) ?? []) {
            fn();
          }
        }
      },
    }));

    vi.doMock('../src/renderers/webgl3d/textures', () => ({
      drawBaseEarthCanvas: vi.fn(),
      drawClimateBandsCanvas: drawClimateSpy,
    }));

    const { createWebgl3dRenderer } = await import('../src/renderers/webgl3d/EarthScene');

    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 800 });
    Object.defineProperty(container, 'clientHeight', { value: 600 });

    const renderer = createWebgl3dRenderer();
    renderer.mount(container);

    const astroJun = computeAstronomy(171.08, 23.5);
    renderer.update(makeState({ cameraMode: 'earth', showClimateBands: true }), astroJun);

    // Step initial frame so scene is captured
    rafHolder.cb?.(nowMs);
    const scene1 = createdScenes[0];
    const controls1 = createdControls[0];
    const earthGroup1 = scene1.children.find(
      (child) => child instanceof actualThree.Group,
    ) as InstanceType<typeof actualThree.Group>;
    const climateMesh1 = earthGroup1
      .children.find((c) => c instanceof actualThree.Group)
      ?.children.find((c) => c instanceof actualThree.Group)
      ?.children[1] as InstanceType<typeof actualThree.Mesh>;

    expect(climateMesh1.visible).toBe(true);
    const callsBeforeRemount = drawClimateSpy.mock.calls.length;
    expect(drawClimateSpy).toHaveBeenLastCalledWith(expect.any(HTMLCanvasElement), 23.5, true);

    // Start Earth -> Orbit transition, advance halfway (300ms / 600ms), then drag-cancel
    renderer.update(makeState({ cameraMode: 'orbit' }), astroJun);
    nowMs = 1300;
    rafHolder.cb?.(nowMs);
    expect(earthGroup1.scale.x).toBeGreaterThan(1);
    expect(earthGroup1.scale.x).toBeLessThan(1.25);

    controls1.emit('start');
    expect(earthGroup1.scale.x).toBeCloseTo(1.25, 6);
    expect(controls1.target.x).toBe(0);
    expect(controls1.target.y).toBe(0);
    expect(controls1.target.z).toBe(0);
    expect(controls1.minDistance).toBe(12);

    // Start Orbit -> Earth transition, advance halfway, then drag-cancel
    controls1.emit('end');
    renderer.update(makeState({ cameraMode: 'earth' }), astroJun);
    nowMs = 1600;
    rafHolder.cb?.(nowMs);
    expect(earthGroup1.scale.x).toBeGreaterThan(1);
    expect(earthGroup1.scale.x).toBeLessThan(1.25);

    controls1.emit('start');
    expect(earthGroup1.scale.x).toBeCloseTo(1, 6);
    expect(controls1.target.x).toBeCloseTo(earthGroup1.position.x, 5);
    expect(controls1.target.y).toBeCloseTo(earthGroup1.position.y, 5);
    expect(controls1.target.z).toBeCloseTo(earthGroup1.position.z, 5);
    expect(controls1.maxDistance).toBe(8.5);

    // Dispose and re-mount with the exact same tiltDeg and showClimateBands: true
    renderer.dispose();
    renderer.mount(container);
    renderer.update(makeState({ cameraMode: 'earth', tiltDeg: 23.5, showClimateBands: true }), astroJun);
    rafHolder.cb?.(nowMs);

    const scene2 = createdScenes[1];
    const earthGroup2 = scene2.children.find(
      (child) => child instanceof actualThree.Group,
    ) as InstanceType<typeof actualThree.Group>;
    const climateMesh2 = earthGroup2
      .children.find((c) => c instanceof actualThree.Group)
      ?.children.find((c) => c instanceof actualThree.Group)
      ?.children[1] as InstanceType<typeof actualThree.Mesh>;

    // buildScene calls drawClimateBandsCanvas(..., false), then update must redraw (..., true)
    expect(drawClimateSpy.mock.calls.length).toBe(callsBeforeRemount + 2);
    expect(drawClimateSpy).toHaveBeenLastCalledWith(expect.any(HTMLCanvasElement), 23.5, true);
    expect(climateMesh2.visible).toBe(true);
    renderer.dispose();
  });
});

describe('EarthScene V2 UTC spin, dynamic pins, lazy satellite shader, and night-side city focus', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.doUnmock('three');
    vi.doUnmock('three/examples/jsm/controls/OrbitControls.js');
    vi.doUnmock('../src/renderers/webgl3d/textures');
    vi.resetModules();
  });

  function makeState(overrides: Partial<AppState> = {}): AppState {
    return {
      dayOfYear: 354.44,
      utcHours: 2,
      liveClock: false,
      tiltDeg: 23.5,
      showClimateBands: true,
      cameraMode: 'earth',
      renderMode: '3d',
      globeStyle: 'stylized',
      isPlaying: false,
      selectedCity: null,
      pinnedCityIds: ['melbourne', 'london', 'jakarta'],
      reducedMotion: false,
      webglAvailable: true,
      whyOpen: false,
      ...overrides,
    };
  }

  function citiesFromIds(ids: readonly string[]): CityConfig[] {
    return ids.map((id) => {
      const city = getCityById(id);
      if (!city) {
        throw new Error(`Missing test city: ${id}`);
      }
      return city;
    });
  }

  async function setupMockedEarthScene() {
    vi.resetModules();
    let nowMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const rafHolder: { cb: ((ts: number) => void) | null } = { cb: null };
    vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void) => {
      rafHolder.cb = cb;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {
      rafHolder.cb = null;
    });

    const actualThree = await vi.importActual<typeof import('three')>('three');
    const createdScenes: InstanceType<typeof actualThree.Scene>[] = [];
    const createdCameras: InstanceType<typeof actualThree.PerspectiveCamera>[] = [];
    const createdControls: Array<{
      target: InstanceType<typeof actualThree.Vector3>;
      update: ReturnType<typeof vi.fn>;
      dispose: ReturnType<typeof vi.fn>;
      emit: (event: string) => void;
    }> = [];

    vi.doMock('three', () => ({
      ...actualThree,
      WebGLRenderer: class MockWebGLRenderer {
        domElement = document.createElement('canvas');
        outputColorSpace = '';
        setClearColor = vi.fn();
        setPixelRatio = vi.fn();
        setSize = vi.fn();
        dispose = vi.fn();
        render = vi.fn((scene: InstanceType<typeof actualThree.Scene>, cam: InstanceType<typeof actualThree.PerspectiveCamera>) => {
          if (!createdScenes.includes(scene)) {
            createdScenes.push(scene);
          }
          if (!createdCameras.includes(cam)) {
            createdCameras.push(cam);
          }
        });
      },
    }));

    vi.doMock('three/examples/jsm/controls/OrbitControls.js', () => ({
      OrbitControls: class MockOrbitControls {
        camera: InstanceType<typeof actualThree.PerspectiveCamera>;
        target = new actualThree.Vector3();
        enablePan = true;
        enableDamping = false;
        dampingFactor = 0.05;
        minDistance = 0;
        maxDistance = Infinity;
        minPolarAngle = 0;
        maxPolarAngle = Math.PI;
        private listeners = new Map<string, Set<() => void>>();
        update = vi.fn();
        dispose = vi.fn();
        constructor(camera: InstanceType<typeof actualThree.PerspectiveCamera>) {
          this.camera = camera;
          createdControls.push(this);
        }
        addEventListener(event: string, fn: () => void): void {
          const set = this.listeners.get(event) ?? new Set();
          set.add(fn);
          this.listeners.set(event, set);
        }
        removeEventListener(event: string, fn: () => void): void {
          this.listeners.get(event)?.delete(fn);
        }
        emit(event: string): void {
          for (const fn of this.listeners.get(event) ?? []) {
            fn();
          }
        }
      },
    }));

    vi.doMock('../src/renderers/webgl3d/textures', () => ({
      drawBaseEarthCanvas: vi.fn(),
      drawClimateBandsCanvas: vi.fn(),
    }));

    const { createWebgl3dRenderer } = await import('../src/renderers/webgl3d/EarthScene');

    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 800 });
    Object.defineProperty(container, 'clientHeight', { value: 600 });

    const getHandles = (sceneIndex = 0) => {
      const scene = createdScenes[sceneIndex];
      const earthOrbitGroup = scene.children.find(
        (child) => child instanceof actualThree.Group,
      ) as InstanceType<typeof actualThree.Group>;
      const tiltGroup = earthOrbitGroup.children.find(
        (child) => child instanceof actualThree.Group,
      ) as InstanceType<typeof actualThree.Group>;
      const spinGroup = tiltGroup.children.find(
        (child) => child instanceof actualThree.Group,
      ) as InstanceType<typeof actualThree.Group>;
      const earthMesh = spinGroup.children[0] as InstanceType<typeof actualThree.Mesh>;
      const dynamicPinsGroup = spinGroup.children[2] as InstanceType<typeof actualThree.Group>;
      return {
        scene,
        camera: createdCameras[sceneIndex],
        controls: createdControls[sceneIndex],
        earthOrbitGroup,
        tiltGroup,
        spinGroup,
        earthMesh,
        dynamicPinsGroup,
      };
    };

    return {
      actualThree,
      container,
      createWebgl3dRenderer,
      getHandles,
      advanceTo: (ms: number) => {
        nowMs = ms;
        rafHolder.cb?.(nowMs);
      },
      getNow: () => nowMs,
    };
  }

  it('couples spinGroup.rotation.y to getUtcSpinRad without decorative 24s drift and lerps over 120ms on UTC jumps', async () => {
    const env = await setupMockedEarthScene();
    const renderer = env.createWebgl3dRenderer();
    renderer.mount(env.container);

    const state2 = makeState({ utcHours: 2, reducedMotion: false });
    const astro = computeAstronomy(state2.dayOfYear, state2.tiltDeg, 2);
    renderer.update(state2, astro);
    env.advanceTo(1000);

    const { spinGroup } = env.getHandles();
    const spinAt2 = getUtcSpinRad(astro.eclipticLonDeg, 2);
    expect(spinGroup.rotation.y).toBeCloseTo(spinAt2, 6);

    // Advancing 10 seconds with unchanged utcHours must NOT spin Earth decoratively.
    env.advanceTo(11_000);
    expect(spinGroup.rotation.y).toBeCloseTo(spinAt2, 6);

    // Discrete UTC jump 2 -> 14 eases over 120ms along shortest angle.
    const state14 = makeState({ utcHours: 14, reducedMotion: false });
    const astro14 = computeAstronomy(state14.dayOfYear, state14.tiltDeg, 14);
    renderer.update(state14, astro14);

    // Unrelated update (e.g. toggling climate bands / advancing dayOfYear) mid-jump must preserve spinTransition.
    const midDayState = makeState({
      dayOfYear: state14.dayOfYear + 2,
      utcHours: 14,
      showClimateBands: false,
      reducedMotion: false,
    });
    const midDayAstro = computeAstronomy(midDayState.dayOfYear, midDayState.tiltDeg, 14);
    renderer.update(midDayState, midDayAstro);

    env.advanceTo(11_060);
    const spinAt14 = getUtcSpinRad(midDayAstro.eclipticLonDeg, 14);
    const rawMid = lerpAngleShortest(spinAt2, spinAt14, 1 - 0.5 ** 3);
    const expectedMid = Math.atan2(Math.sin(rawMid), Math.cos(rawMid));
    expect(spinGroup.rotation.y).toBeGreaterThanOrEqual(-Math.PI);
    expect(spinGroup.rotation.y).toBeLessThanOrEqual(Math.PI);
    expect(spinGroup.rotation.y).toBeCloseTo(expectedMid, 4);

    env.advanceTo(11_120);
    expect(spinGroup.rotation.y).toBeCloseTo(spinAt14, 6);

    // Reduced motion snaps immediately.
    const state20 = makeState({ utcHours: 20, reducedMotion: true });
    const astro20 = computeAstronomy(state20.dayOfYear, state20.tiltDeg, 20);
    renderer.update(state20, astro20);
    expect(spinGroup.rotation.y).toBeCloseTo(getUtcSpinRad(astro20.eclipticLonDeg, 20), 6);

    renderer.dispose();
  });

  it('rebuilds dynamic 1..4 city pins cleanly and disposes replaced pin materials without leaks', async () => {
    const env = await setupMockedEarthScene();
    const renderer = env.createWebgl3dRenderer();
    renderer.mount(env.container);

    const spyMaterials = (group: InstanceType<typeof env.actualThree.Group>) => {
      const disposed: ReturnType<typeof vi.spyOn>[] = [];
      for (const pin of group.children) {
        for (const child of pin.children) {
          if (child instanceof env.actualThree.Mesh) {
            const mat = child.material as InstanceType<typeof env.actualThree.MeshBasicMaterial>;
            if (mat.color.getHex() !== 0xf8fafc) {
              const unique = disposed.find((s) => s.getMockName() === mat.uuid);
              if (!unique) {
                const s = vi.spyOn(mat, 'dispose').mockName(mat.uuid);
                disposed.push(s);
              }
            }
          }
        }
      }
      return disposed;
    };

    const s3 = makeState({ pinnedCityIds: ['melbourne', 'london', 'jakarta'] });
    renderer.update(s3, computeAstronomy(s3.dayOfYear, s3.tiltDeg, s3.utcHours, citiesFromIds(s3.pinnedCityIds)));
    env.advanceTo(1000);

    const { dynamicPinsGroup } = env.getHandles();
    expect(dynamicPinsGroup.children.length).toBe(3);
    const mats3 = spyMaterials(dynamicPinsGroup);
    expect(mats3.length).toBe(6); // 3 pins x (accentMat + highlightMat)

    // Unchanged signature does NOT rebuild or dispose.
    renderer.update(s3, computeAstronomy(s3.dayOfYear, s3.tiltDeg, s3.utcHours, citiesFromIds(s3.pinnedCityIds)));
    expect(mats3.every((s) => s.mock.calls.length === 0)).toBe(true);

    // Add Tokyo -> 4 pins, all 6 previous pin materials disposed, slot colors match spec.
    const s4 = makeState({ pinnedCityIds: ['melbourne', 'london', 'jakarta', 'tokyo'] });
    renderer.update(s4, computeAstronomy(s4.dayOfYear, s4.tiltDeg, s4.utcHours, citiesFromIds(s4.pinnedCityIds)));
    expect(dynamicPinsGroup.children.length).toBe(4);
    expect(mats3.every((s) => s.mock.calls.length === 1)).toBe(true);

    const expectedColors = [0xfbbf24, 0x38bdf8, 0xfb923c, 0xa78bfa];
    dynamicPinsGroup.children.forEach((pin, idx) => {
      const head = pin.children[2] as InstanceType<typeof env.actualThree.Mesh>;
      const mat = head.material as InstanceType<typeof env.actualThree.MeshBasicMaterial>;
      expect(mat.color.getHex()).toBe(expectedColors[idx]);
    });

    // Shrink to 1 pin -> previous 8 materials disposed.
    const mats4 = spyMaterials(dynamicPinsGroup);
    expect(mats4.length).toBe(8);
    const s1 = makeState({ pinnedCityIds: ['melbourne'] });
    renderer.update(s1, computeAstronomy(s1.dayOfYear, s1.tiltDeg, s1.utcHours, citiesFromIds(s1.pinnedCityIds)));
    expect(dynamicPinsGroup.children.length).toBe(1);
    expect(mats4.every((s) => s.mock.calls.length === 1)).toBe(true);

    const mats1 = spyMaterials(dynamicPinsGroup);
    renderer.dispose();
    expect(mats1.every((s) => s.mock.calls.length === 1)).toBe(true);
  });

  it('lazily loads satellite WebP textures only in satellite mode, falls back silently on error, and disposes late textures after dispose()', async () => {
    const env = await setupMockedEarthScene();

    // 1. Lazy load + cached swap
    let resolvePair!: (pair: { day: InstanceType<typeof env.actualThree.Texture>; night: InstanceType<typeof env.actualThree.Texture> }) => void;
    const dayTex = new env.actualThree.Texture();
    const nightTex = new env.actualThree.Texture();
    const loadSpy = vi.fn(
      () =>
        new Promise<{ day: InstanceType<typeof env.actualThree.Texture>; night: InstanceType<typeof env.actualThree.Texture> }>((resolve) => {
          resolvePair = resolve;
        }),
    );

    const renderer = env.createWebgl3dRenderer({ loadSatelliteTextures: loadSpy });
    renderer.mount(env.container);
    const astro = computeAstronomy(354.44, 23.5, 2);

    // Stylized mode must NOT trigger WebP loading.
    renderer.update(makeState({ globeStyle: 'stylized' }), astro);
    env.advanceTo(1000);
    expect(loadSpy).not.toHaveBeenCalled();

    const { earthMesh } = env.getHandles();
    expect(earthMesh.material).toBeInstanceOf(env.actualThree.MeshStandardMaterial);

    // Switching to satellite triggers load exactly once while keeping stylized Earth visible.
    renderer.update(makeState({ globeStyle: 'satellite' }), astro);
    expect(loadSpy).toHaveBeenCalledTimes(1);
    expect(earthMesh.material).toBeInstanceOf(env.actualThree.MeshStandardMaterial);

    resolvePair({ day: dayTex, night: nightTex });
    await Promise.resolve();
    await Promise.resolve();
    expect(earthMesh.material).toBeInstanceOf(env.actualThree.ShaderMaterial);

    // Switching stylized <-> satellite swaps instantaneously without reloading.
    renderer.update(makeState({ globeStyle: 'stylized' }), astro);
    expect(earthMesh.material).toBeInstanceOf(env.actualThree.MeshStandardMaterial);
    renderer.update(makeState({ globeStyle: 'satellite' }), astro);
    expect(earthMesh.material).toBeInstanceOf(env.actualThree.ShaderMaterial);
    expect(loadSpy).toHaveBeenCalledTimes(1);
    renderer.dispose();

    // 2. Load failure falls back silently to stylized material
    const failLoader = vi.fn(() => Promise.reject(new Error('network error')));
    const failRenderer = env.createWebgl3dRenderer({ loadSatelliteTextures: failLoader });
    failRenderer.mount(env.container);
    failRenderer.update(makeState({ globeStyle: 'satellite' }), astro);
    env.advanceTo(2000);
    await Promise.resolve();
    await Promise.resolve();
    expect(failLoader).toHaveBeenCalledTimes(1);
    expect(env.getHandles(1).earthMesh.material).toBeInstanceOf(env.actualThree.MeshStandardMaterial);
    failRenderer.dispose();

    // 3. Post-dispose late resolution disposes both textures without attaching
    const lateResolvers: Array<
      (pair: { day: InstanceType<typeof env.actualThree.Texture>; night: InstanceType<typeof env.actualThree.Texture> }) => void
    > = [];
    const lateDay = new env.actualThree.Texture();
    const lateNight = new env.actualThree.Texture();
    const lateDayDispose = vi.spyOn(lateDay, 'dispose');
    const lateNightDispose = vi.spyOn(lateNight, 'dispose');
    const lateLoader = vi.fn(
      () =>
        new Promise<{ day: InstanceType<typeof env.actualThree.Texture>; night: InstanceType<typeof env.actualThree.Texture> }>((resolve) => {
          lateResolvers.push(resolve);
        }),
    );

    const lateRenderer = env.createWebgl3dRenderer({ loadSatelliteTextures: lateLoader });
    lateRenderer.mount(env.container);
    lateRenderer.update(makeState({ globeStyle: 'satellite' }), astro);
    lateRenderer.dispose();
    // Even if remounted before the old promise resolves, stale textures must still be disposed.
    lateRenderer.mount(env.container);
    lateRenderer.update(makeState({ globeStyle: 'satellite' }), astro);
    env.advanceTo(3000);

    lateResolvers[0]({ day: lateDay, night: lateNight });
    await Promise.resolve();
    await Promise.resolve();
    expect(lateDayDispose).toHaveBeenCalledTimes(1);
    expect(lateNightDispose).toHaveBeenCalledTimes(1);
    expect(env.getHandles(2).earthMesh.material).toBeInstanceOf(env.actualThree.MeshStandardMaterial);
    lateRenderer.dispose();
  });

  it('orbits camera to night-side city azimuth over 450ms in earth mode without altering utcHours or Earth spin', async () => {
    const env = await setupMockedEarthScene();
    const renderer = env.createWebgl3dRenderer();
    renderer.mount(env.container);

    const state = makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'earth', reducedMotion: false });
    const astro = computeAstronomy(state.dayOfYear, state.tiltDeg, 2);
    renderer.update(state, astro);
    env.advanceTo(1000);

    const { camera, controls, earthOrbitGroup, spinGroup } = env.getHandles();
    const initialSpin = spinGroup.rotation.y;
    const london = getCityById('london')!;
    const expectedAz = getCityFocusCameraAzimuthOffset(london.lon, 2);

    renderer.focusCity('london');
    env.advanceTo(1450);

    // Earth spin remains completely locked to 02:00 UTC.
    expect(spinGroup.rotation.y).toBeCloseTo(initialSpin, 6);

    // Camera horizontal direction matches London's night-side azimuth offset.
    const camOffset = {
      x: camera.position.x - earthOrbitGroup.position.x,
      z: camera.position.z - earthOrbitGroup.position.z,
    };
    const camLen = Math.hypot(camOffset.x, camOffset.z);
    const expectedCam = getSunRelativeCameraPosition(
      earthOrbitGroup.position,
      astro.eclipticLonDeg,
      1,
      0,
      expectedAz,
    );
    const expectedDir = {
      x: expectedCam.x - earthOrbitGroup.position.x,
      z: expectedCam.z - earthOrbitGroup.position.z,
    };
    const dotHoriz = (camOffset.x / camLen) * expectedDir.x + (camOffset.z / camLen) * expectedDir.z;
    expect(dotHoriz).toBeGreaterThan(0.9999);

    // Drag cancels an in-flight focus transition cleanly.
    renderer.focusCity('melbourne');
    env.advanceTo(1600);
    const dragAzX = camera.position.x;
    controls.emit('start');
    env.advanceTo(2200);
    expect(camera.position.x).toBeCloseTo(dragAzX, 4);

    // Reduced motion snaps camera azimuth immediately.
    controls.emit('end');
    const rmState = makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'earth', reducedMotion: true });
    renderer.update(rmState, astro);
    renderer.focusCity('jakarta');
    const jakarta = getCityById('jakarta')!;
    const jakartaExpected = getSunRelativeCameraPosition(
      earthOrbitGroup.position,
      astro.eclipticLonDeg,
      1,
      0,
      getCityFocusCameraAzimuthOffset(jakarta.lon, 2),
    );
    const jOffsetX = camera.position.x - earthOrbitGroup.position.x;
    const jOffsetZ = camera.position.z - earthOrbitGroup.position.z;
    const jLen = Math.hypot(jOffsetX, jOffsetZ);
    const jDot =
      (jOffsetX / jLen) * (jakartaExpected.x - earthOrbitGroup.position.x) +
      (jOffsetZ / jLen) * (jakartaExpected.z - earthOrbitGroup.position.z);
    expect(jDot).toBeGreaterThan(0.9999);

    renderer.dispose();
  });

  it('hides the 3D Sun in earth mode, shows it in orbit mode, and reports sun-left alignment changes', async () => {
    const env = await setupMockedEarthScene();
    const onSunLeftAlignedChange = vi.fn();
    const renderer = env.createWebgl3dRenderer({ onSunLeftAlignedChange });
    renderer.mount(env.container);

    const stateEarth = makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'earth', reducedMotion: true });
    const astro = computeAstronomy(stateEarth.dayOfYear, stateEarth.tiltDeg, 2);
    renderer.update(stateEarth, astro);
    env.advanceTo(1000);

    const { scene } = env.getHandles();
    const sunGroup = scene.getObjectByName('sun-group');
    const orbitPropsGroup = scene.children.filter((c) => c instanceof env.actualThree.Group)[1];
    expect(sunGroup).toBeDefined();
    expect(orbitPropsGroup.visible).toBe(false);
    expect(sunGroup!.visible).toBe(false);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(true);

    // Focusing London at 02:00 UTC orbits camera behind Earth (off-axis -> aligned=false)
    renderer.focusCity('london');
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(false);

    // Switching to orbit mode shows the Sun and orbit props while keeping aligned=false
    renderer.update(makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'orbit', reducedMotion: true }), astro);
    expect(orbitPropsGroup.visible).toBe(true);
    expect(sunGroup!.visible).toBe(true);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(false);

    renderer.dispose();
  });

  it('disposes a late-resolving companion texture when the other WebP fails in the default loader', async () => {
    vi.resetModules();

    try {
      vi.stubGlobal('requestAnimationFrame', () => 1);
      vi.stubGlobal('cancelAnimationFrame', () => {});

      const actualThree = await vi.importActual<typeof import('three')>('three');
      const callbacks = new Map<
        string,
        {
          onLoad: (tex: InstanceType<typeof actualThree.Texture>) => void;
          onError?: (err: unknown) => void;
        }
      >();

      vi.doMock('three', () => ({
        ...actualThree,
        WebGLRenderer: class MockWebGLRenderer {
          domElement = document.createElement('canvas');
          outputColorSpace = '';
          setClearColor = vi.fn();
          setPixelRatio = vi.fn();
          setSize = vi.fn();
          dispose = vi.fn();
          render = vi.fn();
        },
        TextureLoader: class MockTextureLoader {
          load(
            url: string,
            onLoad: (tex: InstanceType<typeof actualThree.Texture>) => void,
            _onProgress?: unknown,
            onError?: (err: unknown) => void,
          ) {
            callbacks.set(url, { onLoad, onError });
          }
        },
      }));

      vi.doMock('three/examples/jsm/controls/OrbitControls.js', () => ({
        OrbitControls: class MockOrbitControls {
          target = new actualThree.Vector3();
          enablePan = true;
          enableDamping = false;
          dampingFactor = 0.05;
          minDistance = 0;
          maxDistance = Infinity;
          minPolarAngle = 0;
          maxPolarAngle = Math.PI;
          update = vi.fn();
          dispose = vi.fn();
          addEventListener = vi.fn();
          removeEventListener = vi.fn();
        },
      }));

      vi.doMock('../src/renderers/webgl3d/textures', () => ({
        drawBaseEarthCanvas: vi.fn(),
        drawClimateBandsCanvas: vi.fn(),
      }));

      const { createWebgl3dRenderer } = await import('../src/renderers/webgl3d/EarthScene');

      const container = document.createElement('div');
      Object.defineProperty(container, 'clientWidth', { value: 800 });
      Object.defineProperty(container, 'clientHeight', { value: 600 });

      const renderer = createWebgl3dRenderer();
      renderer.mount(container);
      const astro = computeAstronomy(354.44, 23.5, 2);
      renderer.update(makeState({ globeStyle: 'satellite' }), astro);

      expect(callbacks.has('/textures/earth-day.webp')).toBe(true);
      expect(callbacks.has('/textures/earth-night.webp')).toBe(true);

      // Day fails first; night resolves later and must still be disposed.
      callbacks.get('/textures/earth-day.webp')!.onError?.(new Error('day failed'));
      const lateNightTex = new actualThree.Texture();
      const lateNightDispose = vi.spyOn(lateNightTex, 'dispose');
      callbacks.get('/textures/earth-night.webp')!.onLoad(lateNightTex);

      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(lateNightDispose).toHaveBeenCalledTimes(1);
      renderer.dispose();
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('three');
    }
  });

  it('uses neutral silver pole caps, enlarges Sun past Orbit-scaled Earth, and adds perihelion/aphelion markers', async () => {
    const env = await setupMockedEarthScene();
    const renderer = env.createWebgl3dRenderer();
    renderer.mount(env.container);
    const astro = computeAstronomy(354.44, 23.5, 2);
    renderer.update(makeState({ cameraMode: 'orbit', reducedMotion: true }), astro);
    env.advanceTo(1000);

    const { scene, earthOrbitGroup } = env.getHandles();
    const northCap = scene.getObjectByName('north-pole-cap') as InstanceType<typeof env.actualThree.Mesh>;
    const southCap = scene.getObjectByName('south-pole-cap') as InstanceType<typeof env.actualThree.Mesh>;
    expect(northCap).toBeDefined();
    expect(southCap).toBeDefined();
    const northHex = (northCap.material as InstanceType<typeof env.actualThree.MeshBasicMaterial>).color.getHex();
    const southHex = (southCap.material as InstanceType<typeof env.actualThree.MeshBasicMaterial>).color.getHex();
    expect(northHex).toBe(0xe2e8f0);
    expect(southHex).toBe(0xcbd5e1);
    const pinColors = [0xfbbf24, 0x38bdf8, 0xfb923c, 0xa78bfa];
    expect(pinColors).not.toContain(northHex);
    expect(pinColors).not.toContain(southHex);

    const sunCore = scene.getObjectByName('sun-core') as InstanceType<typeof env.actualThree.Mesh>;
    expect(sunCore).toBeDefined();
    const sunRadius = (sunCore.geometry as InstanceType<typeof env.actualThree.SphereGeometry>).parameters.radius;
    expect(earthOrbitGroup.scale.x).toBeCloseTo(1.25, 6);
    expect(sunRadius).toBeCloseTo(2.6, 5);
    expect(sunRadius).toBeGreaterThan(EARTH_RADIUS * earthOrbitGroup.scale.x);

    const perihelion = scene.getObjectByName('perihelion-marker');
    const aphelion = scene.getObjectByName('aphelion-marker');
    expect(perihelion).toBeDefined();
    expect(aphelion).toBeDefined();
    const expectedPeri = getEarthOrbitPosition(getEclipticLongitudeDeg(2), ORBIT_RADIUS);
    const expectedAph = getEarthOrbitPosition(getEclipticLongitudeDeg(184), ORBIT_RADIUS);
    expect(perihelion!.position.x).toBeCloseTo(expectedPeri.x, 3);
    expect(perihelion!.position.z).toBeCloseTo(expectedPeri.z, 3);
    expect(aphelion!.position.x).toBeCloseTo(expectedAph.x, 3);
    expect(aphelion!.position.z).toBeCloseTo(expectedAph.z, 3);

    renderer.dispose();
  });

  it('projects [data-3d-labels] for earth city/pole labels with back-hemisphere culling and orbit labels', async () => {
    const env = await setupMockedEarthScene();
    const renderer = env.createWebgl3dRenderer();
    renderer.mount(env.container);

    // At 18:00 UTC on Dec solstice, London (~0° lon) faces the default camera (front hemisphere),
    // while Melbourne (~145° E) sits on the back hemisphere.
    const earthState = makeState({ dayOfYear: 354.44, utcHours: 18, cameraMode: 'earth', reducedMotion: true });
    const earthAstro = computeAstronomy(earthState.dayOfYear, earthState.tiltDeg, 18);
    renderer.update(earthState, earthAstro);
    env.advanceTo(1000);

    const labelsRoot = env.container.querySelector<HTMLElement>('[data-3d-labels]');
    expect(labelsRoot).not.toBeNull();
    expect(labelsRoot?.getAttribute('aria-hidden')).toBe('true');

    const londonLabel = labelsRoot!.querySelector<HTMLElement>('[data-city-label="london"]')!;
    const melbourneLabel = labelsRoot!.querySelector<HTMLElement>('[data-city-label="melbourne"]')!;
    const northLabel = labelsRoot!.querySelector<HTMLElement>('[data-pole-label="N"]')!;
    const southLabel = labelsRoot!.querySelector<HTMLElement>('[data-pole-label="S"]')!;

    expect(londonLabel.textContent).toBe('London');
    expect(londonLabel.style.opacity).toBe('1');
    expect(londonLabel.style.transform).toContain('translate3d(');
    expect(londonLabel.style.left).toBe('');
    expect(londonLabel.style.top).toBe('');
    expect(melbourneLabel.style.opacity).toBe('0');
    expect(northLabel.style.opacity).toBe('1');
    expect(southLabel.style.opacity).toBe('1');

    // At Dec 21, 05:30 UTC, Jakarta sits on the sunlit left limb while Melbourne is sunlit front
    // and London sits behind Earth. Both Melbourne and Jakarta labels must stay visible.
    const defaultState = makeState({ dayOfYear: 354.44, utcHours: 5.5, cameraMode: 'earth', reducedMotion: true });
    const defaultAstro = computeAstronomy(defaultState.dayOfYear, defaultState.tiltDeg, 5.5);
    renderer.update(defaultState, defaultAstro);
    env.advanceTo(1050);

    const jakartaLabel = labelsRoot!.querySelector<HTMLElement>('[data-city-label="jakarta"]')!;
    expect(melbourneLabel.style.opacity).toBe('1');
    expect(jakartaLabel.style.opacity).toBe('1');
    expect(londonLabel.style.opacity).toBe('0');

    // Orbit mode hides city/pole labels and shows Mar/Jun/Sep/Dec + perihelion/aphelion labels
    renderer.update(makeState({ dayOfYear: 354.44, utcHours: 18, cameraMode: 'orbit', reducedMotion: true }), earthAstro);
    env.advanceTo(1100);

    expect(londonLabel.style.opacity).toBe('0');
    expect(northLabel.style.opacity).toBe('0');
    expect(southLabel.style.opacity).toBe('0');

    for (const [key, text] of [
      ['mar', 'Mar'],
      ['jun', 'Jun'],
      ['sep', 'Sep'],
      ['dec', 'Dec'],
      ['perihelion', 'Jan 3 closest'],
      ['aphelion', 'Jul 4 farthest'],
    ] as const) {
      const el = labelsRoot!.querySelector<HTMLElement>(`[data-orbit-label="${key}"]`);
      expect(el).not.toBeNull();
      expect(el!.textContent).toBe(text);
      expect(el!.style.opacity).toBe('1');
      expect(el!.style.transform).toContain('translate3d(');
    }

    renderer.dispose();
    expect(env.container.querySelector('[data-3d-labels]')).toBeNull();
  });

  it('resets view via resetView() smoothly over 450ms and instantly under reducedMotion', async () => {
    const env = await setupMockedEarthScene();
    const onSunLeftAlignedChange = vi.fn();
    const onViewOffDefaultChange = vi.fn();
    const renderer = env.createWebgl3dRenderer({
      onSunLeftAlignedChange,
      onViewOffDefaultChange,
    });
    renderer.mount(env.container);

    const state = makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'earth', reducedMotion: false });
    const astro = computeAstronomy(state.dayOfYear, state.tiltDeg, 2);
    renderer.update(state, astro);
    env.advanceTo(1000);

    const { camera, earthOrbitGroup } = env.getHandles();
    const defaultPos = camera.position.clone();
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(false);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(true);

    // Focus London (night side at 02:00 UTC) so view moves well off default
    renderer.focusCity('london');
    env.advanceTo(1450);
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(true);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(false);
    const offDefaultDistToHome = camera.position.distanceTo(defaultPos);
    expect(offDefaultDistToHome).toBeGreaterThan(2);

    // Smooth reset back to default Sun-left framing over 450ms
    renderer.resetView?.();
    env.advanceTo(1675);
    expect(camera.position.distanceTo(defaultPos)).toBeLessThan(offDefaultDistToHome);
    expect(camera.position.distanceTo(defaultPos)).toBeGreaterThan(0.1);

    env.advanceTo(1900);
    expect(camera.position.x).toBeCloseTo(defaultPos.x, 4);
    expect(camera.position.y).toBeCloseTo(defaultPos.y, 4);
    expect(camera.position.z).toBeCloseTo(defaultPos.z, 4);
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(false);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(true);

    // Reduced motion snaps immediately
    renderer.update(makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'earth', reducedMotion: true }), astro);
    renderer.focusCity('london');
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(true);
    renderer.resetView?.();
    expect(camera.position.x).toBeCloseTo(defaultPos.x, 4);
    expect(camera.position.y).toBeCloseTo(defaultPos.y, 4);
    expect(camera.position.z).toBeCloseTo(defaultPos.z, 4);
    expect(camera.position.distanceTo(earthOrbitGroup.position)).toBeCloseTo(6.6, 4);
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(false);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(true);

    renderer.dispose();
  });

  it('resets user offsets cleanly when resetView() is called mid orbit-to-earth transition or in orbit mode', async () => {
    const env = await setupMockedEarthScene();
    const onSunLeftAlignedChange = vi.fn();
    const onViewOffDefaultChange = vi.fn();
    const renderer = env.createWebgl3dRenderer({
      onSunLeftAlignedChange,
      onViewOffDefaultChange,
    });
    renderer.mount(env.container);

    const earthState = makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'earth', reducedMotion: false });
    const orbitState = makeState({ dayOfYear: 354.44, utcHours: 2, cameraMode: 'orbit', reducedMotion: false });
    const astro = computeAstronomy(earthState.dayOfYear, earthState.tiltDeg, 2);
    renderer.update(earthState, astro);
    env.advanceTo(1000);

    const { camera } = env.getHandles();
    const defaultPos = camera.position.clone();

    // 1. Move off-default in earth mode, transition to orbit, start orbit -> earth, then resetView() mid-transition.
    renderer.focusCity('london');
    env.advanceTo(1450);
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(true);

    renderer.update(orbitState, astro);
    env.advanceTo(2050); // orbit transition completes

    renderer.update(earthState, astro);
    env.advanceTo(2350); // halfway through 600ms orbit -> earth transition
    renderer.resetView?.();

    env.advanceTo(2650); // orbit -> earth transition completes on default Sun-left framing
    expect(camera.position.x).toBeCloseTo(defaultPos.x, 4);
    expect(camera.position.y).toBeCloseTo(defaultPos.y, 4);
    expect(camera.position.z).toBeCloseTo(defaultPos.z, 4);
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(false);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(true);

    // 2. Move off-default in earth mode, switch to orbit, call resetView() in orbit mode, then return to earth.
    renderer.focusCity('london');
    env.advanceTo(3100);
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(true);

    renderer.update(orbitState, astro);
    env.advanceTo(3700);
    renderer.resetView?.();
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(false);

    renderer.update(earthState, astro);
    env.advanceTo(4300);
    expect(camera.position.x).toBeCloseTo(defaultPos.x, 4);
    expect(camera.position.y).toBeCloseTo(defaultPos.y, 4);
    expect(camera.position.z).toBeCloseTo(defaultPos.z, 4);
    expect(onViewOffDefaultChange).toHaveBeenLastCalledWith(false);
    expect(onSunLeftAlignedChange).toHaveBeenLastCalledWith(true);

    renderer.dispose();
  });
});
