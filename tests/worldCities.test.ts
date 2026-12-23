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

    const tromso = searchCities('tromso');
    expect(tromso[0]?.id).toBe('tromso');

    const melb = searchCities('mel');
    expect(melb[0]?.id).toBe('melbourne');
  });

  it('handles special characters, empty queries, and honors limit cleanly', () => {
    expect(searchCities('', 5)).toHaveLength(5);
    expect(searchCities('zurich')[0]?.id).toBe('zurich');
    expect(searchCities('bogota')[0]?.id).toBe('bogota');
    expect(searchCities('montreal')[0]?.id).toBe('montreal');
    expect(searchCities('reykjavik')[0]?.id).toBe('reykjavik');
    expect(searchCities('malmo')[0]?.id).toBe('malmo');
    expect(searchCities('medellin')[0]?.id).toBe('medellin');
    expect(searchCities('xian')[0]?.id).toBe('xian');
    expect(searchCities('st johns')[0]?.id).toBe('st-johns');
  });
});
