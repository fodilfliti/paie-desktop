import type { ReactNode } from 'react';

/** White settings card: title on the start, quick actions on the end, one-line hint. */
export function Section({
  title,
  hint,
  actions,
  danger = false,
  className = '',
  children,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  actions?: ReactNode;
  danger?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={`rounded-sm border border-strong bg-desk-raised p-4 shadow-sm ${className}`}>
      {title || actions ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          {title ? (
            <h2 className={`text-sm font-semibold ${danger ? 'text-danger' : 'text-navy'}`}>{title}</h2>
          ) : (
            <span />
          )}
          {actions ? <div className="flex flex-wrap items-center gap-1.5">{actions}</div> : null}
        </div>
      ) : null}
      {hint ? <p className="mb-3 text-[13px] text-ink-secondary">{hint}</p> : null}
      {children}
    </section>
  );
}
