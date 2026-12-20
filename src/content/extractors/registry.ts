import { createPlayerExtractor } from './player';
import type { SiteExtractor } from './types';
import { voiranimeExtractor } from './voiranime';

/**
 * Pour ajouter un site :
 *  1. déclarer ses match patterns dans src/shared/sites.ts (manifest mis à jour automatiquement) ;
 *  2. écrire un extracteur ici (PageExtractor pour une page d'épisode, PlayerExtractor pour un lecteur).
 */
export const EXTRACTORS: readonly SiteExtractor[] = [
  voiranimeExtractor,
  createPlayerExtractor({
    id: 'voembed.net',
    embedPage: /^https?:\/\/(?:www\.)?voembed\.net\/[^/.]+\.html$/i,
    videoSelector: 'video',
  }),
  createPlayerExtractor({
    id: 'streamtape.com',
    embedPage: /^https?:\/\/(?:www\.)?streamtape\.com\/e\/[^/.]+$/i,
    videoSelector: 'video#mainvideo',
  }),
  createPlayerExtractor({
    id: 'Lecteur MOON',
    embedPage: /^https?:\/\/(?:www\.)?mfw09\.org\/e\/[^/.]+$/i,
    videoSelector: 'video.jw-video',
  }),
  createPlayerExtractor({
    id: 'allisonargueworker.com',
    embedPage: /^https?:\/\/(?:www\.)?allisonargueworker\.com\/e\/[^/.]+$/i,
    videoSelector: 'video.jw-video',
  }),
];

export function findExtractor(url: URL): SiteExtractor | null {
  return EXTRACTORS.find((extractor) => extractor.detect(url)) ?? null;
}
