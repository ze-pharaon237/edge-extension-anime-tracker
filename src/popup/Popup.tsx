import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { call } from '../shared/bridge';
import { formatClock, formatRelative, progressRatio } from '../shared/format';
import { siteLabel, SITES } from '../shared/sites';
import type { Episode, PlaybackState, TrackingStatus } from '../shared/types';
import { Cover } from '../ui/Cover';
import { openUrl, useRefreshOnFocus, useRequest, useSettings, useTheme } from '../ui/hooks';
import { Icon } from '../ui/icons';
import { ProgressBar } from '../ui/ProgressBar';

const STATE_LABEL: Record<PlaybackState, string> = {
  playing: 'En lecture',
  paused: 'En pause',
  ended: 'Terminé',
};

/** Statut de suivi de l'onglet actif ; se met à jour quand le background l'écrit dans storage.session. */
function useActiveTabStatus(): TrackingStatus | null {
  const [status, setStatus] = useState<TrackingStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    let tabId: number | undefined;

    const refresh = (): void => {
      if (tabId === undefined) return;
      call('GET_TAB_STATUS', { tabId })
        .then((value) => {
          if (!cancelled) setStatus(value);
        })
        .catch(() => undefined);
    };

    void chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      tabId = tabs[0]?.id;
      refresh();
    });

    const onChanged = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'session' && tabId !== undefined && `tab:${tabId}:status` in changes) refresh();
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  return status;
}

function NowPlaying({ status }: { readonly status: TrackingStatus | null }): JSX.Element {
  if (!status) {
    return (
      <section class="panel tone p-4">
        <p class="font-bold">Aucune lecture dans cet onglet</p>
        <p class="muted mt-1 text-[13px]">
          Ouvre un épisode sur {SITES.filter((site) => site.role === 'page').map((site) => site.label).join(', ')} et lance la vidéo :
          le suivi démarre tout seul.
        </p>
      </section>
    );
  }

  const ratio = status.duration > 0 ? status.progression / status.duration : 0;
  return (
    <section class="panel panel-hard p-4">
      <div class="flex items-center justify-between gap-3">
        <span class="chip" data-active={status.state === 'playing' ? 'true' : 'false'}>
          <Icon name={status.state === 'playing' ? 'play' : 'pause'} size={12} />
          {STATE_LABEL[status.state]}
        </span>
        <span class="muted text-xs">{siteLabel(status.site)}</span>
      </div>
      <h2 class="mt-3 truncate text-base font-bold" title={status.anime}>
        {status.anime}
      </h2>
      <p class="muted truncate text-[13px]">{status.episode}</p>
      <div class="mt-3">
        <ProgressBar ratio={ratio} label="Progression de l'épisode en cours" />
      </div>
      <div class="muted mt-1.5 flex justify-between text-xs">
        <span>
          {formatClock(status.progression)} / {formatClock(status.duration)}
        </span>
        <span>{status.saved ? 'Enregistré' : 'Pas encore enregistré'}</span>
      </div>
    </section>
  );
}

function RecentRow({ episode, completionRatio }: { readonly episode: Episode; readonly completionRatio: number }): JSX.Element {
  const ratio = progressRatio(episode);
  return (
    <li class="flex items-center gap-3 py-2">
      <Cover src={episode.cover} title={episode.anime} class="h-12 w-9 shrink-0 rounded-[2px]" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-[13px] font-bold" title={episode.anime}>
          {episode.anime}
        </p>
        <p class="muted truncate text-xs">
          {episode.episode} · {formatRelative(episode.updatedAt)}
        </p>
        <div class="mt-1">
          <ProgressBar ratio={ratio} done={ratio >= completionRatio} label={`Progression de ${episode.anime}`} />
        </div>
      </div>
      <button type="button" class="btn btn-icon btn-sm" title="Reprendre" aria-label={`Reprendre ${episode.anime}`} onClick={() => openUrl(episode.url)}>
        <Icon name="play" size={14} />
      </button>
    </li>
  );
}

export function Popup(): JSX.Element {
  const { settings, update } = useSettings();
  useTheme(settings.theme);

  const status = useActiveTabStatus();
  const recent = useRequest(
    'FIND_EPISODES',
    { filters: {}, sort: { key: 'updatedAt', dir: 'desc' }, page: { page: 1, pageSize: 4 } },
    [],
  );
  useRefreshOnFocus(recent.reload);

  const items = recent.data?.items ?? [];

  return (
    <main class="flex flex-col gap-4 p-4">
      <header class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="stamp flex h-9 w-9 items-center justify-center border-2 border-edge bg-accent text-lg text-accent-ink" aria-hidden="true">
            観
          </span>
          <h1 class="stamp text-base">AnimeTracker</h1>
        </div>
        <button
          type="button"
          class="chip"
          aria-pressed={settings.trackingEnabled}
          title={settings.trackingEnabled ? 'Mettre le suivi en pause' : 'Reprendre le suivi'}
          onClick={() => void update({ trackingEnabled: !settings.trackingEnabled })}
        >
          <Icon name={settings.trackingEnabled ? 'play' : 'pause'} size={12} />
          {settings.trackingEnabled ? 'Suivi actif' : 'Suivi en pause'}
        </button>
      </header>

      <NowPlaying status={status} />

      <section>
        <h2 class="mb-1 text-[13px] font-bold">Derniers épisodes</h2>
        {recent.error ? (
          <p class="text-[13px] text-danger">Impossible de lire la base : {recent.error}</p>
        ) : items.length === 0 ? (
          <p class="muted text-[13px]">{recent.loading ? 'Chargement…' : 'Rien d’enregistré pour l’instant.'}</p>
        ) : (
          <ul class="divide-y divide-edge/40">
            {items.map((episode) => (
              <RecentRow key={episode.id} episode={episode} completionRatio={settings.completionRatio} />
            ))}
          </ul>
        )}
      </section>

      <footer class="flex gap-2">
        <button type="button" class="btn btn-primary flex-1" onClick={() => void chrome.runtime.openOptionsPage()}>
          <Icon name="library" size={16} />
          Ouvrir la bibliothèque
        </button>
        <button
          type="button"
          class="btn btn-icon"
          title="Réglages"
          aria-label="Réglages"
          onClick={() => openUrl(chrome.runtime.getURL('options/index.html#/settings'))}
        >
          <Icon name="settings" size={16} />
        </button>
      </footer>
    </main>
  );
}
