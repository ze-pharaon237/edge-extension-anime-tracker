import { isRecord } from '../shared/text';
import type { PageMetadata, PlaybackState, TrackingStatus } from '../shared/types';

/**
 * État par onglet, conservé dans `chrome.storage.session` : le service worker MV3 peut être
 * arrêté à tout moment, l'état en mémoire de l'ancienne version se perdait.
 */

const metaKey = (tabId: number): string => `tab:${tabId}:meta`;
const statusKey = (tabId: number): string => `tab:${tabId}:status`;

const PLAYBACK_STATES: readonly PlaybackState[] = ['playing', 'paused', 'ended'];

function isPageMetadata(value: unknown): value is PageMetadata {
  return (
    isRecord(value) &&
    typeof value['anime'] === 'string' &&
    typeof value['episode'] === 'string' &&
    typeof value['site'] === 'string' &&
    typeof value['url'] === 'string' &&
    isRecord(value['context'])
  );
}

function isTrackingStatus(value: unknown): value is TrackingStatus {
  return (
    isRecord(value) &&
    typeof value['tabId'] === 'number' &&
    typeof value['anime'] === 'string' &&
    typeof value['episode'] === 'string' &&
    typeof value['progression'] === 'number' &&
    typeof value['duration'] === 'number' &&
    typeof value['saved'] === 'boolean' &&
    PLAYBACK_STATES.some((state) => state === value['state'])
  );
}

export interface TabSessionStore {
  getMeta(tabId: number): Promise<PageMetadata | null>;
  setMeta(tabId: number, meta: PageMetadata): Promise<void>;
  getStatus(tabId: number): Promise<TrackingStatus | null>;
  setStatus(tabId: number, status: TrackingStatus): Promise<void>;
  clear(tabId: number): Promise<void>;
}

export function createTabSessionStore(): TabSessionStore {
  const read = async (key: string): Promise<unknown> => {
    const data: Record<string, unknown> = await chrome.storage.session.get(key);
    return data[key];
  };

  return {
    async getMeta(tabId) {
      const value = await read(metaKey(tabId));
      return isPageMetadata(value) ? value : null;
    },
    async setMeta(tabId, meta) {
      await chrome.storage.session.set({ [metaKey(tabId)]: meta });
    },
    async getStatus(tabId) {
      const value = await read(statusKey(tabId));
      return isTrackingStatus(value) ? value : null;
    },
    async setStatus(tabId, status) {
      await chrome.storage.session.set({ [statusKey(tabId)]: status });
    },
    async clear(tabId) {
      await chrome.storage.session.remove([metaKey(tabId), statusKey(tabId)]);
    },
  };
}

/** Clé de `chrome.storage.session` à surveiller pour réagir au statut d'un onglet (popup). */
export { statusKey as tabStatusStorageKey };
