import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface SearchableOption {
  value: string;
  label: string;
  /** Optional extra text to match against (e.g. FR name when showing AR). */
  searchText?: string;
}

function normSearch(s: string): string {
  return s
    .toLowerCase()
    .replace(/\u0640+/g, '')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function SearchableSelect({
  label,
  hint,
  error,
  className = '',
  value,
  options,
  placeholder = '—',
  searchPlaceholder = 'بحث…',
  emptyText = '—',
  disabled,
  onChange,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  value: string;
  options: readonly SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(
    null,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = normSearch(query);
    if (!q) return options;
    return options.filter((o) => normSearch(`${o.label} ${o.searchText ?? ''}`).includes(q));
  }, [options, query]);

  useEffect(() => {
    setHi(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    function updatePos() {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const spaceBelow = window.innerHeight - r.bottom - 12;
      const spaceAbove = r.top - 12;
      const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxH = Math.max(120, Math.min(260, (openUp ? spaceAbove : spaceBelow) - 44));
      const menuHeightEst = maxH + 44;
      setPos({
        top: openUp ? Math.max(8, r.top - menuHeightEst - 2) : r.bottom + 2,
        left: r.left,
        width: r.width,
        maxH,
      });
    }
    updatePos();
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    document.addEventListener('mousedown', onDocDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
      document.removeEventListener('mousedown', onDocDown);
    };
  }, [open]);

  function pick(v: string) {
    onChange(v);
    setOpen(false);
    setQuery('');
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[hi]) {
      e.preventDefault();
      pick(filtered[hi].value);
    }
  }

  return (
    <div className={`flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary ${className}`}>
      {label != null && <span className="font-medium leading-tight text-ink">{label}</span>}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setQuery('');
          setOpen((o) => !o);
        }}
        className={`desk-control flex w-full items-center justify-between gap-1 text-start${
          error ? ' !border-danger' : ''
        }`}
      >
        <span className={`truncate ${selected ? 'text-ink' : 'text-ink-muted'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="shrink-0 text-[10px] text-ink-muted">▾</span>
      </button>
      {error ? (
        <span className="text-[12px] font-medium text-danger">{error}</span>
      ) : hint != null ? (
        <span className="text-[12px] text-ink-muted">{hint}</span>
      ) : null}

      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              style={{ top: pos.top, left: pos.left, width: pos.width }}
              className="fixed z-[100] rounded-sm border border-strong bg-desk-raised shadow-dialog"
            >
              <div className="flex items-center gap-1 border-b border-desk bg-desk-chrome p-1">
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder={searchPlaceholder}
                  className="desk-control min-w-0 flex-1 !h-6 text-xs"
                />
                {value && (
                  <button
                    type="button"
                    onClick={() => pick('')}
                    title="Clear"
                    className="rounded-sm border border-desk bg-desk-raised px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink"
                  >
                    ×
                  </button>
                )}
              </div>
              <div style={{ maxHeight: pos.maxH }} className="overflow-y-auto py-0.5 text-xs">
                {filtered.length === 0 ? (
                  <div className="px-2 py-2 text-center text-ink-muted">{emptyText}</div>
                ) : (
                  filtered.map((o, idx) => {
                    const isSel = o.value === value;
                    const isHi = idx === hi;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        onMouseEnter={() => setHi(idx)}
                        onClick={() => pick(o.value)}
                        className={`block w-full truncate px-2 py-1 text-start ${
                          isSel
                            ? 'bg-[var(--accent-soft)] font-semibold text-navy'
                            : isHi
                              ? 'bg-desk-chrome text-ink'
                              : 'text-ink'
                        }`}
                      >
                        {o.label}
                      </button>
                    );
                  })
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
