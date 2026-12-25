import type { ReactNode } from 'react';

export function SplitPane({
  master,
  detail,
  masterWidth = '42%',
}: {
  master: ReactNode;
  detail: ReactNode;
  masterWidth?: string;
}) {
  return (
    <div className="flex h-full min-h-0 gap-2">
      <div
        className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-sm border border-strong bg-desk-raised"
        style={{ width: masterWidth, maxWidth: '50%' }}
      >
        {master}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-sm border border-strong bg-desk-sunken">
        {detail}
      </div>
    </div>
  );
}
