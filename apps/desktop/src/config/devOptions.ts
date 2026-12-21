import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'ojor.devOptions.v1';

export type DevOptionKey =
  | 'showAdvancedTools'
  | 'showRegulatoryPages'
  | 'showCnasDetailReport'
  | 'allowBddImport'
  | 'showRendementNav'
  | 'showDecomptesNav'
  | 'showReportsNav'
  | 'showHelpMenu';

export type DevOptionOverrides = Partial<Record<DevOptionKey, boolean>>;

const listeners = new Set<() => void>();

function readStorage(): DevOptionOverrides {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: DevOptionOverrides = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'boolean') {
        clean[k as DevOptionKey] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

let cachedOverrides: DevOptionOverrides = readStorage();

function persistAndNotify(next: DevOptionOverrides): void {
  cachedOverrides = next;
  try {
    if (Object.keys(next).length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    /* ignore storage errors */
  }
  for (const fn of listeners) fn();
}

export function getDevOptionsSnapshot(): DevOptionOverrides {
  return cachedOverrides;
}

export function getDevOptionOverride(key: DevOptionKey): boolean | undefined {
  return cachedOverrides[key];
}

export function setDevOptionOverride(key: DevOptionKey, value: boolean | undefined): void {
  const next: DevOptionOverrides = { ...cachedOverrides };
  if (value === undefined) {
    delete next[key];
  } else {
    next[key] = value;
  }
  persistAndNotify(next);
}

export function applyDevOptionsPatch(patch: DevOptionOverrides): void {
  persistAndNotify({ ...cachedOverrides, ...patch });
}

export function resetDevOptions(): void {
  persistAndNotify({});
}

export function subscribeDevOptions(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** React hook — re-renders the component whenever any dev option changes. */
export function useDevOptions(): DevOptionOverrides {
  return useSyncExternalStore(subscribeDevOptions, getDevOptionsSnapshot, getDevOptionsSnapshot);
}
