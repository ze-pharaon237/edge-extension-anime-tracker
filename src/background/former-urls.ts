import { rewriteUrlHost } from '../shared/hosts';
import type { Logger } from '../shared/logger';
import { FORMER_HOSTS, FORMER_MATCH_PATTERNS } from '../shared/sites';

/* -------------------------------------------------------------------------- */
/*  Correcteur d'anciennes adresses : un site "page" déclaré dans sites.ts a   */
/*  changé de domaine (formerHosts) → les onglets restés sur l'ancien domaine  */
/*  sont envoyés sur le nouveau. Rien d'autre n'est redirigé : les règles sont */
/*  générées uniquement depuis sites.ts, jamais depuis une saisie.             */
/* -------------------------------------------------------------------------- */

type Rule = chrome.declarativeNetRequest.Rule;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Une règle par ancien domaine : même schéma, même sous-domaine, même chemin, nouveau domaine. */
function buildRules(): Rule[] {
  return FORMER_HOSTS.map(({ fromHost, toHost }, index) => ({
    id: index + 1,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { regexSubstitution: `\\1://\\2${toHost}\\3` },
    },
    condition: {
      regexFilter: `^(https?)://((?:[^/]*\\.)?)${escapeRegExp(fromHost)}(/.*)?$`,
      requestDomains: [fromHost],
      resourceTypes: ['main_frame'],
    },
  }));
}

function sameRules(current: readonly Rule[], desired: readonly Rule[]): boolean {
  return JSON.stringify(current) === JSON.stringify(desired);
}

let queue: Promise<void> = Promise.resolve();

/**
 * Aligne les règles dynamiques sur le réglage `fixFormerUrls`.
 * Les appels sont mis en file : deux synchronisations concurrentes ajouteraient des identifiants en double.
 */
export function syncFormerUrlRules(enabled: boolean, log: Logger): Promise<void> {
  queue = queue
    .then(async () => {
      const desired = enabled ? buildRules() : [];
      const current = await chrome.declarativeNetRequest.getDynamicRules();
      if (sameRules(current, desired)) return;
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: current.map((rule) => rule.id),
        addRules: desired,
      });
      log.info(enabled ? 'Correction des anciennes adresses activée' : 'Correction des anciennes adresses désactivée', {
        rules: FORMER_HOSTS.map(({ fromHost, toHost }) => `${fromHost} → ${toHost}`),
      });
    })
    .catch((error: unknown) => log.error('Synchronisation des règles de correction impossible', error));
  return queue;
}

/** Nouvelle adresse d'une URL située sur un ancien domaine déclaré (null sinon). */
export function correctFormerUrl(url: string): string | null {
  for (const { fromHost, toHost } of FORMER_HOSTS) {
    const corrected = rewriteUrlHost(url, fromHost, toHost);
    if (corrected !== null) return corrected;
  }
  return null;
}

/**
 * Onglets ouverts (toutes fenêtres, y compris déchargés) sur un ancien domaine déclaré.
 * `dryRun` : compte seulement ; sinon recharge chacun à sa nouvelle adresse.
 */
export async function fixFormerTabs(dryRun: boolean, log: Logger): Promise<{ readonly tabs: number; readonly failed: number }> {
  if (FORMER_MATCH_PATTERNS.length === 0) return { tabs: 0, failed: 0 };

  const tabs = await chrome.tabs.query({ url: [...FORMER_MATCH_PATTERNS] });
  const targets = tabs.flatMap((tab) => {
    const corrected = correctFormerUrl(tab.url || tab.pendingUrl || '');
    return tab.id !== undefined && corrected !== null ? [{ tabId: tab.id, url: corrected }] : [];
  });
  if (dryRun) return { tabs: targets.length, failed: 0 };

  const results = await Promise.allSettled(targets.map(({ tabId, url }) => chrome.tabs.update(tabId, { url })));
  const failed = results.filter((result) => result.status === 'rejected').length;
  log.info('Onglets corrigés vers la nouvelle adresse', { tabs: targets.length - failed, failed });
  return { tabs: targets.length - failed, failed };
}
