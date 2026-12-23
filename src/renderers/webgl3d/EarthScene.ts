import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getCityById } from '../../data/worldCities';
import { DEFAULT_UTC_HOURS, SNAP_MARKERS, getEclipticLongitudeDeg } from '../../engine/astronomy';
import type {
  AppState,
  AstronomySnapshot,
  CameraMode,
  CityConfig,
  CityId,
  GlobeStyle,
  TiltAngle,
} from '../../types';
import type { EarthRenderer } from '../types';
import {
  EARTH_RADIUS,
  ORBIT_RADIUS,
  type Vec3,
  getCityFocusCameraAzimuthOffset,
  getEarthOrbitPosition,
  getSunDirectionFromEarth,
  getSunRelativeCameraPosition,
  getUtcSpinRad,
  latLonToSpherePoint,
  lerpAngleShortest,
} from './cameraMath';
import { type SatelliteEarthMaterial, createSatelliteEarthMaterial } from './earthShader';
import { drawBaseEarthCanvas, drawClimateBandsCanvas } from './textures';

const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

const EARTH_DEFAULT_DISTANCE = 6.6;
const EARTH_DEFAULT_ELEVATION_RAD = 0.24;
const EARTH_MIN_DISTANCE = 3.6;
const EARTH_MAX_DISTANCE = 8.5;
const EARTH_MIN_ELEVATION_RAD = -1.15;
const EARTH_MAX_ELEVATION_RAD = 1.15;

const ORBIT_VIEW_POS = new Vector3(0, 14.5, 22);
const ORBIT_MIN_DISTANCE = 12;
const ORBIT_MAX_DISTANCE = 42;
const ORBIT_EARTH_SCALE = 1.25;
const SUN_RADIUS = 2.6;
const SUN_HALO_SCALE = 11.5;

const TILT_TRANSITION_MS = 350;
const UTC_SPIN_TRANSITION_MS = 120;
const CAMERA_TRANSITION_MS = 600;
const CITY_FOCUS_MS = 450;
const RESET_VIEW_MS = 450;
const DAMPING_SETTLE_MS = 450;
const DISCRETE_UTC_JUMP_HOURS = 0.25;

const TILT_ARC_RADIUS = 2.02;
const TILT_ARC_SEGMENTS = 24;
const ORBIT_SEGMENTS = 96;
const SUN_LEFT_ALIGN_TOLERANCE_RAD = 0.35;
const VIEW_OFF_DEFAULT_ANGLE_TOL_RAD = 0.08;
const VIEW_OFF_DEFAULT_DIST_TOL = 0.35;
const LABEL_BACK_HEMISPHERE_DOT = -0.08;
const NORTH_POLE_COLOR = 0xe2e8f0;
const SOUTH_POLE_COLOR = 0xcbd5e1;
const PERIHELION_DAY_OF_YEAR = 2;
const APHELION_DAY_OF_YEAR = 184;
const ORBIT_LABEL_OFFSET_SOLSTICE = 2.55;
const ORBIT_LABEL_OFFSET_MAR = 1.25;
const ORBIT_LABEL_OFFSET_SEP = 1.35;
const ORBIT_LABEL_OFFSET_INNER = 2.65;

const PIN_SLOT_COLORS = [0xfbbf24, 0x38bdf8, 0xfb923c, 0xa78bfa] as const;

const UP_AXIS = new Vector3(0, 1, 0);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function normalizeAngleRad(rad: number): number {
  return Math.atan2(Math.sin(rad), Math.cos(rad));
}

function createSolarHaloTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
    grad.addColorStop(0.22, 'rgba(251, 191, 36, 0.62)');
    grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.16)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

interface CityPinEntry {
  cityId: CityId;
  lonDeg: number;
  group: Group;
  accentMat: MeshBasicMaterial;
  highlightRing: Mesh;
  highlightMat: MeshBasicMaterial;
  labelEl: HTMLDivElement | null;
}

interface OrbitLabelEntry {
  el: HTMLDivElement;
  worldPos: Vector3;
}

interface ViewResetTransition {
  fromAzRad: number;
  fromElevRad: number;
  fromDist: number;
  startMs: number;
  durationMs: number;
}

interface TiltTransition {
  fromRad: number;
  toRad: number;
  startMs: number;
  durationMs: number;
}

interface SpinTransition {
  fromRad: number;
  toRad: number;
  startMs: number;
  durationMs: number;
}

interface AzimuthTransition {
  fromRad: number;
  toRad: number;
  startMs: number;
  durationMs: number;
}

export interface Webgl3dRendererOptions {
  onContextLost?: () => void;
  onSunLeftAlignedChange?: (aligned: boolean) => void;
  onViewOffDefaultChange?: (offDefault: boolean) => void;
  loadSatelliteTextures?: () => Promise<{ day: Texture; night: Texture }>;
}

const SATELLITE_DAY_URL = '/textures/earth-day.webp';
const SATELLITE_NIGHT_URL = '/textures/earth-night.webp';

async function defaultLoadSatelliteTextures(): Promise<{ day: Texture; night: Texture }> {
  const loader = new TextureLoader();
  const loadOne = (url: string): Promise<Texture> =>
    new Promise((resolve, reject) => {
      loader.load(
        url,
        (tex) => {
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = 4;
          resolve(tex);
        },
        undefined,
        reject,
      );
    });

  const [dayResult, nightResult] = await Promise.allSettled([
    loadOne(SATELLITE_DAY_URL),
    loadOne(SATELLITE_NIGHT_URL),
  ]);
  if (dayResult.status === 'fulfilled' && nightResult.status === 'fulfilled') {
    return { day: dayResult.value, night: nightResult.value };
  }
  if (dayResult.status === 'fulfilled') {
    dayResult.value.dispose();
  }
  if (nightResult.status === 'fulfilled') {
    nightResult.value.dispose();
  }
  if (dayResult.status === 'rejected') {
    throw dayResult.reason;
  }
  if (nightResult.status === 'rejected') {
    throw nightResult.reason;
  }
  throw new Error('Failed to load satellite textures');
}

interface CameraTransition {
  targetMode: CameraMode;
  fromTarget: Vector3;
  fromDist: number;
  fromElev: number;
  fromAz: number;
  fromScale: number;
  toScale: number;
  startMs: number;
  durationMs: number;
}

function offsetToSpherical(offset: Vector3): { dist: number; elev: number; az: number } {
  const dist = Math.max(0.001, offset.length());
  const elev = clamp(Math.asin(clamp(offset.y / dist, -1, 1)), -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  const az = Math.atan2(offset.z, offset.x);
  return { dist, elev, az };
}

export function resolveCancelledCameraTransition(
  transition: { targetMode: CameraMode; toScale: number },
  earthPos: Vec3,
): { scale: number; target: Vec3 } {
  return {
    scale: transition.toScale,
    target:
      transition.targetMode === 'orbit'
        ? { x: 0, y: 0, z: 0 }
        : { x: earthPos.x, y: earthPos.y, z: earthPos.z },
  };
}

export function createWebgl3dRenderer(opts?: Webgl3dRendererOptions): EarthRenderer {
  let containerEl: HTMLElement | null = null;
  let renderer: WebGLRenderer | null = null;
  let scene: Scene | null = null;
  let camera: PerspectiveCamera | null = null;
  let controls: OrbitControls | null = null;
  let resizeObserver: ResizeObserver | null = null;

  let orbitPropsGroup: Group | null = null;
  let sunGroup: Group | null = null;
  let earthOrbitGroup: Group | null = null;
  let tiltGroup: Group | null = null;
  let spinGroup: Group | null = null;
  let dynamicPinsGroup: Group | null = null;
  let earthMesh: Mesh | null = null;
  let stylizedEarthMat: MeshStandardMaterial | null = null;
  let satelliteEarthMat: SatelliteEarthMaterial | null = null;
  let climateMesh: Mesh | null = null;
  let sunLight: DirectionalLight | null = null;
  let tiltArcLine: Line | null = null;
  let tiltArcAttr: Float32BufferAttribute | null = null;

  let pinStemGeo: CylinderGeometry | null = null;
  let pinStemMat: MeshBasicMaterial | null = null;
  let pinHeadGeo: SphereGeometry | null = null;
  let pinAnchorGeo: SphereGeometry | null = null;
  let pinRingGeo: RingGeometry | null = null;

  let baseTexture: CanvasTexture | null = null;
  let climateTexture: CanvasTexture | null = null;
  let climateCanvas: HTMLCanvasElement | null = null;
  let loadedDayTex: Texture | null = null;
  let loadedNightTex: Texture | null = null;
  const disposableGeometries: BufferGeometry[] = [];
  const disposableMaterials: (
    | MeshBasicMaterial
    | MeshStandardMaterial
    | LineBasicMaterial
    | LineDashedMaterial
    | SpriteMaterial
    | ShaderMaterial
  )[] = [];
  const disposableTextures: CanvasTexture[] = [];
  const cityPins = new Map<CityId, CityPinEntry>();
  let latestCities: CityConfig[] = [];
  let pinnedSignature = '';

  let rafId = 0;
  let disposed = false;
  let contextLost = false;
  let mountGeneration = 0;

  let currentGlobeStyle: GlobeStyle = 'stylized';
  let satelliteTexturesLoaded = false;
  let satelliteLoadInFlight = false;
  let satelliteLoadFailed = false;

  let currentEclipticLonDeg = 270;
  let currentUtcHours = DEFAULT_UTC_HOURS;
  let prevEclipticLonRad = 270 * DEG_TO_RAD;
  const prevEarthPos = new Vector3();
  const earthPosVec = new Vector3();
  const tempOffset = new Vector3();
  const tempTarget = new Vector3();
  const tempWorldPos = new Vector3();
  const tempWorldNormal = new Vector3();
  const tempToCam = new Vector3();
  const tempLabelPos = new Vector3();

  let labelsEl: HTMLDivElement | null = null;
  let northPoleLabelEl: HTMLDivElement | null = null;
  let southPoleLabelEl: HTMLDivElement | null = null;
  const orbitLabelEntries: OrbitLabelEntry[] = [];

  let currentTiltRad = 23.5 * DEG_TO_RAD;
  let targetTiltDeg: TiltAngle = 23.5;
  let lastClimateTilt: TiltAngle | null = null;
  let lastClimateVisible: boolean | null = null;

  let currentCameraMode: CameraMode = 'earth';
  let currentEarthScale = 1;
  let reducedMotion = false;
  let selectedCity: CityId | null = null;
  let hasReceivedState = false;

  let userDistance = EARTH_DEFAULT_DISTANCE;
  let userElevationRad = EARTH_DEFAULT_ELEVATION_RAD;
  let userAzimuthOffsetRad = 0;
  let lastSunLeftAligned: boolean | null = null;
  let lastViewOffDefault: boolean | null = null;

  let isUserDragging = false;
  let isApplyingCamera = false;
  let dampingUntilMs = 0;

  let tiltTransition: TiltTransition | null = null;
  let spinTransition: SpinTransition | null = null;
  let azimuthTransition: AzimuthTransition | null = null;
  let viewResetTransition: ViewResetTransition | null = null;
  let cameraTransition: CameraTransition | null = null;

  function trackGeometry<T extends BufferGeometry>(geo: T): T {
    disposableGeometries.push(geo);
    return geo;
  }

  function trackMaterial<
    T extends
      | MeshBasicMaterial
      | MeshStandardMaterial
      | LineBasicMaterial
      | LineDashedMaterial
      | SpriteMaterial
      | ShaderMaterial,
  >(mat: T): T {
    disposableMaterials.push(mat);
    return mat;
  }

  function trackTexture<T extends CanvasTexture>(tex: T): T {
    disposableTextures.push(tex);
    return tex;
  }

  function updateTiltArc(tiltRad: number): void {
    if (!tiltArcLine || !tiltArcAttr) {
      return;
    }
    const visible = Math.abs(tiltRad) > 0.004;
    tiltArcLine.visible = visible;
    if (!visible) {
      return;
    }
    const arr = tiltArcAttr.array as Float32Array;
    for (let i = 0; i <= TILT_ARC_SEGMENTS; i += 1) {
      const a = (tiltRad * i) / TILT_ARC_SEGMENTS;
      const idx = i * 3;
      arr[idx] = -TILT_ARC_RADIUS * Math.sin(a);
      arr[idx + 1] = TILT_ARC_RADIUS * Math.cos(a);
      arr[idx + 2] = 0;
    }
    tiltArcAttr.needsUpdate = true;
  }

  function syncViewOffDefault(): void {
    const offDefault =
      currentCameraMode === 'earth' &&
      cameraTransition === null &&
      (Math.abs(normalizeAngleRad(userAzimuthOffsetRad)) > VIEW_OFF_DEFAULT_ANGLE_TOL_RAD ||
        Math.abs(userElevationRad - EARTH_DEFAULT_ELEVATION_RAD) > VIEW_OFF_DEFAULT_ANGLE_TOL_RAD ||
        Math.abs(userDistance - EARTH_DEFAULT_DISTANCE) > VIEW_OFF_DEFAULT_DIST_TOL);
    if (offDefault !== lastViewOffDefault) {
      lastViewOffDefault = offDefault;
      opts?.onViewOffDefaultChange?.(offDefault);
    }
  }

  function syncSunLeftAligned(): void {
    const aligned =
      currentCameraMode === 'earth' &&
      cameraTransition === null &&
      Math.abs(normalizeAngleRad(userAzimuthOffsetRad)) < SUN_LEFT_ALIGN_TOLERANCE_RAD;
    if (aligned !== lastSunLeftAligned) {
      lastSunLeftAligned = aligned;
      opts?.onSunLeftAlignedChange?.(aligned);
    }
    syncViewOffDefault();
  }

  function hideLabel(el: HTMLElement | null): void {
    if (!el) {
      return;
    }
    el.style.opacity = '0';
    el.setAttribute('data-visible', 'false');
  }

  function projectToLabel(
    el: HTMLElement | null,
    worldPos: Vector3,
    width: number,
    height: number,
  ): void {
    if (!el || !camera) {
      return;
    }
    tempLabelPos.copy(worldPos).project(camera);
    if (tempLabelPos.z > 1 || tempLabelPos.z < -1) {
      hideLabel(el);
      return;
    }
    const x = (tempLabelPos.x * 0.5 + 0.5) * width;
    const y = (-tempLabelPos.y * 0.5 + 0.5) * height;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    el.style.opacity = '1';
    el.setAttribute('data-visible', 'true');
  }

  function updateProjectedLabels(): void {
    if (!containerEl || !labelsEl || !scene || !camera) {
      return;
    }
    const width = containerEl.clientWidth;
    const height = containerEl.clientHeight;
    if (width <= 0 || height <= 0) {
      return;
    }

    scene.updateMatrixWorld();
    camera.updateMatrixWorld();

    if (cameraTransition !== null) {
      for (const entry of cityPins.values()) {
        hideLabel(entry.labelEl);
      }
      hideLabel(northPoleLabelEl);
      hideLabel(southPoleLabelEl);
      for (const entry of orbitLabelEntries) {
        hideLabel(entry.el);
      }
      return;
    }

    if (currentCameraMode === 'earth') {
      for (const entry of orbitLabelEntries) {
        hideLabel(entry.el);
      }

      for (const entry of cityPins.values()) {
        if (!entry.labelEl) {
          continue;
        }
        entry.group.getWorldPosition(tempWorldPos);
        tempWorldNormal.subVectors(tempWorldPos, earthPosVec);
        if (tempWorldNormal.lengthSq() < 1e-8) {
          hideLabel(entry.labelEl);
          continue;
        }
        tempWorldNormal.normalize();
        tempToCam.subVectors(camera.position, tempWorldPos).normalize();
        if (tempWorldNormal.dot(tempToCam) < LABEL_BACK_HEMISPHERE_DOT) {
          hideLabel(entry.labelEl);
          continue;
        }
        tempWorldPos.addScaledVector(tempWorldNormal, 0.28);
        projectToLabel(entry.labelEl, tempWorldPos, width, height);
      }

      if (tiltGroup) {
        tempWorldPos.set(0, 2.58, 0);
        tiltGroup.localToWorld(tempWorldPos);
        projectToLabel(northPoleLabelEl, tempWorldPos, width, height);

        tempWorldPos.set(0, -2.56, 0);
        tiltGroup.localToWorld(tempWorldPos);
        projectToLabel(southPoleLabelEl, tempWorldPos, width, height);
      } else {
        hideLabel(northPoleLabelEl);
        hideLabel(southPoleLabelEl);
      }
      return;
    }

    for (const entry of cityPins.values()) {
      hideLabel(entry.labelEl);
    }
    hideLabel(northPoleLabelEl);
    hideLabel(southPoleLabelEl);

    for (const entry of orbitLabelEntries) {
      projectToLabel(entry.el, entry.worldPos, width, height);
    }
  }

  function syncOrbitPropsVisibility(): void {
    const showOrbit = currentCameraMode === 'orbit' || cameraTransition !== null;
    if (orbitPropsGroup) {
      orbitPropsGroup.visible = showOrbit;
    }
    if (sunGroup) {
      sunGroup.visible = showOrbit;
    }
    syncSunLeftAligned();
  }

  function applySunAndEarthPosition(): void {
    const pos = getEarthOrbitPosition(currentEclipticLonDeg, ORBIT_RADIUS);
    earthPosVec.set(pos.x, pos.y, pos.z);
    earthOrbitGroup?.position.copy(earthPosVec);

    const sunDir = getSunDirectionFromEarth(currentEclipticLonDeg);
    if (sunLight) {
      sunLight.position.set(
        pos.x + sunDir.x * 24,
        pos.y + sunDir.y * 24,
        pos.z + sunDir.z * 24,
      );
      sunLight.target.position.copy(earthPosVec);
    }
    satelliteEarthMat?.setSunDirection(sunDir);
  }

  function applyEarthMaterial(): void {
    if (!earthMesh || !stylizedEarthMat) {
      return;
    }
    if (currentGlobeStyle === 'satellite' && satelliteTexturesLoaded && satelliteEarthMat) {
      earthMesh.material = satelliteEarthMat.material;
    } else {
      earthMesh.material = stylizedEarthMat;
    }
  }

  function maybeLoadSatelliteTextures(): void {
    if (
      disposed ||
      contextLost ||
      !scene ||
      currentGlobeStyle !== 'satellite' ||
      satelliteTexturesLoaded ||
      satelliteLoadInFlight ||
      satelliteLoadFailed
    ) {
      return;
    }
    satelliteLoadInFlight = true;
    const gen = mountGeneration;
    const loader = opts?.loadSatelliteTextures ?? defaultLoadSatelliteTextures;
    loader()
      .then(({ day, night }) => {
        if (disposed || contextLost || !scene || gen !== mountGeneration) {
          day.dispose();
          night.dispose();
          return;
        }
        satelliteLoadInFlight = false;
        loadedDayTex = day;
        loadedNightTex = night;
        satelliteEarthMat = createSatelliteEarthMaterial();
        satelliteEarthMat.setTextures(day, night);
        satelliteEarthMat.setSunDirection(getSunDirectionFromEarth(currentEclipticLonDeg));
        satelliteTexturesLoaded = true;
        applyEarthMaterial();
      })
      .catch(() => {
        if (gen !== mountGeneration) {
          return;
        }
        satelliteLoadInFlight = false;
        satelliteLoadFailed = true;
        applyEarthMaterial();
      });
  }

  function clearDynamicPins(): void {
    for (const entry of cityPins.values()) {
      dynamicPinsGroup?.remove(entry.group);
      entry.accentMat.dispose();
      entry.highlightMat.dispose();
      entry.labelEl?.remove();
    }
    cityPins.clear();
    pinnedSignature = '';
  }

  function createOverlayLabel(className: string, text: string): HTMLDivElement {
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    el.style.opacity = '0';
    el.setAttribute('data-visible', 'false');
    return el;
  }

  function syncCityPins(cities: readonly CityConfig[]): void {
    const signature = cities.map((c) => c.id).join(',');
    if (signature === pinnedSignature) {
      return;
    }
    clearDynamicPins();
    pinnedSignature = signature;

    if (!dynamicPinsGroup || !pinStemGeo || !pinStemMat || !pinHeadGeo || !pinAnchorGeo || !pinRingGeo) {
      return;
    }

    const outward = new Vector3();
    cities.forEach((city, slotIndex) => {
      const p = latLonToSpherePoint(city.lat, city.lon, EARTH_RADIUS * 1.015);
      const pinGroup = new Group();
      pinGroup.name = `city-pin-${city.id}`;
      pinGroup.userData = { cityId: city.id, slot: slotIndex };
      pinGroup.position.set(p.x, p.y, p.z);
      outward.set(p.x, p.y, p.z).normalize();
      pinGroup.quaternion.setFromUnitVectors(UP_AXIS, outward);

      const accent = PIN_SLOT_COLORS[slotIndex % PIN_SLOT_COLORS.length];
      const accentMat = new MeshBasicMaterial({ color: accent });

      const anchor = new Mesh(pinAnchorGeo!, accentMat);
      pinGroup.add(anchor);

      const stem = new Mesh(pinStemGeo!, pinStemMat!);
      stem.position.set(0, 0.065, 0);
      pinGroup.add(stem);

      const head = new Mesh(pinHeadGeo!, accentMat);
      head.position.set(0, 0.145, 0);
      pinGroup.add(head);

      const highlightMat = new MeshBasicMaterial({
        color: accent,
        side: DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const highlightRing = new Mesh(pinRingGeo!, highlightMat);
      highlightRing.position.set(0, 0.02, 0);
      highlightRing.visible = false;
      pinGroup.add(highlightRing);

      let labelEl: HTMLDivElement | null = null;
      if (labelsEl) {
        labelEl = createOverlayLabel('stage-3d-label stage-3d-label--city', city.name);
        labelEl.setAttribute('data-city-label', city.id);
        labelEl.setAttribute('data-slot-index', String(slotIndex % PIN_SLOT_COLORS.length));
        labelEl.setAttribute('data-selected', String(city.id === selectedCity));
        labelsEl.appendChild(labelEl);
      }

      dynamicPinsGroup!.add(pinGroup);
      cityPins.set(city.id, {
        cityId: city.id,
        lonDeg: city.lon,
        group: pinGroup,
        accentMat,
        highlightRing,
        highlightMat,
        labelEl,
      });
    });
  }

  function applyEarthControlsBounds(mode: CameraMode): void {
    if (!controls) {
      return;
    }
    if (mode === 'orbit') {
      controls.minDistance = ORBIT_MIN_DISTANCE;
      controls.maxDistance = ORBIT_MAX_DISTANCE;
      controls.minPolarAngle = 0.2;
      controls.maxPolarAngle = Math.PI / 2 - 0.05;
    } else {
      controls.minDistance = EARTH_MIN_DISTANCE;
      controls.maxDistance = EARTH_MAX_DISTANCE;
      controls.minPolarAngle = Math.PI / 2 - EARTH_MAX_ELEVATION_RAD;
      controls.maxPolarAngle = Math.PI / 2 - EARTH_MIN_ELEVATION_RAD;
    }
  }

  function applySunRelativeCamera(): void {
    if (!camera || !controls) {
      return;
    }
    const desired = getSunRelativeCameraPosition(
      earthPosVec,
      currentEclipticLonDeg,
      userDistance,
      userElevationRad,
      userAzimuthOffsetRad,
    );
    isApplyingCamera = true;
    controls.target.copy(earthPosVec);
    camera.position.set(desired.x, desired.y, desired.z);
    camera.lookAt(controls.target);
    isApplyingCamera = false;
  }

  function syncUserOffsetsFromCamera(): void {
    if (!camera) {
      return;
    }
    tempOffset.subVectors(camera.position, earthPosVec);
    const dist = tempOffset.length();
    if (dist < 1e-4) {
      return;
    }
    userDistance = clamp(dist, EARTH_MIN_DISTANCE, EARTH_MAX_DISTANCE);
    userElevationRad = clamp(
      Math.asin(clamp(tempOffset.y / dist, -1, 1)),
      EARTH_MIN_ELEVATION_RAD,
      EARTH_MAX_ELEVATION_RAD,
    );
    const horiz = Math.hypot(tempOffset.x, tempOffset.z);
    if (horiz > 0.05) {
      const worldAngle = Math.atan2(tempOffset.z, -tempOffset.x);
      userAzimuthOffsetRad = normalizeAngleRad(worldAngle - currentEclipticLonDeg * DEG_TO_RAD);
    }
  }

  function startCameraModeTransition(nextMode: CameraMode, nowMs: number): void {
    if (!camera || !controls) {
      currentCameraMode = nextMode;
      return;
    }

    const toScale = nextMode === 'orbit' ? ORBIT_EARTH_SCALE : 1;
    if (reducedMotion || !hasReceivedState) {
      cameraTransition = null;
      currentCameraMode = nextMode;
      currentEarthScale = toScale;
      earthOrbitGroup?.scale.setScalar(toScale);
      applyEarthControlsBounds(nextMode);
      if (nextMode === 'orbit') {
        isApplyingCamera = true;
        controls.target.set(0, 0, 0);
        camera.position.copy(ORBIT_VIEW_POS);
        camera.lookAt(0, 0, 0);
      } else {
        applySunRelativeCamera();
      }
      isApplyingCamera = true;
      controls.update();
      isApplyingCamera = false;
      return;
    }

    const fromTarget = controls.target.clone();
    tempOffset.subVectors(camera.position, fromTarget);
    const { dist: fromDist, elev: fromElev, az: fromAz } = offsetToSpherical(tempOffset);

    // Temporarily loosen OrbitControls bounds while animating between modes
    controls.minDistance = EARTH_MIN_DISTANCE;
    controls.maxDistance = ORBIT_MAX_DISTANCE;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI - 0.05;

    cameraTransition = {
      targetMode: nextMode,
      fromTarget,
      fromDist,
      fromElev,
      fromAz,
      fromScale: currentEarthScale,
      toScale,
      startMs: nowMs,
      durationMs: CAMERA_TRANSITION_MS,
    };
    currentCameraMode = nextMode;
    isUserDragging = false;
    dampingUntilMs = 0;
    if (nextMode === 'orbit') {
      azimuthTransition = null;
      viewResetTransition = null;
    }
    syncOrbitPropsVisibility();
  }

  function handleControlsStart(): void {
    isUserDragging = true;
    dampingUntilMs = 0;
    azimuthTransition = null;
    viewResetTransition = null;
    const activeTransition = cameraTransition;
    cameraTransition = null;
    if (activeTransition) {
      const snapped = resolveCancelledCameraTransition(activeTransition, earthPosVec);
      currentEarthScale = snapped.scale;
      earthOrbitGroup?.scale.setScalar(currentEarthScale);
      if (controls) {
        isApplyingCamera = true;
        controls.target.set(snapped.target.x, snapped.target.y, snapped.target.z);
        applyEarthControlsBounds(activeTransition.targetMode);
        controls.update();
        isApplyingCamera = false;
      }
      if (activeTransition.targetMode === 'earth') {
        syncUserOffsetsFromCamera();
      }
    } else if (controls) {
      applyEarthControlsBounds(currentCameraMode);
    }
    syncOrbitPropsVisibility();
  }

  function handleControlsEnd(): void {
    isUserDragging = false;
    dampingUntilMs = reducedMotion ? 0 : performance.now() + DAMPING_SETTLE_MS;
  }

  function handleControlsChange(): void {
    if (isApplyingCamera || cameraTransition || currentCameraMode !== 'earth') {
      return;
    }
    syncUserOffsetsFromCamera();
    syncSunLeftAligned();
    if (!isUserDragging && !reducedMotion) {
      dampingUntilMs = performance.now() + 260;
    }
  }

  function handleContextLost(event: Event): void {
    event.preventDefault();
    contextLost = true;
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    opts?.onContextLost?.();
  }

  function updateCityHighlightRings(nowMs: number): void {
    const pulse = reducedMotion ? 1 : 1 + 0.14 * Math.sin(nowMs * 0.005);
    const opacity = reducedMotion ? 0.92 : 0.72 + 0.24 * Math.sin(nowMs * 0.005);
    for (const entry of cityPins.values()) {
      const isSelected = entry.cityId === selectedCity;
      entry.highlightRing.visible = isSelected;
      entry.labelEl?.setAttribute('data-selected', String(isSelected));
      if (isSelected) {
        entry.highlightRing.scale.setScalar(pulse);
        entry.highlightMat.opacity = opacity;
      }
    }
  }

  function resizeToContainer(): void {
    if (!containerEl || !renderer || !camera) {
      return;
    }
    const width = containerEl.clientWidth;
    const height = containerEl.clientHeight;
    if (width <= 0 || height <= 0) {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function tick(nowMs: number): void {
    if (disposed || contextLost || !renderer || !scene || !camera || !controls) {
      return;
    }

    // Smooth axial tilt animation
    if (tiltTransition) {
      const t =
        tiltTransition.durationMs <= 0
          ? 1
          : clamp((nowMs - tiltTransition.startMs) / tiltTransition.durationMs, 0, 1);
      const e = easeOutCubic(t);
      currentTiltRad = tiltTransition.fromRad + (tiltTransition.toRad - tiltTransition.fromRad) * e;
      if (t >= 1) {
        tiltTransition = null;
      }
      if (tiltGroup) {
        tiltGroup.rotation.z = currentTiltRad;
      }
      updateTiltArc(currentTiltRad);
    }

    // Smooth UTC-coupled spin transition on discrete jumps (no decorative drift)
    if (spinGroup && spinTransition) {
      const t =
        spinTransition.durationMs <= 0
          ? 1
          : clamp((nowMs - spinTransition.startMs) / spinTransition.durationMs, 0, 1);
      const e = easeOutCubic(t);
      spinGroup.rotation.y =
        t >= 1
          ? spinTransition.toRad
          : normalizeAngleRad(lerpAngleShortest(spinTransition.fromRad, spinTransition.toRad, e));
      if (t >= 1) {
        spinTransition = null;
      }
    }

    // Smooth Sun-relative camera azimuth transition for city focus
    if (azimuthTransition) {
      if (currentCameraMode !== 'earth' || cameraTransition) {
        azimuthTransition = null;
      } else {
        const t =
          azimuthTransition.durationMs <= 0
            ? 1
            : clamp((nowMs - azimuthTransition.startMs) / azimuthTransition.durationMs, 0, 1);
        const e = easeOutCubic(t);
        userAzimuthOffsetRad =
          t >= 1
            ? azimuthTransition.toRad
            : normalizeAngleRad(
                lerpAngleShortest(azimuthTransition.fromRad, azimuthTransition.toRad, e),
              );
        if (t >= 1) {
          azimuthTransition = null;
        }
      }
    }

    // Smooth return to default Sun-left framing via resetView()
    if (viewResetTransition) {
      if (currentCameraMode !== 'earth' || cameraTransition) {
        viewResetTransition = null;
      } else {
        const t =
          viewResetTransition.durationMs <= 0
            ? 1
            : clamp((nowMs - viewResetTransition.startMs) / viewResetTransition.durationMs, 0, 1);
        const e = easeOutCubic(t);
        if (t >= 1) {
          userAzimuthOffsetRad = 0;
          userElevationRad = EARTH_DEFAULT_ELEVATION_RAD;
          userDistance = EARTH_DEFAULT_DISTANCE;
          viewResetTransition = null;
        } else {
          userAzimuthOffsetRad = normalizeAngleRad(
            lerpAngleShortest(viewResetTransition.fromAzRad, 0, e),
          );
          userElevationRad =
            viewResetTransition.fromElevRad +
            (EARTH_DEFAULT_ELEVATION_RAD - viewResetTransition.fromElevRad) * e;
          userDistance =
            viewResetTransition.fromDist + (EARTH_DEFAULT_DISTANCE - viewResetTransition.fromDist) * e;
        }
      }
    }

    // Camera transition or Sun-relative / OrbitControls update
    const eclipticLonRad = currentEclipticLonDeg * DEG_TO_RAD;
    if (cameraTransition) {
      const t =
        cameraTransition.durationMs <= 0
          ? 1
          : clamp((nowMs - cameraTransition.startMs) / cameraTransition.durationMs, 0, 1);
      const e = easeOutCubic(t);

      const toTarget = tempTarget;
      const toCamPos =
        cameraTransition.targetMode === 'orbit'
          ? (toTarget.set(0, 0, 0), tempOffset.copy(ORBIT_VIEW_POS))
          : (toTarget.copy(earthPosVec),
            (() => {
              const p = getSunRelativeCameraPosition(
                earthPosVec,
                currentEclipticLonDeg,
                userDistance,
                userElevationRad,
                userAzimuthOffsetRad,
              );
              return tempOffset.set(p.x - earthPosVec.x, p.y - earthPosVec.y, p.z - earthPosVec.z);
            })());

      const { dist: toDist, elev: toElev, az: toAz } = offsetToSpherical(toCamPos);
      const dist = cameraTransition.fromDist + (toDist - cameraTransition.fromDist) * e;
      const elev = cameraTransition.fromElev + (toElev - cameraTransition.fromElev) * e;
      const az = lerpAngleShortest(cameraTransition.fromAz, toAz, e);
      const cosElev = Math.cos(elev);

      currentEarthScale =
        cameraTransition.fromScale + (cameraTransition.toScale - cameraTransition.fromScale) * e;
      earthOrbitGroup?.scale.setScalar(currentEarthScale);

      isApplyingCamera = true;
      controls.target.lerpVectors(cameraTransition.fromTarget, toTarget, e);
      camera.position.set(
        controls.target.x + Math.cos(az) * cosElev * dist,
        controls.target.y + Math.sin(elev) * dist,
        controls.target.z + Math.sin(az) * cosElev * dist,
      );
      camera.lookAt(controls.target);
      isApplyingCamera = false;

      if (t >= 1) {
        const finishedMode = cameraTransition.targetMode;
        cameraTransition = null;
        applyEarthControlsBounds(finishedMode);
        syncOrbitPropsVisibility();
      }
    } else if (currentCameraMode === 'earth') {
      const interacting = isUserDragging || nowMs < dampingUntilMs;
      if (interacting) {
        const deltaLon = eclipticLonRad - prevEclipticLonRad;
        tempOffset.subVectors(camera.position, prevEarthPos);
        if (Math.abs(deltaLon) > 1e-6) {
          // Rotate camera offset around +Y by +deltaLon so Sun stays pinned while dragging/scrubbing
          const c = Math.cos(deltaLon);
          const s = Math.sin(deltaLon);
          const rx = tempOffset.x * c + tempOffset.z * s;
          const rz = -tempOffset.x * s + tempOffset.z * c;
          tempOffset.x = rx;
          tempOffset.z = rz;
        }
        isApplyingCamera = true;
        camera.position.copy(earthPosVec).add(tempOffset);
        controls.target.copy(earthPosVec);
        controls.update();
        isApplyingCamera = false;
        syncUserOffsetsFromCamera();
      } else {
        applySunRelativeCamera();
      }
    } else {
      controls.update();
    }

    prevEarthPos.copy(earthPosVec);
    prevEclipticLonRad = eclipticLonRad;

    satelliteEarthMat?.setSunDirection(getSunDirectionFromEarth(currentEclipticLonDeg));
    syncSunLeftAligned();
    updateCityHighlightRings(nowMs);
    renderer.render(scene, camera);
    updateProjectedLabels();

    rafId = requestAnimationFrame(tick);
  }

  function buildScene(): void {
    const newScene = new Scene();
    scene = newScene;

    // Earth orbit group positioned along the ecliptic (kept first Group child on scene)
    earthOrbitGroup = new Group();
    newScene.add(earthOrbitGroup);

    // Orbital ring, equinox/solstice markers, and Sun sphere/halo (hidden in Earth close-up mode)
    orbitPropsGroup = new Group();
    newScene.add(orbitPropsGroup);

    // Warm Sun core + crisp inner highlight + soft additive radial glow sprite
    sunGroup = new Group();
    sunGroup.name = 'sun-group';
    const sunCoreGeo = trackGeometry(new SphereGeometry(SUN_RADIUS, 32, 24));
    const sunCoreMat = trackMaterial(new MeshBasicMaterial({ color: 0xfbbf24 }));
    const sunCore = new Mesh(sunCoreGeo, sunCoreMat);
    sunCore.name = 'sun-core';
    sunGroup.add(sunCore);

    const sunHaloTexture = trackTexture(createSolarHaloTexture());
    const sunHaloMat = trackMaterial(
      new SpriteMaterial({
        map: sunHaloTexture,
        color: 0xffffff,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    const sunHalo = new Sprite(sunHaloMat);
    sunHalo.scale.set(SUN_HALO_SCALE, SUN_HALO_SCALE, 1);
    sunGroup.add(sunHalo);
    orbitPropsGroup.add(sunGroup);

    // Orbital ring at ORBIT_RADIUS
    const orbitPositions = new Float32Array(ORBIT_SEGMENTS * 3);
    for (let i = 0; i < ORBIT_SEGMENTS; i += 1) {
      const angle = (TWO_PI * i) / ORBIT_SEGMENTS;
      const idx = i * 3;
      orbitPositions[idx] = Math.sin(angle) * ORBIT_RADIUS;
      orbitPositions[idx + 1] = 0;
      orbitPositions[idx + 2] = Math.cos(angle) * ORBIT_RADIUS;
    }
    const orbitGeo = trackGeometry(new BufferGeometry());
    orbitGeo.setAttribute('position', new Float32BufferAttribute(orbitPositions, 3));
    const orbitMat = trackMaterial(
      new LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.34 }),
    );
    orbitPropsGroup.add(new LineLoop(orbitGeo, orbitMat));

    // Four equinox/solstice markers on the orbit ring
    const markerGeo = trackGeometry(new SphereGeometry(0.24, 16, 12));
    const markerRingGeo = trackGeometry(new RingGeometry(0.34, 0.44, 24));
    markerRingGeo.rotateX(-Math.PI / 2);
    const solsticeMat = trackMaterial(new MeshBasicMaterial({ color: 0xfbbf24 }));
    const equinoxMat = trackMaterial(new MeshBasicMaterial({ color: 0x93c5fd }));
    const solsticeRingMat = trackMaterial(
      new MeshBasicMaterial({
        color: 0xfbbf24,
        side: DoubleSide,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
    );
    const equinoxRingMat = trackMaterial(
      new MeshBasicMaterial({
        color: 0x93c5fd,
        side: DoubleSide,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );

    for (const marker of SNAP_MARKERS) {
      const isSolstice = marker.id === 'jun-solstice' || marker.id === 'dec-solstice';
      const pos = getEarthOrbitPosition(marker.eclipticLonDeg, ORBIT_RADIUS);
      const node = new Mesh(markerGeo, isSolstice ? solsticeMat : equinoxMat);
      node.position.set(pos.x, pos.y, pos.z);
      orbitPropsGroup.add(node);

      const halo = new Mesh(markerRingGeo, isSolstice ? solsticeRingMat : equinoxRingMat);
      halo.position.set(pos.x, pos.y + 0.01, pos.z);
      orbitPropsGroup.add(halo);

      if (labelsEl) {
        const key = marker.shortLabel.toLowerCase();
        const outerOffset =
          key === 'mar'
            ? ORBIT_LABEL_OFFSET_MAR
            : key === 'sep'
              ? ORBIT_LABEL_OFFSET_SEP
              : ORBIT_LABEL_OFFSET_SOLSTICE;
        const labelPos = getEarthOrbitPosition(
          marker.eclipticLonDeg,
          ORBIT_RADIUS + outerOffset,
        );
        const orbitLabel = createOverlayLabel(
          'stage-3d-label stage-3d-label--orbit',
          marker.shortLabel,
        );
        orbitLabel.setAttribute('data-orbit-label', key);
        labelsEl.appendChild(orbitLabel);
        orbitLabelEntries.push({
          el: orbitLabel,
          worldPos: new Vector3(labelPos.x, 0.25, labelPos.z),
        });
      }
    }

    // Subtle Jan 3 perihelion & Jul 4 aphelion diamond markers on orbital ring
    const perihelionLonDeg = getEclipticLongitudeDeg(PERIHELION_DAY_OF_YEAR);
    const aphelionLonDeg = getEclipticLongitudeDeg(APHELION_DAY_OF_YEAR);
    const apsisGeo = trackGeometry(new SphereGeometry(0.14, 4, 2));
    const apsisMat = trackMaterial(
      new MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.72,
      }),
    );

    const periPos = getEarthOrbitPosition(perihelionLonDeg, ORBIT_RADIUS);
    const periMarker = new Mesh(apsisGeo, apsisMat);
    periMarker.name = 'perihelion-marker';
    periMarker.position.set(periPos.x, periPos.y, periPos.z);
    periMarker.rotation.y = Math.PI / 4;
    orbitPropsGroup.add(periMarker);

    const aphPos = getEarthOrbitPosition(aphelionLonDeg, ORBIT_RADIUS);
    const aphMarker = new Mesh(apsisGeo, apsisMat);
    aphMarker.name = 'aphelion-marker';
    aphMarker.position.set(aphPos.x, aphPos.y, aphPos.z);
    aphMarker.rotation.y = Math.PI / 4;
    orbitPropsGroup.add(aphMarker);

    if (labelsEl) {
      const periLabel = createOverlayLabel(
        'stage-3d-label stage-3d-label--apsis',
        'Jan 3 closest',
      );
      periLabel.setAttribute('data-orbit-label', 'perihelion');
      labelsEl.appendChild(periLabel);
      orbitLabelEntries.push({
        el: periLabel,
        worldPos: new Vector3(periPos.x + 2.2, 0.4, periPos.z + 2.6),
      });

      const aphLabelPos = getEarthOrbitPosition(
        aphelionLonDeg,
        ORBIT_RADIUS - ORBIT_LABEL_OFFSET_INNER,
      );
      const aphLabel = createOverlayLabel(
        'stage-3d-label stage-3d-label--apsis',
        'Jul 4 farthest',
      );
      aphLabel.setAttribute('data-orbit-label', 'aphelion');
      labelsEl.appendChild(aphLabel);
      orbitLabelEntries.push({
        el: aphLabel,
        worldPos: new Vector3(aphLabelPos.x, 0.4, aphLabelPos.z),
      });
    }

    syncOrbitPropsVisibility();

    // Lighting: strong directional sunlight from Sun + cool indigo ambient fill
    sunLight = new DirectionalLight(0xfff6e5, 2.9);
    newScene.add(sunLight);
    newScene.add(sunLight.target);

    const ambient = new AmbientLight(0x4c6696, 0.48);
    newScene.add(ambient);

    // Vertical 0° reference line (dashed)
    const refGeo = trackGeometry(new BufferGeometry());
    refGeo.setAttribute(
      'position',
      new Float32BufferAttribute([0, -2.45, 0, 0, 2.45, 0], 3),
    );
    const refMat = trackMaterial(
      new LineDashedMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.48,
        dashSize: 0.16,
        gapSize: 0.12,
      }),
    );
    const refLine = new Line(refGeo, refMat);
    refLine.computeLineDistances();
    earthOrbitGroup.add(refLine);

    // Tilt-angle arc in world XY plane from +Y to tilted North Pole direction
    const arcPositions = new Float32Array((TILT_ARC_SEGMENTS + 1) * 3);
    const arcGeo = trackGeometry(new BufferGeometry());
    tiltArcAttr = new Float32BufferAttribute(arcPositions, 3);
    arcGeo.setAttribute('position', tiltArcAttr);
    const arcMat = trackMaterial(
      new LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 }),
    );
    tiltArcLine = new Line(arcGeo, arcMat);
    tiltArcLine.frustumCulled = false;
    earthOrbitGroup.add(tiltArcLine);
    updateTiltArc(currentTiltRad);

    // Subtle atmospheric rim halo (back-side Fresnel shader occluded cleanly by opaque Earth)
    const atmoGeo = trackGeometry(new SphereGeometry(EARTH_RADIUS * 1.12, 48, 32));
    const atmoMat = trackMaterial(
      new ShaderMaterial({
        side: BackSide,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        uniforms: {
          uColor: { value: new Vector3(0.376, 0.647, 0.98) },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPosition.xyz;
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            float edge = clamp(-dot(normalize(vNormal), normalize(vViewPos)) / 0.46, 0.0, 1.0);
            float glow = (edge > 0.0 ? pow(edge, 2.4) : 0.0) * 0.58;
            gl_FragColor = vec4(uColor, glow);
          }
        `,
      }),
    );
    earthOrbitGroup.add(new Mesh(atmoGeo, atmoMat));

    // Tilted axial group: rotation.z = +currentTiltRad matches (-sin(t), cos(t), 0) North Pole
    tiltGroup = new Group();
    tiltGroup.rotation.z = currentTiltRad;
    earthOrbitGroup.add(tiltGroup);

    // Axial rod with crisp metallic/ivory pole tips
    const rodGeo = trackGeometry(new CylinderGeometry(0.036, 0.036, 4.5, 16));
    const rodMat = trackMaterial(
      new MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.35,
        metalness: 0.65,
        emissive: 0x334155,
        emissiveIntensity: 0.55,
      }),
    );
    tiltGroup.add(new Mesh(rodGeo, rodMat));

    const northCapGeo = trackGeometry(new SphereGeometry(0.11, 16, 12));
    const northCapMat = trackMaterial(new MeshBasicMaterial({ color: NORTH_POLE_COLOR }));
    const northCap = new Mesh(northCapGeo, northCapMat);
    northCap.name = 'north-pole-cap';
    northCap.position.set(0, 2.28, 0);
    tiltGroup.add(northCap);

    const southCapGeo = trackGeometry(new SphereGeometry(0.085, 16, 12));
    const southCapMat = trackMaterial(new MeshBasicMaterial({ color: SOUTH_POLE_COLOR }));
    const southCap = new Mesh(southCapGeo, southCapMat);
    southCap.name = 'south-pole-cap';
    southCap.position.set(0, -2.26, 0);
    tiltGroup.add(southCap);

    if (labelsEl) {
      northPoleLabelEl = createOverlayLabel('stage-3d-label stage-3d-label--pole', 'N');
      northPoleLabelEl.setAttribute('data-pole-label', 'N');
      labelsEl.appendChild(northPoleLabelEl);

      southPoleLabelEl = createOverlayLabel('stage-3d-label stage-3d-label--pole', 'S');
      southPoleLabelEl.setAttribute('data-pole-label', 'S');
      labelsEl.appendChild(southPoleLabelEl);
    }

    // Spinning Earth group
    spinGroup = new Group();
    tiltGroup.add(spinGroup);

    // Base Earth sphere with procedural equirectangular canvas texture (instant fallback)
    const baseCanvas = document.createElement('canvas');
    drawBaseEarthCanvas(baseCanvas);
    baseTexture = trackTexture(new CanvasTexture(baseCanvas));
    baseTexture.colorSpace = SRGBColorSpace;
    const earthGeo = trackGeometry(new SphereGeometry(EARTH_RADIUS, 48, 32));
    stylizedEarthMat = trackMaterial(
      new MeshStandardMaterial({
        map: baseTexture,
        roughness: 0.85,
        metalness: 0.05,
      }),
    );
    earthMesh = new Mesh(earthGeo, stylizedEarthMat);
    spinGroup.add(earthMesh);

    // Climate bands overlay sphere (redrawn only on tilt/visibility change)
    climateCanvas = document.createElement('canvas');
    drawClimateBandsCanvas(climateCanvas, targetTiltDeg, false);
    climateTexture = trackTexture(new CanvasTexture(climateCanvas));
    climateTexture.colorSpace = SRGBColorSpace;
    const climateGeo = trackGeometry(new SphereGeometry(EARTH_RADIUS * 1.008, 48, 32));
    const climateMat = trackMaterial(
      new MeshStandardMaterial({
        map: climateTexture,
        emissive: 0xffffff,
        emissiveMap: climateTexture,
        emissiveIntensity: 0.14,
        transparent: true,
        depthWrite: false,
        roughness: 0.88,
        metalness: 0,
      }),
    );
    climateMesh = new Mesh(climateGeo, climateMat);
    climateMesh.visible = false;
    spinGroup.add(climateMesh);

    // Shared geometries/stem material for dynamic 1..4 city pins
    pinStemGeo = trackGeometry(new CylinderGeometry(0.018, 0.018, 0.13, 8));
    pinStemMat = trackMaterial(new MeshBasicMaterial({ color: 0xf8fafc }));
    pinHeadGeo = trackGeometry(new SphereGeometry(0.068, 16, 12));
    pinAnchorGeo = trackGeometry(new SphereGeometry(0.036, 12, 8));
    pinRingGeo = trackGeometry(new RingGeometry(0.095, 0.145, 28));
    pinRingGeo.rotateX(-Math.PI / 2);

    dynamicPinsGroup = new Group();
    dynamicPinsGroup.name = 'dynamic-city-pins';
    spinGroup.add(dynamicPinsGroup);

    applySunAndEarthPosition();
    prevEarthPos.copy(earthPosVec);
    prevEclipticLonRad = currentEclipticLonDeg * DEG_TO_RAD;
  }

  return {
    mount(container: HTMLElement): void {
      if (containerEl) {
        this.dispose();
      }
      mountGeneration += 1;
      disposed = false;
      contextLost = false;
      containerEl = container;

      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);

      renderer = new WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = SRGBColorSpace;

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.addEventListener('webglcontextlost', handleContextLost, false);
      container.appendChild(canvas);

      labelsEl = document.createElement('div');
      labelsEl.className = 'stage-3d-labels';
      labelsEl.setAttribute('data-3d-labels', '');
      labelsEl.setAttribute('aria-hidden', 'true');
      container.appendChild(labelsEl);

      camera = new PerspectiveCamera(50, width / height, 0.1, 160);
      controls = new OrbitControls(camera, canvas);
      controls.enablePan = false;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      applyEarthControlsBounds(currentCameraMode);
      controls.addEventListener('start', handleControlsStart);
      controls.addEventListener('end', handleControlsEnd);
      controls.addEventListener('change', handleControlsChange);

      buildScene();
      if (currentCameraMode === 'orbit') {
        isApplyingCamera = true;
        controls.target.set(0, 0, 0);
        camera.position.copy(ORBIT_VIEW_POS);
        camera.lookAt(0, 0, 0);
        controls.update();
        isApplyingCamera = false;
      } else {
        applySunRelativeCamera();
      }

      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(() => {
          resizeToContainer();
        });
        resizeObserver.observe(container);
      }

      rafId = requestAnimationFrame(tick);
    },

    update(state: AppState, astronomy: AstronomySnapshot): void {
      if (disposed || contextLost) {
        return;
      }

      const nowMs = performance.now();
      reducedMotion = state.reducedMotion;
      selectedCity = state.selectedCity;
      currentGlobeStyle = state.globeStyle;

      // Lazy-load NASA WebP textures only after mount when satellite style is requested
      if (currentGlobeStyle === 'satellite') {
        maybeLoadSatelliteTextures();
      }
      applyEarthMaterial();

      // Update orbital position & Sun direction
      const prevUtcHours = currentUtcHours;
      currentUtcHours = state.utcHours;
      currentEclipticLonDeg = astronomy.eclipticLonDeg;
      applySunAndEarthPosition();

      // Sync Earth spin to live UTC clock (120ms lerp on discrete UTC jumps, instant on first sync / reducedMotion / continuous scrub)
      if (spinGroup) {
        const targetSpin = getUtcSpinRad(currentEclipticLonDeg, currentUtcHours);
        const rawDeltaUtc = Math.abs(currentUtcHours - prevUtcHours);
        const deltaUtc = Math.min(rawDeltaUtc, 24 - rawDeltaUtc);
        if (!hasReceivedState || reducedMotion) {
          spinTransition = null;
          spinGroup.rotation.y = targetSpin;
        } else if (deltaUtc >= DISCRETE_UTC_JUMP_HOURS) {
          spinTransition = {
            fromRad: spinGroup.rotation.y,
            toRad: targetSpin,
            startMs: nowMs,
            durationMs: UTC_SPIN_TRANSITION_MS,
          };
        } else if (deltaUtc > 1e-6) {
          spinTransition = null;
          spinGroup.rotation.y = targetSpin;
        } else if (spinTransition) {
          spinTransition.toRad = targetSpin;
        } else {
          spinGroup.rotation.y = targetSpin;
        }
      }

      // Sync dynamic 1..4 pinned city markers without leaking materials
      latestCities = astronomy.cities.map((c) => c.city);
      syncCityPins(latestCities);

      // Update tilt angle with 350ms ease-out transition (instant when reducedMotion or first update)
      const desiredTiltRad = state.tiltDeg * DEG_TO_RAD;
      if (state.tiltDeg !== targetTiltDeg || !hasReceivedState) {
        targetTiltDeg = state.tiltDeg;
        if (reducedMotion || !hasReceivedState) {
          tiltTransition = null;
          currentTiltRad = desiredTiltRad;
          if (tiltGroup) {
            tiltGroup.rotation.z = currentTiltRad;
          }
          updateTiltArc(currentTiltRad);
        } else {
          tiltTransition = {
            fromRad: currentTiltRad,
            toRad: desiredTiltRad,
            startMs: nowMs,
            durationMs: TILT_TRANSITION_MS,
          };
        }
      }

      // Redraw climate bands canvas only when tiltDeg or visibility changes
      if (
        climateCanvas &&
        climateTexture &&
        climateMesh &&
        (lastClimateTilt !== state.tiltDeg || lastClimateVisible !== state.showClimateBands)
      ) {
        drawClimateBandsCanvas(climateCanvas, state.tiltDeg, state.showClimateBands);
        climateTexture.needsUpdate = true;
        climateMesh.visible = state.showClimateBands;
        lastClimateTilt = state.tiltDeg;
        lastClimateVisible = state.showClimateBands;
      }

      // Handle camera mode switch with 600ms ease-out transition (instant when reducedMotion)
      if (!hasReceivedState || state.cameraMode !== currentCameraMode) {
        startCameraModeTransition(state.cameraMode, nowMs);
      }

      // On first state sync, anchor prev tracking so subsequent frames compute exact deltas
      if (!hasReceivedState) {
        prevEarthPos.copy(earthPosVec);
        prevEclipticLonRad = currentEclipticLonDeg * DEG_TO_RAD;
      }

      hasReceivedState = true;
      syncOrbitPropsVisibility();
      updateCityHighlightRings(nowMs);
      updateProjectedLabels();
    },

    focusCity(cityId: CityId): void {
      if (disposed || contextLost) {
        return;
      }
      const city = latestCities.find((c) => c.id === cityId) ?? getCityById(cityId);
      if (!city) {
        return;
      }
      selectedCity = cityId;
      if (currentCameraMode === 'earth') {
        isUserDragging = false;
        dampingUntilMs = 0;
        viewResetTransition = null;
        const targetAz = getCityFocusCameraAzimuthOffset(city.lon, currentUtcHours);
        if (reducedMotion) {
          azimuthTransition = null;
          userAzimuthOffsetRad = targetAz;
          applySunRelativeCamera();
          syncSunLeftAligned();
        } else {
          azimuthTransition = {
            fromRad: userAzimuthOffsetRad,
            toRad: targetAz,
            startMs: performance.now(),
            durationMs: CITY_FOCUS_MS,
          };
        }
      }
      updateCityHighlightRings(performance.now());
      updateProjectedLabels();
    },

    resetView(): void {
      if (disposed || contextLost) {
        return;
      }
      selectedCity = null;
      azimuthTransition = null;
      isUserDragging = false;
      dampingUntilMs = 0;
      if (currentCameraMode === 'earth' && cameraTransition === null && !reducedMotion) {
        viewResetTransition = {
          fromAzRad: userAzimuthOffsetRad,
          fromElevRad: userElevationRad,
          fromDist: userDistance,
          startMs: performance.now(),
          durationMs: RESET_VIEW_MS,
        };
      } else {
        viewResetTransition = null;
        userAzimuthOffsetRad = 0;
        userElevationRad = EARTH_DEFAULT_ELEVATION_RAD;
        userDistance = EARTH_DEFAULT_DISTANCE;
        if (currentCameraMode === 'earth' && cameraTransition === null) {
          applySunRelativeCamera();
        }
        syncSunLeftAligned();
      }
      updateCityHighlightRings(performance.now());
      updateProjectedLabels();
    },

    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      mountGeneration += 1;

      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }

      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }

      if (controls) {
        controls.removeEventListener('start', handleControlsStart);
        controls.removeEventListener('end', handleControlsEnd);
        controls.removeEventListener('change', handleControlsChange);
        controls.dispose();
        controls = null;
      }

      if (renderer) {
        const canvas = renderer.domElement;
        canvas.removeEventListener('webglcontextlost', handleContextLost, false);
        renderer.dispose();
        try {
          renderer.forceContextLoss?.();
        } catch {
          // Ignore environments where forceContextLoss is unavailable or throws.
        }
        if (canvas.parentNode) {
          canvas.parentNode.removeChild(canvas);
        }
        renderer = null;
      }

      clearDynamicPins();

      if (labelsEl) {
        labelsEl.remove();
        labelsEl = null;
      }
      northPoleLabelEl = null;
      southPoleLabelEl = null;
      orbitLabelEntries.length = 0;

      satelliteEarthMat?.dispose();
      satelliteEarthMat = null;

      loadedDayTex?.dispose();
      loadedDayTex = null;

      loadedNightTex?.dispose();
      loadedNightTex = null;

      for (const geo of disposableGeometries) {
        geo.dispose();
      }
      disposableGeometries.length = 0;

      for (const mat of disposableMaterials) {
        mat.dispose();
      }
      disposableMaterials.length = 0;

      for (const tex of disposableTextures) {
        tex.dispose();
      }
      disposableTextures.length = 0;

      latestCities = [];
      scene = null;
      camera = null;
      orbitPropsGroup = null;
      sunGroup = null;
      earthOrbitGroup = null;
      tiltGroup = null;
      spinGroup = null;
      dynamicPinsGroup = null;
      earthMesh = null;
      stylizedEarthMat = null;
      climateMesh = null;
      sunLight = null;
      tiltArcLine = null;
      tiltArcAttr = null;
      pinStemGeo = null;
      pinStemMat = null;
      pinHeadGeo = null;
      pinAnchorGeo = null;
      pinRingGeo = null;
      baseTexture = null;
      climateTexture = null;
      climateCanvas = null;
      containerEl = null;
      currentGlobeStyle = 'stylized';
      satelliteTexturesLoaded = false;
      satelliteLoadInFlight = false;
      satelliteLoadFailed = false;
      currentEclipticLonDeg = 270;
      currentUtcHours = DEFAULT_UTC_HOURS;
      prevEclipticLonRad = 270 * DEG_TO_RAD;
      prevEarthPos.set(0, 0, 0);
      earthPosVec.set(0, 0, 0);
      currentTiltRad = 23.5 * DEG_TO_RAD;
      targetTiltDeg = 23.5;
      lastClimateTilt = null;
      lastClimateVisible = null;
      currentCameraMode = 'earth';
      currentEarthScale = 1;
      userDistance = EARTH_DEFAULT_DISTANCE;
      userElevationRad = EARTH_DEFAULT_ELEVATION_RAD;
      userAzimuthOffsetRad = 0;
      lastSunLeftAligned = null;
      lastViewOffDefault = null;
      isUserDragging = false;
      isApplyingCamera = false;
      dampingUntilMs = 0;
      hasReceivedState = false;
      tiltTransition = null;
      spinTransition = null;
      azimuthTransition = null;
      viewResetTransition = null;
      cameraTransition = null;
    },
  };
}
