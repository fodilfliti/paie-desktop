/**
 * التعديلات المعلّقة — RH edits vs. data confirmed for payroll.
 * RH sees it read-only; admin / accountant confirm (apply new values) or refuse
 * (restore the worker file to the values payroll still uses).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  DataGrid,
  PageFrame,
  SplitPane,
  useFlash,
  Icons,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import {
  confirmPayChanges,
  formatPlainPayValue,
  loadPendingPayChanges,
  refusePayChanges,
  type PendingPayChange,
  type PendingPayDiff,
} from './payChanges';

const FAMILY_KEYS = new Set(['children_count', 'children_over_10']);

export function PendingPayChangesPage() {
  const { t, i18n } = useTranslation();
  const { user, go, hasRole, canAccess } = useAuth();
  const { flash } = useFlash();
  const lang: 'ar' | 'fr' = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
  const canConfirm = hasRole('admin', 'accountant');

  const [rows, setRows] = useState<PendingPayChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [focusId, setFocusId] = useState<string | null>(null);
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [refuseIds, setRefuseIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const list = await loadPendingPayChanges(lang);
      setRows(list);
      setSelected((prev) => {
        const next: Record<string, boolean> = {};
        for (const r of list) if (prev[r.employeeId]) next[r.employeeId] = true;
        return next;
      });
      setFocusId((f) => (f && list.some((r) => r.employeeId === f) ? f : (list[0]?.employeeId ?? null)));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const nameOf = (r: PendingPayChange) => (lang === 'fr' ? r.nameFr || r.nameAr : r.nameAr) || r.matricule;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const name = `${r.matricule} ${r.nameAr} ${r.nameFr}`.toLowerCase();
      const fields = r.diffs.map((d) => `${d.label_ar} ${d.label_fr}`).join(' ').toLowerCase();
      return name.includes(q) || fields.includes(q);
    });
  }, [rows, query]);

  const selectedIds = useMemo(
    () => visible.filter((r) => selected[r.employeeId]).map((r) => r.employeeId),
    [visible, selected],
  );
  const allSelected = visible.length > 0 && selectedIds.length === visible.length;
  const focus = visible.find((r) => r.employeeId === focusId) ?? visible[0] ?? null;

  function valueText(d: PendingPayDiff, side: 'before' | 'after'): string {
    const resolved = side === 'before' ? d.beforeText : d.afterText;
    if (resolved != null) return resolved;
    return formatPlainPayValue(d.key, side === 'before' ? d.before : d.after, t);
  }

  async function doConfirm() {
    if (!confirmIds || !user) return;
    setBusy(true);
    try {
      const n = await confirmPayChanges(confirmIds, user.username);
      setConfirmIds(null);
      flash(t('payPending.confirmed', { count: n }));
      await reload();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function doRefuse() {
    if (!refuseIds || !user) return;
    setBusy(true);
    try {
      const n = await refusePayChanges(refuseIds, user.username);
      setRefuseIds(null);
      flash(t('payPending.refused', { count: n }));
      await reload();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  const confirmRows = confirmIds ? rows.filter((r) => confirmIds.includes(r.employeeId)) : [];
  const refuseRows = refuseIds ? rows.filter((r) => refuseIds.includes(r.employeeId)) : [];
  const refuseTouchesFamily = refuseRows.some((r) => r.diffs.some((d) => FAMILY_KEYS.has(d.key)));

  return (
    <PageFrame
      title={t('payPending.title')}
      subtitle={t('payPending.subtitle')}
      command={
        <CommandBar>
          {canAccess('payroll') ? (
            <>
              <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'payroll' })}>
                {t('payPending.backPayroll')}
              </Button>
              <CommandSep />
            </>
          ) : canAccess('personnel') ? (
            <>
              <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'personnel' })}>
                {t('payPending.backPersonnel')}
              </Button>
              <CommandSep />
            </>
          ) : null}
          <Button icon={Icons.refresh} variant="secondary" disabled={loading || busy} onClick={() => void reload()}>
            {t('payPending.refresh')}
          </Button>
          {canConfirm ? (
            <>
              <Button
                icon={Icons.confirmAll}
                variant="primary"
                disabled={busy || selectedIds.length === 0}
                onClick={() => setConfirmIds(selectedIds)}
              >
                {t('payPending.confirmSelected', { count: selectedIds.length })}
              </Button>
              <Button
                icon={Icons.cancel}
                variant="danger"
                disabled={busy || selectedIds.length === 0}
                onClick={() => setRefuseIds(selectedIds)}
              >
                {t('payPending.refuseSelected', { count: selectedIds.length })}
              </Button>
            </>
          ) : (
            <span className="px-2 text-[13px] text-ink-muted">{t('payPending.readOnly')}</span>
          )}
        </CommandBar>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="grid shrink-0 grid-cols-1 gap-2 lg:grid-cols-3">
          <StepCard n="1" title={t('payPending.step1Title')} text={t('payPending.step1Text')} />
          <StepCard n="2" title={t('payPending.step2Title')} text={t('payPending.step2Text')} />
          <StepCard n="3" title={t('payPending.step3Title')} text={t('payPending.step3Text')} />
        </div>

        {rows.length === 0 && !loading ? (
          <p className="rounded-sm border border-strong bg-navy-softBg px-3 py-6 text-center text-xs text-ink-secondary">
            {t('payPending.none')}
          </p>
        ) : (
          <SplitPane
            masterWidth="46%"
            master={
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center gap-2 border-b border-desk bg-desk-chrome px-2 py-1.5">
                  <input
                    type="search"
                    className="h-8 min-w-0 flex-1 rounded-sm border border-strong bg-desk-raised px-2 text-[12.5px] text-ink outline-none focus:border-[var(--accent)]"
                    placeholder={t('payPending.search')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <span className="shrink-0 text-[12px] font-semibold tabular-nums text-navy">
                    {t('payPending.count', { count: visible.length })}
                  </span>
                </div>
                <DataGrid
                  framed={false}
                  rows={visible}
                  selectedId={focus?.employeeId ?? null}
                  onSelect={(r) => setFocusId(r.employeeId)}
                  empty={loading ? t('common.loading') : t('payPending.noMatch')}
                  columns={[
                    ...(canConfirm
                      ? [
                          {
                            key: 'sel',
                            header: (
                              <Checkbox
                                checked={allSelected}
                                onChange={(e) =>
                                  setSelected(
                                    e.target.checked
                                      ? Object.fromEntries(visible.map((r) => [r.employeeId, true]))
                                      : {},
                                  )
                                }
                                aria-label={t('payPending.selectAll')}
                              />
                            ),
                            width: '40px',
                            stopRowClick: true as const,
                            cell: (r: PendingPayChange) => (
                              <Checkbox
                                checked={!!selected[r.employeeId]}
                                onChange={(e) =>
                                  setSelected((s) => ({ ...s, [r.employeeId]: e.target.checked }))
                                }
                              />
                            ),
                          },
                        ]
                      : []),
                    {
                      key: 'mat',
                      header: t('personnel.colMatricule'),
                      width: '88px',
                      className: 'font-mono',
                      cell: (r: PendingPayChange) => r.matricule,
                    },
                    { key: 'name', header: t('payPending.worker'), cell: (r: PendingPayChange) => nameOf(r) },
                    {
                      key: 'n',
                      header: t('payPending.changes'),
                      width: '70px',
                      className: 'font-mono',
                      cell: (r: PendingPayChange) => r.diffs.length,
                    },
                  ]}
                />
              </div>
            }
            detail={
              focus ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-desk bg-desk-header px-3 py-2">
                    <div>
                      <div className="text-xs font-semibold text-navy">
                        {focus.matricule} — {nameOf(focus)}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {t('payPending.detailHint', { count: focus.diffs.length })}
                      </div>
                    </div>
                    {canConfirm ? (
                      <div className="flex gap-1.5">
                        <Button
                          icon={Icons.confirm}
                          variant="primary"
                          disabled={busy}
                          onClick={() => setConfirmIds([focus.employeeId])}
                        >
                          {t('payPending.confirm')}
                        </Button>
                        <Button
                          icon={Icons.cancel}
                          variant="danger"
                          disabled={busy}
                          onClick={() => setRefuseIds([focus.employeeId])}
                        >
                          {t('payPending.refuse')}
                        </Button>
                      </div>
                    ) : null}
                  </header>
                  <div className="min-h-0 flex-1 overflow-auto p-2">
                    <p className="mb-2 text-[12px] leading-relaxed text-ink-secondary">{t('payPending.compareHint')}</p>
                    <DiffTable diffs={focus.diffs} lang={lang} valueText={valueText} />
                    <div className="mt-2 grid grid-cols-1 gap-2 text-[12px] leading-relaxed sm:grid-cols-2">
                      <p className="rounded-sm border border-strong bg-desk-raised px-2.5 py-2 text-ink-secondary">
                        <span className="font-semibold text-navy">{t('payPending.confirm')}</span>
                        {' — '}
                        {t('payPending.confirmMeans')}
                      </p>
                      <p className="rounded-sm border border-strong bg-desk-raised px-2.5 py-2 text-ink-secondary">
                        <span className="font-semibold text-danger">{t('payPending.refuse')}</span>
                        {' — '}
                        {t('payPending.refuseMeans')}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="p-4 text-center text-xs text-ink-muted">{t('payPending.pickWorker')}</p>
              )
            }
          />
        )}
      </div>

      <ConfirmDialog
        open={!!confirmIds}
        title={t('payPending.confirmTitle')}
        confirmLabel={busy ? t('common.loading') : t('payPending.confirm')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmIds(null)}
        onConfirm={() => void doConfirm()}
        message={
          <span className="block space-y-2 text-ink">
            <span className="block font-medium">
              {confirmRows.length === 1
                ? t('payPending.confirmOne', {
                    name: nameOf(confirmRows[0]!),
                    count: confirmRows[0]!.diffs.length,
                  })
                : t('payPending.confirmMany', { count: confirmRows.length })}
            </span>
            {confirmRows.length === 1 && (
              <DiffTable diffs={confirmRows[0]!.diffs} lang={lang} valueText={valueText} />
            )}
            <span className="block text-[13px] text-[var(--warning)]">{t('payPending.confirmWarn')}</span>
          </span>
        }
      />

      <ConfirmDialog
        open={!!refuseIds}
        danger
        title={t('payPending.refuseTitle')}
        confirmLabel={busy ? t('common.loading') : t('payPending.refuse')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setRefuseIds(null)}
        onConfirm={() => void doRefuse()}
        message={
          <span className="block space-y-2 text-ink">
            <span className="block font-medium">
              {refuseRows.length === 1
                ? t('payPending.refuseOne', {
                    name: nameOf(refuseRows[0]!),
                    count: refuseRows[0]!.diffs.length,
                  })
                : t('payPending.refuseMany', { count: refuseRows.length })}
            </span>
            {refuseRows.length === 1 && (
              <DiffTable diffs={refuseRows[0]!.diffs} lang={lang} valueText={valueText} swapped />
            )}
            <span className="block text-[13px] text-ink-secondary">{t('payPending.refuseWarn')}</span>
            {refuseTouchesFamily ? (
              <span className="block text-[13px] text-[var(--warning)]">{t('payPending.refuseFamilyWarn')}</span>
            ) : null}
          </span>
        }
      />
    </PageFrame>
  );
}

function StepCard({ n, title, text }: { n: string; title: string; text: string }) {
  return (
    <div className="rounded-sm border border-strong bg-desk-raised px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-navy text-[11px] font-bold text-white">
          {n}
        </span>
        <span className="text-[12.5px] font-bold text-navy">{title}</span>
      </div>
      <p className="mt-1 text-[12px] leading-relaxed text-ink-secondary">{text}</p>
    </div>
  );
}

function DiffTable({
  diffs,
  lang,
  valueText,
  swapped,
}: {
  diffs: PendingPayDiff[];
  lang: 'ar' | 'fr';
  valueText: (d: PendingPayDiff, side: 'before' | 'after') => string;
  /** Refuse preview: show RH value first, then the value that will be restored. */
  swapped?: boolean;
}) {
  const { t } = useTranslation();
  const left = swapped ? 'after' : 'before';
  const right = swapped ? 'before' : 'after';
  return (
    <table className="w-full border-collapse text-xs">
      <thead className="bg-grid-header text-grid-header">
        <tr>
          <th className="px-2 py-1 text-start font-semibold">{t('payPending.field')}</th>
          <th className="px-2 py-1 text-start font-semibold">
            {swapped ? t('payPending.after') : t('payPending.before')}
          </th>
          <th className="px-2 py-1 text-start font-semibold">
            {swapped ? t('payPending.willRestore') : t('payPending.after')}
          </th>
        </tr>
      </thead>
      <tbody>
        {diffs.map((d) => (
          <tr key={d.key} className="border-b border-desk">
            <td className="px-2 py-1 font-medium">{lang === 'fr' ? d.label_fr : d.label_ar}</td>
            <td className="px-2 py-1 font-mono text-ink-muted" dir="auto">
              {valueText(d, left)}
            </td>
            <td
              className={`px-2 py-1 font-mono font-semibold ${
                swapped
                  ? 'bg-navy/5 text-navy'
                  : 'bg-[var(--warning-soft)] text-[var(--warning)]'
              }`}
              dir="auto"
            >
              {valueText(d, right)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
