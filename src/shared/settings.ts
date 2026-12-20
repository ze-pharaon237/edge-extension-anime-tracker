import { isRecord } from './text';
import type { Settings, ThemePreference } from './types';

export const DEFAULT_SETTINGS: Settings = {
  trackingEnabled: true,
  debug: false,
  reportIntervalMs: 5000,
  minProgressSeconds: 300,
  completionRatio: 0.9,
  theme: 'auto',
  fixFormerUrls: true,
};

const THEMES: readonly ThemePreference[] = ['auto', 'light', 'dark'];

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** Valide et borne des réglages issus du stockage ou d'un formulaire. */
export function sanitizeSettings(raw: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const source = isRecord(raw) ? raw : {};
  const theme = THEMES.find((candidate) => candidate === source['theme']) ?? base.theme;
  return {
    trackingEnabled: typeof source['trackingEnabled'] === 'boolean' ? source['trackingEnabled'] : base.trackingEnabled,
    debug: typeof source['debug'] === 'boolean' ? source['debug'] : base.debug,
    reportIntervalMs: Math.round(clampNumber(source['reportIntervalMs'], 1000, 60_000, base.reportIntervalMs)),
    minProgressSeconds: Math.round(clampNumber(source['minProgressSeconds'], 0, 3600, base.minProgressSeconds)),
    completionRatio: clampNumber(source['completionRatio'], 0.5, 1, base.completionRatio),
    theme,
    fixFormerUrls: typeof source['fixFormerUrls'] === 'boolean' ? source['fixFormerUrls'] : base.fixFormerUrls,
  };
}

const STORAGE_KEY = 'settings';
const LEGACY_KEYS = ['debug', 'intervalMs'] as const;

/** Lit les réglages (avec reprise des anciennes clés `debug` / `intervalMs` de la v1). */
export async function readSettings(): Promise<Settings> {
  const data: Record<string, unknown> = await chrome.storage.local.get([STORAGE_KEY, ...LEGACY_KEYS]);
  if (isRecord(data[STORAGE_KEY])) return sanitizeSettings(data[STORAGE_KEY]);
  return sanitizeSettings({ debug: data['debug'], reportIntervalMs: data['intervalMs'] });
}

export async function writeSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await readSettings();
  const next = sanitizeSettings({ ...current, ...patch }, current);
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

export interface SettingsStore {
  /** Résolu une fois les réglages chargés. */
  readonly ready: Promise<Settings>;
  /** Dernière valeur connue (défauts tant que `ready` n'est pas résolu). */
  current(): Settings;
  refresh(): Promise<Settings>;
  subscribe(listener: (settings: Settings) => void): () => void;
}

/** Cache réactif des réglages (content scripts et background). */
export function createSettingsStore(): SettingsStore {
  let value: Settings = DEFAULT_SETTINGS;
  const listeners = new Set<(settings: Settings) => void>();

  const refresh = async (): Promise<Settings> => {
    try {
      value = await readSettings();
    } catch {
      /* contexte invalidé : on garde la dernière valeur */
    }
    for (const listener of listeners) listener(value);
    return value;
  };

  const ready = refresh();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (STORAGE_KEY in changes || LEGACY_KEYS.some((key) => key in changes)) void refresh();
  });

  return {
    ready,
    current: () => value,
    refresh,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
