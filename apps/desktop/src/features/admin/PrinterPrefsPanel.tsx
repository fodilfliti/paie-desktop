/**
 * Admin: default printer per report kind (local to this PC).
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui';
import {
  PRINT_PRINTER_KINDS,
  listSystemPrinters,
  loadPrintersByKind,
  savePrintersByKind,
  type PrintersByKind,
} from '../print/printPrinterPrefs';

export function PrinterPrefsPanel() {
  const { t, i18n } = useTranslation();
  const ar = !i18n.language?.startsWith('fr');
  const [printers, setPrinters] = useState<string[]>([]);
  const [map, setMap] = useState<PrintersByKind>(() => loadPrintersByKind());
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

  const onSave = () => {
    savePrintersByKind(map);
    setSaved(true);
  };

  return (
    <div className="border border-dashed border-desk p-2">
      <h2 className="mb-1 font-semibold">{t('admin.printerPrefsTitle')}</h2>
      <p className="mb-2 text-[11px] text-ink-secondary">{t('admin.printerPrefsHint')}</p>
      {loading ? (
        <p className="mb-2 text-[11px] text-ink-muted">{t('admin.printerPrefsLoading')}</p>
      ) : printers.length === 0 ? (
        <p className="mb-2 text-[11px] text-danger">{t('admin.printerPrefsEmpty')}</p>
      ) : null}
      <div className="max-h-64 space-y-1.5 overflow-auto rounded border border-desk bg-surface p-2">
        {PRINT_PRINTER_KINDS.map((row) => (
          <div
            key={row.kind}
            className="grid grid-cols-[1fr_minmax(10rem,14rem)] items-center gap-2"
          >
            <span className="truncate text-[11px] font-medium text-ink" title={row.kind}>
              {ar ? row.labelAr : row.labelFr}
            </span>
            <select
              className="desk-control h-7 w-full px-1 text-[11px]"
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
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant="primary" type="button" onClick={onSave}>
          {t('admin.printerPrefsSave')}
        </Button>
        {saved ? (
          <span className="text-[11px] text-success">{t('admin.printerPrefsSaved')}</span>
        ) : null}
      </div>
    </div>
  );
}
