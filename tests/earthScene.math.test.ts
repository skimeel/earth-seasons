import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeAstronomy } from '../src/engine/astronomy';
import type { AppState } from '../src/types';
import {
  EARTH_RADIUS,
  ORBIT_RADIUS,
  getEarthOrbitPosition,
  getNorthPoleDirection,
  getSunDirectionFromEarth,
  getSunRelativeCameraPosition,
  getTargetSpinForCity,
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
      tiltDeg: 23.5,
      showClimateBands: true,
      cameraMode: 'earth',
      renderMode: '3d',
      isPlaying: false,
      selectedCity: null,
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
    expect(earthGroup1.scale.x).toBeLessThan(1.55);

    controls1.emit('start');
    expect(earthGroup1.scale.x).toBeCloseTo(1.55, 6);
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
    expect(earthGroup1.scale.x).toBeLessThan(1.55);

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
