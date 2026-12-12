import { dayKey, endOfDay, startOfDay } from '../shared/format';
import { siteLabel } from '../shared/sites';
import type { AnimeKey, DateRange, EpisodeFilters, Range } from '../shared/types';

export type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';

/** Filtres de l'explorateur + ce qui ne concerne que l'affichage (preset de date, nom de l'anime filtré). */
export interface FilterState {
  readonly filters: EpisodeFilters;
  readonly datePreset: DatePreset;
  readonly animeLabel: string | null;
}

export const EMPTY_FILTER_STATE: FilterState = { filters: {}, datePreset: 'all', animeLabel: null };

type MutableFilters = { -readonly [K in keyof EpisodeFilters]: EpisodeFilters[K] };

export function omitFilters(filters: EpisodeFilters, ...keys: readonly (keyof EpisodeFilters)[]): EpisodeFilters {
  const copy: MutableFilters = { ...filters };
  for (const key of keys) delete copy[key];
  return copy;
}

export function presetRange(preset: DatePreset, now: number = Date.now()): DateRange | undefined {
  switch (preset) {
    case 'today':
      return { from: startOfDay(now) };
    case 'week':
      return { from: startOfDay(now - 6 * 86_400_000) };
    case 'month':
      return { from: startOfDay(now - 29 * 86_400_000) };
    case 'all':
    case 'custom':
      return undefined;
  }
}

export const DATE_PRESET_LABELS: Record<Exclude<DatePreset, 'custom'>, string> = {
  all: 'Toutes les dates',
  today: "Aujourd'hui",
  week: '7 derniers jours',
  month: '30 derniers jours',
};

/** Valeur d'un <input type="date"> (AAAA-MM-JJ, heure locale). */
export function toDateInput(timestamp: number | undefined): string {
  return timestamp === undefined ? '' : dayKey(timestamp);
}

export function fromDateInput(value: string, edge: 'start' | 'end'): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return edge === 'start' ? startOfDay(date.getTime()) : endOfDay(date.getTime());
}

export function rangeOrUndefined(min: number | undefined, max: number | undefined): Range | undefined {
  if (min === undefined && max === undefined) return undefined;
  return { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) };
}

function rangeLabel(range: Range, unit: string): string {
  const { min, max } = range;
  if (min !== undefined && max !== undefined) return `${min}–${max} ${unit}`.trim();
  if (min !== undefined) return `≥ ${min} ${unit}`.trim();
  if (max !== undefined) return `≤ ${max} ${unit}`.trim();
  return '';
}

export interface ActiveChip {
  readonly key: string;
  readonly label: string;
  /** État obtenu quand on retire ce filtre. */
  readonly without: FilterState;
}

/** Un chip par filtre actif (recherche texte exclue : elle a sa propre barre). */
export function describeFilters(state: FilterState): readonly ActiveChip[] {
  const { filters } = state;
  const chips: ActiveChip[] = [];
  const drop = (...keys: (keyof EpisodeFilters)[]): FilterState => ({ ...state, filters: omitFilters(filters, ...keys) });

  if (filters.animeKeys?.length) {
    chips.push({ key: 'anime', label: state.animeLabel ?? 'Anime sélectionné', without: { ...drop('animeKeys'), animeLabel: null } });
  }
  if (filters.sites?.length) {
    chips.push({ key: 'sites', label: `Site : ${filters.sites.map(siteLabel).join(', ')}`, without: drop('sites') });
  }
  if (filters.players?.length) {
    chips.push({ key: 'players', label: `Lecteur : ${filters.players.join(', ')}`, without: drop('players') });
  }
  if (filters.status?.length) {
    const labels = filters.status.map((status) => (status === 'completed' ? 'Terminés' : 'En cours'));
    chips.push({ key: 'status', label: labels.join(' + '), without: drop('status') });
  }
  if (filters.progressPercent) {
    chips.push({ key: 'progress', label: `Progression ${rangeLabel(filters.progressPercent, '%')}`, without: drop('progressPercent') });
  }
  if (filters.durationMinutes) {
    chips.push({ key: 'duration', label: `Durée ${rangeLabel(filters.durationMinutes, 'min')}`, without: drop('durationMinutes') });
  }
  if (filters.episodeNumber) {
    chips.push({ key: 'episode', label: `Épisodes ${rangeLabel(filters.episodeNumber, '')}`, without: drop('episodeNumber') });
  }
  if (state.datePreset !== 'all' || filters.dateRange) {
    const field = filters.dateField === 'createdAt' ? 'Première vue' : 'Dernière vue';
    let label: string;
    if (state.datePreset === 'custom' || state.datePreset === 'all') {
      const from = filters.dateRange?.from;
      const to = filters.dateRange?.to;
      label = `${field} : ${from !== undefined ? toDateInput(from) : '…'} → ${to !== undefined ? toDateInput(to) : '…'}`;
    } else {
      label = `${field} : ${DATE_PRESET_LABELS[state.datePreset].toLowerCase()}`;
    }
    chips.push({ key: 'date', label, without: { ...drop('dateRange', 'dateField'), datePreset: 'all' } });
  }
  return chips;
}

export function toggleInList<T>(list: readonly T[] | undefined, value: T): readonly T[] | undefined {
  const current = list ?? [];
  const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
  return next.length === 0 ? undefined : next;
}

export function animeFilter(animeKey: AnimeKey): readonly AnimeKey[] {
  return [animeKey];
}
