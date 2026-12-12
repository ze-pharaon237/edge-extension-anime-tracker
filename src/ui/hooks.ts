import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { call, requestRaw } from '../shared/bridge';
import { createLogger, createRemoteTransport, installGlobalErrorLogging, type Logger } from '../shared/logger';
import type { MessageType, RequestOf, ResponseOf } from '../shared/protocol';
import { createSettingsStore, DEFAULT_SETTINGS } from '../shared/settings';
import type { LogSource, Settings, ThemePreference } from '../shared/types';

/** Logger d'une page d'extension : tout part vers le journal centralisé du background. */
export function createPageLogger(source: Extract<LogSource, 'popup' | 'options'>): Logger {
  const store = createSettingsStore();
  const logger = createLogger(source, 'ui', createRemoteTransport(store));
  installGlobalErrorLogging(logger);
  return logger;
}

export function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export interface RequestState<T> {
  readonly data: T | undefined;
  readonly error: string | null;
  readonly loading: boolean;
  readonly reload: () => void;
}

/**
 * Charge des données via le background. Les anciennes réponses sont ignorées si les
 * paramètres changent entre-temps, et les données précédentes restent affichées pendant le rechargement.
 */
export function useRequest<K extends MessageType>(
  type: K,
  payload: RequestOf<K>,
  deps: readonly unknown[],
  enabled = true,
): RequestState<ResponseOf<K>> {
  const [data, setData] = useState<ResponseOf<K> | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [version, setVersion] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const ticket = ++latest.current;
    setLoading(true);
    void requestRaw(type, payload).then((result) => {
      if (ticket !== latest.current) return;
      setLoading(false);
      if (result.ok) {
        setData(result.data);
        setError(null);
      } else {
        setError(result.error);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` pilote le rechargement
  }, [type, enabled, version, ...deps]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  return { data, error, loading, reload };
}

export interface SettingsApi {
  readonly settings: Settings;
  readonly loaded: boolean;
  readonly update: (patch: Partial<Settings>) => Promise<void>;
}

/** Réglages courants (lecture/écriture via le background, rechargés si le stockage change). */
export function useSettings(): SettingsApi {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = (): void => {
      call('GET_SETTINGS')
        .then((value) => {
          if (cancelled) return;
          setSettings(value);
          setLoaded(true);
        })
        .catch(() => undefined);
    };
    load();
    const onChanged = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'local' && 'settings' in changes) load();
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const update = useCallback(async (patch: Partial<Settings>): Promise<void> => {
    const next = await call('SET_SETTINGS', patch);
    setSettings(next);
  }, []);

  return { settings, loaded, update };
}

/** Applique le thème choisi (`auto` = préférence du système, gérée en CSS). */
export function useTheme(theme: ThemePreference): void {
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }, [theme]);
}

/** Recharge quand l'onglet reprend le focus (de nouveaux épisodes ont pu être enregistrés). */
export function useRefreshOnFocus(refresh: () => void): void {
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    const onFocus = (): void => ref.current();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
}

export function openUrl(url: string): void {
  void chrome.tabs.create({ url });
}
