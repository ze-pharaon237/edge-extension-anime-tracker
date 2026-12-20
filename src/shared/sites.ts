/**
 * Source de vérité des sites supportés.
 * Utilisée par le manifest (host_permissions + content_scripts.matches) et par le content script.
 *
 * role "page"   : page qui connaît l'anime et l'épisode (ex. VoirAnime), contient un iframe lecteur.
 * role "player" : frame du lecteur vidéo (ex. voembed.net), connaît seulement la progression.
 *
 * Un site "page" change de domaine : mettre le nouveau dans `matches` (et dans son extracteur),
 * ajouter l'ancien à `formerHosts`, puis dans Réglages : « Changer de domaine » pour les données,
 * « Anciennes adresses » pour les onglets ouverts.
 */
import { checkHostChange, hostMatches, normalizeHost } from './hosts';

interface SiteBase {
  readonly id: string;
  readonly label: string;
  readonly matches: readonly string[];
}

export interface PageSiteDefinition extends SiteBase {
  readonly role: 'page';
  /**
   * Anciens domaines du site (historique de ses adresses, ex. "voir-anime.to").
   * Les onglets encore ouverts sur ces domaines sont corrigés vers le domaine actuel (premier match pattern).
   * Réservé aux sites "page" : l'extension corrige ses propres sites, ce n'est pas un redirecteur générique.
   */
  readonly formerHosts?: readonly string[];
}

export interface PlayerSiteDefinition extends SiteBase {
  readonly role: 'player';
}

export type SiteDefinition = PageSiteDefinition | PlayerSiteDefinition;

export const SITES = [
  {
    id: 'voiranime',
    label: 'VoirAnime',
    role: 'page',
    matches: ['*://*.voiranime.cx/*'],
    formerHosts: ['voir-anime.to', 'v6.voiranime.com'],
  },
  {
    id: 'voembed.net',
    label: 'VOEmbed (Lecteur My TV)',
    role: 'player',
    matches: ['*://*.voembed.net/*'],
  },
  {
    id: 'streamtape.com',
    label: 'Streamtape (Lecteur Stape)',
    role: 'player',
    matches: ['*://*.streamtape.com/*'],
  },
  {
    id: 'mfw09.org',
    label: 'mfw09 (Lecteur MOON)',
    role: 'player',
    matches: ['*://*.mfw09.org/*'],
  },
  {
    id: 'allisonargueworker.com',
    label: 'AllisonArgueWorker (Lecteur VOE)',
    role: 'player',
    matches: ['*://*.allisonargueworker.com/*'],
  },
] as const satisfies readonly SiteDefinition[];

export type SiteId = (typeof SITES)[number]['id'];

export const ALL_MATCH_PATTERNS: readonly string[] = SITES.flatMap((site) => site.matches);

/* ------------------------- Anciennes adresses des sites ------------------------ */

export interface FormerHost {
  readonly siteId: string;
  readonly label: string;
  /** Ancien domaine (ses sous-domaines suivent). */
  readonly fromHost: string;
  /** Domaine actuel du site. */
  readonly toHost: string;
}

/** Domaine d'un match pattern (`*://*.voiranime.cx/*` → `voiranime.cx`). */
function patternHost(pattern: string): string | null {
  const host = /^[^:]+:\/\/([^/]+)\//.exec(pattern)?.[1];
  return host === undefined ? null : normalizeHost(host.replace(/^\*\./, ''));
}

/** Liste validée au chargement : une entrée incohérente fait échouer le build (le manifest importe ce module). */
function collectFormerHosts(sites: readonly SiteDefinition[]): readonly FormerHost[] {
  const currentHosts = sites.flatMap((site) => site.matches.map(patternHost)).filter((host) => host !== null);
  return sites.flatMap((site) => {
    if (site.role !== 'page' || !site.formerHosts) return [];
    const toHost = patternHost(site.matches[0] ?? '');
    if (toHost === null) throw new Error(`Site ${site.id} : domaine actuel introuvable dans ses match patterns.`);
    return site.formerHosts.map((raw) => {
      const fromHost = normalizeHost(raw);
      if (fromHost === null) throw new Error(`Site ${site.id} : ancien domaine invalide « ${raw} ».`);
      const problem = checkHostChange(fromHost, toHost);
      if (problem !== null) throw new Error(`Site ${site.id} : ${problem}`);
      if (currentHosts.some((host) => hostMatches(host, fromHost))) {
        throw new Error(`Site ${site.id} : « ${fromHost} » est encore un domaine déclaré, il ne peut pas être un ancien domaine.`);
      }
      return { siteId: site.id, label: site.label, fromHost, toHost };
    });
  });
}

export const FORMER_HOSTS: readonly FormerHost[] = collectFormerHosts(SITES);

/** Match patterns des anciens domaines (host_permissions seulement : aucun content script n'y est injecté). */
export const FORMER_MATCH_PATTERNS: readonly string[] = FORMER_HOSTS.map(({ fromHost }) => `*://*.${fromHost}/*`);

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
