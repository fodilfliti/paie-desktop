import type { ReactNode } from 'react';

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
}

export function TabStrip<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex shrink-0 gap-0 border-b border-desk bg-desk-chrome px-2">
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`relative h-8 px-3 text-xs font-medium ${
              active
                ? 'font-semibold text-navy after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-navy'
                : 'text-ink-secondary hover:bg-control-hover hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
