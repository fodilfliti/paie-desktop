import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ICON_SIZE, type LucideIcon } from './icons';

export interface ToolbarMenuItem {
  id: string;
  label: string;
  /** Optional right-side tag (e.g. CNAS, CCP). */
  hint?: string;
  icon?: LucideIcon;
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
  icon: TriggerIcon,
}: {
  label: string;
  disabled?: boolean;
  items: ToolbarMenuItem[];
  /** Optional controls above items (locale, bordereau). */
  header?: ReactNode;
  title?: string;
  icon?: LucideIcon;
}) {
  const [open, setOpen] = useState(false);
  const [shiftX, setShiftX] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setShiftX(0);
      return;
    }
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    let dx = 0;
    if (rect.left < pad) {
      dx = pad - rect.left;
    } else if (rect.right > window.innerWidth - pad) {
      dx = window.innerWidth - pad - rect.right;
    }
    setShiftX(dx);
  }, [open, items.length]);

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
        className={`btn btn-secondary inline-flex items-center gap-1.5 !px-2 ${open ? '!border-accent !bg-control-hover' : ''}`}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
      >
        {TriggerIcon ? (
          <TriggerIcon size={ICON_SIZE.button} aria-hidden className="shrink-0" />
        ) : null}
        {label}
        <span className="ms-1 text-[11px] opacity-70" aria-hidden>
          ▾
        </span>
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          style={shiftX ? { transform: `translateX(${shiftX}px)` } : undefined}
          className="absolute start-0 top-full z-50 mt-0.5 max-h-[70vh] min-w-[220px] overflow-y-auto border border-strong bg-desk-raised py-0.5 shadow-menu"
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
                className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-start text-xs text-ink hover:bg-navy hover:text-ink-on disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink"
                onClick={() => {
                  if (item.disabled) return;
                  item.onClick?.();
                  setOpen(false);
                }}
              >
                <span className="inline-flex items-center gap-2">
                  {item.icon ? (
                    <item.icon size={ICON_SIZE.menu} aria-hidden className="shrink-0 opacity-80" />
                  ) : null}
                  {item.label}
                </span>
                {item.hint ? (
                  <span
                    className="shrink-0 rounded-sm border border-desk bg-control px-1 py-px font-mono text-[12px] font-semibold tracking-wide opacity-90"
                    aria-hidden
                  >
                    {item.hint}
                  </span>
                ) : null}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
