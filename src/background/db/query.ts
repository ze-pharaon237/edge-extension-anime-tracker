import { progressRatio } from '../../shared/format';
import { normalizeText } from '../../shared/text';
import type {
  AnimeGroup,
  AnimeKey,
  Episode,
  EpisodeFilters,
  EpisodeSort,
  GroupSort,
  Page,
  PageRequest,
  Range,
} from '../../shared/types';

/* Fonctions pures : filtres, tri, regroupement, pagination. Testables sans IndexedDB. */

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

function inRange(value: number, range: Range | undefined): boolean {
  if (!range) return true;
  if (range.min !== undefined && value < range.min) return false;
  if (range.max !== undefined && value > range.max) return false;
  return true;
}

/** Compile les filtres une fois, puis retourne un prédicat rapide à appliquer à chaque épisode. */
export function createEpisodePredicate(filters: EpisodeFilters, completionRatio: number): (episode: Episode) => boolean {
  const tokens = filters.search ? normalizeText(filters.search).split(' ').filter(Boolean) : [];
  const animeKeys = filters.animeKeys?.length ? new Set<AnimeKey>(filters.animeKeys) : null;
  const sites = filters.sites?.length ? new Set(filters.sites) : null;
  const players = filters.players?.length ? new Set(filters.players) : null;
  const statuses = filters.status?.length ? new Set(filters.status) : null;
  const dateField = filters.dateField ?? 'updatedAt';
  const dateRange = filters.dateRange;

  return (episode) => {
    if (animeKeys && !animeKeys.has(episode.animeKey)) return false;
    if (sites && !sites.has(episode.site)) return false;
    if (players && !(episode.context.player !== undefined && players.has(episode.context.player))) return false;

    const ratio = progressRatio(episode);
    if (statuses) {
      const status = ratio >= completionRatio ? 'completed' : 'inProgress';
      if (!statuses.has(status)) return false;
    }
    if (!inRange(ratio * 100, filters.progressPercent)) return false;
    if (!inRange(episode.duration / 60, filters.durationMinutes)) return false;

    if (filters.episodeNumber) {
      if (episode.episodeNumber === null || !inRange(episode.episodeNumber, filters.episodeNumber)) return false;
    }

    if (dateRange) {
      const value = episode[dateField];
      if (dateRange.from !== undefined && value < dateRange.from) return false;
      if (dateRange.to !== undefined && value > dateRange.to) return false;
    }

    if (tokens.length > 0) {
      const haystack = `${episode.animeKey} ${normalizeText(episode.episode)} ${normalizeText(episode.site)}`;
      if (!tokens.every((token) => haystack.includes(token))) return false;
    }

    return true;
  };
}

/** Numéros d'épisode croissants, `null` en dernier. */
function compareEpisodeNumbers(a: Episode, b: Episode): number {
  if (a.episodeNumber === b.episodeNumber) return 0;
  if (a.episodeNumber === null) return 1;
  if (b.episodeNumber === null) return -1;
  return a.episodeNumber - b.episodeNumber;
}

function comparePrimary(a: Episode, b: Episode, key: EpisodeSort['key']): number {
  switch (key) {
    case 'updatedAt':
      return a.updatedAt - b.updatedAt;
    case 'createdAt':
      return a.createdAt - b.createdAt;
    case 'anime':
      return collator.compare(a.anime, b.anime) || compareEpisodeNumbers(a, b);
    case 'site':
      return collator.compare(a.site, b.site);
    case 'episodeNumber':
      return compareEpisodeNumbers(a, b);
    case 'progressPercent':
      return progressRatio(a) - progressRatio(b);
    case 'progression':
      return a.progression - b.progression;
    case 'duration':
      return a.duration - b.duration;
  }
}

export function sortEpisodes(episodes: readonly Episode[], sort: EpisodeSort): Episode[] {
  const direction = sort.dir === 'asc' ? 1 : -1;
  return [...episodes].sort((a, b) => {
    // Les épisodes sans numéro restent en fin de liste quel que soit le sens du tri.
    if (sort.key === 'episodeNumber' && (a.episodeNumber === null || b.episodeNumber === null)) {
      const nullOrder = compareEpisodeNumbers(a, b);
      if (nullOrder !== 0) return nullOrder;
    }
    const primary = comparePrimary(a, b, sort.key) * direction;
    if (primary !== 0) return primary;
    return b.updatedAt - a.updatedAt || a.id - b.id;
  });
}

export function groupByAnime(episodes: readonly Episode[], completionRatio: number): AnimeGroup[] {
  const buckets = new Map<AnimeKey, Episode[]>();
  for (const episode of episodes) {
    const bucket = buckets.get(episode.animeKey);
    if (bucket) bucket.push(episode);
    else buckets.set(episode.animeKey, [episode]);
  }

  const groups: AnimeGroup[] = [];
  for (const [animeKey, bucket] of buckets) {
    const byRecency = [...bucket].sort((a, b) => b.updatedAt - a.updatedAt || b.id - a.id);
    const lastEpisode = byRecency[0];
    if (!lastEpisode) continue;

    const ordered = [...bucket].sort((a, b) => compareEpisodeNumbers(a, b) || a.updatedAt - b.updatedAt);
    groups.push({
      animeKey,
      anime: lastEpisode.anime,
      cover: byRecency.find((episode) => episode.cover !== null)?.cover ?? null,
      episodeCount: bucket.length,
      completedCount: bucket.filter((episode) => progressRatio(episode) >= completionRatio).length,
      watchedSeconds: bucket.reduce((sum, episode) => sum + episode.progression, 0),
      firstSeenAt: Math.min(...bucket.map((episode) => episode.createdAt)),
      lastWatchedAt: lastEpisode.updatedAt,
      lastEpisode,
      sites: [...new Set(bucket.map((episode) => episode.site))].sort(collator.compare),
      episodes: ordered,
    });
  }
  return groups;
}

export function sortGroups(groups: readonly AnimeGroup[], sort: GroupSort): AnimeGroup[] {
  const direction = sort.dir === 'asc' ? 1 : -1;
  return [...groups].sort((a, b) => {
    let primary: number;
    switch (sort.key) {
      case 'lastWatchedAt':
        primary = a.lastWatchedAt - b.lastWatchedAt;
        break;
      case 'firstSeenAt':
        primary = a.firstSeenAt - b.firstSeenAt;
        break;
      case 'name':
        primary = collator.compare(a.anime, b.anime);
        break;
      case 'episodeCount':
        primary = a.episodeCount - b.episodeCount;
        break;
      case 'watchedSeconds':
        primary = a.watchedSeconds - b.watchedSeconds;
        break;
    }
    return primary * direction || collator.compare(a.anime, b.anime);
  });
}

function clampInt(value: number, min: number, max: number): number {
  const rounded = Number.isFinite(value) ? Math.floor(value) : min;
  return Math.min(max, Math.max(min, rounded));
}

export function paginate<T>(items: readonly T[], request: PageRequest): Page<T> {
  const pageSize = clampInt(request.pageSize, 1, 500);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = clampInt(request.page, 1, pageCount);
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize, pageCount };
}
