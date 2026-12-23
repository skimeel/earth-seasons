export const ORBIT_RADIUS = 11;
export const EARTH_RADIUS = 1.6;

const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const CITY_SUNLIT_OFFSET_DEG = 30;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function getEarthOrbitPosition(
  eclipticLonDeg: number,
  radius: number = ORBIT_RADIUS,
): Vec3 {
  const rad = eclipticLonDeg * DEG_TO_RAD;
  return {
    x: radius * Math.sin(rad),
    y: 0,
    z: radius * Math.cos(rad),
  };
}

export function getSunDirectionFromEarth(eclipticLonDeg: number): Vec3 {
  const rad = eclipticLonDeg * DEG_TO_RAD;
  return {
    x: -Math.sin(rad),
    y: 0,
    z: -Math.cos(rad),
  };
}

export function getNorthPoleDirection(tiltDeg: number): Vec3 {
  const tiltRad = tiltDeg * DEG_TO_RAD;
  return {
    x: -Math.sin(tiltRad),
    y: Math.cos(tiltRad),
    z: 0,
  };
}

export function getSunRelativeCameraPosition(
  earthPos: Vec3,
  eclipticLonDeg: number,
  distance: number,
  elevationRad: number,
  azimuthOffsetRad = 0,
): Vec3 {
  const angle = eclipticLonDeg * DEG_TO_RAD + azimuthOffsetRad;
  const cosElev = Math.cos(elevationRad);
  const sinElev = Math.sin(elevationRad);
  return {
    x: earthPos.x - Math.cos(angle) * cosElev * distance,
    y: earthPos.y + sinElev * distance,
    z: earthPos.z + Math.sin(angle) * cosElev * distance,
  };
}

export function latLonToSpherePoint(latDeg: number, lonDeg: number, radius: number): Vec3 {
  const phi = (90 - latDeg) * DEG_TO_RAD;
  const theta = (lonDeg + 180) * DEG_TO_RAD;
  const sinPhi = Math.sin(phi);
  return {
    x: -radius * sinPhi * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * sinPhi * Math.sin(theta),
  };
}

export function getTargetSpinForCity(cityLonDeg: number, eclipticLonDeg: number): number {
  const rawRad = (eclipticLonDeg - cityLonDeg + (180 - CITY_SUNLIT_OFFSET_DEG)) * DEG_TO_RAD;
  return Math.atan2(Math.sin(rawRad), Math.cos(rawRad));
}

export function lerpAngleShortest(fromRad: number, toRad: number, t: number): number {
  const delta = ((((toRad - fromRad + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI) - Math.PI;
  return fromRad + delta * t;
}

/**
 * Computes the Y-axis spin angle (radians) that aligns the UTC subsolar meridian
 * directly toward the Sun for the given ecliptic longitude and UTC hour.
 */
export function getUtcSpinRad(eclipticLonDeg: number, utcHours: number): number {
  const subsolarLonDeg = (12 - utcHours) * 15;
  const rawRad = (eclipticLonDeg + 90 - subsolarLonDeg) * DEG_TO_RAD;
  return Math.atan2(Math.sin(rawRad), Math.cos(rawRad));
}

/**
 * Computes the Sun-relative camera azimuth offset (radians) needed to face a
 * city's live 3D longitude at `utcHours` without altering Earth's spin clock.
 */
export function getCityFocusCameraAzimuthOffset(cityLonDeg: number, utcHours: number): number {
  const hourAngleDeg = cityLonDeg + (utcHours - 12) * 15;
  const rawRad = (hourAngleDeg - 90) * DEG_TO_RAD;
  return Math.atan2(Math.sin(rawRad), Math.cos(rawRad));
}
