import { replaceHost, rewriteUrlHost } from '../../shared/hosts';
import type { Episode, EpisodeContext, HostRewriteReport, HostUsage } from '../../shared/types';
import { getAllEpisodes, mergeEpisode } from './episodes';
import { openDatabase, promisify, STORE_EPISODES, transactionDone } from './idb';

/* -------------------------------------------------------------------------- */
/*  Changement de domaine d'un site ou d'un lecteur : les URL enregistrées     */
/*  (page, iframe, lecteur) passent de l'ancien domaine au nouveau.            */
/* -------------------------------------------------------------------------- */

function hostOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Domaines référencés par les épisodes, du plus utilisé au moins utilisé. */
export async function listUrlHosts(): Promise<HostUsage[]> {
  const counts = new Map<string, number>();
  for (const episode of await getAllEpisodes()) {
    const hosts = new Set<string>();
    for (const value of [episode.url, episode.context.iframe, episode.context.iframeUrl]) {
      const host = hostOf(value);
      if (host) hosts.add(host);
    }
    for (const host of hosts) counts.set(host, (counts.get(host) ?? 0) + 1);
  }
  return [...counts]
    .map(([host, episodes]) => ({ host, episodes }))
    .sort((a, b) => b.episodes - a.episodes || a.host.localeCompare(b.host));
}

function rewriteContext(context: EpisodeContext, fromHost: string, toHost: string): EpisodeContext {
  const hostname = context.hostname === undefined ? null : replaceHost(context.hostname, fromHost, toHost);
  const iframe = context.iframe === undefined ? null : rewriteUrlHost(context.iframe, fromHost, toHost);
  const iframeUrl = context.iframeUrl === undefined ? null : rewriteUrlHost(context.iframeUrl, fromHost, toHost);
  if (hostname === null && iframe === null && iframeUrl === null) return context;
  return {
    ...context,
    ...(hostname !== null ? { hostname } : {}),
    ...(iframe !== null ? { iframe } : {}),
    ...(iframeUrl !== null ? { iframeUrl } : {}),
  };
}

/** Garde l'épisode déjà présent sous l'URL finale, sinon le plus ancien. */
function pickKeeper(group: readonly Episode[], originalUrl: ReadonlyMap<number, string>, target: string): Episode {
  const sorted = [...group].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  return sorted.find((episode) => originalUrl.get(episode.id) === target) ?? (sorted[0] as Episode);
}

/**
 * Remplace `fromHost` (et ses sous-domaines) par `toHost` dans l'URL de la page, l'URL de l'iframe,
 * l'URL du lecteur et le nom d'hôte de chaque épisode, en UNE transaction.
 * L'URL de la page étant unique, un épisode déjà vu sous la nouvelle adresse est fusionné avec l'ancien
 * (progression max, dates min/max) au lieu d'être dupliqué.
 * Les domaines doivent être déjà normalisés et validés (voir `normalizeHost` / `checkHostChange`).
 */
export async function rewriteHosts(fromHost: string, toHost: string, dryRun: boolean): Promise<HostRewriteReport> {
  const db = await openDatabase();
  const transaction = db.transaction(STORE_EPISODES, dryRun ? 'readonly' : 'readwrite');
  const store = transaction.objectStore(STORE_EPISODES);
  const all: Episode[] = await promisify(store.getAll());

  const byUrl = new Map(all.map((episode) => [episode.url, episode]));
  const originalUrl = new Map<number, string>(all.map((episode) => [episode.id, episode.url]));

  // Épisodes réécrits, regroupés par URL finale (plusieurs anciennes URL peuvent donner la même).
  const groups = new Map<string, Episode[]>();
  let changed = 0;
  let urlsChanged = 0;
  for (const episode of all) {
    const url = rewriteUrlHost(episode.url, fromHost, toHost);
    const context = rewriteContext(episode.context, fromHost, toHost);
    if (url === null && context === episode.context) continue;

    changed += 1;
    if (url !== null) urlsChanged += 1;
    const target = url ?? episode.url;
    const group = groups.get(target) ?? [];
    group.push({ ...episode, url: target, context });
    groups.set(target, group);
  }

  const toDelete: number[] = [];
  const toPut: Episode[] = [];
  for (const [target, group] of groups) {
    // Épisode déjà enregistré sous la nouvelle URL et non concerné par la réécriture : il participe à la fusion.
    const existing = byUrl.get(target);
    if (existing && !group.some((episode) => episode.id === existing.id)) group.push(existing);

    const keeper = pickKeeper(group, originalUrl, target);
    let merged = keeper;
    for (const episode of group) {
      if (episode.id === keeper.id) continue;
      merged = mergeEpisode(merged, episode);
      toDelete.push(episode.id);
    }
    toPut.push({ ...merged, url: target, context: rewriteContext(merged.context, fromHost, toHost) });
  }

  if (!dryRun) {
    // Suppressions d'abord : l'index `url` est unique.
    for (const id of toDelete) store.delete(id);
    for (const episode of toPut) store.put(episode);
  }
  await transactionDone(transaction);

  return { dryRun, fromHost, toHost, scanned: all.length, changed, urlsChanged, merged: toDelete.length };
}
