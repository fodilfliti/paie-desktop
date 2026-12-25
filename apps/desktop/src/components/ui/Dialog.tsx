import type { ReactNode } from 'react';
import { Button } from './Button';
import { Icons, type LucideIcon } from './icons';

export function Dialog({
  open,
  title,
  children,
  onClose,
  footer,
  headerActions,
  wide,
  lg,
  xl,
}: {
  open: boolean;
  title: ReactNode;
  children?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  /** Buttons shown in the title bar, before Close. */
  headerActions?: ReactNode;
  /** Wider panel for long help / guides */
  wide?: boolean;
  /** Wide panel for multi-step forms */
  lg?: boolean;
  /** Very wide panel for history tables */
  xl?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        role="dialog"
        aria-modal
        className={`w-full rounded-sm border border-strong bg-desk-raised shadow-dialog ${
          xl ? 'max-w-7xl' : lg ? 'max-w-3xl' : wide ? 'max-w-2xl' : 'max-w-md'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-desk bg-desk-header px-3 py-2">
          <h2 className="min-w-0 truncate text-sm font-semibold text-navy">{title}</h2>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerActions}
            <Button variant="ghost" icon={Icons.cancel} onClick={onClose} aria-label="Close" />
          </div>
        </div>
        <div
          className={`${xl ? 'max-h-[80vh]' : 'max-h-[70vh]'} overflow-auto px-3 py-3 text-xs text-ink`}
        >
          {children}
        </div>
        {footer != null && (
          <div className="flex justify-end gap-1.5 border-t border-desk bg-desk-chrome px-3 py-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'OK',
  cancelLabel = 'Cancel',
  danger,
  confirmIcon,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: ReactNode;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Defaults to a warning sign for danger, a check otherwise. */
  confirmIcon?: LucideIcon;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" icon={Icons.cancel} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            icon={confirmIcon ?? (danger ? Icons.danger : Icons.confirm)}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-ink-secondary">{message}</div>
    </Dialog>
  );
}
