import type { AppState, AstronomySnapshot, CityId } from '../types';

export interface EarthRenderer {
  mount(container: HTMLElement): void;
  update(state: AppState, astronomy: AstronomySnapshot): void;
  focusCity(cityId: CityId): void;
  resetView?(): void;
  dispose(): void;
}
