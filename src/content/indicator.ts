import { formatClock } from '../shared/format';
import type { PlaybackState, TrackingStatus } from '../shared/types';

/**
 * Pastille affichée dans la frame principale. Elle vit dans un Shadow DOM fermé :
 * le CSS du site ne la déforme pas et la pastille n'influence pas la page.
 * Aucun innerHTML : tous les textes passent par textContent.
 */

const HOST_ID = 'animetracker-indicator';

const STYLE = `
:host { all: initial; position: fixed; top: 14px; right: 14px; z-index: 2147483647; font: 500 12px/1.4 "Segoe UI", system-ui, sans-serif; color: #ece9f6; }
.wrap { position: relative; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.badge { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 7px; height: 28px; padding: 0 10px; border: 2px solid #3d4160; border-radius: 3px; background: #14151f; box-shadow: 3px 3px 0 #05060b; cursor: default; font-weight: 700; letter-spacing: .02em; opacity: .72; transition: opacity .15s; }
.badge:focus-visible { outline: 2px solid #b9b4ef; outline-offset: 2px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #6c6f8f; }
.wrap:hover .badge, .wrap:focus-within .badge { opacity: 1; }
[data-state="playing"] .dot { background: #35c9d1; box-shadow: 0 0 0 3px rgba(53, 201, 209, .25); }
[data-state="paused"] .dot { background: #f6a6bd; }
[data-state="ended"] .dot { background: #f6a6bd; }
[data-state="off"] .dot { background: #ef4d6c; }
.panel { display: none; width: 240px; box-sizing: border-box; padding: 10px 12px; border: 2px solid #3d4160; border-radius: 3px; background: #14151f; box-shadow: 4px 4px 0 #05060b; }
.wrap:hover .panel, .wrap:focus-within .panel { display: block; }
.title { font-weight: 700; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sub { color: #9a9bb8; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meter { margin-top: 8px; height: 8px; border: 1.5px solid #3d4160; background: #1b1d2b; }
.meter > i { display: block; height: 100%; width: 0; background: #35c9d1; }
.row { display: flex; justify-content: space-between; margin-top: 6px; color: #9a9bb8; }
.row b { color: #ece9f6; font-weight: 600; }
@media (prefers-reduced-motion: reduce) { .badge { transition: none; } }
`;

type IndicatorState = PlaybackState | 'idle' | 'off';

export interface Indicator {
  update(status: TrackingStatus): void;
  setTrackingEnabled(enabled: boolean): void;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const STATE_LABELS: Record<IndicatorState, string> = {
  idle: 'En attente de lecture',
  playing: 'En lecture',
  paused: 'En pause',
  ended: 'Terminé',
  off: 'Suivi désactivé',
};

export function createIndicator(): Indicator | null {
  if (document.getElementById(HOST_ID)) return null;

  const host = document.createElement('div');
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = STYLE;

  const wrap = element('div', 'wrap');
  const badge = element('button', 'badge');
  badge.type = 'button';
  badge.setAttribute('aria-label', 'AnimeTracker');
  const dot = element('span', 'dot');
  badge.append(dot, element('span', 'label', 'AnimeTracker'));

  const panel = element('div', 'panel');
  const title = element('div', 'title', 'Aucune lecture');
  const sub = element('div', 'sub', STATE_LABELS.idle);
  const meter = element('div', 'meter');
  const fill = element('i', '');
  meter.append(fill);
  const row = element('div', 'row');
  const clock = element('span', '', '--:--');
  const saveState = element('b', '', '');
  row.append(clock, saveState);
  panel.append(title, sub, meter, row);

  wrap.append(badge, panel);
  shadow.append(style, wrap);
  document.documentElement.append(host);

  let trackingEnabled = true;
  let lastStatus: TrackingStatus | null = null;

  const render = (): void => {
    const state: IndicatorState = !trackingEnabled ? 'off' : (lastStatus?.state ?? 'idle');
    wrap.dataset['state'] = state;
    sub.textContent = lastStatus && trackingEnabled ? `${lastStatus.episode} · ${STATE_LABELS[state]}` : STATE_LABELS[state];
    title.textContent = lastStatus?.anime ?? 'Aucune lecture';
    if (lastStatus) {
      const ratio = lastStatus.duration > 0 ? Math.min(1, lastStatus.progression / lastStatus.duration) : 0;
      fill.style.width = `${Math.round(ratio * 100)}%`;
      clock.textContent = `${formatClock(lastStatus.progression)} / ${formatClock(lastStatus.duration)}`;
      saveState.textContent = lastStatus.saved ? 'Enregistré' : 'Pas encore enregistré';
    }
  };
  render();

  return {
    update(status) {
      lastStatus = status;
      render();
    },
    setTrackingEnabled(enabled) {
      trackingEnabled = enabled;
      render();
    },
  };
}
