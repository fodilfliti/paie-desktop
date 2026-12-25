import type { ReactNode } from 'react';

export function InfoCard({
  title,
  actions,
  children,
  className = '',
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`overflow-hidden rounded-sm border border-strong bg-desk-raised ${className}`}>
      {title != null ? (
        <div className="flex items-center justify-between gap-2 border-b border-strong bg-desk-header px-2 py-1.5">
          <h3 className="text-[13px] font-bold text-navy">{title}</h3>
          {actions ? <div className="flex flex-wrap justify-end gap-1">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function InfoRows({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-[var(--border)]">{children}</div>;
}

export function InfoRow({
  label,
  value,
  mono,
  emphasize,
  hideEmpty,
}: {
  label: ReactNode;
  value: ReactNode;
  mono?: boolean;
  emphasize?: boolean;
  hideEmpty?: boolean;
}) {
  const empty =
    value == null ||
    value === '' ||
    value === '—' ||
    (typeof value === 'string' && value.trim() === '');
  if (hideEmpty && empty) return null;
  return (
    <div className="grid grid-cols-[minmax(7.25rem,42%)_1fr] items-stretch">
      <div className="border-e border-strong bg-desk-header px-2 py-1.5 text-[12px] font-semibold leading-snug text-ink-secondary">
        {label}
      </div>
      <div
        className={`min-w-0 break-words bg-desk-raised px-2 py-1.5 text-[13px] font-bold leading-snug ${
          emphasize ? 'text-navy' : 'text-ink'
        } ${mono ? 'font-mono' : ''}`}
      >
        {empty ? '—' : value}
      </div>
    </div>
  );
}
