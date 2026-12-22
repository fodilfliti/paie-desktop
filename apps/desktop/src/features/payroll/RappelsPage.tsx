/**
 * Epic RAP — Rappels multi-barème (point-value delta) in-app list page.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RappelDocument, RappelRow } from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  DataGrid,
  Icons,
  PageFrame,
  useFlash,
  TextField,
  ToolbarField,
  ToolbarSelect,
  type DataGridColumn,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import {
  computeRappels,
  defaultOldPointValue,
  listPayrollRuns,
  pickDefaultPayrollRun,
} from './runRappels';

function fmtDa(n: number): string {
  return n.toLocaleString('fr-DZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type RappelGridRow = RappelRow & { id: string };

export function RappelsPage() {
  const { t } = useTranslation();
  const { go } = useAuth();
  const [runs, setRuns] = useState<{ id: string; year: number; month: number }[]>(
    [],
  );
  const [fromKey, setFromKey] = useState('');
  const [toKey, setToKey] = useState('');
  const [oldPt, setOldPt] = useState(String(defaultOldPointValue()));
  const [newPt, setNewPt] = useState('50');
  const [search, setSearch] = useState('');
  const [doc, setDoc] = useState<RappelDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const { flash } = useFlash();

  const runOptions = useMemo(
    () =>
      runs.map((r) => ({
        key: `${r.year}-${r.month}`,
        label: `${String(r.month).padStart(2, '0')}/${r.year}`,
        year: r.year,
        month: r.month,
      })),
    [runs],
  );

  useEffect(() => {
    void (async () => {
      const list = await listPayrollRuns();
      setRuns(list);
      const def = pickDefaultPayrollRun(list);
      if (def) {
        const k = `${def.year}-${def.month}`;
        setFromKey(k);
        setToKey(k);
      }
    })();
  }, []);

  async function calculate() {
    const from = runOptions.find((r) => r.key === fromKey);
    const to = runOptions.find((r) => r.key === toKey);
    if (!from || !to) return;
    setBusy(true);
    try {
      const res = await computeRappels({
        fromYear: from.year,
        fromMonth: from.month,
        toYear: to.year,
        toMonth: to.month,
        oldPointValue: Number(oldPt),
        newPointValue: Number(newPt),
      });
      setDoc(res.ok && res.doc ? res.doc : null);
      flash(
        t(res.messageKey, res.messageParams as Record<string, string | number>),
        res.tone,
      );
    } catch (e) {
      setDoc(null);
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  const rows: RappelGridRow[] = useMemo(() => {
    if (!doc) return [];
    const q = search.trim().toLowerCase();
    return doc.rows
      .filter(
        (r) =>
          !q ||
          r.matricule.toLowerCase().includes(q) ||
          r.fullName.toLowerCase().includes(q),
      )
      .map((r) => ({ ...r, id: `${r.lineNo}-${r.matricule}` }));
  }, [doc, search]);

  const columns: DataGridColumn<RappelGridRow>[] = useMemo(
    () => [
      { key: 'lineNo', header: '#', width: '48px', align: 'center', cell: (r) => r.lineNo },
      { key: 'matricule', header: t('rap.colMatricule'), width: '95px', cell: (r) => <span className="font-mono">{r.matricule}</span> },
      { key: 'fullName', header: t('rap.colName'), width: '210px', cell: (r) => <span className="font-medium">{r.fullName}</span> },
      { key: 'monthsCount', header: t('rap.colMonths'), width: '65px', align: 'center', cell: (r) => r.monthsCount },
      { key: 'paidSp', header: t('rap.colPaidSp'), align: 'end', cell: (r) => <span className="font-mono tabular-nums">{fmtDa(r.paidSp)}</span> },
      { key: 'dueSp', header: t('rap.colDueSp'), align: 'end', cell: (r) => <span className="font-mono tabular-nums">{fmtDa(r.dueSp)}</span> },
      { key: 'deltaSp', header: t('rap.colDeltaSp'), align: 'end', cell: (r) => <span className="font-mono font-semibold tabular-nums text-navy">{fmtDa(r.deltaSp)}</span> },
      { key: 'paidPrimes', header: t('rap.colPaidPrimes'), align: 'end', cell: (r) => <span className="font-mono tabular-nums">{fmtDa(r.paidPrimes)}</span> },
      { key: 'duePrimes', header: t('rap.colDuePrimes'), align: 'end', cell: (r) => <span className="font-mono tabular-nums">{fmtDa(r.duePrimes)}</span> },
      { key: 'deltaPrimes', header: t('rap.colDeltaPrimes'), align: 'end', cell: (r) => <span className="font-mono font-semibold tabular-nums text-navy">{fmtDa(r.deltaPrimes)}</span> },
      { key: 'paidNet', header: t('rap.colPaidNet'), align: 'end', cell: (r) => <span className="font-mono tabular-nums">{fmtDa(r.paidNet)}</span> },
      { key: 'dueNet', header: t('rap.colDueNet'), align: 'end', cell: (r) => <span className="font-mono tabular-nums">{fmtDa(r.dueNet)}</span> },
      { key: 'deltaNet', header: t('rap.colDeltaNet'), align: 'end', cell: (r) => <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{fmtDa(r.deltaNet)}</span> },
    ],
    [t],
  );

  return (
    <PageFrame
      title={t('rap.pageTitle')}
      subtitle={t('rap.pageSubtitle')}
      command={
        <CommandBar>
          <Button
            icon={Icons.back}
            variant="ghost"
            onClick={() => go({ page: 'payroll' })}
          >
            {t('menu.openPayroll')}
          </Button>
          <CommandSep />
          <Button
            icon={Icons.calculate}
            variant="primary"
            disabled={busy || !fromKey || !toKey}
            onClick={() => void calculate()}
          >
            {busy ? t('rap.calculating') : t('rap.calculate')}
          </Button>
          <CommandSep />
          <ToolbarField
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('rap.search')}
            className="!w-56"
          />
        </CommandBar>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3 text-xs">
        <section className="shrink-0 rounded-sm border border-desk bg-desk-raised p-2.5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('rap.from')}</span>
              <ToolbarSelect
                value={fromKey}
                onChange={(e) => setFromKey(e.target.value)}
              >
                {runOptions.length === 0 ? (
                  <option value="">{t('rap.noRun')}</option>
                ) : (
                  runOptions.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))
                )}
              </ToolbarSelect>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('rap.to')}</span>
              <ToolbarSelect
                value={toKey}
                onChange={(e) => setToKey(e.target.value)}
              >
                {runOptions.length === 0 ? (
                  <option value="">{t('rap.noRun')}</option>
                ) : (
                  runOptions.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))
                )}
              </ToolbarSelect>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('rap.oldPoint')}</span>
              <TextField
                value={oldPt}
                onChange={(e) => setOldPt(e.target.value)}
                dir="ltr"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('rap.newPoint')}</span>
              <TextField
                value={newPt}
                onChange={(e) => setNewPt(e.target.value)}
                dir="ltr"
              />
            </label>
          </div>
          <p className="mt-2 text-[11px] text-ink-muted">{t('rap.hint')}</p>
        </section>

        {doc && (
          <div className="flex shrink-0 flex-wrap items-center gap-4 rounded-sm border border-desk bg-desk-chrome px-3 py-1.5 text-xs">
            <span>
              {t('rap.totalWorkers')}:{' '}
              <strong className="font-mono text-ink">{doc.headcount}</strong>
            </span>
            <span>
              {t('rap.colDeltaSp')}:{' '}
              <strong className="font-mono text-navy">
                {fmtDa(doc.totalDeltaSp)}
              </strong>
            </span>
            <span>
              {t('rap.colDeltaPrimes')}:{' '}
              <strong className="font-mono text-navy">
                {fmtDa(doc.totalDeltaPrimes)}
              </strong>
            </span>
            <span>
              {t('rap.colDeltaNet')}:{' '}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {fmtDa(doc.totalDeltaNet)}
              </strong>
            </span>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-hidden rounded-sm border border-desk">
          <DataGrid
            rows={rows}
            columns={columns}
            empty={doc ? t('common.noData') : t('rap.empty')}
          />
        </div>
      </div>
    </PageFrame>
  );
}
