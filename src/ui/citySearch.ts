import { DEFAULT_PINNED_CITY_IDS, searchCities } from '../data/worldCities';
import { type AppStore, MAX_PINNED_CITIES } from '../engine/store';
import type { CityConfig } from '../types';
import type { UiComponent } from './scrubber';

export type { UiComponent } from './scrubber';

const SEARCH_RESULT_LIMIT = 8;
const CAP_MESSAGE = '4 of 4 pinned; remove one to add another';
let nextSearchId = 1;

function isDefaultPinned(ids: readonly string[]): boolean {
  if (ids.length !== DEFAULT_PINNED_CITY_IDS.length) {
    return false;
  }
  for (let i = 0; i < ids.length; i += 1) {
    if (ids[i] !== DEFAULT_PINNED_CITY_IDS[i]) {
      return false;
    }
  }
  return true;
}

export function mountCitySearch(container: HTMLElement, store: AppStore): UiComponent {
  const uid = `city-search-${nextSearchId++}`;
  const inputId = `${uid}-input`;
  const listboxId = `${uid}-listbox`;

  const root = document.createElement('div');
  root.className = 'city-search';

  const meta = document.createElement('div');
  meta.className = 'city-search__meta';

  const counterEl = document.createElement('span');
  counterEl.className = 'city-search__count tabular-nums';
  counterEl.setAttribute('data-city-count', '');

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'city-search__reset';
  resetBtn.setAttribute('data-city-reset', '');
  resetBtn.textContent = 'Reset';
  resetBtn.hidden = true;

  meta.append(counterEl, resetBtn);

  const field = document.createElement('div');
  field.className = 'city-search__field';

  const input = document.createElement('input');
  input.id = inputId;
  input.type = 'text';
  input.className = 'city-search__input';
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', listboxId);
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-label', 'Search offline cities');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('spellcheck', 'false');
  input.setAttribute('inputmode', 'search');
  input.setAttribute('enterkeyhint', 'done');
  input.placeholder = 'Add city (e.g. Tokyo)';

  const listbox = document.createElement('ul');
  listbox.id = listboxId;
  listbox.className = 'city-search__listbox';
  listbox.setAttribute('role', 'listbox');
  listbox.setAttribute('aria-label', 'Matching cities');
  listbox.hidden = true;

  field.append(input, listbox);

  const statusEl = document.createElement('p');
  statusEl.className = 'city-search__status';
  statusEl.setAttribute('data-city-search-status', '');
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');
  statusEl.hidden = true;

  root.append(meta, field, statusEl);
  container.replaceChildren(root);

  let isOpen = false;
  let results: CityConfig[] = [];
  let activeIndex = -1;
  let lastPinnedKey = '';

  function syncActiveDescendant(): void {
    const items = listbox.querySelectorAll<HTMLLIElement>('[data-city-option]');
    items.forEach((item, index) => {
      const selected = index === activeIndex;
      item.setAttribute('aria-selected', String(selected));
      item.setAttribute('data-highlighted', String(selected));
    });

    if (activeIndex >= 0 && activeIndex < items.length) {
      input.setAttribute('aria-activedescendant', items[activeIndex].id);
      if (typeof items[activeIndex].scrollIntoView === 'function') {
        items[activeIndex].scrollIntoView({ block: 'nearest' });
      }
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function syncStatus(pinnedCount: number): void {
    if (pinnedCount >= MAX_PINNED_CITIES) {
      statusEl.textContent = CAP_MESSAGE;
      statusEl.hidden = isOpen;
    } else {
      statusEl.textContent = '';
      statusEl.hidden = true;
    }
  }

  function renderOptions(): void {
    const pinnedSet = new Set(store.getState().pinnedCityIds);
    const fragment = document.createDocumentFragment();

    if (pinnedSet.size >= MAX_PINNED_CITIES) {
      const capBanner = document.createElement('li');
      capBanner.className = 'city-search__cap-banner';
      capBanner.setAttribute('data-city-cap-banner', '');
      capBanner.setAttribute('role', 'presentation');
      capBanner.textContent = CAP_MESSAGE;
      fragment.append(capBanner);
    }

    if (results.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'city-search__empty';
      empty.setAttribute('role', 'presentation');
      empty.textContent = 'No matching cities';
      fragment.append(empty);
    } else {
      results.forEach((city, index) => {
        const isPinned = pinnedSet.has(city.id);
        const li = document.createElement('li');
        li.id = `${uid}-opt-${index}`;
        li.className = 'city-search__option';
        li.setAttribute('role', 'option');
        li.setAttribute('data-city-option', city.id);
        li.setAttribute('aria-selected', String(index === activeIndex));
        li.setAttribute('data-highlighted', String(index === activeIndex));
        if (isPinned) {
          li.setAttribute('data-pinned', 'true');
          li.setAttribute('aria-disabled', 'true');
        }

        const primary = document.createElement('span');
        primary.className = 'city-search__option-main';

        const nameEl = document.createElement('span');
        nameEl.className = 'city-search__option-name';
        nameEl.textContent = city.name;

        const countryEl = document.createElement('span');
        countryEl.className = 'city-search__option-country';
        countryEl.textContent = city.country;

        primary.append(nameEl, countryEl);

        const trailing = document.createElement('span');
        trailing.className = 'city-search__option-trailing';

        if (isPinned) {
          const badge = document.createElement('span');
          badge.className = 'city-search__badge';
          badge.textContent = 'Pinned';
          trailing.append(badge);
        } else {
          const region = document.createElement('span');
          region.className = 'city-search__option-region';
          region.textContent = city.regionLabel;
          trailing.append(region);
        }

        li.append(primary, trailing);
        fragment.append(li);
      });
    }

    listbox.replaceChildren(fragment);
    syncActiveDescendant();
  }

  function closeListbox(): void {
    isOpen = false;
    activeIndex = -1;
    listbox.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    syncStatus(store.getState().pinnedCityIds.length);
  }

  function openWithQuery(query: string): void {
    const trimmed = query.trim();
    if (!trimmed) {
      results = [];
      closeListbox();
      return;
    }
    results = searchCities(trimmed, SEARCH_RESULT_LIMIT);
    activeIndex = -1;
    isOpen = true;
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    syncStatus(store.getState().pinnedCityIds.length);
    renderOptions();
  }

  function trySelectCity(cityId: string): void {
    const state = store.getState();
    if (state.pinnedCityIds.includes(cityId)) {
      return;
    }
    if (state.pinnedCityIds.length >= MAX_PINNED_CITIES) {
      syncStatus(state.pinnedCityIds.length);
      return;
    }
    const added = store.addPinnedCity(cityId);
    if (added) {
      input.value = '';
      results = [];
      closeListbox();
    } else {
      syncStatus(store.getState().pinnedCityIds.length);
    }
  }

  const onInput = () => {
    openWithQuery(input.value);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        event.stopPropagation();
        closeListbox();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      if (!isOpen && input.value.trim()) {
        event.preventDefault();
        openWithQuery(input.value);
      }
      if (!isOpen || results.length === 0) {
        return;
      }
      event.preventDefault();
      activeIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % results.length;
      syncActiveDescendant();
      return;
    }

    if (event.key === 'ArrowUp') {
      if (!isOpen && input.value.trim()) {
        event.preventDefault();
        openWithQuery(input.value);
      }
      if (!isOpen || results.length === 0) {
        return;
      }
      event.preventDefault();
      activeIndex = activeIndex <= 0 ? results.length - 1 : activeIndex - 1;
      syncActiveDescendant();
      return;
    }

    if (event.key === 'Enter' && isOpen && activeIndex >= 0 && activeIndex < results.length) {
      event.preventDefault();
      trySelectCity(results[activeIndex].id);
    }
  };

  const onBlur = (event: FocusEvent) => {
    const nextTarget = event.relatedTarget as Node | null;
    if (!nextTarget || !root.contains(nextTarget)) {
      closeListbox();
    }
  };

  const onListboxPointerDown = (event: Event) => {
    event.preventDefault();
  };

  const onListboxClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    const option = target?.closest<HTMLElement>('[data-city-option]');
    if (!option) {
      return;
    }
    const cityId = option.getAttribute('data-city-option');
    if (cityId) {
      trySelectCity(cityId);
    }
  };

  const onDocumentPointerDown = (event: Event) => {
    if (!isOpen) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !root.contains(target)) {
      closeListbox();
    }
  };

  const onResetClick = () => {
    input.value = '';
    results = [];
    closeListbox();
    statusEl.textContent = '';
    statusEl.hidden = true;
    store.resetPinnedCities();
    input.focus({ preventScroll: true });
  };

  input.addEventListener('input', onInput);
  input.addEventListener('keydown', onKeyDown);
  input.addEventListener('blur', onBlur);
  listbox.addEventListener('pointerdown', onListboxPointerDown);
  listbox.addEventListener('mousedown', onListboxPointerDown);
  listbox.addEventListener('click', onListboxClick);
  document.addEventListener('pointerdown', onDocumentPointerDown);
  resetBtn.addEventListener('click', onResetClick);

  return {
    update(state) {
      const count = state.pinnedCityIds.length;
      counterEl.textContent = `${count} / ${MAX_PINNED_CITIES} cities`;
      resetBtn.hidden = isDefaultPinned(state.pinnedCityIds);
      syncStatus(count);

      const pinnedKey = state.pinnedCityIds.join(',');
      if (pinnedKey !== lastPinnedKey) {
        lastPinnedKey = pinnedKey;
        if (isOpen) {
          renderOptions();
        }
      }
    },

    dispose() {
      input.removeEventListener('input', onInput);
      input.removeEventListener('keydown', onKeyDown);
      input.removeEventListener('blur', onBlur);
      listbox.removeEventListener('pointerdown', onListboxPointerDown);
      listbox.removeEventListener('mousedown', onListboxPointerDown);
      listbox.removeEventListener('click', onListboxClick);
      document.removeEventListener('pointerdown', onDocumentPointerDown);
      resetBtn.removeEventListener('click', onResetClick);
      container.replaceChildren();
    },
  };
}
