export type TiltAngle = 0 | 23.5 | 45;

export type CameraMode = 'earth' | 'orbit';

export type RenderMode = '2d' | '3d';

export type CityId = string;

export type GlobeStyle = 'satellite' | 'stylized';

export type DaylightPhase = 'day' | 'twilight' | 'night';

export type BandId = 'tropical' | 'subtropical' | 'temperate' | 'polar';

export interface CityConfig {
  id: CityId;
  name: string;
  country: string;
  lat: number;
  lon: number;
  ianaTz: string;
  regionLabel: string;
  isTropical: boolean;
}

export interface SnapMarker {
  id: 'mar-equinox' | 'jun-solstice' | 'sep-equinox' | 'dec-solstice';
  label: string;
  shortLabel: string;
  dateLabel: string;
  dayOfYear: number;
  eclipticLonDeg: number;
}

export interface ClimateBandSpec {
  id: BandId;
  label: string;
  minLat: number;
  maxLat: number;
  active: boolean;
  isStatic: boolean;
  color: string;
  fillAlpha: number;
  borderStyle: 'dashed' | 'dotted' | 'none';
  note: string;
}

export interface CitySnapshot {
  city: CityConfig;
  daylightHours: number;
  daylightFormatted: string;
  noonAngleDeg: number;
  signedNoonAngleDeg: number;
  noonAngleFormatted: string;
  seasonLabel: string;
  localTimeFormatted: string;
  timeZoneShort: string;
  currentSunAltDeg: number;
  daylightPhase: DaylightPhase;
}

export interface AstronomySnapshot {
  dayOfYear: number;
  dateLabel: string;
  utcHours: number;
  utcFormatted: string;
  eclipticLonDeg: number;
  declinationDeg: number;
  tiltDeg: TiltAngle;
  activeSnap: SnapMarker | null;
  hemisphereLean: string;
  takeaway: string;
  climateBands: ClimateBandSpec[];
  bandsLegendNote: string;
  cities: CitySnapshot[];
}

export interface AppState {
  dayOfYear: number;
  utcHours: number;
  liveClock: boolean;
  tiltDeg: TiltAngle;
  showClimateBands: boolean;
  cameraMode: CameraMode;
  renderMode: RenderMode;
  globeStyle: GlobeStyle;
  isPlaying: boolean;
  selectedCity: CityId | null;
  pinnedCityIds: readonly CityId[];
  reducedMotion: boolean;
  webglAvailable: boolean;
  whyOpen: boolean;
}
