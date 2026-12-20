/**
 * Changement de domaine d'un site ou d'un lecteur (ex. voir-anime.to → voiranime.cx).
 * Partagé par la mise à jour des données enregistrées (réglages) et la redirection des pages.
 */

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/;

/**
 * Normalise un domaine saisi : accepte aussi une URL complète ou un domaine avec « www. ».
 * Retourne null si la saisie n'est pas un nom de domaine valide.
 */
export function normalizeHost(input: string): string | null {
  let value = input.trim().toLowerCase();
  if (value === '') return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//.test(value)) {
    try {
      value = new URL(value).hostname;
    } catch {
      return null;
    }
  } else {
    value = value.replace(/[/?#].*$/, '');
  }
  value = value.replace(/^www\./, '').replace(/\.$/, '');
  return HOSTNAME.test(value) ? value : null;
}

/** true si `hostname` est `host` ou l'un de ses sous-domaines. */
export function hostMatches(hostname: string, host: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === host || lower.endsWith(`.${host}`);
}

/** Remplace `fromHost` par `toHost` dans un nom d'hôte (le sous-domaine éventuel est conservé). */
export function replaceHost(hostname: string, fromHost: string, toHost: string): string | null {
  if (!hostMatches(hostname, fromHost)) return null;
  return `${hostname.slice(0, hostname.length - fromHost.length)}${toHost}`.toLowerCase();
}

/** Réécrit l'hôte d'une URL ; retourne null si l'URL n'est pas sur `fromHost` (ou invalide). */
export function rewriteUrlHost(value: string, fromHost: string, toHost: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const hostname = replaceHost(url.hostname, fromHost, toHost);
  if (hostname === null) return null;
  url.hostname = hostname;
  return url.href;
}

/**
 * Vérifie un couple ancien → nouveau domaine.
 * Retourne un message d'erreur, ou null si le couple est utilisable.
 */
export function checkHostChange(fromHost: string, toHost: string): string | null {
  if (fromHost === toHost) return 'L’ancien et le nouveau domaine sont identiques.';
  // Le nouveau domaine serait lui-même réécrit (ex. a.com → v2.a.com) : résultat imprévisible.
  if (hostMatches(toHost, fromHost)) return 'Le nouveau domaine ne peut pas être un sous-domaine de l’ancien.';
  return null;
}
