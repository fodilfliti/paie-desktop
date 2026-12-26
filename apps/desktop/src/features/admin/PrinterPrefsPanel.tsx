/**
 * Admin: default printer per report kind (local to this PC).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Icons, useFlash } from '../../components/ui';
import {
  PRINT_PRINTER_KINDS,
  addAppPrinter,
  listSystemPrinters,
  loadAddedPrinters,
  loadPrintersByKind,
  removeAppPrinter,
  savePrintersByKind,
  type PrintPrinterGroup,
  type PrintersByKind,
} from '../print/printPrinterPrefs';
import {
  getPaperForKind,
  loadPaperByKind,
  paperChoicesForKind,
  paperFormLabel,
  savePaperByKind,
  type PaperByKind,
} from '../print/printPaperPrefs';
import {
  clampPrintCopies,
  loadCopiesByKind,
  PRINT_COPIES_MAX,
  PRINT_COPIES_MIN,
  saveCopiesByKind,
  type CopiesByKind,
} from '../print/printCopyPrefs';
import type { PrintPageKind } from '@paie/shared';

const GROUP_HEADERS: Record<PrintPrinterGroup, { ar: string; fr: string }> = {
  dossier: { ar: 'ملف الخزينة — تقارير الشرائح', fr: 'Dossier Trésor — rapports par tranche' },
  group7: { ar: 'ملف الخزينة — المجموعة 7', fr: 'Dossier Trésor — Groupe 7' },
  other: { ar: 'تقارير أخرى', fr: 'Autres rapports' },
};

export function PrinterPrefsPanel({
  embedded = false,
  dossierOnly = false,
  onSaved,
}: {
  embedded?: boolean;
  dossierOnly?: boolean;
  onSaved?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const ar = !i18n.language?.startsWith('fr');
  const [addedPrinters, setAddedPrinters] = useState<string[]>(() => loadAddedPrinters());
  const [systemPrinters, setSystemPrinters] = useState<string[]>([]);
  const [selectedSystemPrinter, setSelectedSystemPrinter] = useState('');
  const [map, setMap] = useState<PrintersByKind>(() => loadPrintersByKind());
  const [paperMap, setPaperMap] = useState<PaperByKind>(() => loadPaperByKind());
  const [copiesMap, setCopiesMap] = useState<CopiesByKind>(() => {
    const saved = loadCopiesByKind();
    const out: CopiesByKind = {};
    for (const row of PRINT_PRINTER_KINDS) {
      if (row.group === 'dossier' || row.group === 'group7') {
        out[row.kind] = saved[row.kind] ?? PRINT_COPIES_MIN;
      }
    }
    return out;
  });
  const [loading, setLoading] = useState(false);
  const { flash } = useFlash();

  const onLoadSystemPrinters = () => {
    setLoading(true);
    void listSystemPrinters()
      .then((names) => {
        setSystemPrinters(names);
        const firstNew = names.find((n) => !addedPrinters.includes(n)) ?? '';
        setSelectedSystemPrinter(firstNew);
        if (names.length === 0) {
          flash(t('admin.printerPrefsEmpty'), 'error');
        }
      })
      .catch(() => {
        setSystemPrinters([]);
        flash(t('admin.printerPrefsEmpty'), 'error');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const onAddPrinter = () => {
    const name = selectedSystemPrinter.trim();
    if (!name) return;
    const next = addAppPrinter(name);
    setAddedPrinters(next);
    const nextCandidate = systemPrinters.find((n) => !next.includes(n)) ?? '';
    setSelectedSystemPrinter(nextCandidate);
  };

  const onRemovePrinter = (name: string) => {
    const next = removeAppPrinter(name);
    setAddedPrinters(next);
  };

  const availableSystemPrinters = systemPrinters.filter((p) => !addedPrinters.includes(p));

  const onChange = (kind: string, value: string) => {
    setMap((prev) => {
      const next = { ...prev };
      if (value.trim()) next[kind] = value.trim();
      else delete next[kind];
      return next;
    });
  };

  const onPaperChange = (kind: string, value: PrintPageKind) => {
    setPaperMap((prev) => ({ ...prev, [kind]: value }));
  };

  const onCopiesChange = (kind: string, value: string) => {
    setCopiesMap((prev) => ({ ...prev, [kind]: clampPrintCopies(value) }));
  };

  const onSave = () => {
    try {
      savePrintersByKind(map);
      savePaperByKind(paperMap);
      saveCopiesByKind(copiesMap);
      flash(t('admin.printerPrefsSaved'));
      onSaved?.();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const groupsToShow: PrintPrinterGroup[] = dossierOnly
    ? ['dossier', 'group7']
    : ['dossier', 'group7', 'other'];

  return (
    <div className={embedded ? '' : 'rounded-sm border border-strong bg-desk-raised p-4 shadow-sm'}>
      {embedded ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[13px] text-ink-secondary">{t('admin.printerPrefsHint')}</p>
            <p className="mt-0.5 text-[12px] text-ink-muted">{t('admin.printerCopiesHint')}</p>
          </div>
          <Button icon={Icons.save} variant="primary" type="button" onClick={onSave}>
            {t('admin.printerPrefsSave')}
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-navy">{t('admin.printerPrefsTitle')}</h2>
            <Button icon={Icons.save} variant="primary" type="button" onClick={onSave}>
              {t('admin.printerPrefsSave')}
            </Button>
          </div>
          <p className="mb-1 text-[13px] text-ink-secondary">{t('admin.printerPrefsHint')}</p>
          <p className="mb-3 text-[12px] text-ink-muted">{t('admin.printerCopiesHint')}</p>
        </>
      )}
      {/* Curated app printers: select from Windows once so previews never run PowerShell */}
      <div className="mb-3 rounded-sm border border-desk bg-desk-chrome p-2.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-navy">
            {ar ? 'طابعات التطبيق المضافة' : "Imprimantes ajoutées à l'application"}
          </span>
          <Button
            icon={Icons.refresh}
            variant="secondary"
            type="button"
            disabled={loading}
            onClick={onLoadSystemPrinters}
          >
            {loading
              ? t('admin.printerPrefsLoading')
              : ar
                ? 'جلب طابعات النظام'
                : 'Charger imprimantes système'}
          </Button>
        </div>

        {systemPrinters.length > 0 ? (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <select
              className="desk-control h-7 min-w-[14rem] flex-1 px-1.5 text-[13px]"
              value={selectedSystemPrinter}
              onChange={(e) => setSelectedSystemPrinter(e.target.value)}
            >
              <option value="">
                {availableSystemPrinters.length === 0
                  ? ar
                    ? 'تمت إضافة جميع طابعات النظام'
                    : 'Toutes les imprimantes sont ajoutées'
                  : ar
                    ? 'اختر طابعة من النظام…'
                    : 'Choisir une imprimante système…'}
              </option>
              {availableSystemPrinters.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <Button
              icon={Icons.add}
              variant="primary"
              type="button"
              disabled={!selectedSystemPrinter}
              onClick={onAddPrinter}
            >
              {ar ? 'إضافة' : 'Ajouter'}
            </Button>
          </div>
        ) : null}

        {addedPrinters.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {addedPrinters.map((p) => (
              <span
                key={p}
                className="inline-flex items-center gap-1.5 rounded-sm border border-strong bg-desk-raised px-2 py-0.5 text-[12px] font-medium text-ink"
              >
                <span>{p}</span>
                <button
                  type="button"
                  className="text-danger hover:opacity-80"
                  title={ar ? 'حذف الطابعة' : "Retirer l'imprimante"}
                  onClick={() => onRemovePrinter(p)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-ink-muted">
            {ar
              ? 'لم تتم إضافة أي طابعة بعد. اضغط «جلب طابعات النظام» لاختيار طابعة وإضافتها للتطبيق.'
              : "Aucune imprimante ajoutée. Cliquez sur « Charger imprimantes système » pour en ajouter une."}
          </p>
        )}
      </div>

      <div className="max-h-96 space-y-3 overflow-auto rounded-sm border border-desk bg-desk-chrome p-2.5">
        {groupsToShow.map((groupKey) => {
          const rows = PRINT_PRINTER_KINDS.filter((r) => r.group === groupKey);
          if (rows.length === 0) return null;
          const header = GROUP_HEADERS[groupKey];
          return (
            <div key={groupKey} className="space-y-1.5">
              <div className="border-b border-strong pb-1 text-[12.5px] font-bold text-navy">
                {ar ? header.ar : header.fr}
              </div>
              {groupKey !== 'other' ? (
                <div className="grid grid-cols-[1fr_minmax(10rem,14rem)_minmax(9rem,13rem)_4.25rem] items-center gap-2 text-[11px] font-semibold text-ink-muted">
                  <span />
                  <span>{t('admin.printerColPrinter')}</span>
                  <span>{t('admin.printerColPaper')}</span>
                  <span className="text-center">{t('admin.printerColCopies')}</span>
                </div>
              ) : null}
              {rows.map((row) => {
                const paperChoices = paperChoicesForKind(row.kind);
                const currentVal = map[row.kind] ?? '';
                const rowPrinters =
                  currentVal && !addedPrinters.includes(currentVal)
                    ? [currentVal, ...addedPrinters]
                    : addedPrinters;
                const showCopies = row.group === 'dossier' || row.group === 'group7';
                return (
                  <div
                    key={row.kind}
                    className={
                      showCopies
                        ? 'grid grid-cols-[1fr_minmax(10rem,14rem)_minmax(9rem,13rem)_4.25rem] items-center gap-2'
                        : paperChoices.length > 0
                          ? 'grid grid-cols-[1fr_minmax(10rem,14rem)_minmax(9rem,13rem)] items-center gap-2'
                          : 'grid grid-cols-[1fr_minmax(10rem,14rem)] items-center gap-2'
                    }
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-ink" title={row.kind}>
                      {row.code ? (
                        <span className="shrink-0 rounded-sm border border-strong bg-desk-raised px-1.5 py-0.5 font-mono text-[11px] font-bold text-navy">
                          {row.code}
                        </span>
                      ) : null}
                      <span className="truncate">{ar ? row.labelAr : row.labelFr}</span>
                    </span>
                    <select
                      className="desk-control h-7 w-full px-1 text-[13px]"
                      value={currentVal}
                      onChange={(e) => onChange(row.kind, e.target.value)}
                    >
                      <option value="">{t('admin.printerPrefsSystemDefault')}</option>
                      {rowPrinters.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    {paperChoices.length > 0 ? (
                      <select
                        className="desk-control h-7 w-full px-1 text-[13px]"
                        value={paperMap[row.kind] ?? getPaperForKind(row.kind)}
                        onChange={(e) => onPaperChange(row.kind, e.target.value as PrintPageKind)}
                      >
                        {paperChoices.map((k) => (
                          <option key={k} value={k}>
                            {paperFormLabel(k, ar)}
                          </option>
                        ))}
                      </select>
                    ) : showCopies ? (
                      <span className="text-[12px] text-ink-muted">—</span>
                    ) : null}
                    {showCopies ? (
                      <input
                        type="number"
                        dir="ltr"
                        min={PRINT_COPIES_MIN}
                        max={PRINT_COPIES_MAX}
                        step={1}
                        className="desk-control h-7 w-full px-1 text-center text-[13px] tabular-nums"
                        value={copiesMap[row.kind] ?? PRINT_COPIES_MIN}
                        onChange={(e) => onCopiesChange(row.kind, e.target.value)}
                        aria-label={t('admin.printerColCopies')}
                        title={t('admin.printerCopiesHint')}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
