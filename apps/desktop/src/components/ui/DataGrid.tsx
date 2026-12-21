import { useEffect, useRef, type ReactNode, type MouseEvent } from 'react';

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
  onOpen,
  empty = '—',
  framed = true,
  rowNumbers = false,
  rowNumberHeader = 'N',
  toolbar,
}: {
  columns: DataGridColumn<T>[];
  rows: T[];
  selectedId?: string | null;
  onSelect?: (row: T) => void;
  /** Double-click on a row. */
  onOpen?: (row: T) => void;
  empty?: ReactNode;
  /** Outer border + radius (off inside SplitPane panes that already frame). */
  framed?: boolean;
  /** 1-based row index as first column (display order). */
  rowNumbers?: boolean;
  rowNumberHeader?: ReactNode;
  /** Row filters shown inside the frame, above the (scrolling) table. */
  toolbar?: ReactNode;
}) {
  const selectedRowRef = useRef<HTMLTableRowElement | null>(null);
  const lastScrolledId = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedId) {
      lastScrolledId.current = null;
      return;
    }
    if (lastScrolledId.current === selectedId) return;
    if (selectedRowRef.current) {
      lastScrolledId.current = selectedId;
      selectedRowRef.current.scrollIntoView({ block: 'center', behavior: 'auto' });
    }
  }, [selectedId, rows.length]);

  function onCellClick(e: MouseEvent, col: DataGridColumn<T>, row: T) {
    if (col.stopRowClick) {
      e.stopPropagation();
      return;
    }
    onSelect?.(row);
  }

  const colSpan = columns.length + (rowNumbers ? 1 : 0);

  const frameClass = framed ? 'rounded-sm border border-strong shadow-sm' : '';
  const scroller = (
    <div className={`min-h-0 flex-1 overflow-auto ${toolbar ? '' : `bg-desk-raised ${frameClass}`}`}>
      <table className="w-full border-collapse text-xs text-ink">
        <thead className="sticky top-0 z-10 bg-grid-header text-grid-header">
          <tr>
            {rowNumbers ? (
              <th
                className="desk-row w-9 border-b border-strong px-1 py-0.5 text-center font-semibold"
                style={{ width: '36px' }}
              >
                {rowNumberHeader}
              </th>
            ) : null}
            {columns.map((c) => (
              <th
                key={c.key}
                className={`desk-row border-b border-strong px-2 py-0.5 text-start font-semibold ${c.className ?? ''}`}
                style={c.width ? { width: c.width } : undefined}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const selected = selectedId === row.id;
            return (
              <tr
                key={row.id}
                ref={selected ? selectedRowRef : undefined}
                className={`desk-row border-b border-desk ${
                  onSelect ? 'cursor-pointer' : ''
                } ${selected ? 'bg-row-selected' : 'hover:bg-row-hover'}`}
                onDoubleClick={onOpen ? () => onOpen(row) : undefined}
              >
                {rowNumbers ? (
                  <td
                    className="px-1 py-0.5 text-center align-middle font-mono text-ink-muted tabular-nums"
                    onClick={() => onSelect?.(row)}
                  >
                    {index + 1}
                  </td>
                ) : null}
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
              <td colSpan={colSpan} className="px-2 py-8 text-center text-ink-muted">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  if (!toolbar) return scroller;
  return (
    <div className={`flex min-h-0 flex-1 flex-col overflow-hidden bg-desk-raised ${frameClass}`}>
      {toolbar}
      {scroller}
    </div>
  );
}
