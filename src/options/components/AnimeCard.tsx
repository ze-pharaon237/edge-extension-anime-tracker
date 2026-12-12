import type { JSX } from 'preact';
import { formatRelative, progressRatio } from '../../shared/format';
import type { AnimeGroup } from '../../shared/types';
import { Cover } from '../../ui/Cover';
import { ProgressBar } from '../../ui/ProgressBar';

interface AnimeCardProps {
  readonly group: AnimeGroup;
  readonly completionRatio: number;
  readonly onOpen: (group: AnimeGroup) => void;
}

export function AnimeCard({ group, completionRatio, onOpen }: AnimeCardProps): JSX.Element {
  const last = group.lastEpisode;
  const ratio = progressRatio(last);
  const lastNumber = last.episodeNumber;

  return (
    <li>
      <button
        type="button"
        class="panel panel-hard block w-full cursor-pointer overflow-hidden text-left transition-[transform,box-shadow] duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--hard)]"
        onClick={() => onOpen(group)}
        aria-label={`${group.anime}, ${group.episodeCount} épisodes. Ouvrir la fiche`}
      >
        <div class="relative">
          <Cover src={group.cover} title={group.anime} class="aspect-[2/3] w-full border-0! border-b-2!" />
          <span class="stamp absolute top-2 left-2 border-2 border-edge bg-accent px-2 py-1 text-sm text-accent-ink">
            {lastNumber === null ? 'EP ?' : `EP ${lastNumber}`}
          </span>
        </div>
        <div class="flex flex-col gap-2 p-3">
          <h3 class="line-clamp-2 min-h-[2.6em] leading-snug font-bold" title={group.anime}>
            {group.anime}
          </h3>
          <ProgressBar ratio={ratio} done={ratio >= completionRatio} label={`Progression du dernier épisode de ${group.anime}`} />
          <p class="muted text-xs">
            {group.episodeCount} épisode{group.episodeCount > 1 ? 's' : ''} · {group.completedCount} terminé
            {group.completedCount > 1 ? 's' : ''}
          </p>
          <p class="muted text-xs">Vu {formatRelative(group.lastWatchedAt)}</p>
        </div>
      </button>
    </li>
  );
}
