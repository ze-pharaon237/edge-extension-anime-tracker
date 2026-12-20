import type {
  AnimeGroup,
  AnimeKey,
  EpisodeFilters,
  Episode,
  EpisodeId,
  EpisodeSort,
  ExportFile,
  FilterOptions,
  GroupSort,
  HostRewriteReport,
  HostUsage,
  ImportMode,
  ImportReport,
  LogEntry,
  LogEntryInput,
  LogQuery,
  Page,
  PageMetadata,
  PageRequest,
  ProgressReport,
  Settings,
  Stats,
  TrackingStatus,
} from './types';

/* -------------------------------------------------------------------------- */
/*  Protocole de messages : options/popup/content → background (→ db).        */
/*  Chaque entrée décrit le type de la requête et celui de la réponse.        */
/* -------------------------------------------------------------------------- */

export interface FindEpisodesInput {
  readonly filters: EpisodeFilters;
  readonly sort: EpisodeSort;
  readonly page: PageRequest;
}

export interface FindAnimeGroupsInput {
  readonly filters: EpisodeFilters;
  readonly sort: GroupSort;
  readonly page: PageRequest;
}

export interface ImportInput {
  /** Contenu brut du fichier JSON. */
  readonly json: string;
  readonly mode: ImportMode;
  /** true : analyse seulement, rien n'est écrit. */
  readonly dryRun: boolean;
}

export interface RewriteHostsInput {
  /** Ancien domaine (ex. "voir-anime.to") : ses sous-domaines sont aussi concernés. */
  readonly fromHost: string;
  readonly toHost: string;
  /** true : analyse seulement, rien n'est écrit. */
  readonly dryRun: boolean;
}

interface Entry<Req, Res> {
  readonly req: Req;
  readonly res: Res;
}

export interface Protocol {
  /** Journal centralisé : tous les contextes envoient leurs logs ici. */
  APP_LOG: Entry<LogEntryInput, null>;
  GET_LOGS: Entry<LogQuery, readonly LogEntry[]>;
  CLEAR_LOGS: Entry<undefined, null>;

  GET_SETTINGS: Entry<undefined, Settings>;
  SET_SETTINGS: Entry<Partial<Settings>, Settings>;

  /** Content script (page) → métadonnées de l'épisode affiché. */
  PAGE_METADATA: Entry<PageMetadata, null>;
  /** Content script (lecteur) → progression de la vidéo. */
  PLAYBACK_PROGRESS: Entry<ProgressReport, null>;
  GET_TAB_STATUS: Entry<{ readonly tabId: number }, TrackingStatus | null>;

  FIND_EPISODES: Entry<FindEpisodesInput, Page<Episode>>;
  FIND_ANIME_GROUPS: Entry<FindAnimeGroupsInput, Page<AnimeGroup>>;
  GET_FILTER_OPTIONS: Entry<undefined, FilterOptions>;
  GET_STATS: Entry<undefined, Stats>;

  DELETE_EPISODES: Entry<{ readonly ids: readonly EpisodeId[] }, { readonly deleted: number }>;
  DELETE_ANIME: Entry<{ readonly animeKey: AnimeKey }, { readonly deleted: number }>;
  CLEAR_EPISODES: Entry<undefined, { readonly deleted: number }>;
  EXPORT_EPISODES: Entry<undefined, ExportFile>;
  IMPORT_EPISODES: Entry<ImportInput, ImportReport>;
  /** Domaines référencés par les épisodes enregistrés. */
  GET_URL_HOSTS: Entry<undefined, readonly HostUsage[]>;
  /** Remplace un domaine par un autre dans les URL enregistrées (site ou lecteur qui a changé d'adresse). */
  REWRITE_HOSTS: Entry<RewriteHostsInput, HostRewriteReport>;
  /** Onglets ouverts sur une ancienne adresse d'un site déclaré : compte (dryRun) ou recharge à la nouvelle. */
  FIX_FORMER_TABS: Entry<{ readonly dryRun: boolean }, { readonly tabs: number; readonly failed: number }>;
}

export type MessageType = keyof Protocol;
export type RequestOf<K extends MessageType> = Protocol[K]['req'];
export type ResponseOf<K extends MessageType> = Protocol[K]['res'];

/** Force la liste runtime à rester synchronisée avec `Protocol` (erreur de compilation sinon). */
const MESSAGE_TYPES = {
  APP_LOG: true,
  GET_LOGS: true,
  CLEAR_LOGS: true,
  GET_SETTINGS: true,
  SET_SETTINGS: true,
  PAGE_METADATA: true,
  PLAYBACK_PROGRESS: true,
  GET_TAB_STATUS: true,
  FIND_EPISODES: true,
  FIND_ANIME_GROUPS: true,
  GET_FILTER_OPTIONS: true,
  GET_STATS: true,
  DELETE_EPISODES: true,
  DELETE_ANIME: true,
  CLEAR_EPISODES: true,
  EXPORT_EPISODES: true,
  IMPORT_EPISODES: true,
  GET_URL_HOSTS: true,
  REWRITE_HOSTS: true,
  FIX_FORMER_TABS: true,
} as const satisfies Record<MessageType, true>;

export function isMessageType(value: unknown): value is MessageType {
  return typeof value === 'string' && Object.hasOwn(MESSAGE_TYPES, value);
}

export interface Envelope {
  readonly type: MessageType;
  readonly payload: unknown;
}

export function isEnvelope(value: unknown): value is Envelope {
  return typeof value === 'object' && value !== null && 'type' in value && isMessageType(value.type);
}

export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string };

export function isResult(value: unknown): value is Result<unknown> {
  return typeof value === 'object' && value !== null && 'ok' in value && typeof value.ok === 'boolean';
}

/* ---------------------- Messages poussés par le background ----------------- */

export interface PushProtocol {
  /** Nouvel état de suivi de l'onglet (alimente le badge de la page). */
  TRACKING_UPDATE: TrackingStatus;
}

export type PushType = keyof PushProtocol;

export interface PushEnvelope<K extends PushType = PushType> {
  readonly push: K;
  readonly payload: PushProtocol[K];
}

export function isPushEnvelope(value: unknown): value is PushEnvelope {
  return typeof value === 'object' && value !== null && 'push' in value && value.push === 'TRACKING_UPDATE';
}
