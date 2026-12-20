/**
 * Epic RAP — Rappels multi-barème (point-value delta) page.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CommandBar,
  CommandSep,
  PageFrame,
  StatusMsg,
  TextField,
  ToolbarSelect,
  Icons,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import { loadPrintLocale, savePrintLocale } from '../print/openDecomptePrint';
import type { DocumentLocale } from '../../types/printTemplate';
import {
  defaultOldPointValue,
  listPayrollRuns,
  runRappels,
} from './runRappels';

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
  const [locale, setLocale] = useState<DocumentLocale>(() => loadPrintLocale());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');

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
      if (list[0]) {
        const k = `${list[0].year}-${list[0].month}`;
        setFromKey(k);
        setToKey(k);
      }
    })();
  }, []);

  async function print() {
    const from = runOptions.find((r) => r.key === fromKey);
    const to = runOptions.find((r) => r.key === toKey);
    if (!from || !to) return;
    setBusy(true);
    setMsg('');
    try {
      savePrintLocale(locale);
      const res = await runRappels({
        fromYear: from.year,
        fromMonth: from.month,
        toYear: to.year,
        toMonth: to.month,
        oldPointValue: Number(oldPt),
        newPointValue: Number(newPt),
        locale,
      });
      setMsg(t(res.messageKey, res.messageParams as Record<string, string | number>));
      setMsgTone(res.tone);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageFrame
      title={t('rap.pageTitle')}
      subtitle={t('rap.pageSubtitle')}
      command={
        <CommandBar>
          <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'payroll' })}>
            {t('menu.openPayroll')}
          </Button>
          <CommandSep />
          <Button icon={Icons.print}
            variant="primary"
            disabled={busy || !fromKey || !toKey}
            onClick={() => void print()}
          >
            {busy ? t('rap.printing') : t('rap.print')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <section className="mb-3 max-w-2xl border border-desk p-3">
          <h2 className="mb-2 text-sm font-semibold text-ink">{t('rap.params')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('rap.from')}</span>
              <ToolbarSelect value={fromKey} onChange={(e) => setFromKey(e.target.value)}>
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
              <ToolbarSelect value={toKey} onChange={(e) => setToKey(e.target.value)}>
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
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('rap.printLocale')}</span>
              <ToolbarSelect
                value={locale}
                onChange={(e) => setLocale(e.target.value as DocumentLocale)}
              >
                <option value="ar">العربية</option>
                <option value="fr">Français</option>
              </ToolbarSelect>
            </label>
          </div>
          <p className="mt-3 text-[13px] text-ink-muted">{t('rap.hint')}</p>
        </section>
      </div>
    </PageFrame>
  );
}
