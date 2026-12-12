import { errorMessage } from './text';
import type { SettingsStore } from './settings';
import { LOG_LEVELS, type LogEntryInput, type LogLevel, type LogSource } from './types';

/** Rang numérique d'un niveau (debug < info < warn < error). */
export function levelRank(level: LogLevel): number {
  return LOG_LEVELS.indexOf(level);
}

const MAX_DATA_LENGTH = 2000;

/** Sérialise des données de log en JSON borné (jamais d'exception). */
export function serializeData(data: unknown): string | undefined {
  if (data === undefined) return undefined;
  try {
    const seen = new WeakSet<object>();
    const json = JSON.stringify(data, (_key, value: unknown) => {
      if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack?.split('\n').slice(0, 4).join('\n') };
      if (typeof value === 'object' && value !== null) {
        if (seen.has(value)) return '[circular]';
        seen.add(value);
      }
      if (typeof value === 'bigint') return value.toString();
      return value;
    });
    if (json === undefined) return undefined;
    return json.length > MAX_DATA_LENGTH ? `${json.slice(0, MAX_DATA_LENGTH)}…` : json;
  } catch (error) {
    return JSON.stringify(`[non sérialisable: ${errorMessage(error)}]`);
  }
}

export type LogTransport = (entry: LogEntryInput) => void;

export interface Logger {
  debug(message: string, data?: unknown): void;
  info(message: string, data?: unknown): void;
  warn(message: string, data?: unknown): void;
  error(message: string, data?: unknown): void;
  child(scope: string): Logger;
}

export function createLogger(source: LogSource, scope: string, transport: LogTransport): Logger {
  const emit = (level: LogLevel, message: string, data: unknown): void => {
    const serialized = serializeData(data);
    transport({
      ts: Date.now(),
      level,
      source,
      scope,
      message,
      ...(serialized !== undefined ? { data: serialized } : {}),
    });
  };

  return {
    debug: (message, data) => emit('debug', message, data),
    info: (message, data) => emit('info', message, data),
    warn: (message, data) => emit('warn', message, data),
    error: (message, data) => emit('error', message, data),
    child: (childScope) => createLogger(source, childScope, transport),
  };
}

/**
 * Transport des contextes hors background : envoie chaque log au background (message APP_LOG).
 * Les logs `debug` ne sont même pas envoyés tant que le mode debug est désactivé.
 */
export function createRemoteTransport(settings: SettingsStore): LogTransport {
  return (entry) => {
    if (entry.level === 'debug' && !settings.current().debug) return;
    try {
      chrome.runtime.sendMessage({ type: 'APP_LOG', payload: entry }).catch(() => undefined);
    } catch {
      /* "Extension context invalidated" après un rechargement de l'extension */
    }
  };
}

/** Remonte les erreurs non gérées de la page vers le journal centralisé. */
export function installGlobalErrorLogging(logger: Logger): void {
  globalThis.addEventListener('error', (event: ErrorEvent) => {
    logger.error('Erreur non gérée', {
      message: event.message,
      file: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  });
  globalThis.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    logger.error('Promesse rejetée non gérée', event.reason);
  });
}
