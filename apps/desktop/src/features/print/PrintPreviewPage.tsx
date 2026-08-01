/**
 * Standalone print preview (Tauri WebviewWindow label=print).
 * Prints via about:blank iframe so headers do not show localhost/#print.
 * Optional FR3 field overlay for calibration (P0 reports).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  clearPrintPayload,
  loadPrintPayload,
  preparePrintHtml,
  type PrintPayload,
} from './openDecomptePrint';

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

function printHtmlClean(html: string, fr3OverlayKey?: string | null): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText =
    'position:fixed;inset:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(frame);
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) {
    frame.remove();
    window.print();
    return;
  }
  doc.open();
  // Never print with overlay on
  doc.write(preparePrintHtml(html, { fr3OverlayKey, overlayOn: false }));
  doc.close();
  try {
    doc.title = '';
  } catch {
    /* ignore */
  }
  const cleanup = () => {
    try {
      frame.remove();
    } catch {
      /* ignore */
    }
  };
  const run = () => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(cleanup, 1000);
    }
  };
  if (doc.readyState === 'complete') setTimeout(run, 50);
  else frame.onload = () => setTimeout(run, 50);
}

export function PrintPreviewPage() {
  const [payload, setPayload] = useState<PrintPayload | null>(null);
  const [missing, setMissing] = useState(false);
  const [overlayOn, setOverlayOn] = useState(false);
  const previewRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const p = loadPrintPayload();
    if (!p) {
      setMissing(true);
      return;
    }
    setPayload(p);
    // Empty title — Ctrl+P on this shell must not print "تفصيل الحساب"
    document.title = '\u00A0';
    try {
      const clean = `${window.location.pathname}${window.location.hash || '#print'}`;
      window.history.replaceState({}, '', clean);
    } catch {
      /* ignore */
    }
  }, []);

  const previewHtml = useMemo(() => {
    if (!payload) return '';
    return preparePrintHtml(payload.html, {
      fr3OverlayKey: payload.fr3OverlayKey,
      overlayOn,
    });
  }, [payload, overlayOn]);

  const onPrint = useCallback(() => {
    if (payload?.html) {
      printHtmlClean(payload.html, payload.fr3OverlayKey);
      return;
    }
    const win = previewRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  }, [payload]);

  const onClose = useCallback(() => {
    clearPrintPayload();
    void closePrintWindow();
  }, []);

  const ar = payload?.locale !== 'fr';
  const canOverlay = Boolean(payload?.fr3OverlayKey);

  if (missing) {
    return (
      <div style={shellStyle}>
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
    return <div style={shellStyle}>…</div>;
  }

  return (
    <div style={shellStyle} dir={ar ? 'rtl' : 'ltr'}>
      <div className="print-toolbar no-print" style={toolbarStyle}>
        <strong style={{ fontFamily: 'Arial, sans-serif' }}>{payload.title}</strong>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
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
          <button type="button" onClick={onPrint} style={primaryBtn}>
            {ar ? 'طباعة' : 'Imprimer'}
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
        @media print {
          .no-print, .print-toolbar { display: none !important; }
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

/** White frame with inset so content is not flush to the window edge. */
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
