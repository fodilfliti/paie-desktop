/**
 * التعديلات المعلّقة — RH edits vs. data confirmed for payroll.
 * RH sees it read-only; admin / accountant confirm (old vs new + confirm dialog).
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
  useFlash,
  Icons,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import {
  confirmPayChanges,
  formatPlainPayValue,
  loadPendingPayChanges,
  type PendingPayChange,
  type PendingPayDiff,
} from './payChanges';

export function PendingPayChangesPage() {
  const { t, i18n } = useTranslation();
  const { user, go, hasRole, canAccess } = useAuth();
  const { flash } = useFlash();
  const lang: 'ar' | 'fr' = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
  const canConfirm = hasRole('admin', 'accountant');

  const [rows, setRows] = useState<PendingPayChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [focusId, setFocusId] = useState<string | null>(null);
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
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

  const selectedIds = useMemo(
    () => rows.filter((r) => selected[r.employeeId]).map((r) => r.employeeId),
    [rows, selected],
  );
  const allSelected = rows.length > 0 && selectedIds.length === rows.length;
  const focus = rows.find((r) => r.employeeId === focusId) ?? null;
  const nameOf = (r: PendingPayChange) => (lang === 'fr' ? r.nameFr || r.nameAr : r.nameAr) || r.matricule;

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

  const confirmRows = confirmIds ? rows.filter((r) => confirmIds.includes(r.employeeId)) : [];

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
          <Button icon={Icons.refresh} variant="secondary" disabled={loading} onClick={() => void reload()}>
            {t('payPending.refresh')}
          </Button>
          {canConfirm ? (
            <Button icon={Icons.confirmAll}
              variant="primary"
              disabled={busy || selectedIds.length === 0}
              onClick={() => setConfirmIds(selectedIds)}
            >
              {t('payPending.confirmSelected', { count: selectedIds.length })}
            </Button>
          ) : (
            <span className="px-2 text-[13px] text-ink-muted">{t('payPending.readOnly')}</span>
          )}
        </CommandBar>
      }
    >
      <p className="mb-2 text-[13px] text-ink-secondary">{t('payPending.hint')}</p>

      {rows.length === 0 && !loading ? (
        <p className="rounded-sm border border-strong bg-navy-softBg px-3 py-6 text-center text-xs text-ink-secondary">
          {t('payPending.none')}
        </p>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col">
            <DataGrid
              rows={rows}
              selectedId={focusId}
              onSelect={(r) => setFocusId(r.employeeId)}
              empty={t('common.loading')}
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
                                  ? Object.fromEntries(rows.map((r) => [r.employeeId, true]))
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
                  width: '100px',
                  className: 'font-mono',
                  cell: (r: PendingPayChange) => r.matricule,
                },
                { key: 'name', header: t('payPending.worker'), cell: (r: PendingPayChange) => nameOf(r) },
                {
                  key: 'n',
                  header: t('payPending.changes'),
                  width: '90px',
                  className: 'font-mono',
                  cell: (r: PendingPayChange) => r.diffs.length,
                },
                {
                  key: 'what',
                  header: '',
                  cell: (r: PendingPayChange) =>
                    r.diffs.map((d) => (lang === 'fr' ? d.label_fr : d.label_ar)).join(' · '),
                },
                ...(canConfirm
                  ? [
                      {
                        key: 'ok',
                        header: '',
                        width: '90px',
                        stopRowClick: true as const,
                        cell: (r: PendingPayChange) => (
                          <Button icon={Icons.confirm} variant="link" onClick={() => setConfirmIds([r.employeeId])}>
                            {t('payPending.confirm')}
                          </Button>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>

          {focus && (
            <section className="mt-2 max-h-[42%] shrink-0 overflow-auto rounded-sm border border-strong bg-desk-raised">
              <header className="border-b border-desk bg-desk-header px-2 py-1 text-xs font-semibold text-navy">
                {focus.matricule} — {nameOf(focus)}
              </header>
              <DiffTable diffs={focus.diffs} lang={lang} valueText={valueText} />
            </section>
          )}
        </>
      )}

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
    </PageFrame>
  );
}

function DiffTable({
  diffs,
  lang,
  valueText,
}: {
  diffs: PendingPayDiff[];
  lang: 'ar' | 'fr';
  valueText: (d: PendingPayDiff, side: 'before' | 'after') => string;
}) {
  const { t } = useTranslation();
  return (
    <table className="w-full border-collapse text-xs">
      <thead className="bg-grid-header text-grid-header">
        <tr>
          <th className="px-2 py-1 text-start font-semibold">{t('payPending.field')}</th>
          <th className="px-2 py-1 text-start font-semibold">{t('payPending.before')}</th>
          <th className="px-2 py-1 text-start font-semibold">{t('payPending.after')}</th>
        </tr>
      </thead>
      <tbody>
        {diffs.map((d) => (
          <tr key={d.key} className="border-b border-desk">
            <td className="px-2 py-1 font-medium">{lang === 'fr' ? d.label_fr : d.label_ar}</td>
            <td className="px-2 py-1 font-mono text-ink-muted" dir="auto">
              {valueText(d, 'before')}
            </td>
            <td
              className="bg-[var(--warning-soft)] px-2 py-1 font-mono font-semibold text-[var(--warning)]"
              dir="auto"
            >
              {valueText(d, 'after')}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
