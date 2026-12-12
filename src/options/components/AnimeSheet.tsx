import type { JSX } from 'preact';
import { formatRelative, formatWatchTime } from '../../shared/format';
import type { AnimeGroup, Episode } from '../../shared/types';
import { Cover } from '../../ui/Cover';
import { openUrl } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Dialogs';
import { EpisodeRow } from './EpisodeRow';

interface AnimeSheetProps {
  readonly group: AnimeGroup | null;
  readonly completionRatio: number;
  readonly onClose: () => void;
  readonly onDeleteEpisode: (episode: Episode) => void;
  readonly onDeleteAnime: (group: AnimeGroup) => void;
  readonly onShowAsEpisodes: (group: AnimeGroup) => void;
}

function Tile({ label, value }: { readonly label: string; readonly value: string }): JSX.Element {
  return (
    <div class="panel px-3 py-2">
      <p class="muted text-[11px]">{label}</p>
      <p class="stamp text-base">{value}</p>
    </div>
  );
}

/** Fiche d'un anime : résumé, reprise de lecture, liste de ses épisodes. */
export function AnimeSheet({ group, completionRatio, onClose, onDeleteEpisode, onDeleteAnime, onShowAsEpisodes }: AnimeSheetProps): JSX.Element {
  const last = group?.lastEpisode;

  return (
    <Sheet open={group !== null} onClose={onClose} title={group?.anime ?? 'Anime'}>
      {group && last ? (
        <div class="flex flex-col gap-5 p-5">
          <div class="flex gap-4">
            <Cover src={group.cover} title={group.anime} class="h-40 w-28 shrink-0" />
            <div class="flex min-w-0 flex-1 flex-col justify-between gap-3">
              <div class="grid grid-cols-2 gap-2">
                <Tile label="Épisodes" value={String(group.episodeCount)} />
                <Tile label="Terminés" value={String(group.completedCount)} />
                <Tile label="Temps regardé" value={formatWatchTime(group.watchedSeconds)} />
                <Tile label="Dernière vue" value={formatRelative(group.lastWatchedAt)} />
              </div>
              <button type="button" class="btn btn-primary" onClick={() => openUrl(last.url)}>
                <Icon name="play" size={16} />
                Reprendre {last.episodeNumber === null ? last.episode : `l'épisode ${last.episodeNumber}`}
              </button>
            </div>
          </div>

          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-sm" onClick={() => onShowAsEpisodes(group)}>
              <Icon name="list" size={14} />
              Voir dans la liste des épisodes
            </button>
            <button type="button" class="btn btn-danger btn-sm" onClick={() => onDeleteAnime(group)}>
              <Icon name="trash" size={14} />
              Supprimer cet anime
            </button>
          </div>

          <ul class="flex flex-col gap-2" aria-label={`Épisodes de ${group.anime}`}>
            {group.episodes.map((episode) => (
              <EpisodeRow key={episode.id} episode={episode} completionRatio={completionRatio} variant="compact" onDelete={onDeleteEpisode} />
            ))}
          </ul>
        </div>
      ) : null}
    </Sheet>
  );
}
