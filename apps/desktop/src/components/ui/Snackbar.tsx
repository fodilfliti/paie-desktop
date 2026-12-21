import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';

export type FlashTone = 'ok' | 'error';

interface FlashState {
  id: number;
  text: string;
  tone: FlashTone;
}

interface FlashApi {
  flash: (text: string, tone?: FlashTone) => void;
  clear: () => void;
}

const FlashContext = createContext<FlashApi | null>(null);

/** All tones auto-clear so sticky sync errors do not block later messages. */
const AUTO_DISMISS_MS = 4000;
const SWIPE_DISMISS_PX = 48;

/** Windows-style snackbar above the status bar. */
export function Snackbar({
  text,
  tone,
  onDismiss,
}: {
  text: string;
  tone: FlashTone;
  onDismiss: () => void;
}) {
  const isError = tone === 'error';
  const startY = useRef<number | null>(null);
  const [offsetY, setOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    startY.current = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (startY.current == null) return;
    const dy = Math.max(0, e.clientY - startY.current);
    setOffsetY(dy);
  }

  function endDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if (startY.current == null) return;
    const dy = Math.max(0, e.clientY - startY.current);
    startY.current = null;
    setDragging(false);
    if (dy >= SWIPE_DISMISS_PX) {
      setOffsetY(0);
      onDismiss();
      return;
    }
    setOffsetY(0);
  }

  return (
    <div
      role={isError ? 'alert' : 'status'}
      tabIndex={0}
      onClick={onDismiss}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onDismiss();
        }
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      style={{
        transform: offsetY ? `translateY(${offsetY}px)` : undefined,
        opacity: offsetY ? Math.max(0.35, 1 - offsetY / 120) : undefined,
        transition: dragging ? 'none' : 'transform 120ms ease, opacity 120ms ease',
        touchAction: 'none',
        cursor: 'pointer',
      }}
      className={`pointer-events-auto flex max-w-lg select-none items-start gap-2 border px-3 py-2 text-xs shadow-menu ${
        isError
          ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-danger'
          : 'border-[var(--success)] bg-[var(--success-soft)] text-success'
      }`}
      title="Dismiss"
    >
      <p className="min-w-0 flex-1 font-semibold leading-snug">{text}</p>
      <button
        type="button"
        className="shrink-0 px-1 text-[13px] font-bold opacity-70 hover:opacity-100"
        aria-label="Dismiss"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
      >
        ×
      </button>
    </div>
  );
}

export function FlashProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<FlashState | null>(null);

  const clear = useCallback(() => setMsg(null), []);

  const flash = useCallback((text: string, tone: FlashTone = 'ok') => {
    setMsg({ id: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    if (!msg) return;
    const timer = window.setTimeout(clear, AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [msg, clear]);

  // Safety net: any save/print/export failure that no page caught still reaches the user.
  useEffect(() => {
    function onRejection(e: PromiseRejectionEvent) {
      const r = e.reason;
      if (r instanceof DOMException && r.name === 'AbortError') return;
      const text = r instanceof Error ? r.message : typeof r === 'string' ? r : '';
      if (text) flash(text, 'error');
    }
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, [flash]);

  return (
    <FlashContext.Provider value={{ flash, clear }}>
      {children}
      {msg && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--status-h)+0.5rem)] z-[60] flex justify-center px-3">
          <Snackbar key={msg.id} text={msg.text} tone={msg.tone} onDismiss={clear} />
        </div>
      )}
    </FlashContext.Provider>
  );
}

/**
 * Drop-in for pages written as `setMsg(text); setMsgTone(tone)`: every call reaches the snackbar,
 * even when the same text repeats. The tone sticks between calls like the old state did.
 */
export function useFlashMsg(): {
  setMsg: (text: string) => void;
  setMsgTone: (tone: FlashTone) => void;
} {
  const { flash } = useFlash();
  const pending = useRef<{ text: string; tone: FlashTone; queued: boolean }>({
    text: '',
    tone: 'ok',
    queued: false,
  });
  const schedule = useCallback(() => {
    if (pending.current.queued) return;
    pending.current.queued = true;
    queueMicrotask(() => {
      const p = pending.current;
      p.queued = false;
      if (p.text) flash(p.text, p.tone);
      p.text = '';
    });
  }, [flash]);
  const setMsg = useCallback(
    (text: string) => {
      pending.current.text = text;
      schedule();
    },
    [schedule],
  );
  const setMsgTone = useCallback(
    (tone: FlashTone) => {
      pending.current.tone = tone;
      schedule();
    },
    [schedule],
  );
  return { setMsg, setMsgTone };
}

export function useFlash(): FlashApi {
  const ctx = useContext(FlashContext);
  if (!ctx) {
    return {
      flash: (text, tone = 'ok') => {
        console.info(`[flash:${tone}]`, text);
      },
      clear: () => undefined,
    };
  }
  return ctx;
}
