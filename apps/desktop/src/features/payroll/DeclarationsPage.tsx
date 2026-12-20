/**
 * Epic DECL — Declarations page (301 bis / G50 / DAS).
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CommandBar,
  CommandSep,
  PageFrame,
  StatusMsg,
  ToolbarSelect,
  Icons,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import { loadPrintLocale, savePrintLocale } from '../print/openDecomptePrint';
import type { DocumentLocale } from '../../types/printTemplate';
import {
  listPayrollRuns,
  runDeclaration,
  type DeclarationKind,
  type DeclarationOutput,
} from './runDeclarations';

export function DeclarationsPage() {
  const { t } = useTranslation();
  const { go } = useAuth();
  const [runs, setRuns] = useState<{ id: string; year: number; month: number }[]>(
    [],
  );
  const [runKey, setRunKey] = useState('');
  const [yearOnly, setYearOnly] = useState(new Date().getFullYear());
  const [kind, setKind] = useState<DeclarationKind>('301bis');
  const [locale, setLocale] = useState<DocumentLocale>(() => loadPrintLocale());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');

  const selectedRun = useMemo(() => {
    const [ys, ms] = runKey.split('-');
    const year = Number(ys);
    const month = Number(ms);
    if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
    return { year, month };
  }, [runKey]);

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const r of runs) set.add(r.year);
    if (set.size === 0) set.add(new Date().getFullYear());
    return [...set].sort((a, b) => b - a);
  }, [runs]);

  useEffect(() => {
    void (async () => {
      const list = await listPayrollRuns();
      setRuns(list);
      if (list[0]) {
        setRunKey(`${list[0].year}-${list[0].month}`);
        setYearOnly(list[0].year);
      }
    })();
  }, []);

  async function run(output: DeclarationOutput) {
    setBusy(true);
    setMsg('');
    try {
      savePrintLocale(locale);
      const res = await runDeclaration({
        kind,
        output,
        year: kind === 'das' ? yearOnly : (selectedRun?.year ?? yearOnly),
        month: kind === 'das' ? undefined : selectedRun?.month,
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
      title={t('decl.pageTitle')}
      subtitle={t('decl.pageSubtitle')}
      command={
        <CommandBar>
          <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'payroll' })}>
            {t('menu.openPayroll')}
          </Button>
          <CommandSep />
          <Button icon={Icons.print}
            variant="primary"
            disabled={busy || (kind !== 'das' && !selectedRun)}
            onClick={() => void run('print')}
          >
            {t('decl.print')}
          </Button>
          <Button icon={Icons.excel}
            variant="secondary"
            disabled={busy || (kind !== 'das' && !selectedRun)}
            onClick={() => void run('excel')}
          >
            {t('decl.excel')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <section className="mb-3 max-w-2xl border border-desk p-3">
          <h2 className="mb-2 text-sm font-semibold text-ink">{t('decl.params')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('decl.kind')}</span>
              <ToolbarSelect
                value={kind}
                onChange={(e) => setKind(e.target.value as DeclarationKind)}
              >
                <option value="301bis">{t('decl.kind301')}</option>
                <option value="g50">{t('decl.kindG50')}</option>
                <option value="das">{t('decl.kindDas')}</option>
              </ToolbarSelect>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('decl.printLocale')}</span>
              <ToolbarSelect
                value={locale}
                onChange={(e) => setLocale(e.target.value as DocumentLocale)}
              >
                <option value="ar">العربية</option>
                <option value="fr">Français</option>
              </ToolbarSelect>
            </label>
            {kind === 'das' ? (
              <label className="flex flex-col gap-0.5">
                <span className="font-medium text-ink">{t('decl.year')}</span>
                <ToolbarSelect
                  value={String(yearOnly)}
                  onChange={(e) => setYearOnly(Number(e.target.value))}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </ToolbarSelect>
              </label>
            ) : (
              <label className="flex flex-col gap-0.5">
                <span className="font-medium text-ink">{t('decl.month')}</span>
                <ToolbarSelect
                  value={runKey}
                  onChange={(e) => setRunKey(e.target.value)}
                >
                  {runs.length === 0 ? (
                    <option value="">{t('decl.noRun')}</option>
                  ) : (
                    runs.map((r) => (
                      <option key={r.id} value={`${r.year}-${r.month}`}>
                        {String(r.month).padStart(2, '0')}/{r.year}
                      </option>
                    ))
                  )}
                </ToolbarSelect>
              </label>
            )}
          </div>
          <p className="mt-3 text-[13px] text-ink-muted">{t('decl.hint')}</p>
        </section>
      </div>
    </PageFrame>
  );
}
