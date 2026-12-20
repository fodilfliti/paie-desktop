/**
 * Admin: default printer per report kind (local to this PC).
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Icons } from '../../components/ui';
import {
  PRINT_PRINTER_KINDS,
  listSystemPrinters,
  loadPrintersByKind,
  savePrintersByKind,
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
import type { PrintPageKind } from '@paie/shared';

export function PrinterPrefsPanel() {
  const { t, i18n } = useTranslation();
  const ar = !i18n.language?.startsWith('fr');
  const [printers, setPrinters] = useState<string[]>([]);
  const [map, setMap] = useState<PrintersByKind>(() => loadPrintersByKind());
  const [paperMap, setPaperMap] = useState<PaperByKind>(() => loadPaperByKind());
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void listSystemPrinters()
      .then((names) => {
        if (!cancelled) setPrinters(names);
      })
      .catch(() => {
        if (!cancelled) setPrinters([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onChange = (kind: string, value: string) => {
    setSaved(false);
    setMap((prev) => {
      const next = { ...prev };
      if (value.trim()) next[kind] = value.trim();
      else delete next[kind];
      return next;
    });
  };

  const onPaperChange = (kind: string, value: PrintPageKind) => {
    setSaved(false);
    setPaperMap((prev) => ({ ...prev, [kind]: value }));
  };

  const onSave = () => {
    savePrintersByKind(map);
    savePaperByKind(paperMap);
    setSaved(true);
  };

  return (
    <div className="border border-dashed border-desk p-2">
      <h2 className="mb-1 font-semibold">{t('admin.printerPrefsTitle')}</h2>
      <p className="mb-2 text-[13px] text-ink-secondary">{t('admin.printerPrefsHint')}</p>
      {loading ? (
        <p className="mb-2 text-[13px] text-ink-muted">{t('admin.printerPrefsLoading')}</p>
      ) : printers.length === 0 ? (
        <p className="mb-2 text-[13px] text-danger">{t('admin.printerPrefsEmpty')}</p>
      ) : null}
      <div className="max-h-64 space-y-1.5 overflow-auto rounded border border-desk bg-surface p-2">
        {PRINT_PRINTER_KINDS.map((row) => {
          const paperChoices = paperChoicesForKind(row.kind);
          return (
            <div
              key={row.kind}
              className={
                paperChoices.length > 0
                  ? 'grid grid-cols-[1fr_minmax(10rem,14rem)_minmax(9rem,13rem)] items-center gap-2'
                  : 'grid grid-cols-[1fr_minmax(10rem,14rem)] items-center gap-2'
              }
            >
              <span className="truncate text-[13px] font-medium text-ink" title={row.kind}>
                {ar ? row.labelAr : row.labelFr}
              </span>
              <select
                className="desk-control h-7 w-full px-1 text-[13px]"
                value={map[row.kind] ?? ''}
                disabled={loading}
                onChange={(e) => onChange(row.kind, e.target.value)}
              >
                <option value="">{t('admin.printerPrefsSystemDefault')}</option>
                {printers.map((p) => (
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
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button icon={Icons.save} variant="primary" type="button" onClick={onSave}>
          {t('admin.printerPrefsSave')}
        </Button>
        {saved ? (
          <span className="text-[13px] text-success">{t('admin.printerPrefsSaved')}</span>
        ) : null}
      </div>
    </div>
  );
}
