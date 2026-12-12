import type { EpisodeContext } from '../../shared/types';

interface ExtractorBase {
  /** Identifiant du site (doit exister dans src/shared/sites.ts). */
  readonly id: string;
  /** true si l'URL courante est une page que cet extracteur sait traiter. */
  detect(url: URL): boolean;
}

export interface ExtractedPage {
  readonly anime: string;
  readonly episode: string;
  readonly cover: string | null;
  readonly context: EpisodeContext;
}

/** Page de site (ex. VoirAnime) : connaît l'anime et l'épisode, héberge un iframe lecteur. */
export interface PageExtractor extends ExtractorBase {
  readonly kind: 'page';
  extractMetadata(doc: Document): ExtractedPage | null;
  findPlayerFrame(doc: Document): HTMLIFrameElement | null;
}

/** Frame de lecteur vidéo (ex. voembed.net) : ne connaît que la lecture. */
export interface PlayerExtractor extends ExtractorBase {
  readonly kind: 'player';
  findVideo(doc: Document): HTMLVideoElement | null;
}

export type SiteExtractor = PageExtractor | PlayerExtractor;
