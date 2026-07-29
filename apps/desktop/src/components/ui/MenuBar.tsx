import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface MenuAction {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  separator?: boolean;
  /** Current choice (e.g. active language). */
  selected?: boolean;
  onClick?: () => void;
}

export interface MenuGroup {
  id: string;
  label: string;
  items: MenuAction[];
}

export function MenuBar({ menus }: { menus: MenuGroup[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpenId(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenId(null);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="relative flex h-7 shrink-0 items-stretch border-b border-desk bg-menubar px-1 text-xs font-medium text-ink"
      role="menubar"
    >
      {menus.map((m) => {
        const open = openId === m.id;
        /** Checkmarks only for choice menus (e.g. language) — not every dropdown. */
        const showChecks = m.items.some((item) => item.selected);
        return (
          <div key={m.id} className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="true"
              aria-expanded={open}
              className={`h-full rounded-sm px-2.5 text-ink hover:bg-control-hover ${
                open ? 'bg-navy text-ink-on hover:bg-navy-soft' : ''
              }`}
              onClick={() => setOpenId(open ? null : m.id)}
              onMouseEnter={() => {
                if (openId) setOpenId(m.id);
              }}
            >
              {m.label}
            </button>
            {open && (
              <div
                role="menu"
                className="absolute start-0 top-full z-40 min-w-[220px] border border-strong bg-desk-raised py-0.5 shadow-menu"
              >
                {m.items.map((item) =>
                  item.separator ? (
                    <div key={item.id} className="my-0.5 border-t border-desk" />
                  ) : (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      aria-checked={item.selected || undefined}
                      className={`flex w-full items-center justify-between gap-4 px-3 py-1.5 text-start hover:bg-navy hover:text-ink-on disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink ${
                        item.selected
                          ? 'bg-navy-softBg font-semibold text-navy'
                          : 'text-ink'
                      }`}
                      onClick={() => {
                        if (item.disabled) return;
                        item.onClick?.();
                        setOpenId(null);
                      }}
                    >
                      <span className="inline-flex items-center gap-2">
                        {showChecks &&
                          (item.selected ? (
                            <span className="text-[10px] text-navy" aria-hidden>
                              ✓
                            </span>
                          ) : (
                            <span className="inline-block w-2.5" aria-hidden />
                          ))}
                        {item.label}
                      </span>
                      {item.hint && (
                        <span className="text-[10px] opacity-70">{item.hint}</span>
                      )}
                    </button>
                  ),
                )}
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
    <div className="flex h-9 shrink-0 items-center gap-2 border-b border-strong bg-titlebar px-2 text-titlebar">
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold text-titlebar">{title}</div>
        {subtitle != null && (
          <div className="truncate text-[10px] text-white/75">{subtitle}</div>
        )}
      </div>
      {trailing}
    </div>
  );
}
