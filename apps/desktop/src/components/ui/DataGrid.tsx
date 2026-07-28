import type { ReactNode, MouseEvent } from 'react';

export interface DataGridColumn<T> {
  key: string;
  header: ReactNode;
  width?: string;
  className?: string;
  /** Stop row select when clicking cell (e.g. action buttons). */
  stopRowClick?: boolean;
  cell: (row: T) => ReactNode;
}

export function DataGrid<T extends { id: string }>({
  columns,
  rows,
  selectedId,
  onSelect,
  empty = '—',
  framed = true,
}: {
  columns: DataGridColumn<T>[];
  rows: T[];
  selectedId?: string | null;
  onSelect?: (row: T) => void;
  empty?: ReactNode;
  /** Outer border + radius (off inside SplitPane panes that already frame). */
  framed?: boolean;
}) {
  function onCellClick(e: MouseEvent, col: DataGridColumn<T>, row: T) {
    if (col.stopRowClick) {
      e.stopPropagation();
      return;
    }
    onSelect?.(row);
  }

  return (
    <div
      className={`min-h-0 flex-1 overflow-auto bg-desk-raised ${
        framed ? 'rounded-sm border border-strong shadow-sm' : ''
      }`}
    >
      <table className="w-full border-collapse text-xs text-ink">
        <thead className="sticky top-0 z-10 bg-grid-header text-grid-header">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={`desk-row border-b border-strong px-2 text-start font-semibold ${c.className ?? ''}`}
                style={c.width ? { width: c.width } : undefined}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const selected = selectedId === row.id;
            return (
              <tr
                key={row.id}
                className={`desk-row border-b border-desk ${
                  onSelect ? 'cursor-pointer' : ''
                } ${selected ? 'bg-row-selected' : 'hover:bg-row-hover'}`}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-2 py-0.5 align-middle ${c.className ?? ''}`}
                    onClick={(e) => onCellClick(e, c, row)}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-2 py-8 text-center text-ink-muted">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
