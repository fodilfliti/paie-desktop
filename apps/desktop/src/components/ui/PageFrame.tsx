import type { ReactNode } from 'react';

export function PageFrame({
  title,
  subtitle,
  command,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  command?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-desk bg-desk-header px-3 py-1.5">
        <h1 className="text-sm font-semibold leading-tight text-navy">{title}</h1>
        {subtitle != null && (
          <p className="text-[11px] leading-snug text-ink-secondary">{subtitle}</p>
        )}
      </header>
      {command}
      {/* Inset from window edges so grids/forms don't touch chrome */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-desk p-2">{children}</div>
    </div>
  );
}
