import type { CityConfig } from '../types';

// Note: Tokyo (lat: 35.7, lon: 139.7) is an easy future swap for London as a near-mirror latitude to Melbourne.
export const CITIES: readonly CityConfig[] = [
  {
    id: 'melbourne',
    name: 'Melbourne',
    lat: -37.81,
    lon: 144.96,
    regionLabel: 'South',
    isTropical: false,
  },
  {
    id: 'london',
    name: 'London',
    lat: 51.51,
    lon: -0.13,
    regionLabel: 'North',
    isTropical: false,
  },
  {
    id: 'jakarta',
    name: 'Jakarta',
    lat: -6.21,
    lon: 106.85,
    regionLabel: 'Tropical',
    isTropical: true,
  },
];
