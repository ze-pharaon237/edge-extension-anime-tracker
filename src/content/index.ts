/**
 * Content script injecté dans toutes les frames des sites déclarés dans src/shared/sites.ts.
 *  - frame "page" (VoirAnime)  → PageReporter : envoie anime/épisode quand ils changent
 *  - frame "lecteur" (iframe)  → VideoTracker : envoie la progression selon les événements <video>
 * Tous les logs partent vers le journal centralisé du background (APP_LOG).
 */
import { onPush, request } from '../shared/bridge';
import { createLogger, createRemoteTransport, installGlobalErrorLogging } from '../shared/logger';
import { createSettingsStore } from '../shared/settings';
import { watchElement } from './dom';
import { findExtractor } from './extractors/registry';
import { createIndicator } from './indicator';
import { startPageReporter } from './page-reporter';
import { VideoTracker } from './tracker';

const settings = createSettingsStore();
const log = createLogger('content', location.hostname, createRemoteTransport(settings));
installGlobalErrorLogging(log);

async function main(): Promise<void> {
  const extractor = findExtractor(new URL(location.href));
  if (!extractor) {
    log.debug('Aucun extracteur pour cette URL', { href: location.href });
    return;
  }

  await settings.ready;
  log.info('Extracteur activé', { id: extractor.id, kind: extractor.kind, top: window === window.top });

  // La pastille n'existe que dans la frame principale ; elle reçoit l'état poussé par le background.
  const indicator = window === window.top ? createIndicator() : null;
  if (indicator) {
    indicator.setTrackingEnabled(settings.current().trackingEnabled);
    settings.subscribe((next) => indicator.setTrackingEnabled(next.trackingEnabled));
    onPush('TRACKING_UPDATE', (status) => indicator.update(status));
  }

  if (extractor.kind === 'page') {
    startPageReporter({
      extractor,
      log,
      send: (meta) => {
        void request('PAGE_METADATA', meta);
      },
    });
    return;
  }

  const tracker = new VideoTracker({
    player: extractor.id,
    getSettings: () => settings.current(),
    log,
    send: (report) => {
      void request('PLAYBACK_PROGRESS', report);
    },
  });
  watchElement(
    () => extractor.findVideo(document),
    (video) => {
      if (video) tracker.attach(video);
      else tracker.detach();
    },
  );
}

main().catch((error: unknown) => log.error('Initialisation du content script impossible', error));
