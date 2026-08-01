import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'dangerOutline'
  | 'warning'
  | 'successOutline'
  | 'link';

const styles: Record<Variant, string> = {
  primary: 'btn btn-primary',
  secondary: 'btn btn-secondary',
  ghost: 'btn btn-ghost',
  danger: 'btn btn-danger',
  dangerOutline: 'btn btn-danger-outline',
  warning: 'btn btn-warning',
  successOutline: 'btn btn-success-outline',
  link: 'btn btn-secondary !px-2 !text-[11px]',
};

export function Button({
  variant = 'secondary',
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children?: ReactNode;
}) {
  return (
    <button type={type} className={`${styles[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}
