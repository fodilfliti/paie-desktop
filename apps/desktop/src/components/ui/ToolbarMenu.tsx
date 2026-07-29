import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface ToolbarMenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  separator?: boolean;
  onClick?: () => void;
}

/**
 * Dense CommandBar dropdown (Print / Export) — Windows toolbar style.
 */
export function ToolbarMenu({
  label,
  disabled,
  items,
  header,
  title,
}: {
  label: string;
  disabled?: boolean;
  items: ToolbarMenuItem[];
  /** Optional controls above items (locale, bordereau). */
  header?: ReactNode;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        title={title ?? label}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`btn btn-secondary !h-7 !px-2 ${open ? '!border-accent !bg-control-hover' : ''}`}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
      >
        {label}
        <span className="ms-1 text-[9px] opacity-70" aria-hidden>
          ▾
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute start-0 top-full z-50 mt-0.5 min-w-[220px] border border-strong bg-desk-raised py-0.5 shadow-menu"
        >
          {header != null && (
            <div className="border-b border-desk px-2 py-1.5">{header}</div>
          )}
          {items.map((item) =>
            item.separator ? (
              <div key={item.id} className="my-0.5 border-t border-desk" />
            ) : (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className="flex w-full items-center px-3 py-1.5 text-start text-xs text-ink hover:bg-navy hover:text-ink-on disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink"
                onClick={() => {
                  if (item.disabled) return;
                  item.onClick?.();
                  setOpen(false);
                }}
              >
                {item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
