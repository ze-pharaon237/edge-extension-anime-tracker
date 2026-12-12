import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { call } from '../../shared/bridge';
import { errorMessage } from '../../shared/text';
import { LOG_LEVELS, LOG_SOURCES, type LogEntry, type LogLevel, type LogSource } from '../../shared/types';
import { useDebounced, useRequest } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { useToasts } from '../../ui/Toasts';

const LEVEL_CLASS: Record<LogLevel, string> = {
  debug: 'text-muted border-edge',
  info: 'text-accent border-accent',
  warn: 'text-sakura border-sakura',
  error: 'text-danger border-danger',
};

const timeFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function LogRow({ entry }: { readonly entry: LogEntry }): JSX.Element {
  const time = `${timeFormat.format(entry.ts)}.${String(entry.ts % 1000).padStart(3, '0')}`;
  return (
    <li class="grid grid-cols-[110px_64px_150px_1fr] items-start gap-3 border-b border-edge/30 px-3 py-1.5 text-[13px]">
      <time class="muted tabular-nums" title={new Date(entry.ts).toISOString()}>
        {time}
      </time>
      <span class={`self-start border px-1.5 text-center text-[11px] font-bold ${LEVEL_CLASS[entry.level]}`}>{entry.level}</span>
      <span class="muted truncate" title={`${entry.source}/${entry.scope}${entry.origin ? ` · ${entry.origin}` : ''}`}>
        {entry.source}
        {entry.scope ? `/${entry.scope}` : ''}
      </span>
      <div class="min-w-0">
        <p class="break-words">{entry.message}</p>
        {entry.data ? (
          <details>
            <summary class="muted cursor-pointer text-xs">Détails</summary>
            <pre class="tone mt-1 overflow-x-auto p-2 text-xs whitespace-pre-wrap">{entry.data}</pre>
          </details>
        ) : null}
      </div>
    </li>
  );
}

export function LogsPage(): JSX.Element {
  const toasts = useToasts();
  const [minLevel, setMinLevel] = useState<LogLevel>('info');
  const [sources, setSources] = useState<readonly LogSource[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search, 250);
  const listRef = useRef<HTMLUListElement>(null);

  const query = {
    minLevel,
    limit: 300,
    ...(sources.length > 0 ? { sources } : {}),
    ...(debouncedSearch.trim() !== '' ? { search: debouncedSearch.trim() } : {}),
  };
  const logs = useRequest('GET_LOGS', query, [minLevel, sources.join(','), debouncedSearch]);

  // Le background écrit le journal dans storage.session : on se rafraîchit à chaque écriture.
  useEffect(() => {
    const onChanged = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'session' && 'logs' in changes) logs.reload();
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [logs.reload]);

  const entries = logs.data ?? [];
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [entries.length]);

  const toggleSource = (source: LogSource): void =>
    setSources((current) => (current.includes(source) ? current.filter((item) => item !== source) : [...current, source]));

  const clear = async (): Promise<void> => {
    try {
      await call('CLEAR_LOGS');
      logs.reload();
    } catch (error) {
      toasts.push({ kind: 'error', message: `Impossible de vider le journal : ${errorMessage(error)}` });
    }
  };

  return (
    <div class="flex h-screen flex-col gap-4 px-8 py-6">
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="stamp mr-3 text-2xl">Journal</h1>
        <label class="flex items-center gap-2 text-[13px]">
          <span class="muted">Niveau min.</span>
          <select class="field w-28!" value={minLevel} onChange={(event) => setMinLevel(event.currentTarget.value as LogLevel)}>
            {LOG_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>
        <div class="flex gap-1" role="group" aria-label="Sources">
          {LOG_SOURCES.map((source) => (
            <button key={source} type="button" class="chip" aria-pressed={sources.includes(source)} onClick={() => toggleSource(source)}>
              {source}
            </button>
          ))}
        </div>
        <input
          class="field w-64!"
          type="search"
          placeholder="Filtrer les messages"
          aria-label="Filtrer les messages"
          value={search}
          onInput={(event) => setSearch(event.currentTarget.value)}
        />
        <button type="button" class="btn ml-auto" onClick={() => void clear()}>
          <Icon name="trash" size={14} />
          Vider
        </button>
      </div>

      <p class="muted text-[13px]">
        Tous les contextes (pages vidéo, popup, options, service worker) envoient leurs logs ici. Active le mode debug dans les réglages pour voir le détail
        du suivi.
      </p>

      {logs.error ? (
        <p class="text-danger" role="alert">
          {logs.error}
        </p>
      ) : null}

      <ul ref={listRef} class="panel min-h-0 flex-1 overflow-y-auto" aria-label="Entrées du journal">
        {entries.length === 0 ? (
          <li class="muted p-6 text-center">Aucune entrée pour ces filtres.</li>
        ) : (
          entries.map((entry) => <LogRow key={entry.seq} entry={entry} />)
        )}
      </ul>
    </div>
  );
}
