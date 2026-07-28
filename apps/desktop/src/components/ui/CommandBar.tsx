import type { ReactNode } from 'react';

/** Single-row toolbar — all controls share h-7 baseline. */
export function CommandBar({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return (
    <div
      className={`flex min-h-9 shrink-0 flex-wrap items-center gap-1.5 border-b border-desk bg-desk-chrome px-2 py-1 ${className}`}
    >
      {children}
    </div>
  );
}

export function CommandSep() {
  return (
    <span className="mx-0.5 h-5 w-px shrink-0 self-center bg-[var(--border-strong)]" aria-hidden />
  );
}
