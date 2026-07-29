import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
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

const SUCCESS_MS = 4000;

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
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`pointer-events-auto flex max-w-lg items-start gap-2 border px-3 py-2 text-xs shadow-menu ${
        isError
          ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-danger'
          : 'border-[var(--success)] bg-[var(--success-soft)] text-success'
      }`}
    >
      <p className="min-w-0 flex-1 font-semibold leading-snug">{text}</p>
      <button
        type="button"
        className="shrink-0 px-1 text-[11px] font-bold opacity-70 hover:opacity-100"
        aria-label="Dismiss"
        onClick={onDismiss}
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
    if (!msg || msg.tone === 'error') return;
    const timer = window.setTimeout(clear, SUCCESS_MS);
    return () => window.clearTimeout(timer);
  }, [msg, clear]);

  return (
    <FlashContext.Provider value={{ flash, clear }}>
      {children}
      {msg && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--status-h)+0.5rem)] z-[60] flex justify-center px-3">
          <Snackbar text={msg.text} tone={msg.tone} onDismiss={clear} />
        </div>
      )}
    </FlashContext.Provider>
  );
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
