import type { Logger } from '../shared/logger';
import type { Settings } from '../shared/types';
import type { PlaybackState, ProgressReport } from '../shared/types';

interface TrackerOptions {
  readonly player: string;
  readonly getSettings: () => Settings;
  readonly send: (report: ProgressReport) => void;
  readonly log: Logger;
}

/**
 * Suit une balise <video> par ses événements, sans aucun timer :
 *  - en lecture : `timeupdate` (≈4 fois/s) est limité à un envoi toutes les `reportIntervalMs` ;
 *  - pause / fin / fermeture de la page : un dernier envoi, puis plus rien.
 * Vidéo en pause = aucun événement, aucun envoi, aucun travail.
 */
export class VideoTracker {
  private video: HTMLVideoElement | null = null;
  private lastSentAt = Number.NEGATIVE_INFINITY;
  private lastProgression = -1;
  private lastState: PlaybackState | null = null;

  constructor(private readonly options: TrackerOptions) {}

  attach(video: HTMLVideoElement): void {
    this.detach();
    this.video = video;
    this.lastSentAt = Number.NEGATIVE_INFINITY;
    this.lastProgression = -1;
    this.lastState = null;

    video.addEventListener('playing', this.onPlaying);
    video.addEventListener('timeupdate', this.onTimeUpdate);
    video.addEventListener('pause', this.onPause);
    video.addEventListener('ended', this.onEnded);
    video.setAttribute('ngblays-anime-tracker-enable', 'true');
    window.addEventListener('pagehide', this.onPageHide);

    this.options.log.debug('Vidéo détectée', { duration: video.duration, paused: video.paused });
    if (!video.paused && !video.ended) this.flush('playing');
  }

  detach(): void {
    const video = this.video;
    if (!video) return;
    video.removeEventListener('playing', this.onPlaying);
    video.removeEventListener('timeupdate', this.onTimeUpdate);
    video.removeEventListener('pause', this.onPause);
    video.removeEventListener('ended', this.onEnded);
    video.removeAttribute('ngblays-anime-tracker-enable');
    window.removeEventListener('pagehide', this.onPageHide);
    this.video = null;
  }

  private readonly onPlaying = (): void => this.flush('playing');

  private readonly onTimeUpdate = (): void => {
    const video = this.video;
    if (!video || video.paused || video.ended || video.seeking) return;
    if (performance.now() - this.lastSentAt < this.options.getSettings().reportIntervalMs) return;
    this.flush('playing');
  };

  private readonly onPause = (): void => {
    // Les navigateurs émettent aussi `pause` juste avant `ended` : on laisse `ended` conclure.
    if (this.video?.ended) return;
    this.flush('paused');
  };

  private readonly onEnded = (): void => this.flush('ended');

  private readonly onPageHide = (): void => this.flush('paused');

  private flush(state: PlaybackState): void {
    const video = this.video;
    if (!video) return;
    if (!this.options.getSettings().trackingEnabled) return;

    const progression = Math.max(0, Math.floor(video.currentTime));
    if (progression === this.lastProgression && state === this.lastState) return;

    this.lastSentAt = performance.now();
    this.lastProgression = progression;
    this.lastState = state;

    this.options.send({
      player: this.options.player,
      url: location.href,
      progression,
      duration: Number.isFinite(video.duration) ? Math.floor(video.duration) : 0,
      state,
      context: { iframeUrl: location.href, iframePageTitle: document.title },
    });
  }
}
