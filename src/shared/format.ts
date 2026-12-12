import type { EpisodeStatus } from './types';

const relativeFormat = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const dateTimeFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const shortDateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const dayLabelFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

const pad = (value: number): string => value.toString().padStart(2, '0');

/** 83 → "01:23", 3725 → "1:02:05" ; valeurs invalides → "--:--". */
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Durée "humaine" : 45 min, 3 h 05, 2 j 4 h. */
export function formatWatchTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 60) return seconds > 0 ? '< 1 min' : '0 min';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${pad(minutes % 60)}`;
  return `${Math.floor(hours / 24)} j ${hours % 24} h`;
}

export function formatPercent(ratio: number): string {
  return `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)} %`;
}

export function formatDateTime(timestamp: number): string {
  return Number.isFinite(timestamp) && timestamp > 0 ? dateTimeFormat.format(timestamp) : '—';
}

/** "à l'instant", "il y a 5 minutes", "hier", puis date courte au-delà d'une semaine. */
export function formatRelative(timestamp: number, now: number = Date.now()): string {
  const diffSeconds = Math.round((timestamp - now) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 45) return "à l'instant";
  if (abs < 3600) return relativeFormat.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86_400) return relativeFormat.format(Math.round(diffSeconds / 3600), 'hour');
  if (abs < 7 * 86_400) return relativeFormat.format(Math.round(diffSeconds / 86_400), 'day');
  return shortDateFormat.format(timestamp);
}

/** Clé de jour locale AAAA-MM-JJ. */
export function dayKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "Aujourd'hui", "Hier", sinon "mardi 7 octobre". */
export function dayLabel(timestamp: number, now: number = Date.now()): string {
  const key = dayKey(timestamp);
  if (key === dayKey(now)) return "Aujourd'hui";
  if (key === dayKey(now - 86_400_000)) return 'Hier';
  const label = dayLabelFormat.format(timestamp);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function endOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

export function timestampForFilename(date: Date = new Date()): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/** Ratio de progression 0..1 (0 si la durée est inconnue). */
export function progressRatio(episode: { readonly progression: number; readonly duration: number }): number {
  if (!(episode.duration > 0)) return 0;
  return Math.min(1, Math.max(0, episode.progression / episode.duration));
}

export function episodeStatus(
  episode: { readonly progression: number; readonly duration: number },
  completionRatio: number,
): EpisodeStatus {
  return progressRatio(episode) >= completionRatio ? 'completed' : 'inProgress';
}
