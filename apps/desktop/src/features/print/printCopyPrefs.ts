/**
 * Per-report copy counts for Trésor dossier print (device-local).
 * Auto-print uses the saved count only when the clerk turns that switch on.
 * Preview starts at 1 unless the dossier asks to start with the saved count.
 */
import { PRINT_PRINTER_KINDS } from './printPrinterPrefs';

const COPIES_KEY = 'ojor.print.copiesByKind';
const AUTO_USE_KEY = 'ojor.print.autoUseSavedCopies';
const PREVIEW_USE_KEY = 'ojor.print.previewUseSavedCopies';

export const PRINT_COPIES_MIN = 1;
export const PRINT_COPIES_MAX = 9;

export type CopiesByKind = Record<string, number>;

const DOSSIER_KINDS = new Set(
  PRINT_PRINTER_KINDS.filter((r) => r.group === 'dossier' || r.group === 'group7').map(
    (r) => r.kind,
  ),
);

export function clampPrintCopies(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return PRINT_COPIES_MIN;
  return Math.min(PRINT_COPIES_MAX, Math.max(PRINT_COPIES_MIN, Math.round(n)));
}

export function isDossierCopyKind(kind: string): boolean {
  return DOSSIER_KINDS.has(kind);
}

export function loadCopiesByKind(): CopiesByKind {
  try {
    const raw = localStorage.getItem(COPIES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: CopiesByKind = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const n = clampPrintCopies(v);
      if (n > PRINT_COPIES_MIN) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCopiesByKind(map: CopiesByKind): void {
  try {
    const clean: CopiesByKind = {};
    for (const [k, v] of Object.entries(map)) {
      const n = clampPrintCopies(v);
      if (n > PRINT_COPIES_MIN) clean[k] = n;
    }
    localStorage.setItem(COPIES_KEY, JSON.stringify(clean));
  } catch {
    /* ignore */
  }
}

/** Saved copy count for a report. Missing or invalid values are 1. */
export function getCopiesForKind(kind: string): number {
  if (!kind) return PRINT_COPIES_MIN;
  return clampPrintCopies(loadCopiesByKind()[kind] ?? PRINT_COPIES_MIN);
}

function loadFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function saveFlag(key: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function loadAutoUseSavedCopies(): boolean {
  return loadFlag(AUTO_USE_KEY);
}

export function saveAutoUseSavedCopies(on: boolean): void {
  saveFlag(AUTO_USE_KEY, on);
}

export function loadPreviewUseSavedCopies(): boolean {
  return loadFlag(PREVIEW_USE_KEY);
}

export function savePreviewUseSavedCopies(on: boolean): void {
  saveFlag(PREVIEW_USE_KEY, on);
}

/** Copies for one auto-print job. Switch off forces 1. */
export function autoCopiesForKind(kind: string, useSaved = loadAutoUseSavedCopies()): number {
  if (!useSaved) return PRINT_COPIES_MIN;
  return getCopiesForKind(kind);
}

/**
 * Starting copies in preview.
 * Dossier reports use the saved count only when the dossier checkbox is on.
 * Every other preview starts at 1.
 */
export function startingPreviewCopies(kind: string): number {
  if (!loadPreviewUseSavedCopies() || !isDossierCopyKind(kind)) return PRINT_COPIES_MIN;
  return getCopiesForKind(kind);
}
