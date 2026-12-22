/**
 * Admin-only list of sync conflict / skip events (acknowledge only — no merge editor).
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SYNC_TABLES } from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  DataGrid,
  ToolbarField,
  ToolbarSelect,
  type DataGridColumn,
  Icons,
} from '../../components/ui';
import {
  countUnreviewedConflicts,
  listSyncConflicts,
  markAllConflictsReviewed,
  markConflictReviewed,
  type SyncConflictEvent,
} from './conflictLog';

type ReviewedFilter = 'all' | 'open' | 'done';

export function SyncConflictReviewPanel() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<SyncConflictEvent[]>([]);
  const [tableFilter, setTableFilter] = useState('');
  const [since, setSince] = useState('');
  const [reviewed, setReviewed] = useState<ReviewedFilter>('open');
  const [unread, setUnread] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setBusy(true);
    setErr(null);
    try {
      const [list, n] = await Promise.all([
        listSyncConflicts({
          entityTable: tableFilter || undefined,
          since: since ? `${since}T00:00:00.000Z` : undefined,
          reviewed,
        }),
        countUnreviewedConflicts(),
      ]);
      setRows(list);
      setUnread(n);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [tableFilter, since, reviewed]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onMarkOne(id: string) {
    setBusy(true);
    try {
      await markConflictReviewed(id);
      await reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function onMarkAll() {
    setBusy(true);
    try {
      await markAllConflictsReviewed();
      await reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  function reasonLabel(reason: string): string {
    if (reason === 'remote_won_dirty_local') return t('admin.conflictReasonRemoteWon');
    if (reason === 'closed_payroll_skip') return t('admin.conflictReasonClosedPayroll');
    return reason;
  }

  const columns: DataGridColumn<SyncConflictEvent>[] = [
    {
      key: 'created',
      header: t('admin.conflictColWhen'),
      cell: (r) => r.created_at.slice(0, 19),
      width: '9.5rem',
    },
    {
      key: 'table',
      header: t('admin.conflictColTable'),
      cell: (r) => r.entity_table,
      width: '8rem',
    },
    {
      key: 'entity',
      header: t('admin.conflictColEntity'),
      cell: (r) => (
        <span className="font-mono text-[12px]" title={r.entity_id}>
          {r.entity_id.slice(0, 8)}…
        </span>
      ),
      width: '5.5rem',
    },
    {
      key: 'reason',
      header: t('admin.conflictColReason'),
      cell: (r) => reasonLabel(r.reason),
    },
    {
      key: 'localAt',
      header: t('admin.conflictColLocalAt'),
      cell: (r) => (r.local_updated_at ? r.local_updated_at.slice(0, 19) : '—'),
      width: '9rem',
    },
    {
      key: 'remoteAt',
      header: t('admin.conflictColRemoteAt'),
      cell: (r) => (r.remote_updated_at ? r.remote_updated_at.slice(0, 19) : '—'),
      width: '9rem',
    },
    {
      key: 'status',
      header: t('admin.conflictColStatus'),
      cell: (r) => (r.reviewed ? t('admin.conflictReviewed') : t('admin.conflictOpen')),
      width: '5rem',
    },
    {
      key: 'act',
      header: '',
      stopRowClick: true,
      cell: (r) =>
        r.reviewed ? null : (
          <Button icon={Icons.confirm}
            variant="ghost"
            className="!px-1.5 !text-[13px]"
            disabled={busy}
            onClick={() => void onMarkOne(r.id)}
          >
            {t('admin.conflictMarkOne')}
          </Button>
        ),
      width: '5.5rem',
    },
  ];

  return (
    <div className="rounded-sm border border-strong bg-desk-raised p-4 shadow-sm">
      <h2 className="mb-2 text-sm font-semibold text-navy">{t('admin.conflictTitle')}</h2>
      <p className="mb-3 text-[13px] text-ink-secondary">{t('admin.conflictHint')}</p>
      {unread > 0 ? (
        <p className="mb-2 text-[13px] font-medium text-admin-600">
          {t('admin.conflictUnread', { count: unread })}
        </p>
      ) : null}
      <CommandBar className="mb-2 !min-h-0 flex-wrap gap-1 border-0 bg-transparent p-0 shadow-none">
        <ToolbarSelect
          className="!w-40"
          title={t('admin.conflictFilterTable')}
          value={tableFilter}
          onChange={(e) => setTableFilter(e.target.value)}
        >
          <option value="">{t('admin.conflictAllTables')}</option>
          {SYNC_TABLES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </ToolbarSelect>
        <ToolbarField
          type="date"
          className="!w-[9.5rem] text-[13px]"
          title={t('admin.conflictFilterSince')}
          value={since}
          onChange={(e) => setSince(e.target.value)}
        />
        <ToolbarSelect
          className="!w-28"
          title={t('admin.conflictFilterReviewed')}
          value={reviewed}
          onChange={(e) => setReviewed(e.target.value as ReviewedFilter)}
        >
          <option value="open">{t('admin.conflictFilterOpen')}</option>
          <option value="done">{t('admin.conflictFilterDone')}</option>
          <option value="all">{t('admin.conflictFilterAll')}</option>
        </ToolbarSelect>
        <CommandSep />
        <Button icon={Icons.refresh} variant="secondary" disabled={busy} onClick={() => void reload()}>
          {t('admin.conflictRefresh')}
        </Button>
        <Button icon={Icons.confirmAll} variant="ghost" disabled={busy || unread === 0} onClick={() => void onMarkAll()}>
          {t('admin.conflictMarkAll')}
        </Button>
      </CommandBar>
      {err ? <p className="mb-1 text-[13px] font-semibold text-danger">{err}</p> : null}
      <div className="max-h-56 min-h-[8rem]">
        <DataGrid columns={columns} rows={rows} empty={t('admin.conflictEmpty')} framed />
      </div>
    </div>
  );
}
