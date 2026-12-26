/**
 * Per-report paper form (A4 landscape default / A4 portrait / A3 landscape / continuous 15×11).
 * Device-local (localStorage), like printer prefs. Swaps `@page size` + printable box
 * via `retargetPageGeometry`; Rust print settings follow the CSS size.
 */
import {
  PRINT_PAPER_FORMS,
  retargetPageGeometry,
  type PrintPageKind,
} from '@paie/shared';

const STORAGE_KEY = 'ojor.print.paperByKind';

const WIDE_CHOICES: PrintPageKind[] = [
  'a4-landscape',
  'a4-portrait',
  'a3-landscape',
  'continuous-15x11',
];

/**
 * Reports built for wide A3 landscape that may be printed on other forms.
 * Not listed (e.g. G50A) keep their own fixed geometry untouched.
 */
export const PAPER_CHOICES_BY_KIND: Record<string, PrintPageKind[]> = {
  paieList: WIDE_CHOICES,
  tresorRecap: WIDE_CHOICES,
  tresorCnas14100: WIDE_CHOICES,
  tresorCnas25Bayan: WIDE_CHOICES,
  rendementList: WIDE_CHOICES,
  etatsMatrices: WIDE_CHOICES,
  rappels: WIDE_CHOICES,
  allocation: WIDE_CHOICES,
};

export const DEFAULT_PAPER_BY_KIND: Record<string, PrintPageKind> = Object.fromEntries(
  Object.keys(PAPER_CHOICES_BY_KIND).map((k) => [k, 'a4-landscape' as PrintPageKind]),
);

export type PaperByKind = Record<string, PrintPageKind>;

function isKind(v: unknown): v is PrintPageKind {
  return PRINT_PAPER_FORMS.some((f) => f.kind === v);
}

export function paperChoicesForKind(kind: string): PrintPageKind[] {
  return PAPER_CHOICES_BY_KIND[kind] ?? [];
}

export function paperFormLabel(kind: PrintPageKind, ar: boolean): string {
  const f = PRINT_PAPER_FORMS.find((x) => x.kind === kind);
  if (!f) return kind;
  return ar ? f.labelAr : f.labelFr;
}

export function loadPaperByKind(): PaperByKind {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: PaperByKind = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (isKind(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function savePaperByKind(map: PaperByKind): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

/** Saved choice, else the report's default form. Empty when the report has no choices. */
export function getPaperForKind(kind: string): PrintPageKind | '' {
  const choices = paperChoicesForKind(kind);
  if (choices.length === 0) return '';
  const saved = loadPaperByKind()[kind];
  if (saved && choices.includes(saved)) return saved;
  return DEFAULT_PAPER_BY_KIND[kind] ?? choices[0]!;
}

export function setPaperForKind(kind: string, paper: PrintPageKind): void {
  if (paperChoicesForKind(kind).length === 0) return;
  const map = loadPaperByKind();
  map[kind] = paper;
  savePaperByKind(map);
}

/** Apply the paper form to report HTML (no-op when kind has no choices). */
export function applyPaperForm(
  html: string,
  kind: string,
  paper?: PrintPageKind | '',
): string {
  const choices = paperChoicesForKind(kind);
  if (choices.length === 0) return html;
  const p = paper && choices.includes(paper) ? paper : getPaperForKind(kind);
  if (!p) return html;
  return retargetPageGeometry(html, p);
}

/** Map Trésor dossier export file name → report kind (for auto-print). */
export function kindForTresorFileName(name: string): string {
  // 03b before 03: both contain R4.
  if (/03b_R4/.test(name)) return 'tresorBankAvis';
  if (/03_R4|_R4_/.test(name)) return 'tresorAvis';
  if (/01_R1|_R1_/.test(name)) return 'paieList';
  if (/02_R2|_R2_/.test(name)) return 'tresorRecap';
  if (/04_R5|_R5_/.test(name)) return 'tresorIchar';
  if (/05_R6|_R6_/.test(name)) return 'tresorChahadat';
  // Combined CNAS job uses the same kind as the preview bundle.
  if (/cnas\+detail|CNAS\+تفصيل/.test(name)) return 'cnas';
  if (/cnas-detail|تفصيل_CNAS|07_R3/.test(name)) return 'cnasDetail';
  if (/06_R3|سند_CNAS|_cnas/.test(name)) return 'cnas';
  if (/08_R3|09_R3|_cos|أعمال_اجتماعية/.test(name)) return 'cos';
  if (/10_IRG|G50/.test(name)) return 'declG50';
  if (/mandat-14100|حوالة-14100/.test(name)) return 'tresorCnas14100';
  if (/titre-recettes-25|سند_إيرادات-25/.test(name)) return 'tresorCnas25Sanad';
  if (/etat-cotisation-25|بيان_مساهمة-25/.test(name)) return 'tresorCnas25Bayan';
  if (/tableau-mandats|جدول_الحوالات/.test(name)) return 'tresorHawalaTable';
  return '';
}

/** True when the CNAS سند and تفصيل were saved as one file. */
export function isCnasBundleFileName(name: string): boolean {
  return /cnas\+detail|CNAS\+تفصيل/.test(name);
}
