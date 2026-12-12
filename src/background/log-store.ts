import { levelRank } from '../shared/logger';
import type { SettingsStore } from '../shared/settings';
import { isRecord } from '../shared/text';
import type { LogEntry, LogEntryInput, LogLevel, LogQuery } from '../shared/types';
import { LOG_LEVELS, LOG_SOURCES } from '../shared/types';

/**
 * Journal centralisé : tous les contextes (content scripts, popup, options, background)
 * envoient leurs logs ici. Un tampon circulaire est conservé en `chrome.storage.session`
 * pour survivre aux mises en veille du service worker.
 */

const STORAGE_KEY = 'logs';
const MAX_ENTRIES = 500;
const DEFAULT_LIMIT = 300;
const PERSIST_DELAY_MS = 300;

export interface LogOrigin {
  readonly tabId?: number | undefined;
  readonly origin?: string | undefined;
}

export interface LogStore {
  readonly ready: Promise<void>;
  append(entry: LogEntryInput, origin?: LogOrigin): void;
  query(query: LogQuery): readonly LogEntry[];
  clear(): Promise<void>;
}

export function isLogEntryInput(value: unknown): value is LogEntryInput {
  if (!isRecord(value)) return false;
  return (
    typeof value['ts'] === 'number' &&
    LOG_LEVELS.some((level) => level === value['level']) &&
    LOG_SOURCES.some((source) => source === value['source']) &&
    typeof value['scope'] === 'string' &&
    typeof value['message'] === 'string' &&
    (value['data'] === undefined || typeof value['data'] === 'string')
  );
}

function isStoredEntry(value: unknown): value is LogEntry {
  return isLogEntryInput(value) && isRecord(value) && typeof value['seq'] === 'number';
}

const consoleMethods: Record<LogLevel, (...args: unknown[]) => void> = {
  debug: (...args) => console.debug(...args),
  info: (...args) => console.info(...args),
  warn: (...args) => console.warn(...args),
  error: (...args) => console.error(...args),
};

export function createLogStore(settings: SettingsStore): LogStore {
  let entries: LogEntry[] = [];
  let sequence = 0;
  let persistTimer: ReturnType<typeof setTimeout> | null = null;

  const persist = (): void => {
    persistTimer = null;
    chrome.storage.session.set({ [STORAGE_KEY]: entries }).catch(() => undefined);
  };

  const schedulePersist = (): void => {
    if (persistTimer === null) persistTimer = setTimeout(persist, PERSIST_DELAY_MS);
  };

  const ready = (async (): Promise<void> => {
    try {
      const data: Record<string, unknown> = await chrome.storage.session.get(STORAGE_KEY);
      const stored = data[STORAGE_KEY];
      if (Array.isArray(stored)) {
        entries = stored.filter(isStoredEntry).slice(-MAX_ENTRIES);
        sequence = entries.reduce((max, entry) => Math.max(max, entry.seq), 0);
      }
    } catch {
      /* session storage indisponible : on repart d'un journal vide */
    }
  })();

  return {
    ready,

    append(input, origin) {
      if (input.level === 'debug' && !settings.current().debug) return;

      sequence += 1;
      const entry: LogEntry = {
        ...input,
        seq: sequence,
        ...(origin?.tabId !== undefined ? { tabId: origin.tabId } : {}),
        ...(origin?.origin !== undefined ? { origin: origin.origin } : {}),
      };
      entries.push(entry);
      if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);

      const label = `[${entry.source}${entry.scope ? `/${entry.scope}` : ''}]`;
      if (entry.data !== undefined) consoleMethods[entry.level](label, entry.message, entry.data);
      else consoleMethods[entry.level](label, entry.message);

      schedulePersist();
    },

    query(query) {
      const minRank = query.minLevel ? levelRank(query.minLevel) : 0;
      const needle = query.search?.trim().toLowerCase();
      const filtered = entries.filter((entry) => {
        if (levelRank(entry.level) < minRank) return false;
        if (query.sources?.length && !query.sources.includes(entry.source)) return false;
        if (needle) {
          const haystack = `${entry.message} ${entry.scope} ${entry.data ?? ''} ${entry.origin ?? ''}`.toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      });
      return filtered.slice(-(query.limit ?? DEFAULT_LIMIT));
    },

    async clear() {
      entries = [];
      if (persistTimer !== null) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      await chrome.storage.session.remove(STORAGE_KEY).catch(() => undefined);
    },
  };
}
