import type { JSX } from 'preact';
import { Fragment } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { call } from '../../shared/bridge';
import { dayLabel } from '../../shared/format';
import { errorMessage } from '../../shared/text';
import type {
  AnimeGroup,
  Episode,
  EpisodeFilters,
  EpisodeSort,
  GroupSort,
  Settings,
} from '../../shared/types';
import { ConfirmDialog } from '../../ui/Dialogs';
import { useDebounced, useRefreshOnFocus, useRequest } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { useToasts } from '../../ui/Toasts';
import { AnimeCard } from '../components/AnimeCard';
import { AnimeSheet } from '../components/AnimeSheet';
import { EpisodeRow } from '../components/EpisodeRow';
import { FilterSheet } from '../components/FilterSheet';
import { Pagination } from '../components/Pagination';
import { animeFilter, describeFilters, EMPTY_FILTER_STATE, type FilterState } from '../filter-utils';
import {
  ANIME_PAGE_SIZES,
  EPISODE_PAGE_SIZES,
  EPISODE_SORT_OPTIONS,
  GROUP_SORT_OPTIONS,
  loadPrefs,
  savePrefs,
  type ExplorerPrefs,
  type GroupBy,
} from '../prefs';

interface ExplorerProps {
  readonly settings: Settings;
}

export function ExplorerPage({ settings }: ExplorerProps): JSX.Element {
  const toasts = useToasts();
  const searchRef = useRef<HTMLInputElement>(null);

  const [prefs, setPrefs] = useState<ExplorerPrefs>(loadPrefs);
  const [search, setSearch] = useState('');
  const [filterState, setFilterState] = useState<FilterState>(EMPTY_FILTER_STATE);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openAnimeKey, setOpenAnimeKey] = useState<string | null>(null);
  const [pendingAnimeDelete, setPendingAnimeDelete] = useState<AnimeGroup | null>(null);

  const debouncedSearch = useDebounced(search, 220);
  const filters: EpisodeFilters = useMemo(() => {
    const text = debouncedSearch.trim();
    return text === '' ? filterState.filters : { ...filterState.filters, search: text };
  }, [debouncedSearch, filterState.filters]);

  const updatePrefs = useCallback((patch: Partial<ExplorerPrefs>): void => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      savePrefs(next);
      return next;
    });
    setPage(1);
  }, []);

  // Raccourci "/" pour atteindre la recherche.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target;
      const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
      if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const byAnime = prefs.groupBy === 'anime';
  const pageSize = byAnime ? prefs.animePageSize : prefs.episodePageSize;
  const filtersKey = JSON.stringify(filters);

  const groupsRequest = useRequest(
    'FIND_ANIME_GROUPS',
    { filters, sort: prefs.groupSort, page: { page, pageSize } },
    [filtersKey, prefs.groupSort.key, prefs.groupSort.dir, page, pageSize],
    byAnime,
  );
  const episodesRequest = useRequest(
    'FIND_EPISODES',
    { filters, sort: prefs.episodeSort, page: { page, pageSize } },
    [filtersKey, prefs.episodeSort.key, prefs.episodeSort.dir, page, pageSize],
    !byAnime,
  );
  const optionsRequest = useRequest('GET_FILTER_OPTIONS', undefined, []);

  const reloadAll = useCallback((): void => {
    groupsRequest.reload();
    episodesRequest.reload();
    optionsRequest.reload();
  }, [groupsRequest.reload, episodesRequest.reload, optionsRequest.reload]);
  useRefreshOnFocus(reloadAll);

  const active = byAnime ? groupsRequest : episodesRequest;
  const resultPage = active.data;

  // La page demandée peut dépasser le dernier numéro après un filtre ou une suppression.
  useEffect(() => {
    if (resultPage && resultPage.page !== page) setPage(resultPage.page);
  }, [resultPage, page]);

  const chips = useMemo(() => describeFilters(filterState), [filterState]);
  const activeCount = chips.length;
  const hasAnyFilter = activeCount > 0 || filters.search !== undefined;

  const openGroup: AnimeGroup | null =
    byAnime && openAnimeKey !== null ? (groupsRequest.data?.items.find((group) => group.animeKey === openAnimeKey) ?? null) : null;

  /* ------------------------------ Actions ------------------------------ */

  const changeFilters = (next: FilterState): void => {
    setFilterState(next);
    setPage(1);
  };

  const restore = async (episodes: readonly Episode[]): Promise<void> => {
    try {
      await call('IMPORT_EPISODES', { json: JSON.stringify({ episodes }), mode: 'merge', dryRun: false });
      reloadAll();
      toasts.push({ kind: 'success', message: 'Suppression annulée.' });
    } catch (error) {
      toasts.push({ kind: 'error', message: `Restauration impossible : ${errorMessage(error)}` });
    }
  };

  const deleteEpisode = async (episode: Episode): Promise<void> => {
    try {
      await call('DELETE_EPISODES', { ids: [episode.id] });
      reloadAll();
      toasts.push({
        message: `${episode.anime} — ${episode.episode} supprimé.`,
        action: { label: 'Annuler', run: () => void restore([episode]) },
      });
    } catch (error) {
      toasts.push({ kind: 'error', message: `Suppression impossible : ${errorMessage(error)}` });
    }
  };

  const deleteAnime = async (group: AnimeGroup): Promise<void> => {
    setPendingAnimeDelete(null);
    setOpenAnimeKey(null);
    try {
      const { deleted } = await call('DELETE_ANIME', { animeKey: group.animeKey });
      reloadAll();
      toasts.push({
        message: `${group.anime} supprimé (${deleted} épisode${deleted > 1 ? 's' : ''}).`,
        action: { label: 'Annuler', run: () => void restore(group.episodes) },
      });
    } catch (error) {
      toasts.push({ kind: 'error', message: `Suppression impossible : ${errorMessage(error)}` });
    }
  };

  const showAsEpisodes = (group: AnimeGroup): void => {
    setOpenAnimeKey(null);
    setFilterState({ ...EMPTY_FILTER_STATE, filters: { animeKeys: animeFilter(group.animeKey) }, animeLabel: group.anime });
    setSearch('');
    updatePrefs({ groupBy: 'episode' });
  };

  const resetAll = (): void => {
    setFilterState(EMPTY_FILTER_STATE);
    setSearch('');
    setPage(1);
  };

  /* ------------------------------- Tri --------------------------------- */

  const sortOptions = byAnime ? GROUP_SORT_OPTIONS : EPISODE_SORT_OPTIONS;
  const currentSort: EpisodeSort | GroupSort = byAnime ? prefs.groupSort : prefs.episodeSort;

  const changeSortKey = (key: string): void => {
    const option = sortOptions.find((candidate) => candidate.key === key);
    if (!option) return;
    if (byAnime) updatePrefs({ groupSort: { key: option.key as GroupSort['key'], dir: option.defaultDir } });
    else updatePrefs({ episodeSort: { key: option.key as EpisodeSort['key'], dir: option.defaultDir } });
  };

  const flipSortDirection = (): void => {
    const dir = currentSort.dir === 'asc' ? 'desc' : 'asc';
    if (byAnime) updatePrefs({ groupSort: { ...prefs.groupSort, dir } });
    else updatePrefs({ episodeSort: { ...prefs.episodeSort, dir } });
  };

  const setGroupBy = (groupBy: GroupBy): void => {
    if (groupBy !== prefs.groupBy) updatePrefs({ groupBy });
  };

  /* ------------------------------ Rendu -------------------------------- */

  const dateField: 'updatedAt' | 'createdAt' =
    !byAnime && (prefs.episodeSort.key === 'createdAt' || (prefs.episodeSort.key !== 'updatedAt' && filters.dateField === 'createdAt'))
      ? 'createdAt'
      : 'updatedAt';
  const showDaySeparators = !byAnime && (prefs.episodeSort.key === 'updatedAt' || prefs.episodeSort.key === 'createdAt');

  let content: JSX.Element;
  if (active.error) {
    content = (
      <div class="panel flex items-center gap-3 border-danger p-4 text-danger" role="alert">
        <Icon name="alert" />
        <p>Impossible de lire la base : {active.error}</p>
        <button type="button" class="btn btn-sm ml-auto" onClick={reloadAll}>
          Réessayer
        </button>
      </div>
    );
  } else if (!resultPage) {
    content = <p class="muted py-16 text-center">Chargement…</p>;
  } else if (resultPage.total === 0) {
    content = (
      <div class="panel tone mx-auto mt-10 max-w-xl p-8 text-center">
        <h2 class="stamp mb-2 text-xl">{hasAnyFilter ? 'Aucun résultat' : 'Rien à afficher pour l’instant'}</h2>
        <p class="muted mb-5">
          {hasAnyFilter
            ? 'Aucun épisode ne correspond à ces critères. Élargis la recherche ou retire un filtre.'
            : 'Ouvre un épisode sur un site supporté et lance la vidéo : il apparaîtra ici après quelques minutes de lecture.'}
        </p>
        {hasAnyFilter ? (
          <button type="button" class="btn btn-primary" onClick={resetAll}>
            Tout effacer
          </button>
        ) : null}
      </div>
    );
  } else if (byAnime) {
    const groups = groupsRequest.data?.items ?? [];
    content = (
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-5" aria-label="Animés">
        {groups.map((group) => (
          <AnimeCard key={group.animeKey} group={group} completionRatio={settings.completionRatio} onOpen={(g) => setOpenAnimeKey(g.animeKey)} />
        ))}
      </ul>
    );
  } else {
    const episodes = episodesRequest.data?.items ?? [];
    let previousDay = '';
    content = (
      <ul class="flex flex-col gap-2" aria-label="Épisodes">
        {episodes.map((episode) => {
          const label = showDaySeparators ? dayLabel(episode[dateField]) : '';
          const heading = label !== '' && label !== previousDay;
          previousDay = label;
          return (
            <Fragment key={episode.id}>
              {heading ? (
                <li class="stamp mt-4 mb-1 text-sm first:mt-0" aria-hidden="true">
                  {label}
                </li>
              ) : null}
              <EpisodeRow episode={episode} completionRatio={settings.completionRatio} variant="list" onDelete={(ep) => void deleteEpisode(ep)} />
            </Fragment>
          );
        })}
      </ul>
    );
  }

  return (
    <div class="flex min-h-screen flex-col">
      <header class="sticky top-0 z-10 border-b-2 border-edge bg-bg px-8 py-4">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="stamp mr-3 text-2xl">Bibliothèque</h1>

          <div class="relative min-w-60 max-w-xl flex-1">
            <Icon name="search" size={16} class="muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <input
              ref={searchRef}
              class="field pl-9!"
              type="search"
              placeholder="Rechercher un anime, un épisode…  ( / )"
              aria-label="Rechercher"
              value={search}
              onInput={(event) => {
                setSearch(event.currentTarget.value);
                setPage(1);
              }}
            />
          </div>

          <div class="seg" role="group" aria-label="Paginer par">
            <button type="button" aria-pressed={byAnime} onClick={() => setGroupBy('anime')}>
              Par animé
            </button>
            <button type="button" aria-pressed={!byAnime} onClick={() => setGroupBy('episode')}>
              Par épisode
            </button>
          </div>

          <div class="flex items-center gap-1">
            <select class="field w-48!" aria-label="Trier par" value={currentSort.key} onChange={(event) => changeSortKey(event.currentTarget.value)}>
              {sortOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              class="btn btn-icon"
              title={currentSort.dir === 'asc' ? 'Ordre croissant' : 'Ordre décroissant'}
              aria-label={currentSort.dir === 'asc' ? 'Ordre croissant' : 'Ordre décroissant'}
              onClick={flipSortDirection}
            >
              <Icon name={currentSort.dir === 'asc' ? 'sortAsc' : 'sortDesc'} size={16} />
            </button>
          </div>

          <button type="button" class="btn" onClick={() => setFiltersOpen(true)}>
            <Icon name="filter" size={16} />
            Filtres
            {activeCount > 0 ? <span class="bg-accent px-1.5 text-xs text-accent-ink">{activeCount}</span> : null}
          </button>

          <button type="button" class="btn btn-icon" title="Actualiser" aria-label="Actualiser" onClick={reloadAll}>
            <Icon name="refresh" size={16} />
          </button>
        </div>

        {hasAnyFilter ? (
          <div class="mt-3 flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
              <button key={chip.key} type="button" class="chip" data-active="true" onClick={() => changeFilters(chip.without)} title="Retirer ce filtre">
                {chip.label}
                <Icon name="x" size={12} />
              </button>
            ))}
            <button type="button" class="btn btn-ghost btn-sm" onClick={resetAll}>
              Tout effacer
            </button>
          </div>
        ) : null}
      </header>

      <section class="flex-1 px-8 py-6">{content}</section>

      {resultPage && resultPage.total > 0 ? (
        <footer class="sticky bottom-0 border-t-2 border-edge bg-bg px-8 py-3">
          <Pagination
            page={resultPage.page}
            pageCount={resultPage.pageCount}
            pageSize={resultPage.pageSize}
            pageSizes={byAnime ? ANIME_PAGE_SIZES : EPISODE_PAGE_SIZES}
            total={resultPage.total}
            unit={byAnime ? 'animés' : 'épisodes'}
            onPage={setPage}
            onPageSize={(size) => updatePrefs(byAnime ? { animePageSize: size } : { episodePageSize: size })}
          />
        </footer>
      ) : null}

      <FilterSheet
        open={filtersOpen}
        state={filterState}
        options={optionsRequest.data}
        activeCount={activeCount}
        onChange={changeFilters}
        onReset={() => changeFilters(EMPTY_FILTER_STATE)}
        onClose={() => setFiltersOpen(false)}
      />

      <AnimeSheet
        group={openGroup}
        completionRatio={settings.completionRatio}
        onClose={() => setOpenAnimeKey(null)}
        onDeleteEpisode={(episode) => void deleteEpisode(episode)}
        onDeleteAnime={setPendingAnimeDelete}
        onShowAsEpisodes={showAsEpisodes}
      />

      <ConfirmDialog
        open={pendingAnimeDelete !== null}
        title="Supprimer cet anime ?"
        message={
          pendingAnimeDelete
            ? `${pendingAnimeDelete.anime} et ses ${pendingAnimeDelete.episodeCount} épisode${pendingAnimeDelete.episodeCount > 1 ? 's' : ''} seront supprimés. Tu pourras annuler juste après.`
            : ''
        }
        confirmLabel="Supprimer"
        onConfirm={() => pendingAnimeDelete && void deleteAnime(pendingAnimeDelete)}
        onCancel={() => setPendingAnimeDelete(null)}
      />
    </div>
  );
}
