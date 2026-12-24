/**
 * Per-report default printers (device-local).
 * Stored in localStorage — printers are machine-specific, not synced.
 */
import { listSystemPrinters } from '../payroll/autoPrintTresorDossier';

const STORAGE_KEY = 'ojor.print.printersByKind';
const ADDED_PRINTERS_KEY = 'ojor.print.addedPrinters';

/** Report kinds that appear in Settings (stable order). */
export const PRINT_PRINTER_KINDS: { kind: string; labelAr: string; labelFr: string }[] = [
  { kind: 'decompte', labelAr: 'تفصيل الحساب', labelFr: 'Détail du compte' },
  { kind: 'bulletin', labelAr: 'بيان الراتب', labelFr: 'Fiche de paie' },
  { kind: 'mandat', labelAr: 'حوالة التسديد', labelFr: 'Mandat de paiement' },
  { kind: 'paieList', labelAr: 'قائمة التسديد', labelFr: 'Liste de paie' },
  { kind: 'cnas', labelAr: 'سند الإيرادات CNAS', labelFr: 'Titre recettes CNAS' },
  { kind: 'cnasDetail', labelAr: 'سند الإيرادات — تفصيل', labelFr: 'Titre recettes — détail' },
  { kind: 'cos', labelAr: 'سند الأعمال الاجتماعية', labelFr: 'Titre recettes COS' },
  { kind: 'tresorRecap', labelAr: 'نفقات الراتب (T1)', labelFr: 'Nafaqat / RECAP' },
  { kind: 'tresorAvis', labelAr: 'بيان بالتحويل', labelFr: 'Avis de virement' },
  { kind: 'tresorBankAvis', labelAr: 'إشعار بالتحويل (البنوك / الخزينة)', labelFr: 'Avis de virement (banques / Trésor)' },
  { kind: 'tresorIchar', labelAr: 'إشعار بالتحويل', labelFr: 'Avis COS' },
  { kind: 'tresorChahadat', labelAr: 'شهادة أداء الخدمة', labelFr: 'Attestation de service' },
  { kind: 'tresorSosial', labelAr: 'مساهمة الخدمات الاجتماعية', labelFr: 'Cotisation OS' },
  { kind: 'tresorCnas14100', labelAr: 'حوالة 14100', labelFr: 'Mandat 14100' },
  { kind: 'tresorCnas25Sanad', labelAr: 'سند 25%', labelFr: 'Titre 25 %' },
  { kind: 'tresorCnas25Bayan', labelAr: 'بيان مساهمة 25%', labelFr: 'État 25 %' },
  { kind: 'tresorHawalaTable', labelAr: 'جدول الحوالات', labelFr: 'Tableau des mandats' },
  { kind: 'declG50', labelAr: 'G50 IRG', labelFr: 'G50 IRG' },
  { kind: 'decl301', labelAr: 'IRG 301', labelFr: 'IRG 301 bis' },
  { kind: 'etatsMatrices', labelAr: 'المصفوفة', labelFr: 'États matrices' },
  { kind: 'ficheEngagement', labelAr: 'بطاقة الالتزام', labelFr: "Fiche d'engagement" },
  { kind: 'rappels', labelAr: 'حالة تعديل الرواتب', labelFr: 'Rappels' },
  { kind: 'allocation', labelAr: 'المنح العائلية', labelFr: 'Allocations' },
  { kind: 'prelevements', labelAr: 'اقتطاعات اجتماعية', labelFr: 'Prélèvements OS' },
  { kind: 'attestation', labelAr: 'شهادة عمل', labelFr: 'Attestation de travail' },
  { kind: 'ficheEmploye', labelAr: 'بطاقة موظف', labelFr: 'Fiche employé' },
  { kind: 'conge', labelAr: 'رخصة إجازة', labelFr: 'Autorisation de congé' },
  { kind: 'settlementList', labelAr: 'قائمة التسوية', labelFr: 'Liste des décomptes' },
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
