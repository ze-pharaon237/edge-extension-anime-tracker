import type { Logger } from '../shared/logger';
import type { SettingsStore } from '../shared/settings';
import type { PushEnvelope } from '../shared/protocol';
import type { PageMetadata, ProgressReport, TrackingStatus } from '../shared/types';
import { recordProgress } from './db/episodes';
import type { TabSessionStore } from './sessions';

export interface Tracker {
  handlePageMetadata(meta: PageMetadata, tabId: number | undefined): Promise<void>;
  handleProgress(report: ProgressReport, tabId: number | undefined): Promise<void>;
}

interface TrackerDeps {
  readonly settings: SettingsStore;
  readonly sessions: TabSessionStore;
  readonly log: Logger;
}

/**
 * Relie les deux moitiés de l'information :
 *  - la page (VoirAnime) sait quel anime/épisode est affiché  → PAGE_METADATA
 *  - le lecteur (iframe) sait où en est la vidéo               → PLAYBACK_PROGRESS
 * Les deux messages viennent du même onglet : c'est `sender.tab.id` qui sert de jointure
 * (plus fiable que l'URL de l'iframe, qui peut être redirigée).
 */
export function createTracker({ settings, sessions, log }: TrackerDeps): Tracker {
  const push = (tabId: number, status: TrackingStatus): void => {
    const envelope: PushEnvelope<'TRACKING_UPDATE'> = { push: 'TRACKING_UPDATE', payload: status };
    chrome.tabs.sendMessage(tabId, envelope).catch(() => undefined);
  };

  return {
    async handlePageMetadata(meta, tabId) {
      if (tabId === undefined) {
        log.warn('PAGE_METADATA reçu sans onglet', { url: meta.url });
        return;
      }
      await sessions.setMeta(tabId, meta);
      log.debug('Métadonnées de page enregistrées', { tabId, anime: meta.anime, episode: meta.episode });
    },

    async handleProgress(report, tabId) {
      await settings.ready;
      const current = settings.current();
      if (!current.trackingEnabled) {
        log.debug('Suivi désactivé : progression ignorée', { tabId });
        return;
      }
      if (tabId === undefined) {
        log.warn('PLAYBACK_PROGRESS reçu sans onglet', { url: report.url });
        return;
      }

      const meta = await sessions.getMeta(tabId);
      if (!meta || meta.anime === '' || meta.episode === '') {
        log.debug('Progression reçue mais aucune métadonnée de page pour cet onglet', {
          tabId,
          player: report.player,
          url: report.url,
        });
        return;
      }

      let saved = report.progression >= current.minProgressSeconds;
      try {
        const outcome = await recordProgress(
          {
            anime: meta.anime,
            episode: meta.episode,
            site: meta.site,
            url: meta.url,
            cover: meta.cover,
            progression: report.progression,
            duration: report.duration,
            context: { ...meta.context, ...report.context, player: report.player },
            now: Date.now(),
          },
          current.minProgressSeconds,
        );
        saved = outcome !== 'too-short';
        log.debug('Progression traitée', { tabId, outcome, progression: report.progression, state: report.state });
      } catch (error) {
        log.error('Échec de l’enregistrement de la progression', error);
        return;
      }

      const status: TrackingStatus = {
        tabId,
        anime: meta.anime,
        episode: meta.episode,
        site: meta.site,
        progression: report.progression,
        duration: report.duration,
        state: report.state,
        saved,
        updatedAt: Date.now(),
      };
      await sessions.setStatus(tabId, status);
      push(tabId, status);
    },
  };
}
