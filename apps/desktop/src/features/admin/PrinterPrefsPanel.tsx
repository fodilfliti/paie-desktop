/**
 * Admin: default printer per report kind (local to this PC).
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Icons, useFlash } from '../../components/ui';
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

export function PrinterPrefsPanel({ embedded = false }: { embedded?: boolean }) {
  const { t, i18n } = useTranslation();
  const ar = !i18n.language?.startsWith('fr');
  const [printers, setPrinters] = useState<string[]>([]);
  const [map, setMap] = useState<PrintersByKind>(() => loadPrintersByKind());
  const [paperMap, setPaperMap] = useState<PaperByKind>(() => loadPaperByKind());
  const [loading, setLoading] = useState(false);
  const { flash } = useFlash();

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

  const onSave = () => {
    try {
      savePrintersByKind(map);
      savePaperByKind(paperMap);
      flash(t('admin.printerPrefsSaved'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  return (
    <div className={embedded ? '' : 'rounded-sm border border-strong bg-desk-raised p-4 shadow-sm'}>
      {embedded ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-ink-secondary">{t('admin.printerPrefsHint')}</p>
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
          <p className="mb-3 text-[13px] text-ink-secondary">{t('admin.printerPrefsHint')}</p>
        </>
      )}
      {loading ? (
        <p className="mb-2 text-[13px] text-ink-muted">{t('admin.printerPrefsLoading')}</p>
      ) : printers.length === 0 ? (
        <p className="mb-2 text-[13px] text-danger">{t('admin.printerPrefsEmpty')}</p>
      ) : null}
      <div className="max-h-72 space-y-1.5 overflow-auto rounded-sm border border-desk bg-desk-chrome p-2">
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
    </div>
  );
}
