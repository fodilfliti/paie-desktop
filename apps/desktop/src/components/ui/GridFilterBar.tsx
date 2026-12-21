import type { ReactNode } from 'react';
import { ICON_SIZE, Icons } from './icons';

/**
 * Row filters attached to the top of a DataGrid (search, type, payment method…).
 * Page CommandBar keeps period/actions; this strip only narrows the visible rows.
 */
export function GridFilterBar({ children }: { children?: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-strong bg-desk-chrome px-2 py-1.5">
      {children}
    </div>
  );
}

export function FilterSearch({
  value,
  onChange,
  placeholder,
  className = '',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const SearchIcon = Icons.search;
  const ClearIcon = Icons.cancel;
  return (
    <div className={`relative min-w-[200px] max-w-[340px] flex-1 ${className}`}>
      <SearchIcon
        size={ICON_SIZE.button}
        className="pointer-events-none absolute start-2 top-1/2 -translate-y-1/2 text-ink-muted"
        aria-hidden
      />
      <input
        type="search"
        className="desk-control w-full !ps-7 !pe-7"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            onChange('');
          }
        }}
      />
      {value ? (
        <button
          type="button"
          className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-ink-muted hover:bg-[var(--control-hover)] hover:text-ink"
          onClick={() => onChange('')}
          aria-label="clear"
        >
          <ClearIcon size={12} />
        </button>
      ) : null}
    </div>
  );
}

export interface SegmentOption<V extends string> {
  value: V;
  label: ReactNode;
  title?: string;
}

/** One-click choice group (replaces a dropdown when there are ≤ 5 options). */
export function SegmentedFilter<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: ReactNode;
  value: V;
  options: readonly SegmentOption<V>[];
  onChange: (v: V) => void;
}) {
  return (
    <div className="inline-flex shrink-0 items-center gap-1.5">
      {label ? <span className="text-[12px] font-semibold text-ink-muted">{label}</span> : null}
      <div role="radiogroup" className="inline-flex overflow-hidden rounded-sm border border-strong">
        {options.map((o, i) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={o.title}
              onClick={() => onChange(o.value)}
              className={`h-7 whitespace-nowrap px-2.5 text-[13px] transition-colors ${
                i > 0 ? 'border-s border-strong' : ''
              } ${
                active
                  ? 'bg-[var(--accent)] font-semibold text-[var(--text-on-accent)]'
                  : 'bg-desk-raised text-ink hover:bg-[var(--control-hover)]'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Visible / total rows, pushed to the end of the strip. */
export function FilterCount({
  shown,
  total,
  label,
}: {
  shown: number;
  total: number;
  label?: ReactNode;
}) {
  return (
    <span className="ms-auto me-2 inline-flex h-7 shrink-0 items-center gap-1 rounded-sm border border-strong bg-desk-raised px-2.5 text-[13px] font-semibold tabular-nums text-ink">
      {label ? <span className="text-ink-secondary">{label}:</span> : null}
      <strong className="font-bold text-navy">{shown}</strong>
      {shown !== total ? <span className="font-semibold text-ink-secondary">/ {total}</span> : ''}
    </span>
  );
}
