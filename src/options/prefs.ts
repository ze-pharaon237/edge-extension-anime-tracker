import {
  EPISODE_SORT_KEYS,
  GROUP_SORT_KEYS,
  type EpisodeSort,
  type EpisodeSortKey,
  type GroupSort,
  type GroupSortKey,
  type SortDirection,
} from '../shared/types';
import { isRecord } from '../shared/text';

export type GroupBy = 'anime' | 'episode';

export interface ExplorerPrefs {
  readonly groupBy: GroupBy;
  readonly episodeSort: EpisodeSort;
  readonly groupSort: GroupSort;
  readonly animePageSize: number;
  readonly episodePageSize: number;
}

export const ANIME_PAGE_SIZES = [12, 24, 48] as const;
export const EPISODE_PAGE_SIZES = [25, 50, 100] as const;

export const DEFAULT_PREFS: ExplorerPrefs = {
  groupBy: 'anime',
  episodeSort: { key: 'updatedAt', dir: 'desc' },
  groupSort: { key: 'lastWatchedAt', dir: 'desc' },
  animePageSize: 12,
  episodePageSize: 50,
};

export interface SortOption<K extends string> {
  readonly key: K;
  readonly label: string;
  readonly defaultDir: SortDirection;
}

export const EPISODE_SORT_OPTIONS: readonly SortOption<EpisodeSortKey>[] = [
  { key: 'updatedAt', label: 'Dernière vue', defaultDir: 'desc' },
  { key: 'createdAt', label: 'Première vue', defaultDir: 'desc' },
  { key: 'anime', label: 'Anime (A → Z)', defaultDir: 'asc' },
  { key: 'episodeNumber', label: "N° d'épisode", defaultDir: 'asc' },
  { key: 'progressPercent', label: 'Progression (%)', defaultDir: 'desc' },
  { key: 'progression', label: 'Temps regardé', defaultDir: 'desc' },
  { key: 'duration', label: 'Durée', defaultDir: 'desc' },
  { key: 'site', label: 'Site', defaultDir: 'asc' },
];

export const GROUP_SORT_OPTIONS: readonly SortOption<GroupSortKey>[] = [
  { key: 'lastWatchedAt', label: 'Dernière vue', defaultDir: 'desc' },
  { key: 'firstSeenAt', label: 'Première vue', defaultDir: 'desc' },
  { key: 'name', label: 'Nom (A → Z)', defaultDir: 'asc' },
  { key: 'episodeCount', label: "Nombre d'épisodes", defaultDir: 'desc' },
  { key: 'watchedSeconds', label: 'Temps regardé', defaultDir: 'desc' },
];

const STORAGE_KEY = 'animetracker:explorer-prefs';

function pick<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}

function pickSize(allowed: readonly number[], value: unknown, fallback: number): number {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}

function parseDir(value: unknown, fallback: SortDirection): SortDirection {
  return value === 'asc' || value === 'desc' ? value : fallback;
}

export function loadPrefs(): ExplorerPrefs {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!isRecord(raw)) return DEFAULT_PREFS;
    const episodeSort = isRecord(raw['episodeSort']) ? raw['episodeSort'] : {};
    const groupSort = isRecord(raw['groupSort']) ? raw['groupSort'] : {};
    return {
      groupBy: raw['groupBy'] === 'episode' ? 'episode' : 'anime',
      episodeSort: {
        key: pick(EPISODE_SORT_KEYS, episodeSort['key'], DEFAULT_PREFS.episodeSort.key),
        dir: parseDir(episodeSort['dir'], DEFAULT_PREFS.episodeSort.dir),
      },
      groupSort: {
        key: pick(GROUP_SORT_KEYS, groupSort['key'], DEFAULT_PREFS.groupSort.key),
        dir: parseDir(groupSort['dir'], DEFAULT_PREFS.groupSort.dir),
      },
      animePageSize: pickSize(ANIME_PAGE_SIZES, raw['animePageSize'], DEFAULT_PREFS.animePageSize),
      episodePageSize: pickSize(EPISODE_PAGE_SIZES, raw['episodePageSize'], DEFAULT_PREFS.episodePageSize),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: ExplorerPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* stockage plein ou indisponible : les préférences ne sont simplement pas conservées */
  }
}
