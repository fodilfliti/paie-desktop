/**
 * Standalone print preview (Tauri WebviewWindow label=print).
 * Choose default printer, then print directly or open Windows options.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  clearPrintPayload,
  loadPrintPayload,
  preparePrintHtml,
  printHtmlForUser,
  type PrintPayload,
  type PrintUserMode,
} from './openDecomptePrint';
import {
  getPrinterForKind,
  listSystemPrinters,
  loadAddedPrinters,
  setPrinterForKind,
} from './printPrinterPrefs';
import {
  applyPaperForm,
  getPaperForKind,
  paperChoicesForKind,
  paperFormLabel,
  setPaperForKind,
} from './printPaperPrefs';
import { filterHtmlPages } from './printPageRange';
import {
  clampPrintCopies,
  PRINT_COPIES_MAX,
  PRINT_COPIES_MIN,
} from './printCopyPrefs';
import type { PrintPageKind } from '@paie/shared';
import { useFlash } from '../../components/ui';

async function closePrintWindow(): Promise<void> {
  try {
    if ('__TAURI_INTERNALS__' in window) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().close();
      return;
    }
  } catch {
    /* fall through */
  }
  window.close();
}

export function PrintPreviewPage() {
  const [payload, setPayload] = useState<PrintPayload | null>(null);
  const [missing, setMissing] = useState(false);
  const [overlayOn, setOverlayOn] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const { flash } = useFlash();
  const [printers, setPrinters] = useState<string[]>([]);
  const [printer, setPrinter] = useState('');
  const [printersLoading, setPrintersLoading] = useState(false);
  const [paper, setPaper] = useState<PrintPageKind | ''>('');
  const [pageRange, setPageRange] = useState('');
  const [copies, setCopies] = useState(PRINT_COPIES_MIN);
  const previewRef = useRef<HTMLIFrameElement>(null);
  const printingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const apply = (p: PrintPayload) => {
      setPayload(p);
      const savedForKind = getPrinterForKind(p.kind || '');
      const added = loadAddedPrinters();
      setPrinter(savedForKind || (added.length === 1 ? added[0]! : ''));
      setPaper(getPaperForKind(p.kind || ''));
      setCopies(clampPrintCopies(p.copies ?? PRINT_COPIES_MIN));
      document.title = '\u00A0';
      try {
        const clean = `${window.location.pathname}${window.location.hash || '#print'}`;
        window.history.replaceState({}, '', clean);
      } catch {
        /* ignore */
      }
    };
    const p = loadPrintPayload();
    if (p) {
      apply(p);
      return;
    }
    // Previous preview may still be clearing localStorage as it closes.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const again = loadPrintPayload();
      if (!again) {
        setMissing(true);
        return;
      }
      apply(again);
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const added = loadAddedPrinters();
    if (added.length > 0) {
      setPrinters(added);
      setPrintersLoading(false);
      return;
    }
    let cancelled = false;
    setPrintersLoading(true);
    void listSystemPrinters()
      .then((names) => {
        if (!cancelled) setPrinters(names);
      })
      .catch(() => {
        if (!cancelled) setPrinters([]);
      })
      .finally(() => {
        if (!cancelled) setPrintersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Report HTML with the chosen paper form (continuous / A4 / A3). */
  const formHtml = useMemo(() => {
    if (!payload) return '';
    return applyPaperForm(payload.html, payload.kind || '', paper);
  }, [payload, paper]);

  /** Filter `.page` elements when the user enters a page range like "1-5,7". */
  const filteredPages = useMemo(() => {
    return filterHtmlPages(formHtml, pageRange);
  }, [formHtml, pageRange]);

  const previewHtml = useMemo(() => {
    if (!payload) return '';
    return preparePrintHtml(filteredPages.html, {
      fr3OverlayKey: payload.fr3OverlayKey,
      overlayOn,
    });
  }, [payload, filteredPages.html, overlayOn]);

  const onPrint = useCallback(
    async (mode: PrintUserMode) => {
      if (!payload?.html || printingRef.current) return;
      if (filteredPages.error) {
        setPrintError(
          payload.locale === 'fr'
            ? `Plage de pages invalide (1–${filteredPages.totalPages}). Exemple : 1-5,7`
            : `نطاق الصفحات غير صحيح (1–${filteredPages.totalPages}). مثال: 1-5,7`,
        );
        return;
      }
      if (mode === 'direct' && !printer.trim()) {
        setPrintError(
          payload.locale === 'fr'
            ? 'Choisissez une imprimante pour imprimer directement.'
            : 'اختر طابعة للطباعة المباشرة.',
        );
        return;
      }
      printingRef.current = true;
      setPrinting(true);
      setPrintError(null);
      const kind = payload.kind || '';
      if (kind && printer.trim()) {
        setPrinterForKind(kind, printer.trim());
      }
      try {
        const ok = await printHtmlForUser(
          filteredPages.html,
          { fr3OverlayKey: payload.fr3OverlayKey, overlayOn: false },
          kind || payload.title || 'report',
          printer.trim() || null,
          mode,
          copies,
        );
        const fr = payload.locale === 'fr';
        if (!ok) {
          const text = fr ? 'Impression impossible.' : 'تعذّرت الطباعة.';
          setPrintError(text);
          flash(text, 'error');
        } else if (mode === 'direct') {
          flash(fr ? 'Document envoyé à l’imprimante.' : 'تم إرسال المستند إلى الطابعة.');
        }
      } catch (e) {
        const text = e instanceof Error ? e.message : String(e);
        setPrintError(text);
        flash(text, 'error');
      } finally {
        printingRef.current = false;
        setPrinting(false);
      }
    },
    [payload, printer, filteredPages, flash, copies],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        void onPrint('dialog');
      }
    };
    const onBeforePrint = () => {
      /* shell must stay empty; intentional prints use onPrint */
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('beforeprint', onBeforePrint, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('beforeprint', onBeforePrint, true);
    };
  }, [onPrint]);

  const onClose = useCallback(() => {
    clearPrintPayload(payload?.seq);
    void closePrintWindow();
  }, [payload?.seq]);

  const ar = payload?.locale !== 'fr';
  const canOverlay = Boolean(payload?.fr3OverlayKey);
  const hasPrinter = Boolean(printer.trim());
  const paperChoices = payload ? paperChoicesForKind(payload.kind || '') : [];

  if (missing) {
    return (
      <div className="print-shell" style={shellStyle}>
        <p style={{ padding: 24, fontFamily: 'Arial, sans-serif' }}>
          لا توجد بيانات للطباعة / Aucune donnée d’impression.
        </p>
        <button type="button" onClick={() => void closePrintWindow()} style={btnStyle}>
          إغلاق
        </button>
      </div>
    );
  }

  if (!payload) {
    return <div className="print-shell" style={shellStyle}>…</div>;
  }

  return (
    <div className="print-shell" style={shellStyle} dir={ar ? 'rtl' : 'ltr'}>
      <div className="print-toolbar no-print" style={toolbarStyle}>
        <strong style={{ fontFamily: 'Arial, sans-serif' }}>{payload.title}</strong>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {printError ? (
            <span style={{ fontFamily: 'Arial, sans-serif', fontSize: 12, color: '#fca5a5' }}>
              {printError}
            </span>
          ) : null}
          <div className="print-printer-wrap">
            <select
              className="print-printer-select"
              value={printer}
              disabled={printing || printersLoading}
              onChange={(e) => {
                setPrinter(e.target.value);
                setPrintError(null);
                const kind = payload.kind || '';
                if (kind && e.target.value.trim()) {
                  setPrinterForKind(kind, e.target.value.trim());
                }
              }}
              title={ar ? 'الطابعة' : 'Imprimante'}
              aria-label={ar ? 'الطابعة' : 'Imprimante'}
            >
              <option value="">
                {printersLoading
                  ? ar
                    ? 'جاري التحميل…'
                    : 'Chargement…'
                  : ar
                    ? 'اختر طابعة'
                    : 'Choisir une imprimante'}
              </option>
              {(printer && !printers.includes(printer) ? [printer, ...printers] : printers).map((p) => (
                <option key={p} value={p} title={p}>
                  {p}
                </option>
              ))}
            </select>
            <span className="print-printer-icon" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path
                  d="M2.5 4.25L6 7.75L9.5 4.25"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </div>
          {paperChoices.length > 0 ? (
            <div className="print-printer-wrap print-paper-wrap">
              <select
                className="print-printer-select"
                value={paper}
                disabled={printing}
                onChange={(e) => {
                  const next = e.target.value as PrintPageKind;
                  setPaper(next);
                  setPaperForKind(payload.kind || '', next);
                }}
                title={ar ? 'شكل الورق' : 'Format du papier'}
                aria-label={ar ? 'شكل الورق' : 'Format du papier'}
              >
                {paperChoices.map((k) => (
                  <option key={k} value={k}>
                    {paperFormLabel(k, ar)}
                  </option>
                ))}
              </select>
              <span className="print-printer-icon" aria-hidden="true">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M2.5 4.25L6 7.75L9.5 4.25"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>
          ) : null}
          <div
            className="print-pages-wrap"
            title={
              ar
                ? 'عدد النسخ للطباعة المباشرة. خيارات الطباعة تستخدم عدد النسخ في نافذة Windows.'
                : 'Nombre de copies pour l’impression directe. Les options Windows ont leur propre champ.'
            }
          >
            <span className="print-pages-label">{ar ? 'نسخ' : 'Copies'}</span>
            <input
              type="number"
              dir="ltr"
              min={PRINT_COPIES_MIN}
              max={PRINT_COPIES_MAX}
              step={1}
              className="print-copies-input"
              value={copies}
              disabled={printing}
              onChange={(e) => {
                setCopies(clampPrintCopies(e.target.value));
                setPrintError(null);
              }}
              aria-label={ar ? 'عدد النسخ' : 'Nombre de copies'}
            />
          </div>
          {filteredPages.totalPages > 1 ? (
            <div
              className="print-pages-wrap"
              title={
                ar
                  ? `الصفحات للطباعة (1–${filteredPages.totalPages}) مثال: 1-5,7 — اتركه فارغاً لطباعة الكل`
                  : `Pages à imprimer (1–${filteredPages.totalPages}) ex. 1-5,7 — laisser vide pour tout`
              }
            >
              <span className="print-pages-label">{ar ? 'الصفحات' : 'Pages'}</span>
              <input
                type="text"
                dir="ltr"
                className={`print-pages-input${filteredPages.error ? ' is-error' : ''}`}
                value={pageRange}
                disabled={printing}
                onChange={(e) => {
                  setPageRange(e.target.value);
                  setPrintError(null);
                }}
                placeholder={`1-${filteredPages.totalPages}`}
                aria-label={ar ? 'نطاق الصفحات' : 'Plage de pages'}
              />
              <span className="print-pages-count">
                {pageRange.trim() && !filteredPages.error
                  ? `${filteredPages.selectedCount}/${filteredPages.totalPages}`
                  : `/${filteredPages.totalPages}`}
              </span>
            </div>
          ) : null}
          {canOverlay ? (
            <button
              type="button"
              onClick={() => setOverlayOn((v) => !v)}
              style={overlayOn ? primaryBtn : btnStyle}
              title={ar ? 'إظهار مربعات حقول FR3 للمعايرة' : 'Afficher les boîtes FR3 (calibration)'}
            >
              {ar ? (overlayOn ? 'إخفاء FR3' : 'معايرة FR3') : overlayOn ? 'Masquer FR3' : 'Calibrer FR3'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void onPrint('direct')}
            style={{
              ...directBtn,
              opacity: printing || !hasPrinter ? 0.65 : 1,
              cursor: printing ? 'wait' : hasPrinter ? 'pointer' : 'not-allowed',
            }}
            disabled={printing || !hasPrinter}
            title={
              ar
                ? 'طباعة مباشرة إلى الطابعة المختارة'
                : 'Impression directe sur l’imprimante choisie'
            }
          >
            {printing
              ? ar
                ? 'جاري الإرسال…'
                : 'Envoi…'
              : ar
                ? 'طباعة مباشرة'
                : 'Imprimer maintenant'}
          </button>
          <button
            type="button"
            onClick={() => void onPrint('dialog')}
            style={{
              ...dialogBtn,
              opacity: printing ? 0.75 : 1,
              cursor: printing ? 'wait' : 'pointer',
            }}
            disabled={printing}
            title={
              ar
                ? 'خيارات الطباعة (Windows)'
                : 'Options d’impression (Windows)'
            }
          >
            {ar ? 'خيارات الطباعة…' : 'Options d’impression…'}
          </button>
          <button type="button" onClick={onClose} style={btnStyle}>
            {ar ? 'إغلاق' : 'Fermer'}
          </button>
        </div>
      </div>
      <div style={frameWrapStyle}>
        <iframe
          ref={previewRef}
          title="print-preview"
          srcDoc={previewHtml}
          style={frameStyle}
        />
      </div>
      <style>{`
        /* Shell-only if mis-printed. Reports keep FR3 @page via pageGeometryCss. */
        @page { margin: 0 !important; }
        @media print {
          .no-print, .print-toolbar { display: none !important; }
          body, #root, .print-shell { visibility: hidden !important; }
        }
        .print-printer-wrap {
          position: relative;
          display: inline-flex;
          align-items: center;
          min-width: 220px;
          max-width: 340px;
          vertical-align: middle;
        }
        .print-paper-wrap { min-width: 200px; max-width: 260px; }
        .print-printer-select {
          appearance: none;
          -webkit-appearance: none;
          -moz-appearance: none;
          box-sizing: border-box;
          width: 100%;
          height: 34px;
          margin: 0;
          padding: 0 34px 0 12px;
          border: 1px solid #64748b;
          border-radius: 4px;
          background: #fff;
          color: #0f172a;
          font-family: "Segoe UI", Arial, Tahoma, sans-serif;
          font-size: 13px;
          font-weight: 500;
          line-height: 32px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          cursor: pointer;
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
          transition: border-color 0.12s ease, box-shadow 0.12s ease, background-color 0.12s ease;
        }
        .print-shell[dir="rtl"] .print-printer-select {
          padding: 0 12px 0 34px;
        }
        .print-printer-icon {
          position: absolute;
          top: 0;
          right: 0;
          width: 34px;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #334155;
          pointer-events: none;
          border-inline-start: 1px solid #e2e8f0;
        }
        .print-shell[dir="rtl"] .print-printer-icon {
          right: auto;
          left: 0;
          border-inline-start: none;
          border-inline-end: 1px solid #e2e8f0;
        }
        .print-printer-wrap:hover .print-printer-select:not(:disabled) {
          border-color: #3b82f6;
          background: #f8fafc;
        }
        .print-printer-wrap:hover .print-printer-icon {
          color: #1d4ed8;
        }
        .print-printer-select:focus {
          outline: none;
          border-color: #2563eb;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.35);
        }
        .print-printer-select:disabled {
          opacity: 0.65;
          cursor: wait;
          background: #f1f5f9;
          color: #64748b;
        }
        .print-printer-select:disabled + .print-printer-icon {
          color: #94a3b8;
        }
        .print-printer-select option {
          color: #0f172a;
          background: #fff;
          font-weight: 500;
          font-size: 13px;
        }
        .print-printer-select option:disabled,
        .print-printer-select option[value=""] {
          color: #64748b;
          font-weight: 400;
        }
        .print-pages-wrap {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-family: "Segoe UI", Arial, Tahoma, sans-serif;
          font-size: 13px;
        }
        .print-pages-label {
          color: #e2e8f0;
          white-space: nowrap;
        }
        .print-copies-input {
          box-sizing: border-box;
          width: 52px;
          height: 34px;
          padding: 0 6px;
          border-radius: 4px;
          border: 1px solid #64748b;
          background: #fff;
          color: #0f172a;
          font-size: 13px;
          font-weight: 600;
          font-family: Consolas, monospace;
          text-align: center;
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
          outline: none;
        }
        .print-copies-input:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.35);
        }
        .print-pages-input {
          box-sizing: border-box;
          width: 90px;
          height: 34px;
          padding: 0 10px;
          border-radius: 4px;
          border: 1px solid #64748b;
          background: #fff;
          color: #0f172a;
          font-size: 13px;
          font-weight: 500;
          font-family: Consolas, monospace;
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
          outline: none;
        }
        .print-pages-input:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.35);
        }
        .print-pages-input.is-error {
          border-color: #dc2626;
          background: #fef2f2;
          color: #991b1b;
        }
        .print-pages-count {
          color: #93c5fd;
          font-family: Consolas, monospace;
          font-size: 12px;
          white-space: nowrap;
        }
      `}</style>
    </div>
  );
}

const shellStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100vh',
  margin: 0,
  background: '#fff',
};

const toolbarStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '10px 14px',
  background: '#1a1a1a',
  color: '#f5f5f5',
  flexShrink: 0,
};

const btnStyle: CSSProperties = {
  fontFamily: 'Arial, sans-serif',
  fontSize: 14,
  padding: '6px 14px',
  border: '1px solid #888',
  background: '#f0f0f0',
  color: '#111',
  cursor: 'pointer',
  borderRadius: 2,
};

const primaryBtn: CSSProperties = {
  ...btnStyle,
  background: '#2563eb',
  color: '#fff',
  borderColor: '#1d4ed8',
};

const directBtn: CSSProperties = {
  ...btnStyle,
  background: '#15803d',
  color: '#fff',
  borderColor: '#166534',
  fontWeight: 600,
};

const dialogBtn: CSSProperties = {
  ...btnStyle,
  background: '#1e3a5f',
  color: '#e2e8f0',
  borderColor: '#3b82f6',
  fontWeight: 600,
};

const frameWrapStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  display: 'flex',
  padding: '16px 20px 20px',
  background: '#fff',
  boxSizing: 'border-box',
};

const frameStyle: CSSProperties = {
  flex: 1,
  width: '100%',
  border: '1px solid #ddd',
  borderRadius: 2,
  background: '#fff',
};
