/**
 * Standalone print preview (Tauri WebviewWindow label=print).
 * Prints via about:blank iframe so the dialog does not show localhost/?print=…
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  clearPrintPayload,
  loadPrintPayload,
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

function printHtmlClean(html: string): void {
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
  doc.write(html);
  doc.close();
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
      // Delay removal so the print spooler can read the document
      setTimeout(cleanup, 1000);
    }
  };
  if (doc.readyState === 'complete') setTimeout(run, 50);
  else frame.onload = () => setTimeout(run, 50);
}

export function PrintPreviewPage() {
  const [payload, setPayload] = useState<PrintPayload | null>(null);
  const [missing, setMissing] = useState(false);
  const previewRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const p = loadPrintPayload();
    if (!p) {
      setMissing(true);
      return;
    }
    setPayload(p);
    // Short title — reduces what appears in print header if headers are on
    document.title = p.locale === 'fr' ? 'Détail du compte' : 'تفصيل الحساب';
    // Drop ?print= from the address bar (preview window only)
    try {
      const clean = `${window.location.pathname}${window.location.hash || '#print'}`;
      window.history.replaceState({}, '', clean);
    } catch {
      /* ignore */
    }
  }, []);

  const onPrint = useCallback(() => {
    if (payload?.html) {
      printHtmlClean(payload.html);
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
      <div className="print-toolbar" style={toolbarStyle}>
        <strong style={{ fontFamily: 'Arial, sans-serif' }}>{payload.title}</strong>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onPrint} style={primaryBtn}>
            {ar ? 'طباعة' : 'Imprimer'}
          </button>
          <button type="button" onClick={onClose} style={btnStyle}>
            {ar ? 'إغلاق' : 'Fermer'}
          </button>
        </div>
      </div>
      <iframe
        ref={previewRef}
        title="print-preview"
        srcDoc={payload.html}
        style={frameStyle}
      />
      <style>{`
        @media print {
          .print-toolbar { display: none !important; }
          body * { visibility: hidden !important; }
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
  background: '#e8e8e8',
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

const frameStyle: CSSProperties = {
  flex: 1,
  width: '100%',
  border: 0,
  background: '#fff',
};
