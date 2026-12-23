import type { CityConfig } from '../types';
import { DEFAULT_PINNED_CITY_IDS, getCityById } from './worldCities';

export const CITIES: readonly CityConfig[] = DEFAULT_PINNED_CITY_IDS.map((id) => {
  const city = getCityById(id);
  if (!city) {
    throw new Error(`Missing default city: ${id}`);
  }
  return city;
});
