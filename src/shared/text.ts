import type { AnimeKey } from './types';

const LATIN_DIACRITICS = /[\u0300-\u036f]/g;
const NOT_LETTER_OR_DIGIT = /[^\p{L}\p{N}]+/gu;

/**
 * Normalisation pour la recherche : minuscules, sans accents latins, ponctuation → espace.
 * Les caractères japonais (kana, kanji) sont conservés.
 */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(LATIN_DIACRITICS, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(NOT_LETTER_OR_DIGIT, ' ')
    .trim();
}

export function toAnimeKey(name: string): AnimeKey {
  return normalizeText(name) as AnimeKey;
}

const EPISODE_KEYWORD = /(?:^|[^\p{L}])(?:episodes?|épisodes?|ep|e)\s*\.?\s*(\d{1,4}(?:[.,]\d)?)/iu;
const LEADING_NUMBER = /^\s*(\d{1,4}(?:[.,]\d)?)(?!\d)/;
const LAST_NUMBER = /(\d{1,4}(?:[.,]\d)?)(?!.*\d)/;

/** Extrait un numéro d'épisode d'un libellé libre ("Episode 12", "12 - Titre", "S2 E05"…). */
export function parseEpisodeNumber(label: string): number | null {
  const match = EPISODE_KEYWORD.exec(label) ?? LEADING_NUMBER.exec(label) ?? LAST_NUMBER.exec(label);
  const raw = match?.[1];
  if (raw === undefined) return null;
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

/** Nettoie un texte scrapé : espaces compactés, longueur bornée. */
export function cleanLabel(value: string, maxLength = 300): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Retourne l'URL si elle est http(s), sinon null. */
export function httpUrlOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, 2000);
  return isHttpUrl(trimmed) ? trimmed : null;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
