/**
 * Persist Trésor dossier slice + report selection (localStorage).
 * Kind × channel filters combine with AND (مرسمون ∩ CCP → only that slice).
 */
import type { TresorSliceReportFlags } from './runTresorDossier';

const STORAGE_KEY = 'ojor.tresor.dossierSelection.v2';

export type TresorKindFilter = {
  titulaire: boolean;
  contractuel: boolean;
};

export type TresorChannelFilter = {
  CCP: boolean;
  TRESOR: boolean;
  BANKS: boolean;
};

export type TresorDossierSavedSelection = {
  /** Slice ids that should stay checked when available. */
  sliceIds: string[];
  kinds: TresorKindFilter;
  channels: TresorChannelFilter;
  reports: Required<TresorSliceReportFlags>;
  group7: {
    includeCnas14100: boolean;
    includeCnas25Sanad: boolean;
    includeCnas25Bayan: boolean;
    includeHawalaTable: boolean;
  };
};

export const DEFAULT_TRESOR_REPORTS: Required<TresorSliceReportFlags> = {
  includeR1: true,
  includeR2: true,
  includeR4: true,
  includeR4Bank: true,
  includeR5: true,
  includeR6: true,
  includeR3Cnas: true,
  /** Per-worker CNAS list — hidden by default (see showCnasDetailReport). */
  includeR3CnasDetail: false,
  includeR3CosGlobal: true,
  includeR3Cos: true,
  includeRIrg: true,
};

export const DEFAULT_TRESOR_GROUP7 = {
  includeCnas14100: true,
  includeCnas25Sanad: true,
  includeCnas25Bayan: true,
  includeHawalaTable: true,
};

export const DEFAULT_KIND_FILTER: TresorKindFilter = {
  titulaire: true,
  contractuel: true,
};

export const DEFAULT_CHANNEL_FILTER: TresorChannelFilter = {
  CCP: true,
  TRESOR: true,
  BANKS: true,
};

/** Selected iff kind filter AND channel filter are on. */
export function selectionFromFilters(
  sliceIds: string[],
  kinds: TresorKindFilter,
  channels: TresorChannelFilter,
): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  for (const id of sliceIds) {
    const [kind, channel] = id.split(':');
    const kindOn =
      kind === 'titulaire'
        ? kinds.titulaire
        : kind === 'contractuel'
          ? kinds.contractuel
          : false;
    const channelOn =
      channel === 'CCP'
        ? channels.CCP
        : channel === 'TRESOR'
          ? channels.TRESOR
          : channel === 'BANKS'
            ? channels.BANKS
            : false;
    next[id] = kindOn && channelOn;
  }
  return next;
}

/** Rebuild kind/channel filters from an explicit slice id list. */
export function inferFiltersFromSliceIds(sliceIds: string[]): {
  kinds: TresorKindFilter;
  channels: TresorChannelFilter;
} {
  if (sliceIds.length === 0) {
    return {
      kinds: { ...DEFAULT_KIND_FILTER },
      channels: { ...DEFAULT_CHANNEL_FILTER },
    };
  }
  const kinds: TresorKindFilter = { titulaire: false, contractuel: false };
  const channels: TresorChannelFilter = {
    CCP: false,
    TRESOR: false,
    BANKS: false,
  };
  for (const id of sliceIds) {
    const [kind, channel] = id.split(':');
    if (kind === 'titulaire' || kind === 'contractuel') kinds[kind] = true;
    if (channel === 'CCP' || channel === 'TRESOR' || channel === 'BANKS') {
      channels[channel] = true;
    }
  }
  return { kinds, channels };
}

/** Defaults + saved values for current report keys only (drops retired flags). */
function knownReports(
  saved: Partial<Record<string, unknown>> | undefined,
): Required<TresorSliceReportFlags> {
  const out = { ...DEFAULT_TRESOR_REPORTS };
  for (const key of Object.keys(out) as (keyof TresorSliceReportFlags)[]) {
    const v = saved?.[key];
    if (typeof v === 'boolean') out[key] = v;
  }
  return out;
}

export function loadTresorDossierSelection(): TresorDossierSavedSelection | null {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem('ojor.tresor.dossierSelection.v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TresorDossierSavedSelection> & {
      sliceIds?: string[];
    };
    const sliceIds = Array.isArray(parsed.sliceIds)
      ? parsed.sliceIds.filter((x) => typeof x === 'string')
      : [];
    const inferred = inferFiltersFromSliceIds(sliceIds);
    return {
      sliceIds,
      kinds: { ...inferred.kinds, ...(parsed.kinds ?? {}) },
      channels: { ...inferred.channels, ...(parsed.channels ?? {}) },
      reports: knownReports(parsed.reports),
      group7: { ...DEFAULT_TRESOR_GROUP7, ...(parsed.group7 ?? {}) },
    };
  } catch {
    return null;
  }
}

export function saveTresorDossierSelection(
  sel: TresorDossierSavedSelection,
): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sel));
  } catch {
    /* ignore quota / private mode */
  }
}

const PRINT_PARAMS_KEY = 'ojor.tresor.printParams.v1';

export interface TresorPrintParams {
  mandatNo: string;
  mandatDate: string;
}

export function loadTresorPrintParams(): TresorPrintParams | null {
  try {
    const raw = localStorage.getItem(PRINT_PARAMS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TresorPrintParams>;
    const mandatNo = typeof parsed.mandatNo === 'string' ? parsed.mandatNo : '';
    const mandatDate = typeof parsed.mandatDate === 'string' ? parsed.mandatDate : '';
    if (!mandatNo && !mandatDate) return null;
    return { mandatNo, mandatDate };
  } catch {
    return null;
  }
}

export function saveTresorPrintParams(params: TresorPrintParams): void {
  try {
    localStorage.setItem(PRINT_PARAMS_KEY, JSON.stringify(params));
  } catch {
    /* ignore quota / private mode */
  }
}

export function anySliceReportSelected(
  reports: TresorSliceReportFlags,
): boolean {
  return Object.values({ ...DEFAULT_TRESOR_REPORTS, ...reports }).some(Boolean);
}
