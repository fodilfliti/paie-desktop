/**
 * Per-report default printers (device-local).
 * Stored in localStorage — printers are machine-specific, not synced.
 */
import { listSystemPrinters } from '../payroll/autoPrintTresorDossier';

const STORAGE_KEY = 'ojor.print.printersByKind';
const ADDED_PRINTERS_KEY = 'ojor.print.addedPrinters';

export type PrintPrinterGroup = 'dossier' | 'group7' | 'other';

export interface PrintPrinterKindDef {
  kind: string;
  group: PrintPrinterGroup;
  code?: string;
  labelAr: string;
  labelFr: string;
}

/** Report kinds that appear in Settings (grouped; Dossier Trésor in exact dossier order). */
export const PRINT_PRINTER_KINDS: PrintPrinterKindDef[] = [
  // Dossier Trésor — per-slice reports (exact Dossier order)
  { kind: 'paieList', group: 'dossier', code: 'R1', labelAr: 'بيان الراتب (قائمة التسديد)', labelFr: 'Liste de paie' },
  { kind: 'tresorRecap', group: 'dossier', code: 'R2', labelAr: 'حوالة الدفع (T1)', labelFr: 'Mandat / RECAP (T1)' },
  { kind: 'tresorAvis', group: 'dossier', code: 'R4', labelAr: 'بيان بالتحويل', labelFr: 'Avis de virement' },
  { kind: 'tresorBankAvis', group: 'dossier', code: 'R4', labelAr: 'إشعار بالتحويل (البنوك / الخزينة)', labelFr: 'Avis de virement (banques / Trésor)' },
  { kind: 'tresorIchar', group: 'dossier', code: 'R5', labelAr: 'إشعار بالتحويل', labelFr: 'Avis COS' },
  { kind: 'tresorChahadat', group: 'dossier', code: 'R6', labelAr: 'شهادة أداء الخدمة', labelFr: 'Attestation de service' },
  { kind: 'cnas', group: 'dossier', code: 'R3', labelAr: 'سند الإيرادات CNAS', labelFr: 'Titre recettes CNAS' },
  { kind: 'cnasDetail', group: 'dossier', code: 'R3', labelAr: 'سند الإيرادات CNAS — تفصيل', labelFr: 'Titre recettes CNAS — détail' },
  { kind: 'cos', group: 'dossier', code: 'R3', labelAr: 'سند الأعمال الاجتماعية COS', labelFr: 'Titre recettes COS' },
  { kind: 'declG50', group: 'dossier', code: 'G50', labelAr: 'تصريح G50 IRG', labelFr: 'Déclaration G50 IRG' },

  // Dossier Trésor — Group 7 (exact Group 7 order)
  { kind: 'tresorCnas14100', group: 'group7', code: 'G7', labelAr: 'حوالة 14100 (CNAS)', labelFr: 'Mandat 14100 (CNAS)' },
  { kind: 'tresorCnas25Sanad', group: 'group7', code: 'G7', labelAr: 'سند 25% (CNAS)', labelFr: 'Titre 25 % (CNAS)' },
  { kind: 'tresorCnas25Bayan', group: 'group7', code: 'G7', labelAr: 'بيان مساهمة 25% (CNAS)', labelFr: 'État cotisation 25 % (CNAS)' },
  { kind: 'tresorHawalaTable', group: 'group7', code: 'G7', labelAr: 'جدول الحوالات', labelFr: 'Tableau des mandats' },

  // Other reports
  { kind: 'decompte', group: 'other', labelAr: 'تفصيل الحساب', labelFr: 'Détail du compte' },
  { kind: 'bulletin', group: 'other', labelAr: 'كشف الراتب الفردي', labelFr: 'Fiche de paie individuelle' },
  { kind: 'mandat', group: 'other', labelAr: 'حوالة التسديد', labelFr: 'Mandat de paiement' },
  { kind: 'tresorSosial', group: 'other', labelAr: 'مساهمة الخدمات الاجتماعية', labelFr: 'Cotisation OS' },
  { kind: 'decl301', group: 'other', labelAr: 'IRG 301', labelFr: 'IRG 301 bis' },
  { kind: 'etatsMatrices', group: 'other', labelAr: 'المصفوفة', labelFr: 'États matrices' },
  { kind: 'ficheEngagement', group: 'other', labelAr: 'بطاقة الالتزام', labelFr: "Fiche d'engagement" },
  { kind: 'rappels', group: 'other', labelAr: 'حالة تعديل الرواتب', labelFr: 'Rappels' },
  { kind: 'allocation', group: 'other', labelAr: 'المنح العائلية', labelFr: 'Allocations' },
  { kind: 'prelevements', group: 'other', labelAr: 'اقتطاعات اجتماعية', labelFr: 'Prélèvements OS' },
  { kind: 'attestation', group: 'other', labelAr: 'شهادة عمل', labelFr: 'Attestation de travail' },
  { kind: 'ficheEmploye', group: 'other', labelAr: 'بطاقة موظف', labelFr: 'Fiche employé' },
  { kind: 'conge', group: 'other', labelAr: 'رخصة إجازة', labelFr: 'Autorisation de congé' },
  { kind: 'settlementList', group: 'other', labelAr: 'قائمة التسوية', labelFr: 'Liste des décomptes' },
];

export type PrintersByKind = Record<string, string>;

export function loadPrintersByKind(): PrintersByKind {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: PrintersByKind = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) out[k] = v.trim();
    }
    return out;
  } catch {
    return {};
  }
}

export function savePrintersByKind(map: PrintersByKind): void {
  try {
    const clean: PrintersByKind = {};
    for (const [k, v] of Object.entries(map)) {
      if (v.trim()) clean[k] = v.trim();
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* ignore */
  }
}

export function getPrinterForKind(kind: string): string {
  const map = loadPrintersByKind();
  return map[kind]?.trim() ?? '';
}

export function setPrinterForKind(kind: string, printer: string): void {
  const map = loadPrintersByKind();
  if (printer.trim()) map[kind] = printer.trim();
  else delete map[kind];
  savePrintersByKind(map);
}

/** Curated list of printers added to the app on this PC (avoids querying Windows every preview). */
export function loadAddedPrinters(): string[] {
  try {
    const raw = localStorage.getItem(ADDED_PRINTERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const name = item.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        out.push(name);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function saveAddedPrinters(printers: string[]): void {
  try {
    const seen = new Set<string>();
    const clean: string[] = [];
    for (const item of printers) {
      const name = item.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        clean.push(name);
      }
    }
    localStorage.setItem(ADDED_PRINTERS_KEY, JSON.stringify(clean));
  } catch {
    /* ignore */
  }
}

export function addAppPrinter(name: string): string[] {
  const clean = name.trim();
  const list = loadAddedPrinters();
  if (clean && !list.includes(clean)) {
    list.push(clean);
    saveAddedPrinters(list);
  }
  return list;
}

export function removeAppPrinter(name: string): string[] {
  const next = loadAddedPrinters().filter((p) => p !== name);
  saveAddedPrinters(next);
  return next;
}

export { listSystemPrinters };
