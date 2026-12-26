import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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
  /** Cascade flyout, same behaviour as the navigation menu. Items inside are flat. */
  submenu?: ToolbarMenuItem[];
}

const ROW_CLASS =
  'flex w-full items-center justify-between gap-3 px-3 py-1.5 text-start text-xs text-ink hover:bg-navy hover:text-ink-on disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink';

/**
 * Dense CommandBar dropdown (Print / Export) — Windows toolbar style.
 * Items with `submenu` open a flyout on hover/click, like the navigation menu.
 */
export function ToolbarMenu({
  label,
  disabled,
  items,
  header,
  title,
  icon: TriggerIcon,
  iconOnly,
}: {
  label: string;
  disabled?: boolean;
  items: ToolbarMenuItem[];
  /** Optional controls above items (locale, bordereau). */
  header?: ReactNode;
  title?: string;
  icon?: LucideIcon;
  /** Compact trigger: icon only, label used as tooltip and aria-label. */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left?: number; right?: number } | null>(
    null,
  );
  const [openSubId, setOpenSubId] = useState<string | null>(null);
  const [flyoutPos, setFlyoutPos] = useState<{ top: number; left?: number; right?: number } | null>(
    null,
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) {
      setMenuPos(null);
      return;
    }
    const r = btnRef.current.getBoundingClientRect();
    const rtl = rootRef.current ? getComputedStyle(rootRef.current).direction === 'rtl' : true;
    const menuH = menuRef.current?.offsetHeight ?? 120;
    const pad = 8;
    let top = r.bottom + 2;
    if (top + menuH > window.innerHeight - pad) {
      top = Math.max(pad, r.top - menuH - 2);
    }
    let left = rtl ? undefined : r.left;
    let right = rtl ? window.innerWidth - r.right : undefined;
    const menuW = menuRef.current?.offsetWidth ?? 220;
    if (!rtl && left != null && left + menuW > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - pad - menuW);
    }
    if (rtl && right != null && right + menuW > window.innerWidth - pad) {
      right = Math.max(pad, window.innerWidth - pad - menuW);
    }
    setMenuPos({ top, left, right });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) {
      setOpenSubId(null);
      return;
    }
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target) ||
        flyoutRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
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

  function openFlyout(id: string, el: HTMLElement) {
    const r = el.getBoundingClientRect();
    const rtl = rootRef.current ? getComputedStyle(rootRef.current).direction === 'rtl' : true;
    setFlyoutPos(rtl ? { top: r.top, right: window.innerWidth - r.left } : { top: r.top, left: r.right });
    setOpenSubId(id);
  }

  const openItem = openSubId ? items.find((i) => i.id === openSubId) : undefined;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={btnRef}
        type="button"
        title={title ?? label}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={iconOnly ? (title ?? label) : undefined}
        className={`btn btn-secondary inline-flex items-center ${
          iconOnly ? '!min-w-9 !px-2' : 'gap-1.5 !px-2'
        } ${open ? '!border-accent !bg-control-hover' : ''}`}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
      >
        {TriggerIcon ? (
          <TriggerIcon size={ICON_SIZE.button} aria-hidden className="shrink-0" />
        ) : null}
        {iconOnly ? null : (
          <>
            {label}
            <span className="ms-1 text-[11px] opacity-70" aria-hidden>
              ▾
            </span>
          </>
        )}
      </button>
      {open && menuPos
        ? createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            right: menuPos.right,
          }}
          className="z-[60] max-h-[70vh] min-w-[220px] overflow-y-auto border border-strong bg-desk-raised py-0.5 shadow-menu"
        >
          {header != null && (
            <div className="border-b border-desk px-2 py-1.5">{header}</div>
          )}
          {items.map((item) => {
            if (item.separator) {
              return <div key={item.id} className="my-0.5 border-t border-desk" />;
            }
            const hasSub = (item.submenu?.length ?? 0) > 0;
            const subOpen = hasSub && openSubId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                aria-haspopup={hasSub ? 'menu' : undefined}
                aria-expanded={hasSub ? subOpen : undefined}
                className={`${ROW_CLASS} ${subOpen ? 'bg-navy text-ink-on' : ''}`}
                onMouseEnter={(e) => {
                  if (hasSub) openFlyout(item.id, e.currentTarget);
                  else setOpenSubId(null);
                }}
                onClick={(e) => {
                  if (item.disabled) return;
                  if (hasSub) {
                    if (subOpen) setOpenSubId(null);
                    else openFlyout(item.id, e.currentTarget);
                    return;
                  }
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
                <span className="inline-flex items-center gap-2">
                  {item.hint ? (
                    <span
                      className="shrink-0 rounded-sm border border-desk bg-control px-1 py-px font-mono text-[12px] font-semibold tracking-wide opacity-90"
                      aria-hidden
                    >
                      {item.hint}
                    </span>
                  ) : null}
                  {hasSub ? (
                    <span className="text-[12px] opacity-80 rtl:rotate-180" aria-hidden>
                      ›
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>,
            document.body,
          )
        : null}
      {open && openItem?.submenu && flyoutPos
        ? createPortal(
            <div
              ref={flyoutRef}
              role="menu"
              style={{
                position: 'fixed',
                top: flyoutPos.top,
                left: flyoutPos.left,
                right: flyoutPos.right,
              }}
              className="z-[60] max-h-[70vh] min-w-[220px] overflow-y-auto border border-strong bg-desk-raised py-0.5 shadow-menu"
            >
              {openItem.submenu.map((sub) =>
                sub.separator ? (
                  <div key={sub.id} className="my-0.5 border-t border-desk" />
                ) : (
                  <button
                    key={sub.id}
                    type="button"
                    role="menuitem"
                    disabled={sub.disabled}
                    className={ROW_CLASS}
                    onClick={() => {
                      if (sub.disabled) return;
                      sub.onClick?.();
                      setOpen(false);
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      {sub.icon ? (
                        <sub.icon size={ICON_SIZE.menu} aria-hidden className="shrink-0 opacity-80" />
                      ) : null}
                      {sub.label}
                    </span>
                    {sub.hint ? (
                      <span
                        className="shrink-0 rounded-sm border border-desk bg-control px-1 py-px font-mono text-[12px] font-semibold tracking-wide opacity-90"
                        aria-hidden
                      >
                        {sub.hint}
                      </span>
                    ) : null}
                  </button>
                ),
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
