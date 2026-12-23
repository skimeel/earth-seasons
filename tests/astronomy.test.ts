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
    expect(Math.round(dec.daylightHours * 60) - Math.round(jun.daylightHours * 60)).toBe(44);
    expect(Math.round((dec.daylightHours - jun.daylightHours) * 60)).toBe(43);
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
    expect(extreme.legendNote).toBe(
      'Tropics and Polar Circles collide at 45°; Subtropical and Temperate zones disappear.',
    );
  });

  it('gates 45 deg takeaway claims on live London and Melbourne daylight values', () => {
    const midMay = computeAstronomy(135, 45);
    const midMayLondon = midMay.cities.find((c) => c.city.id === 'london')!;
    expect(midMay.declinationDeg).toBeGreaterThan(35);
    expect(midMayLondon.daylightHours).toBeLessThan(24);
    expect(midMay.takeaway).not.toContain('24-hour midnight sun');
    expect(midMay.takeaway).not.toContain('polar night');
    expect(midMay.takeaway).not.toContain('18h+');

    const midNov = computeAstronomy(321, 45);
    const midNovLondon = midNov.cities.find((c) => c.city.id === 'london')!;
    expect(midNov.declinationDeg).toBeLessThan(-35);
    expect(midNovLondon.daylightHours).toBeGreaterThan(0);
    expect(midNov.takeaway).not.toContain('24-hour midnight sun');
    expect(midNov.takeaway).not.toContain('polar night');
    expect(midNov.takeaway).not.toContain('18h+');

    // London enters polar night (~-38.49 deg) before Melbourne reaches 18h (~-42.3 deg).
    const earlyDec = computeAstronomy(333, 45);
    const earlyDecLondon = earlyDec.cities.find((c) => c.city.id === 'london')!;
    const earlyDecMelb = earlyDec.cities.find((c) => c.city.id === 'melbourne')!;
    expect(earlyDecLondon.daylightHours).toBe(0);
    expect(earlyDecMelb.daylightHours).toBeLessThan(18);
    expect(earlyDec.takeaway).toContain('polar night');
    expect(earlyDec.takeaway).not.toContain('18h');

    const junSolstice = computeAstronomy(171.08, 45);
    expect(junSolstice.takeaway).toContain('24-hour midnight sun');

    const decSolstice = computeAstronomy(354.44, 45);
    expect(decSolstice.takeaway).toContain('polar night');
    expect(decSolstice.takeaway).toContain('18h');
  });
});
