/**
 * Source de vérité des sites supportés.
 * Utilisée par le manifest (host_permissions + content_scripts.matches) et par le content script.
 *
 * role "page"   : page qui connaît l'anime et l'épisode (ex. VoirAnime), contient un iframe lecteur.
 * role "player" : frame du lecteur vidéo (ex. voembed.net), connaît seulement la progression.
 */
export interface SiteDefinition {
  readonly id: string;
  readonly label: string;
  readonly role: 'page' | 'player';
  readonly matches: readonly string[];
}

export const SITES = [
  {
    id: 'voiranime',
    label: 'VoirAnime',
    role: 'page',
    matches: ['*://*.voir-anime.to/*'],
  },
  {
    id: 'voembed.net',
    label: 'VOEmbed',
    role: 'player',
    matches: ['*://*.voembed.net/*'],
  },
  {
    id: 'streamtape.com',
    label: 'Streamtape',
    role: 'player',
    matches: ['*://*.streamtape.com/*'],
  },
  {
    id: 'mfw09.org',
    label: 'Lecteur MOON',
    role: 'player',
    matches: ['*://*.mfw09.org/*']
  }
] as const satisfies readonly SiteDefinition[];

export type SiteId = (typeof SITES)[number]['id'];

export const ALL_MATCH_PATTERNS: readonly string[] = SITES.flatMap((site) => site.matches);

/** Convertit un match pattern Chrome (`*://*.example.com/*`) en expression régulière. */
export function matchPatternToRegExp(pattern: string): RegExp {
  const parts = /^(\*|https?):\/\/([^/]+)(\/.*)$/.exec(pattern);
  if (!parts) throw new Error(`Match pattern invalide : ${pattern}`);
  const [, scheme = '*', host = '', path = '/*'] = parts;

  const escape = (value: string): string => value.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const schemeSource = scheme === '*' ? 'https?' : scheme;
  const hostSource = host.startsWith('*.')
    ? `(?:[^/]+\\.)?${escape(host.slice(2))}`
    : escape(host).replace(/\*/g, '[^/]*');
  const pathSource = escape(path).replace(/\*/g, '.*');

  return new RegExp(`^${schemeSource}://${hostSource}${pathSource}$`, 'i');
}

const compiled = SITES.map((site) => ({
  site,
  patterns: site.matches.map(matchPatternToRegExp),
}));

/** Retourne le site dont un pattern correspond à l'URL (ou null). */
export function findSiteByUrl(url: string, role?: SiteDefinition['role']): SiteDefinition | null {
  for (const entry of compiled) {
    if (role && entry.site.role !== role) continue;
    if (entry.patterns.some((pattern) => pattern.test(url))) return entry.site;
  }
  return null;
}

export function siteLabel(id: string): string {
  return SITES.find((site) => site.id === id)?.label ?? id;
}
