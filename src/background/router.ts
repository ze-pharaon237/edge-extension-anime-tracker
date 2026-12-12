import type { Logger } from '../shared/logger';
import {
  isEnvelope,
  type Envelope,
  type MessageType,
  type RequestOf,
  type ResponseOf,
  type Result,
} from '../shared/protocol';
import type { SettingsStore } from '../shared/settings';
import { writeSettings } from '../shared/settings';
import { errorMessage } from '../shared/text';
import {
  clearEpisodes,
  deleteAnime,
  deleteEpisodes,
  exportEpisodes,
  findAnimeGroups,
  findEpisodes,
  getAllEpisodes,
  getFilterOptions,
  importEpisodes,
} from './db/episodes';
import { computeStats } from './db/stats';
import { isLogEntryInput, type LogStore } from './log-store';
import type { TabSessionStore } from './sessions';
import type { Tracker } from './tracking';

export interface HandlerContext {
  readonly sender: chrome.runtime.MessageSender;
}

type HandlerMap = {
  readonly [K in MessageType]: (payload: RequestOf<K>, context: HandlerContext) => ResponseOf<K> | Promise<ResponseOf<K>>;
};

interface RouterDeps {
  readonly settings: SettingsStore;
  readonly logs: LogStore;
  readonly sessions: TabSessionStore;
  readonly tracker: Tracker;
  readonly log: Logger;
}

function hostnameOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

export function createRouter({ settings, logs, sessions, tracker, log }: RouterDeps): (
  raw: unknown,
  sender: chrome.runtime.MessageSender,
) => Promise<Result<unknown>> | null {
  const completionRatio = async (): Promise<number> => {
    await settings.ready;
    return settings.current().completionRatio;
  };

  const handlers: HandlerMap = {
    /* ------------------------------ Journal ------------------------------ */
    APP_LOG(entry, { sender }) {
      if (!isLogEntryInput(entry)) throw new Error('Entrée de journal invalide.');
      logs.append(entry, { tabId: sender.tab?.id, origin: hostnameOf(sender.url) });
      return null;
    },
    async GET_LOGS(query) {
      await logs.ready;
      return logs.query(query);
    },
    async CLEAR_LOGS() {
      await logs.clear();
      return null;
    },

    /* ------------------------------ Réglages ----------------------------- */
    async GET_SETTINGS() {
      return settings.ready;
    },
    async SET_SETTINGS(patch) {
      const next = await writeSettings(patch);
      await settings.refresh();
      log.info('Réglages mis à jour', patch);
      return next;
    },

    /* ------------------------------- Suivi ------------------------------- */
    async PAGE_METADATA(meta, { sender }) {
      await tracker.handlePageMetadata(meta, sender.tab?.id);
      return null;
    },
    async PLAYBACK_PROGRESS(report, { sender }) {
      await tracker.handleProgress(report, sender.tab?.id);
      return null;
    },
    GET_TAB_STATUS({ tabId }) {
      return sessions.getStatus(tabId);
    },

    /* ------------------------- Lecture de la base ------------------------ */
    async FIND_EPISODES(input) {
      return findEpisodes({ ...input, completionRatio: await completionRatio() });
    },
    async FIND_ANIME_GROUPS(input) {
      return findAnimeGroups({ ...input, completionRatio: await completionRatio() });
    },
    GET_FILTER_OPTIONS() {
      return getFilterOptions();
    },
    async GET_STATS() {
      return computeStats(await getAllEpisodes(), await completionRatio());
    },

    /* ------------------------- Écriture dans la base --------------------- */
    async DELETE_EPISODES({ ids }) {
      const deleted = await deleteEpisodes(ids);
      log.info('Épisodes supprimés', { deleted });
      return { deleted };
    },
    async DELETE_ANIME({ animeKey }) {
      const deleted = await deleteAnime(animeKey);
      log.info('Anime supprimé', { animeKey, deleted });
      return { deleted };
    },
    async CLEAR_EPISODES() {
      const deleted = await clearEpisodes();
      log.warn('Base vidée', { deleted });
      return { deleted };
    },
    EXPORT_EPISODES() {
      return exportEpisodes();
    },
    async IMPORT_EPISODES({ json, mode, dryRun }) {
      const report = await importEpisodes(json, mode, dryRun);
      log.info(dryRun ? 'Analyse d’import' : 'Import terminé', { ...report, errors: report.errors.length });
      return report;
    },
  };

  async function invoke<K extends MessageType>(
    type: K,
    payload: RequestOf<K>,
    context: HandlerContext,
  ): Promise<ResponseOf<K>> {
    return handlers[type](payload, context);
  }

  async function dispatch(envelope: Envelope, context: HandlerContext): Promise<Result<unknown>> {
    try {
      // Le payload vient d'un contexte de confiance de l'extension (sender.id vérifié) ;
      // les données externes (fichier d'import, logs) sont revalidées dans leurs handlers.
      const data = await invoke(envelope.type, envelope.payload as RequestOf<MessageType>, context);
      return { ok: true, data };
    } catch (error) {
      log.error(`Échec du message ${envelope.type}`, error);
      return { ok: false, error: errorMessage(error) };
    }
  }

  return (raw, sender) => {
    if (sender.id !== chrome.runtime.id) return null;
    if (!isEnvelope(raw)) return null;
    return dispatch(raw, { sender });
  };
}
