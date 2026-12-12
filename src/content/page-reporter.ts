import type { Logger } from '../shared/logger';
import type { PageMetadata } from '../shared/types';
import { onDomChange } from './dom';
import type { PageExtractor } from './extractors/types';

interface PageReporterOptions {
  readonly extractor: PageExtractor;
  readonly send: (meta: PageMetadata) => void;
  readonly log: Logger;
}

/**
 * Envoie les métadonnées de la page (anime, épisode, iframe lecteur) au background
 * uniquement quand elles changent, au lieu de les renvoyer toutes les 5 secondes.
 */
export function startPageReporter({ extractor, send, log }: PageReporterOptions): () => void {
  let lastKey = '';
  let lastError = '';

  return onDomChange(() => {
    try {
      const extracted = extractor.extractMetadata(document);
      if (!extracted) return;

      const frame = extractor.findPlayerFrame(document);
      const meta: PageMetadata = {
        anime: extracted.anime,
        episode: extracted.episode,
        cover: extracted.cover,
        site: extractor.id,
        url: location.href,
        context: { ...extracted.context, ...(frame ? { iframe: frame.src } : {}) },
      };

      const key = JSON.stringify(meta);
      if (key === lastKey) return;
      lastKey = key;
      send(meta);
      log.debug('Métadonnées envoyées', { anime: meta.anime, episode: meta.episode, iframe: frame?.src ?? null });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== lastError) {
        lastError = message;
        log.warn('Extraction des métadonnées impossible', error);
      }
    }
  });
}
