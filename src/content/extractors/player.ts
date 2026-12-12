import type { PlayerExtractor } from './types';

interface PlayerOptions {
  readonly id: string;
  /** Page d'embed à suivre (le reste du domaine est ignoré). */
  readonly embedPage: RegExp;
  readonly videoSelector: string;
}

/** Les lecteurs iframe ne diffèrent que par l'URL d'embed et le sélecteur de la balise vidéo. */
export function createPlayerExtractor({ id, embedPage, videoSelector }: PlayerOptions): PlayerExtractor {
  return {
    kind: 'player',
    id,
    detect: (url) => embedPage.test(url.href),
    findVideo: (doc) => doc.querySelector<HTMLVideoElement>(videoSelector),
  };
}
