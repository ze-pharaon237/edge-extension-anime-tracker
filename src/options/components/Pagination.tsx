import type { JSX } from 'preact';
import { Icon } from '../../ui/icons';

interface PaginationProps {
  readonly page: number;
  readonly pageCount: number;
  readonly pageSize: number;
  readonly pageSizes: readonly number[];
  readonly total: number;
  /** "animés" ou "épisodes". */
  readonly unit: string;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}

/** 1 … 4 5 [6] 7 8 … 20 */
function pageItems(page: number, pageCount: number): readonly (number | 'gap-start' | 'gap-end')[] {
  const wanted = new Set<number>([1, pageCount, page - 1, page, page + 1]);
  const pages = [...wanted].filter((value) => value >= 1 && value <= pageCount).sort((a, b) => a - b);
  const items: (number | 'gap-start' | 'gap-end')[] = [];
  pages.forEach((value, index) => {
    const previous = pages[index - 1];
    if (previous !== undefined && value - previous > 1) items.push(index < pages.length / 2 ? 'gap-start' : 'gap-end');
    items.push(value);
  });
  return items;
}

export function Pagination({ page, pageCount, pageSize, pageSizes, total, unit, onPage, onPageSize }: PaginationProps): JSX.Element {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  return (
    <nav class="flex flex-wrap items-center justify-between gap-3" aria-label="Pagination">
      <p class="muted text-[13px]">
        {first}–{last} sur {total} {unit}
      </p>

      <div class="flex items-center gap-1">
        <button type="button" class="btn btn-icon btn-sm" aria-label="Page précédente" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <Icon name="left" size={16} />
        </button>
        {pageItems(page, pageCount).map((item) =>
          typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              class="chip min-w-8 justify-center px-2"
              aria-pressed={item === page}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => onPage(item)}
            >
              {item}
            </button>
          ) : (
            <span key={item} class="muted px-1" aria-hidden="true">
              …
            </span>
          ),
        )}
        <button type="button" class="btn btn-icon btn-sm" aria-label="Page suivante" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
          <Icon name="right" size={16} />
        </button>
      </div>

      <label class="flex items-center gap-2 text-[13px]">
        <span class="muted">Par page</span>
        <select class="field h-8! w-20!" value={pageSize} onChange={(event) => onPageSize(Number(event.currentTarget.value))}>
          {pageSizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
    </nav>
  );
}
