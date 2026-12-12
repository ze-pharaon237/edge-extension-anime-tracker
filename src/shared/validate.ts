import { cleanLabel, httpUrlOrNull, isHttpUrl, isRecord, parseEpisodeNumber, toAnimeKey } from './text';
import { asEpisodeId, type Episode, type EpisodeContext, type NewEpisode } from './types';

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function nonEmpty(value: string | undefined): string | undefined {
  const cleaned = value === undefined ? '' : cleanLabel(value);
  return cleaned === '' ? undefined : cleaned;
}

/**
 * Normalise un contexte, y compris celui de la v1 où `iframe` contenait tantôt l'URL
 * de l'iframe (page principale), tantôt le nom du site du lecteur (frame lecteur).
 */
export function normalizeContext(raw: unknown): EpisodeContext {
  if (!isRecord(raw)) return {};

  const rawIframe = nonEmpty(asString(raw['iframe']));
  const iframe = rawIframe !== undefined && isHttpUrl(rawIframe) ? rawIframe : undefined;
  const player = nonEmpty(asString(raw['player'])) ?? (rawIframe !== undefined && iframe === undefined ? rawIframe : undefined);

  const rawTitle = nonEmpty(asString(raw['rawTitle']));
  const pageTitle = nonEmpty(asString(raw['pageTitle']));
  const hostname = nonEmpty(asString(raw['hostname']));
  const iframeUrl = httpUrlOrNull(asString(raw['iframeUrl'])) ?? undefined;
  const iframePageTitle = nonEmpty(asString(raw['iframePageTitle']));

  return {
    ...(rawTitle !== undefined ? { rawTitle } : {}),
    ...(pageTitle !== undefined ? { pageTitle } : {}),
    ...(hostname !== undefined ? { hostname } : {}),
    ...(iframe !== undefined ? { iframe } : {}),
    ...(iframeUrl !== undefined ? { iframeUrl } : {}),
    ...(iframePageTitle !== undefined ? { iframePageTitle } : {}),
    ...(player !== undefined ? { player } : {}),
  };
}

export function buildDerivedFields(anime: string, episode: string): Pick<Episode, 'animeKey' | 'episodeNumber'> {
  return { animeKey: toAnimeKey(anime), episodeNumber: parseEpisodeNumber(episode) };
}

/**
 * Convertit un enregistrement brut (base v1/v2, fichier d'import v1/v3) en épisode v3.
 * Retourne null si l'enregistrement est inutilisable (pas d'URL http(s)).
 */
export function normalizeEpisodeRecord(raw: unknown, now: number): NewEpisode | null {
  if (!isRecord(raw)) return null;

  const url = httpUrlOrNull(asString(raw['url']));
  if (url === null) return null;

  const anime = nonEmpty(asString(raw['anime'])) ?? 'Inconnu';
  const rawEpisode = raw['episode'];
  const episode =
    typeof rawEpisode === 'number' ? String(rawEpisode) : (nonEmpty(asString(rawEpisode)) ?? '');

  let hostname = '';
  try {
    hostname = new URL(url).hostname;
  } catch {
    /* url déjà validée */
  }

  const createdAt = asFiniteNumber(raw['createdAt']) ?? asFiniteNumber(raw['timestamp']) ?? now;
  const updatedAt = asFiniteNumber(raw['updatedAt']) ?? createdAt;
  const progression = Math.max(0, Math.floor(asFiniteNumber(raw['progression']) ?? 0));
  const duration = Math.max(0, Math.floor(asFiniteNumber(raw['duration']) ?? 0));

  return {
    anime,
    episode,
    ...buildDerivedFields(anime, episode),
    site: nonEmpty(asString(raw['site'])) ?? hostname,
    url,
    progression,
    duration,
    cover: httpUrlOrNull(asString(raw['cover'])),
    createdAt,
    updatedAt,
    context: normalizeContext(raw['context']),
  };
}

/** Variante pour les enregistrements déjà stockés : conserve l'identifiant. */
export function normalizeStoredEpisode(raw: unknown, id: number, now: number): Episode | null {
  const normalized = normalizeEpisodeRecord(raw, now);
  return normalized === null ? null : { ...normalized, id: asEpisodeId(id) };
}

export interface ParsedImport {
  readonly episodes: readonly NewEpisode[];
  readonly total: number;
  readonly invalid: number;
  readonly errors: readonly string[];
}

const MAX_REPORTED_ERRORS = 5;

/**
 * Lit un fichier d'import : un tableau d'épisodes (format v1) ou
 * `{ app: "anime-tracker", version: 3, episodes: [...] }` (format v3).
 */
export function parseImportText(text: string, now: number = Date.now()): ParsedImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { episodes: [], total: 0, invalid: 0, errors: ['Le fichier n’est pas un JSON valide.'] };
  }

  const list: unknown = Array.isArray(parsed) ? parsed : isRecord(parsed) ? parsed['episodes'] : undefined;
  if (!Array.isArray(list)) {
    return {
      episodes: [],
      total: 0,
      invalid: 0,
      errors: ['Format non reconnu : une liste d’épisodes est attendue.'],
    };
  }

  const episodes: NewEpisode[] = [];
  const errors: string[] = [];
  let invalid = 0;

  list.forEach((item: unknown, index: number) => {
    const episode = normalizeEpisodeRecord(item, now);
    if (episode) {
      episodes.push(episode);
      return;
    }
    invalid += 1;
    if (errors.length < MAX_REPORTED_ERRORS) errors.push(`Entrée n°${index + 1} ignorée : URL http(s) manquante ou invalide.`);
  });

  return { episodes, total: list.length, invalid, errors };
}
