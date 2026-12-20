/* -------------------------------------------------------------------------- */
/*  Types de domaine partagés par background, content, popup et options.      */
/* -------------------------------------------------------------------------- */

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

/** Identifiant IndexedDB d'un épisode. */
export type EpisodeId = Brand<number, 'EpisodeId'>;
/** Nom d'anime normalisé (minuscules, sans accents ni ponctuation) : clé de regroupement et de recherche. */
export type AnimeKey = Brand<string, 'AnimeKey'>;

export function asEpisodeId(value: number): EpisodeId {
  return value as EpisodeId;
}

/* ------------------------------ Épisodes ---------------------------------- */

export interface EpisodeContext {
  readonly rawTitle?: string;
  readonly pageTitle?: string;
  readonly hostname?: string;
  /** URL de l'iframe lecteur telle que vue par la page. */
  readonly iframe?: string;
  /** URL réelle dans la frame du lecteur. */
  readonly iframeUrl?: string;
  readonly iframePageTitle?: string;
  /** Identifiant du site du lecteur (ex. "voembed.net"). */
  readonly player?: string;
}

export interface Episode {
  readonly id: EpisodeId;
  readonly anime: string;
  readonly animeKey: AnimeKey;
  /** Libellé brut de l'épisode, tel qu'affiché par le site. */
  readonly episode: string;
  /** Numéro extrait du libellé (null si introuvable). */
  readonly episodeNumber: number | null;
  /** Identifiant du site de la page (ex. "voiranime"). */
  readonly site: string;
  /** URL de la page de l'épisode (clé unique). */
  readonly url: string;
  /** Plus loin atteint dans la vidéo, en secondes. */
  readonly progression: number;
  /** Durée de la vidéo, en secondes (0 si inconnue). */
  readonly duration: number;
  readonly cover: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly context: EpisodeContext;
}

export type NewEpisode = Omit<Episode, 'id'>;

export type EpisodeStatus = 'completed' | 'inProgress';

/* ------------------------------ Lecture ----------------------------------- */

export type PlaybackState = 'playing' | 'paused' | 'ended';

/** Envoyé par la page (VoirAnime) : ce qui est regardé. */
export interface PageMetadata {
  readonly anime: string;
  readonly episode: string;
  readonly site: string;
  readonly url: string;
  readonly cover: string | null;
  readonly context: EpisodeContext;
}

/** Envoyé par la frame du lecteur : où en est la vidéo. */
export interface ProgressReport {
  readonly player: string;
  readonly url: string;
  readonly progression: number;
  readonly duration: number;
  readonly state: PlaybackState;
  readonly context: EpisodeContext;
}

/** État de suivi d'un onglet (badge de la page + popup). */
export interface TrackingStatus {
  readonly tabId: number;
  readonly anime: string;
  readonly episode: string;
  readonly site: string;
  readonly progression: number;
  readonly duration: number;
  readonly state: PlaybackState;
  /** true quand la progression dépasse le seuil d'enregistrement. */
  readonly saved: boolean;
  readonly updatedAt: number;
}

/* ------------------------------ Réglages ---------------------------------- */

export type ThemePreference = 'auto' | 'light' | 'dark';

export interface Settings {
  /** Suivi actif (false = plus rien n'est enregistré). */
  readonly trackingEnabled: boolean;
  /** Journalisation détaillée (niveau debug). */
  readonly debug: boolean;
  /** Délai minimal entre deux enregistrements pendant la lecture. */
  readonly reportIntervalMs: number;
  /** Une progression inférieure n'est pas enregistrée. */
  readonly minProgressSeconds: number;
  /** Ratio de la durée à partir duquel un épisode est "terminé" (0..1). */
  readonly completionRatio: number;
  readonly theme: ThemePreference;
  /** Redirige automatiquement les anciennes adresses des sites déclarés (formerHosts) vers l'actuelle. */
  readonly fixFormerUrls: boolean;
}

/* ------------------------------- Journal ---------------------------------- */

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const LOG_SOURCES = ['background', 'content', 'popup', 'options'] as const;
export type LogSource = (typeof LOG_SOURCES)[number];

export interface LogEntryInput {
  readonly ts: number;
  readonly level: LogLevel;
  readonly source: LogSource;
  readonly scope: string;
  readonly message: string;
  /** Données associées, déjà sérialisées en JSON (tronquées). */
  readonly data?: string;
}

export interface LogEntry extends LogEntryInput {
  readonly seq: number;
  readonly tabId?: number;
  readonly origin?: string;
}

export interface LogQuery {
  readonly minLevel?: LogLevel;
  readonly sources?: readonly LogSource[];
  readonly search?: string;
  readonly limit?: number;
}

/* --------------------------- Recherche / tri ------------------------------- */

export interface Range {
  readonly min?: number;
  readonly max?: number;
}

export interface DateRange {
  readonly from?: number;
  readonly to?: number;
}

export interface EpisodeFilters {
  /** Recherche "contient" (insensible à la casse et aux accents) sur anime, épisode et site. */
  readonly search?: string;
  readonly animeKeys?: readonly AnimeKey[];
  readonly sites?: readonly string[];
  readonly players?: readonly string[];
  readonly status?: readonly EpisodeStatus[];
  /** Progression en pourcentage de la durée (0..100). */
  readonly progressPercent?: Range;
  readonly durationMinutes?: Range;
  readonly episodeNumber?: Range;
  readonly dateField?: 'updatedAt' | 'createdAt';
  readonly dateRange?: DateRange;
}

export type SortDirection = 'asc' | 'desc';

export const EPISODE_SORT_KEYS = [
  'updatedAt',
  'createdAt',
  'anime',
  'episodeNumber',
  'progressPercent',
  'progression',
  'duration',
  'site',
] as const;
export type EpisodeSortKey = (typeof EPISODE_SORT_KEYS)[number];

export interface EpisodeSort {
  readonly key: EpisodeSortKey;
  readonly dir: SortDirection;
}

export const GROUP_SORT_KEYS = [
  'lastWatchedAt',
  'firstSeenAt',
  'name',
  'episodeCount',
  'watchedSeconds',
] as const;
export type GroupSortKey = (typeof GROUP_SORT_KEYS)[number];

export interface GroupSort {
  readonly key: GroupSortKey;
  readonly dir: SortDirection;
}

export interface PageRequest {
  /** Numéro de page, à partir de 1. */
  readonly page: number;
  readonly pageSize: number;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly pageCount: number;
}

export interface AnimeGroup {
  readonly animeKey: AnimeKey;
  readonly anime: string;
  readonly cover: string | null;
  readonly episodeCount: number;
  readonly completedCount: number;
  /** Somme des progressions de tous les épisodes (temps regardé). */
  readonly watchedSeconds: number;
  readonly firstSeenAt: number;
  readonly lastWatchedAt: number;
  /** Épisode le plus récemment regardé. */
  readonly lastEpisode: Episode;
  readonly sites: readonly string[];
  /** Épisodes (filtrés), triés par numéro puis par date. */
  readonly episodes: readonly Episode[];
}

export interface FilterOptions {
  readonly sites: readonly string[];
  readonly players: readonly string[];
}

/* ------------------------------ Statistiques ------------------------------- */

export interface SiteStat {
  readonly site: string;
  readonly episodes: number;
  readonly watchedSeconds: number;
}

export interface AnimeStat {
  readonly animeKey: AnimeKey;
  readonly anime: string;
  readonly episodes: number;
  readonly watchedSeconds: number;
}

export interface ActivityDay {
  /** Date locale au format YYYY-MM-DD. */
  readonly day: string;
  /** Épisodes dont la dernière vue tombe ce jour-là. */
  readonly episodes: number;
}

export interface Stats {
  readonly totals: {
    readonly episodes: number;
    readonly animes: number;
    readonly completed: number;
    readonly watchedSeconds: number;
  };
  readonly lastSevenDays: { readonly episodes: number; readonly watchedSeconds: number };
  readonly perSite: readonly SiteStat[];
  readonly topAnime: readonly AnimeStat[];
  /** 84 derniers jours (12 semaines), du plus ancien au plus récent. */
  readonly activity: readonly ActivityDay[];
}

/* ----------------------------- Import / export ----------------------------- */

export type ImportMode = 'merge' | 'replace';

export interface ImportReport {
  readonly dryRun: boolean;
  readonly mode: ImportMode;
  readonly total: number;
  readonly valid: number;
  readonly invalid: number;
  readonly inserted: number;
  readonly updated: number;
  readonly skipped: number;
  readonly errors: readonly string[];
}

/* -------------------------- Changement de domaine -------------------------- */

/** Domaine présent dans les données enregistrées (page, iframe ou lecteur). */
export interface HostUsage {
  /** Nom d'hôte sans « www. ». */
  readonly host: string;
  /** Nombre d'épisodes qui y font référence. */
  readonly episodes: number;
}

export interface HostRewriteReport {
  readonly dryRun: boolean;
  readonly fromHost: string;
  readonly toHost: string;
  /** Épisodes parcourus. */
  readonly scanned: number;
  /** Épisodes dont au moins une URL ou un nom d'hôte change. */
  readonly changed: number;
  /** Dont l'URL de la page change (les liens de l'historique). */
  readonly urlsChanged: number;
  /** Doublons fusionnés : l'épisode existait déjà sous la nouvelle URL. */
  readonly merged: number;
}

export interface ExportFile {
  readonly app: 'anime-tracker';
  readonly version: 3;
  readonly exportedAt: number;
  readonly episodes: readonly Episode[];
}
