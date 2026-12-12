import type { JSX } from 'preact';
import { formatClock, formatRelative, progressRatio } from '../../shared/format';
import { siteLabel } from '../../shared/sites';
import type { Episode } from '../../shared/types';
import { openUrl } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { ProgressBar } from '../../ui/ProgressBar';

/** Tampon "EP 12" : le numéro d'épisode, en gros, comme un tampon sur la page. */
export function EpisodeStamp({ number, done }: { readonly number: number | null; readonly done: boolean }): JSX.Element {
  return (
    <div
      class={`flex h-12 w-12 shrink-0 flex-col items-center justify-center border-2 ${done ? 'border-sakura text-sakura' : 'border-edge'}`}
      aria-hidden="true"
    >
      <span class="muted text-[9px] leading-none font-bold">EP</span>
      <span class="stamp text-lg">{number === null ? '—' : number}</span>
    </div>
  );
}

interface EpisodeRowProps {
  readonly episode: Episode;
  readonly completionRatio: number;
  /** "list" affiche le nom de l'anime ; "compact" (fiche d'un anime) l'omet. */
  readonly variant: 'list' | 'compact';
  readonly onDelete: (episode: Episode) => void;
}

export function EpisodeRow({ episode, completionRatio, variant, onDelete }: EpisodeRowProps): JSX.Element {
  const ratio = progressRatio(episode);
  const done = ratio >= completionRatio;
  const title = variant === 'list' ? episode.anime : episode.episode;

  return (
    <li class="panel flex items-center gap-4 px-3 py-2.5">
      <EpisodeStamp number={episode.episodeNumber} done={done} />

      <div class="min-w-0 flex-1">
        <p class="truncate font-bold" title={title}>
          {title}
        </p>
        <p class="muted truncate text-xs">
          {variant === 'list' ? `${episode.episode} · ` : ''}
          {siteLabel(episode.site)}
          {episode.context.player ? ` · ${episode.context.player}` : ''}
        </p>
      </div>

      <div class="hidden w-44 shrink-0 sm:block">
        <ProgressBar ratio={ratio} done={done} label={`Progression de ${episode.anime} ${episode.episode}`} />
        <p class="muted mt-1 flex justify-between text-[11px]">
          <span>
            {formatClock(episode.progression)} / {formatClock(episode.duration)}
          </span>
          <span>{done ? 'Terminé' : `${Math.round(ratio * 100)} %`}</span>
        </p>
      </div>

      <p class="muted hidden w-28 shrink-0 text-right text-xs md:block">{formatRelative(episode.updatedAt)}</p>

      <div class="flex shrink-0 gap-1">
        <button type="button" class="btn btn-icon btn-sm" title="Reprendre sur le site" aria-label={`Reprendre ${episode.anime} ${episode.episode}`} onClick={() => openUrl(episode.url)}>
          <Icon name="play" size={14} />
        </button>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" title="Supprimer" aria-label={`Supprimer ${episode.anime} ${episode.episode}`} onClick={() => onDelete(episode)}>
          <Icon name="trash" size={14} />
        </button>
      </div>
    </li>
  );
}
