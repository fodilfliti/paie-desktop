import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

const fieldClass = 'desk-control';

/** Compact control for CommandBar — fixed height, aligns with Button. */
export function ToolbarField({
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { className?: string }) {
  return <input className={`${fieldClass} shrink-0 ${className}`} {...rest} />;
}

export function ToolbarSelect({
  className = '',
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { className?: string; children?: ReactNode }) {
  return (
    <select className={`${fieldClass} shrink-0 ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function TextField({
  label,
  hint,
  error,
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary ${className}`}>
      {label != null && <span className="font-medium leading-tight text-ink">{label}</span>}
      <input className={`${fieldClass}${error ? ' !border-danger' : ''}`} {...rest} />
      {error ? (
        <span className="text-[10px] font-medium text-danger">{error}</span>
      ) : hint ? (
        <span className="text-[10px] text-ink-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function Select({
  label,
  hint,
  error,
  className = '',
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary ${className}`}>
      {label != null && <span className="font-medium leading-tight text-ink">{label}</span>}
      <select className={`${fieldClass}${error ? ' !border-danger' : ''}`} {...rest}>
        {children}
      </select>
      {error ? (
        <span className="text-[10px] font-medium text-danger">{error}</span>
      ) : hint != null ? (
        <span className="text-[10px] text-ink-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function Checkbox({
  label,
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode }) {
  return (
    <label className={`inline-flex items-center gap-1.5 text-xs font-medium text-ink ${className}`}>
      <input
        type="checkbox"
        className="size-3.5 rounded-sm border border-strong accent-[var(--accent)]"
        {...rest}
      />
      {label}
    </label>
  );
}

/** Inline success / error line for CommandBar (same height as buttons). */
export function StatusMsg({
  children,
  tone = 'ok',
  className = '',
}: {
  children?: ReactNode;
  tone?: 'ok' | 'error';
  className?: string;
}) {
  if (children == null || children === '') return null;
  return (
    <span
      className={`ms-auto inline-flex h-7 max-w-[280px] items-center truncate text-[11px] font-semibold ${
        tone === 'error' ? 'text-danger' : 'text-success'
      } ${className}`}
      title={typeof children === 'string' ? children : undefined}
    >
      {children}
    </span>
  );
}

/** Light phone check: digits, spaces, + ; 8–15 digits. Empty = ok. */
export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (!value.trim()) return true;
  return digits.length >= 8 && digits.length <= 15;
}

export function isNonEmpty(value: string | null | undefined): boolean {
  return !!value && value.trim().length > 0;
}
