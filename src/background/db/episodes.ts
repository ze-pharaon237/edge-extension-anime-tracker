import { buildDerivedFields, parseImportText } from '../../shared/validate';
import type {
  AnimeGroup,
  AnimeKey,
  Episode,
  EpisodeContext,
  EpisodeFilters,
  EpisodeId,
  EpisodeSort,
  ExportFile,
  FilterOptions,
  GroupSort,
  ImportMode,
  ImportReport,
  NewEpisode,
  Page,
  PageRequest,
} from '../../shared/types';
import { openDatabase, promisify, STORE_EPISODES, transactionDone } from './idb';
import { createEpisodePredicate, groupByAnime, paginate, sortEpisodes, sortGroups } from './query';

/* -------------------------------------------------------------------------- */
/*  Couche de persistance. Les filtres "contient" sont appliqués en mémoire :  */
/*  IndexedDB ne sait pas faire de recherche partielle (ilike %valeur%).       */
/* -------------------------------------------------------------------------- */

export async function getAllEpisodes(): Promise<Episode[]> {
  const db = await openDatabase();
  const store = db.transaction(STORE_EPISODES, 'readonly').objectStore(STORE_EPISODES);
  const all: Episode[] = await promisify(store.getAll());
  return all;
}

export interface EpisodeQuery {
  readonly filters: EpisodeFilters;
  readonly sort: EpisodeSort;
  readonly page: PageRequest;
  readonly completionRatio: number;
}

export interface AnimeGroupQuery {
  readonly filters: EpisodeFilters;
  readonly sort: GroupSort;
  readonly page: PageRequest;
  readonly completionRatio: number;
}

export async function findEpisodes(query: EpisodeQuery): Promise<Page<Episode>> {
  const all = await getAllEpisodes();
  const matches = createEpisodePredicate(query.filters, query.completionRatio);
  return paginate(sortEpisodes(all.filter(matches), query.sort), query.page);
}

/** Pagination "par animé" : chaque page contient N animés avec leurs épisodes (filtrés). */
export async function findAnimeGroups(query: AnimeGroupQuery): Promise<Page<AnimeGroup>> {
  const all = await getAllEpisodes();
  const matches = createEpisodePredicate(query.filters, query.completionRatio);
  const groups = groupByAnime(all.filter(matches), query.completionRatio);
  return paginate(sortGroups(groups, query.sort), query.page);
}

export async function getFilterOptions(): Promise<FilterOptions> {
  const all = await getAllEpisodes();
  const collator = new Intl.Collator('fr', { sensitivity: 'base' });
  const sites = new Set<string>();
  const players = new Set<string>();
  for (const episode of all) {
    if (episode.site) sites.add(episode.site);
    if (episode.context.player) players.add(episode.context.player);
  }
  return { sites: [...sites].sort(collator.compare), players: [...players].sort(collator.compare) };
}

/* ------------------------------- Écriture ---------------------------------- */

export interface ProgressInput {
  readonly anime: string;
  readonly episode: string;
  readonly site: string;
  readonly url: string;
  readonly cover: string | null;
  readonly progression: number;
  readonly duration: number;
  readonly context: EpisodeContext;
  readonly now: number;
}

export type RecordOutcome = 'inserted' | 'updated' | 'touched' | 'too-short';

/**
 * Enregistre la progression d'un épisode en UNE transaction (lecture + écriture) :
 *  - progression < minProgressSeconds → ignorée ("too-short")
 *  - nouvel épisode → inséré
 *  - épisode connu → `progression` = max(ancienne, nouvelle) ; `updatedAt` est toujours rafraîchi
 *    (revoir un épisode le fait remonter dans l'historique, ce que l'ancienne version empêchait).
 */
export async function recordProgress(input: ProgressInput, minProgressSeconds: number): Promise<RecordOutcome> {
  if (input.progression < minProgressSeconds) return 'too-short';

  const db = await openDatabase();
  const transaction = db.transaction(STORE_EPISODES, 'readwrite');
  const store = transaction.objectStore(STORE_EPISODES);
  const existing: Episode | undefined = await promisify(store.index('url').get(input.url));

  if (!existing) {
    const created: NewEpisode = {
      anime: input.anime,
      episode: input.episode,
      ...buildDerivedFields(input.anime, input.episode),
      site: input.site,
      url: input.url,
      progression: input.progression,
      duration: input.duration,
      cover: input.cover,
      createdAt: input.now,
      updatedAt: input.now,
      context: input.context,
    };
    store.add(created);
    await transactionDone(transaction);
    return 'inserted';
  }

  const anime = input.anime || existing.anime;
  const episode = input.episode || existing.episode;
  const progressed = input.progression > existing.progression;
  const updated: Episode = {
    ...existing,
    anime,
    episode,
    ...buildDerivedFields(anime, episode),
    progression: Math.max(existing.progression, input.progression),
    duration: input.duration > 0 ? input.duration : existing.duration,
    cover: input.cover ?? existing.cover,
    updatedAt: input.now,
    context: { ...existing.context, ...input.context },
  };
  store.put(updated);
  await transactionDone(transaction);
  return progressed ? 'updated' : 'touched';
}

export async function deleteEpisodes(ids: readonly EpisodeId[]): Promise<number> {
  const db = await openDatabase();
  const transaction = db.transaction(STORE_EPISODES, 'readwrite');
  const store = transaction.objectStore(STORE_EPISODES);
  let deleted = 0;
  for (const id of ids) {
    deleted += await promisify(store.count(id));
    store.delete(id);
  }
  await transactionDone(transaction);
  return deleted;
}

export async function deleteAnime(animeKey: AnimeKey): Promise<number> {
  const db = await openDatabase();
  const transaction = db.transaction(STORE_EPISODES, 'readwrite');
  const store = transaction.objectStore(STORE_EPISODES);
  const keys = await promisify(store.index('animeKey').getAllKeys(animeKey));
  for (const key of keys) store.delete(key);
  await transactionDone(transaction);
  return keys.length;
}

export async function clearEpisodes(): Promise<number> {
  const db = await openDatabase();
  const transaction = db.transaction(STORE_EPISODES, 'readwrite');
  const store = transaction.objectStore(STORE_EPISODES);
  const count = await promisify(store.count());
  store.clear();
  await transactionDone(transaction);
  return count;
}

export async function exportEpisodes(): Promise<ExportFile> {
  return { app: 'anime-tracker', version: 3, exportedAt: Date.now(), episodes: await getAllEpisodes() };
}

/* -------------------------------- Import ----------------------------------- */

/** Fusionne deux versions d'un même épisode (même URL) sans rien perdre. */
export function mergeEpisode(existing: Episode, incoming: NewEpisode): Episode {
  const incomingIsNewer = incoming.updatedAt > existing.updatedAt;
  const base = incomingIsNewer ? incoming : existing;
  return {
    ...existing,
    anime: base.anime,
    animeKey: base.animeKey,
    episode: base.episode,
    episodeNumber: base.episodeNumber,
    site: base.site || existing.site,
    progression: Math.max(existing.progression, incoming.progression),
    duration: Math.max(existing.duration, incoming.duration),
    cover: base.cover ?? existing.cover ?? incoming.cover,
    createdAt: Math.min(existing.createdAt, incoming.createdAt),
    updatedAt: Math.max(existing.updatedAt, incoming.updatedAt),
    context: { ...existing.context, ...incoming.context },
  };
}

function dedupeByUrl(episodes: readonly NewEpisode[]): NewEpisode[] {
  const byUrl = new Map<string, NewEpisode>();
  for (const episode of episodes) {
    const previous = byUrl.get(episode.url);
    if (!previous || episode.updatedAt >= previous.updatedAt) byUrl.set(episode.url, episode);
  }
  return [...byUrl.values()];
}

export async function importEpisodes(json: string, mode: ImportMode, dryRun: boolean): Promise<ImportReport> {
  const parsed = parseImportText(json);
  const incoming = dedupeByUrl(parsed.episodes);

  const base = {
    dryRun,
    mode,
    total: parsed.total,
    valid: parsed.episodes.length,
    invalid: parsed.invalid,
    errors: parsed.errors,
  };
  if (incoming.length === 0) return { ...base, inserted: 0, updated: 0, skipped: 0 };

  const db = await openDatabase();
  const transaction = db.transaction(STORE_EPISODES, dryRun ? 'readonly' : 'readwrite');
  const store = transaction.objectStore(STORE_EPISODES);

  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  if (mode === 'replace') {
    if (!dryRun) store.clear();
    for (const episode of incoming) {
      if (!dryRun) store.add(episode);
      inserted += 1;
    }
  } else {
    const existingList: Episode[] = await promisify(store.getAll());
    const existingByUrl = new Map(existingList.map((episode) => [episode.url, episode]));
    for (const episode of incoming) {
      const existing = existingByUrl.get(episode.url);
      if (!existing) {
        if (!dryRun) store.add(episode);
        inserted += 1;
        continue;
      }
      if (episode.updatedAt <= existing.updatedAt && episode.progression <= existing.progression) {
        skipped += 1;
        continue;
      }
      if (!dryRun) store.put(mergeEpisode(existing, episode));
      updated += 1;
    }
  }

  await transactionDone(transaction);
  return { ...base, inserted, updated, skipped };
}
