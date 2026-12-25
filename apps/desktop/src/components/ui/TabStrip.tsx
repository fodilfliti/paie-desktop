import type { ReactNode } from 'react';
import { ICON_SIZE, type LucideIcon } from './icons';

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  icon?: LucideIcon;
}

export function TabStrip<T extends string>({
  tabs,
  value,
  onChange,
  actions,
}: {
  tabs: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  actions?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0 border-b border-desk bg-desk-chrome px-2">
      {tabs.map((t) => {
        const active = t.id === value;
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`relative inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium ${
              active
                ? 'font-semibold text-navy after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-navy'
                : 'text-ink-secondary hover:bg-control-hover hover:text-ink'
            }`}
          >
            {Icon ? <Icon size={ICON_SIZE.tab} aria-hidden className="shrink-0" /> : null}
            {t.label}
          </button>
        );
      })}
      {actions ? <div className="ms-auto flex items-center gap-1.5 py-0.5">{actions}</div> : null}
    </div>
  );
}
