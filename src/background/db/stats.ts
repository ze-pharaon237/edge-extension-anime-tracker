import { dayKey, progressRatio } from '../../shared/format';
import type { ActivityDay, AnimeKey, AnimeStat, Episode, SiteStat, Stats } from '../../shared/types';

const DAY_MS = 86_400_000;
const ACTIVITY_DAYS = 84;
const TOP_ANIME_COUNT = 8;

export function computeStats(episodes: readonly Episode[], completionRatio: number, now: number = Date.now()): Stats {
  const animes = new Map<AnimeKey, AnimeStat>();
  const sites = new Map<string, SiteStat>();
  const perDay = new Map<string, number>();

  let watchedSeconds = 0;
  let completed = 0;
  let recentEpisodes = 0;
  let recentSeconds = 0;
  const weekAgo = now - 7 * DAY_MS;

  for (const episode of episodes) {
    watchedSeconds += episode.progression;
    if (progressRatio(episode) >= completionRatio) completed += 1;

    if (episode.updatedAt >= weekAgo) {
      recentEpisodes += 1;
      recentSeconds += episode.progression;
    }

    const anime = animes.get(episode.animeKey);
    animes.set(episode.animeKey, {
      animeKey: episode.animeKey,
      anime: anime?.anime ?? episode.anime,
      episodes: (anime?.episodes ?? 0) + 1,
      watchedSeconds: (anime?.watchedSeconds ?? 0) + episode.progression,
    });

    const site = sites.get(episode.site);
    sites.set(episode.site, {
      site: episode.site,
      episodes: (site?.episodes ?? 0) + 1,
      watchedSeconds: (site?.watchedSeconds ?? 0) + episode.progression,
    });

    const key = dayKey(episode.updatedAt);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }

  const activity: ActivityDay[] = [];
  for (let offset = ACTIVITY_DAYS - 1; offset >= 0; offset -= 1) {
    const day = dayKey(now - offset * DAY_MS);
    activity.push({ day, episodes: perDay.get(day) ?? 0 });
  }

  return {
    totals: { episodes: episodes.length, animes: animes.size, completed, watchedSeconds },
    lastSevenDays: { episodes: recentEpisodes, watchedSeconds: recentSeconds },
    perSite: [...sites.values()].sort((a, b) => b.watchedSeconds - a.watchedSeconds),
    topAnime: [...animes.values()].sort((a, b) => b.watchedSeconds - a.watchedSeconds).slice(0, TOP_ANIME_COUNT),
    activity,
  };
}
