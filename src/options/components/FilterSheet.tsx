import type { ComponentChildren, JSX } from 'preact';
import { siteLabel } from '../../shared/sites';
import type { DateRange, EpisodeFilters, EpisodeStatus, FilterOptions, Range } from '../../shared/types';
import { Sheet } from '../../ui/Dialogs';
import {
  DATE_PRESET_LABELS,
  fromDateInput,
  omitFilters,
  presetRange,
  rangeOrUndefined,
  toDateInput,
  toggleInList,
  type DatePreset,
  type FilterState,
} from '../filter-utils';

interface FilterSheetProps {
  readonly open: boolean;
  readonly state: FilterState;
  readonly options: FilterOptions | undefined;
  readonly activeCount: number;
  readonly onChange: (state: FilterState) => void;
  readonly onReset: () => void;
  readonly onClose: () => void;
}

function Section({ title, children }: { readonly title: string; readonly children: ComponentChildren }): JSX.Element {
  return (
    <fieldset class="border-b border-edge/40 px-5 py-4">
      <legend class="mb-2 float-left w-full text-[13px] font-bold">{title}</legend>
      <div class="clear-both flex flex-wrap items-center gap-2">{children}</div>
    </fieldset>
  );
}

interface RangeFieldsProps {
  readonly value: Range | undefined;
  readonly unit: string;
  readonly step?: number;
  readonly max?: number;
  readonly onChange: (range: Range | undefined) => void;
}

function parseNumber(raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function RangeFields({ value, unit, step = 1, max, onChange }: RangeFieldsProps): JSX.Element {
  return (
    <div class="flex w-full items-center gap-2">
      <input
        class="field"
        type="number"
        min={0}
        max={max}
        step={step}
        placeholder="Min"
        aria-label={`Minimum (${unit})`}
        value={value?.min ?? ''}
        onInput={(event) => onChange(rangeOrUndefined(parseNumber(event.currentTarget.value), value?.max))}
      />
      <span class="muted" aria-hidden="true">
        →
      </span>
      <input
        class="field"
        type="number"
        min={0}
        max={max}
        step={step}
        placeholder="Max"
        aria-label={`Maximum (${unit})`}
        value={value?.max ?? ''}
        onInput={(event) => onChange(rangeOrUndefined(value?.min, parseNumber(event.currentTarget.value)))}
      />
      <span class="muted w-10 shrink-0 text-xs">{unit}</span>
    </div>
  );
}

const STATUS_OPTIONS: readonly { readonly value: EpisodeStatus; readonly label: string }[] = [
  { value: 'inProgress', label: 'En cours' },
  { value: 'completed', label: 'Terminés' },
];

const PRESETS: readonly Exclude<DatePreset, 'custom'>[] = ['all', 'today', 'week', 'month'];

export function FilterSheet({ open, state, options, activeCount, onChange, onReset, onClose }: FilterSheetProps): JSX.Element {
  const { filters } = state;
  const patch = (next: EpisodeFilters): void => onChange({ ...state, filters: next });
  const set = <K extends keyof EpisodeFilters>(key: K, value: EpisodeFilters[K] | undefined): void => {
    patch(value === undefined ? omitFilters(filters, key) : { ...filters, [key]: value });
  };

  const choosePreset = (preset: Exclude<DatePreset, 'custom'>): void => {
    const range = presetRange(preset);
    const base = omitFilters(filters, 'dateRange');
    onChange({ ...state, datePreset: preset, filters: range ? { ...base, dateRange: range } : base });
  };

  const setCustomDate = (edge: 'from' | 'to', raw: string): void => {
    const timestamp = fromDateInput(raw, edge === 'from' ? 'start' : 'end');
    const current = filters.dateRange;
    const from = edge === 'from' ? timestamp : current?.from;
    const to = edge === 'to' ? timestamp : current?.to;
    if (from === undefined && to === undefined) {
      onChange({ ...state, datePreset: 'all', filters: omitFilters(filters, 'dateRange') });
      return;
    }
    const dateRange: DateRange = { ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) };
    onChange({ ...state, datePreset: 'custom', filters: { ...filters, dateRange } });
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filtres"
      footer={
        <div class="flex items-center justify-between gap-2">
          <button type="button" class="btn" onClick={onReset} disabled={activeCount === 0}>
            Réinitialiser
          </button>
          <button type="button" class="btn btn-primary" onClick={onClose}>
            Voir les résultats
          </button>
        </div>
      }
    >
      <Section title="Statut">
        {STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            class="chip"
            aria-pressed={filters.status?.includes(option.value) ?? false}
            onClick={() => set('status', toggleInList(filters.status, option.value))}
          >
            {option.label}
          </button>
        ))}
      </Section>

      {options && options.sites.length > 0 ? (
        <Section title="Site">
          {options.sites.map((site) => (
            <button
              key={site}
              type="button"
              class="chip"
              aria-pressed={filters.sites?.includes(site) ?? false}
              onClick={() => set('sites', toggleInList(filters.sites, site))}
            >
              {siteLabel(site)}
            </button>
          ))}
        </Section>
      ) : null}

      <Section title="Progression">
        <RangeFields value={filters.progressPercent} unit="%" max={100} onChange={(range) => set('progressPercent', range)} />
      </Section>

      <Section title="Durée de l'épisode">
        <RangeFields value={filters.durationMinutes} unit="min" onChange={(range) => set('durationMinutes', range)} />
      </Section>

      <Section title="Numéro d'épisode">
        <RangeFields value={filters.episodeNumber} unit="n°" onChange={(range) => set('episodeNumber', range)} />
      </Section>

      <Section title="Période">
        <div class="seg w-full" role="group" aria-label="Champ de date">
          <button type="button" class="flex-1" aria-pressed={(filters.dateField ?? 'updatedAt') === 'updatedAt'} onClick={() => set('dateField', undefined)}>
            Dernière vue
          </button>
          <button type="button" class="flex-1" aria-pressed={filters.dateField === 'createdAt'} onClick={() => set('dateField', 'createdAt')}>
            Première vue
          </button>
        </div>
        {PRESETS.map((preset) => (
          <button key={preset} type="button" class="chip" aria-pressed={state.datePreset === preset} onClick={() => choosePreset(preset)}>
            {DATE_PRESET_LABELS[preset]}
          </button>
        ))}
        <div class="flex w-full items-center gap-2">
          <input
            class="field"
            type="date"
            aria-label="À partir du"
            value={toDateInput(filters.dateRange?.from)}
            onInput={(event) => setCustomDate('from', event.currentTarget.value)}
          />
          <span class="muted" aria-hidden="true">
            →
          </span>
          <input
            class="field"
            type="date"
            aria-label="Jusqu'au"
            value={toDateInput(filters.dateRange?.to)}
            onInput={(event) => setCustomDate('to', event.currentTarget.value)}
          />
        </div>
      </Section>

      {options && options.players.length > 0 ? (
        <details class="px-5 py-4">
          <summary class="cursor-pointer text-[13px] font-bold">Avancé : lecteur vidéo</summary>
          <div class="mt-3 flex flex-wrap gap-2">
            {options.players.map((player) => (
              <button
                key={player}
                type="button"
                class="chip"
                aria-pressed={filters.players?.includes(player) ?? false}
                onClick={() => set('players', toggleInList(filters.players, player))}
              >
                {player}
              </button>
            ))}
          </div>
        </details>
      ) : null}
    </Sheet>
  );
}
