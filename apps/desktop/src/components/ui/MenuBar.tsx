import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ICON_SIZE, type LucideIcon } from './icons';

export interface MenuAction {
  id: string;
  label: string;
  hint?: string;
  icon?: LucideIcon;
  disabled?: boolean;
  separator?: boolean;
  /** Current choice (e.g. active language). */
  selected?: boolean;
  onClick?: () => void;
  /** Win32-style cascade flyout. */
  submenu?: MenuAction[];
}

export interface MenuGroup {
  id: string;
  label: string;
  icon?: LucideIcon;
  items: MenuAction[];
  /** Direct action when the group has no dropdown items (e.g. Home). */
  onClick?: () => void;
}

function MenuItemRow({
  item,
  showChecks,
  openSubId,
  setOpenSubId,
  onCloseAll,
}: {
  item: MenuAction;
  showChecks: boolean;
  openSubId: string | null;
  setOpenSubId: (id: string | null) => void;
  onCloseAll: () => void;
}) {
  const hasSub = (item.submenu?.length ?? 0) > 0;
  const subOpen = openSubId === item.id;
  const [openNestedId, setOpenNestedId] = useState<string | null>(null);
  const [flipFlyout, setFlipFlyout] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!subOpen) setOpenNestedId(null);
  }, [subOpen]);

  useLayoutEffect(() => {
    if (!subOpen) {
      setFlipFlyout(false);
      return;
    }
    const row = rowRef.current;
    const flyout = flyoutRef.current;
    if (!row || !flyout) return;
    const rowBox = row.getBoundingClientRect();
    const flyoutW = flyout.offsetWidth;
    const pad = 8;
    const rtl = getComputedStyle(row).direction === 'rtl';
    const spaceTowardStart = rtl ? rowBox.left : window.innerWidth - rowBox.right;
    const spaceTowardEnd = rtl ? window.innerWidth - rowBox.right : rowBox.left;
    setFlipFlyout(spaceTowardStart < flyoutW + pad && spaceTowardEnd > spaceTowardStart);
  }, [subOpen, item.submenu?.length]);

  if (item.separator) {
    return <div key={item.id} className="my-0.5 border-t border-desk" />;
  }

  return (
    <div
      ref={rowRef}
      key={item.id}
      className="relative"
      onMouseEnter={() => {
        if (hasSub) setOpenSubId(item.id);
        else setOpenSubId(null);
      }}
    >
      <button
        type="button"
        role="menuitem"
        disabled={item.disabled}
        aria-haspopup={hasSub ? 'true' : undefined}
        aria-expanded={hasSub ? subOpen : undefined}
        aria-checked={item.selected || undefined}
        className={`flex w-full items-center justify-between gap-4 px-3 py-1.5 text-start hover:bg-navy hover:text-ink-on disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink ${
          item.selected || subOpen
            ? 'bg-navy-softBg font-semibold text-navy'
            : 'text-ink'
        }`}
        onClick={() => {
          if (item.disabled) return;
          if (hasSub) {
            setOpenSubId(subOpen ? null : item.id);
            return;
          }
          item.onClick?.();
          onCloseAll();
        }}
      >
        <span className="inline-flex items-center gap-2">
          {showChecks &&
            (item.selected ? (
              <span className="text-[12px] text-navy" aria-hidden>
                ✓
              </span>
            ) : (
                <span className="inline-block w-2.5" aria-hidden />
            ))}
          {item.icon ? (
            <item.icon size={ICON_SIZE.menu} aria-hidden className="shrink-0 opacity-80" />
          ) : null}
          {item.label}
        </span>
        <span className="inline-flex items-center gap-2">
          {item.hint && (
            <span
              className="shrink-0 rounded-sm border border-desk bg-control px-1 py-px font-mono text-[12px] font-semibold tracking-wide opacity-90"
              aria-hidden
            >
              {item.hint}
            </span>
          )}
          {hasSub && (
            <span className="text-[12px] opacity-80 rtl:rotate-180" aria-hidden>
              ›
            </span>
          )}
        </span>
      </button>
      {hasSub && subOpen && item.submenu && (
        <div
          ref={flyoutRef}
          role="menu"
          className={`absolute top-0 z-50 min-w-[220px] border border-strong bg-desk-raised py-0.5 shadow-menu ${
            flipFlyout ? 'end-[100%]' : 'start-[100%]'
          }`}
        >
          {item.submenu.map((sub) => (
            <MenuItemRow
              key={sub.id}
              item={sub}
              showChecks={false}
              openSubId={openNestedId}
              setOpenSubId={setOpenNestedId}
              onCloseAll={onCloseAll}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function MenuBar({ menus }: { menus: MenuGroup[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [openSubId, setOpenSubId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpenId(null);
        setOpenSubId(null);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenId(null);
        setOpenSubId(null);
      }
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  function closeAll() {
    setOpenId(null);
    setOpenSubId(null);
  }

  return (
    <div
      ref={rootRef}
      className="relative flex h-7 shrink-0 items-stretch border-b border-desk bg-menubar px-1 text-xs font-medium text-ink"
      role="menubar"
    >
      {menus.map((m) => {
        const direct = !!m.onClick && m.items.length === 0;
        const open = !direct && openId === m.id;
        /** Checkmarks only for choice menus (e.g. language) — not every dropdown. */
        const showChecks = m.items.some((item) => item.selected);
        return (
          <div key={m.id} className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup={direct ? undefined : 'true'}
              aria-expanded={direct ? undefined : open}
              className={`inline-flex h-full items-center gap-1.5 rounded-sm px-2.5 text-ink hover:bg-control-hover ${
                open ? 'bg-navy text-ink-on hover:bg-navy-soft' : ''
              }`}
              onClick={() => {
                if (direct) {
                  closeAll();
                  m.onClick?.();
                  return;
                }
                setOpenSubId(null);
                setOpenId(open ? null : m.id);
              }}
              onMouseEnter={() => {
                if (openId) {
                  setOpenSubId(null);
                  setOpenId(direct ? null : m.id);
                }
              }}
            >
              {m.icon ? <m.icon size={ICON_SIZE.menu} aria-hidden className="shrink-0" /> : null}
              {m.label}
            </button>
            {open && (
              <div
                role="menu"
                className="absolute start-0 top-full z-40 min-w-[220px] border border-strong bg-desk-raised py-0.5 shadow-menu"
              >
                {m.items.map((item) => (
                  <MenuItemRow
                    key={item.id}
                    item={item}
                    showChecks={showChecks}
                    openSubId={openSubId}
                    setOpenSubId={setOpenSubId}
                    onCloseAll={closeAll}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function AppTitleBar({
  title,
  subtitle,
  trailing,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 border-b-2 border-b-[var(--titlebar-accent)] bg-titlebar px-2 text-titlebar">
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold text-titlebar">{title}</div>
        {subtitle != null && (
          <div className="truncate text-[12px] text-white/75">{subtitle}</div>
        )}
      </div>
      {trailing}
    </div>
  );
}
