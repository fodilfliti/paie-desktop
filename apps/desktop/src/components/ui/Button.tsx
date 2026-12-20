import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { DIRECTIONAL_ICONS, ICON_SIZE, type LucideIcon } from './icons';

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
  link: 'btn btn-secondary !px-2 !text-[13px]',
};

export function Button({
  variant = 'secondary',
  className = '',
  children,
  type = 'button',
  icon: Icon,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <button
      type={type}
      className={`${styles[variant]} ${Icon ? 'inline-flex items-center gap-1.5' : ''} ${className}`}
      {...rest}
    >
      {Icon ? (
        <Icon
          size={ICON_SIZE.button}
          aria-hidden
          className={`shrink-0 ${DIRECTIONAL_ICONS.has(Icon) ? 'rtl:-scale-x-100' : ''}`}
        />
      ) : null}
      {children}
    </button>
  );
}
