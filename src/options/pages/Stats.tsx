import type { JSX } from 'preact';
import { formatWatchTime } from '../../shared/format';
import { siteLabel } from '../../shared/sites';
import type { ActivityDay } from '../../shared/types';
import { useRefreshOnFocus, useRequest } from '../../ui/hooks';

function Tile({ label, value, hint }: { readonly label: string; readonly value: string; readonly hint?: string }): JSX.Element {
  return (
    <div class="panel panel-hard p-4">
      <p class="muted text-[13px]">{label}</p>
      <p class="stamp mt-1 text-3xl">{value}</p>
      {hint ? <p class="muted mt-1 text-xs">{hint}</p> : null}
    </div>
  );
}

function BarList({
  title,
  rows,
}: {
  readonly title: string;
  readonly rows: readonly { readonly key: string; readonly label: string; readonly value: number; readonly caption: string }[];
}): JSX.Element {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section class="panel p-4">
      <h2 class="mb-3 font-bold">{title}</h2>
      {rows.length === 0 ? (
        <p class="muted text-[13px]">Pas encore de données.</p>
      ) : (
        <ul class="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.key}>
              <div class="flex items-baseline justify-between gap-3 text-[13px]">
                <span class="truncate" title={row.label}>
                  {row.label}
                </span>
                <span class="muted shrink-0 text-xs">{row.caption}</span>
              </div>
              <div class="meter mt-1" aria-hidden="true">
                <i style={{ width: `${Math.round((row.value / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Colonnes = semaines (lundi → dimanche), alignées sur le jour de la semaine. */
function buildWeeks(activity: readonly ActivityDay[]): readonly (ActivityDay | null)[][] {
  const first = activity[0];
  if (!first) return [];
  const [year, month, day] = first.day.split('-').map(Number);
  const offset = (new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1).getDay() + 6) % 7;
  const cells: (ActivityDay | null)[] = [...Array<null>(offset).fill(null), ...activity];
  const weeks: (ActivityDay | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

function levelOf(episodes: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (episodes <= 0) return 0;
  const ratio = episodes / Math.max(1, max);
  if (ratio > 0.75) return 4;
  if (ratio > 0.5) return 3;
  if (ratio > 0.25) return 2;
  return 1;
}

const LEVEL_CLASS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-raised',
  1: 'bg-accent/30',
  2: 'bg-accent/55',
  3: 'bg-accent/80',
  4: 'bg-accent',
};

function Heatmap({ activity }: { readonly activity: readonly ActivityDay[] }): JSX.Element {
  const weeks = buildWeeks(activity);
  const max = Math.max(0, ...activity.map((day) => day.episodes));
  return (
    <section class="panel p-4">
      <h2 class="mb-3 font-bold">Activité des 12 dernières semaines</h2>
      <div class="flex gap-1 overflow-x-auto pb-1" role="img" aria-label="Épisodes vus par jour sur les 12 dernières semaines">
        {weeks.map((week, index) => (
          <div key={index} class="flex flex-col gap-1">
            {week.map((cell, row) =>
              cell ? (
                <div
                  key={cell.day}
                  class={`h-4 w-4 border border-edge/60 ${LEVEL_CLASS[levelOf(cell.episodes, max)]}`}
                  title={`${cell.day} : ${cell.episodes} épisode${cell.episodes > 1 ? 's' : ''}`}
                />
              ) : (
                <div key={`pad-${row}`} class="h-4 w-4" />
              ),
            )}
          </div>
        ))}
      </div>
      <p class="muted mt-2 text-xs">Un carré = un jour. Plus il est plein, plus tu as vu d’épisodes ce jour-là (dernière vue).</p>
    </section>
  );
}

export function StatsPage(): JSX.Element {
  const stats = useRequest('GET_STATS', undefined, []);
  useRefreshOnFocus(stats.reload);
  const data = stats.data;

  return (
    <div class="flex flex-col gap-6 px-8 py-6">
      <h1 class="stamp text-2xl">Statistiques</h1>

      {stats.error ? (
        <p class="text-danger" role="alert">
          Impossible de calculer les statistiques : {stats.error}
        </p>
      ) : !data ? (
        <p class="muted">Chargement…</p>
      ) : (
        <>
          <div class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
            <Tile label="Temps regardé" value={formatWatchTime(data.totals.watchedSeconds)} hint={`${formatWatchTime(data.lastSevenDays.watchedSeconds)} cette semaine`} />
            <Tile label="Épisodes suivis" value={String(data.totals.episodes)} hint={`${data.lastSevenDays.episodes} cette semaine`} />
            <Tile label="Animés" value={String(data.totals.animes)} />
            <Tile label="Épisodes terminés" value={String(data.totals.completed)} />
          </div>

          <div class="grid gap-6 lg:grid-cols-2">
            <BarList
              title="Les plus regardés"
              rows={data.topAnime.map((anime) => ({
                key: anime.animeKey,
                label: anime.anime,
                value: anime.watchedSeconds,
                caption: `${formatWatchTime(anime.watchedSeconds)} · ${anime.episodes} ép.`,
              }))}
            />
            <BarList
              title="Par site"
              rows={data.perSite.map((site) => ({
                key: site.site,
                label: siteLabel(site.site),
                value: site.watchedSeconds,
                caption: `${formatWatchTime(site.watchedSeconds)} · ${site.episodes} ép.`,
              }))}
            />
          </div>

          <Heatmap activity={data.activity} />
        </>
      )}
    </div>
  );
}
