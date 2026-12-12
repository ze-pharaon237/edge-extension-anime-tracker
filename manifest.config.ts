import { ALL_MATCH_PATTERNS } from './src/shared/sites';

export interface ManifestOptions {
  readonly version: string;
}

/**
 * Génère le manifest MV3 à partir de la liste des sites (src/shared/sites.ts).
 * Ajouter un site dans cette liste met à jour `host_permissions` et `content_scripts`.
 */
export function createManifest({ version }: ManifestOptions): Record<string, unknown> {
  const icons = {
    '16': 'icons/icon-16.png',
    '32': 'icons/icon-32.png',
    '48': 'icons/icon-48.png',
    '128': 'icons/icon-128.png',
  };

  return {
    manifest_version: 3,
    name: 'NgBlays - AnimeTracker',
    version,
    description: "Suivi local de la progression des animes regardés sur ton PC (VoirAnime et lecteurs intégrés).",
    update_url: 'https://ze-pharaon237.github.io/edge-catalogue/update.xml',
    minimum_chrome_version: '116',
    icons,
    permissions: ['storage'],
    host_permissions: [...ALL_MATCH_PATTERNS],
    background: {
      service_worker: 'background.js',
      type: 'module',
    },
    action: {
      default_title: 'AnimeTracker',
      default_popup: 'popup/index.html',
      default_icon: icons,
    },
    options_page: 'options/index.html',
    content_scripts: [
      {
        matches: [...ALL_MATCH_PATTERNS],
        js: ['content.js'],
        all_frames: true,
        run_at: 'document_idle',
      },
    ],
  };
}
