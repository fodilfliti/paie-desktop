/**
 * Epic EM — États matrices + fiche d'engagement page.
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
import { loadTresorMeta } from '../print/loadTresorMeta';
import {
  listPayrollRuns,
  runEtatsMatrices,
  type MatrixReportKind,
} from './runEtatsMatrices';

export function EtatsMatricesPage() {
  const { t } = useTranslation();
  const { go } = useAuth();
  const [runs, setRuns] = useState<{ id: string; year: number; month: number }[]>(
    [],
  );
  const [runKey, setRunKey] = useState('');
  const [kind, setKind] = useState<MatrixReportKind>('initiale');
  const [chapitre, setChapitre] = useState('31');
  const [article, setArticle] = useState('11210/11200');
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

  useEffect(() => {
    void (async () => {
      const list = await listPayrollRuns();
      setRuns(list);
      if (list[0]) setRunKey(`${list[0].year}-${list[0].month}`);
      const meta = await loadTresorMeta();
      if (meta.chapitre) setChapitre(meta.chapitre);
      if (meta.article_salary) setArticle(meta.article_salary);
    })();
  }, []);

  async function print() {
    if (!selectedRun) return;
    setBusy(true);
    setMsg('');
    try {
      savePrintLocale(locale);
      const res = await runEtatsMatrices({
        kind,
        year: selectedRun.year,
        month: selectedRun.month,
        locale,
        chapitre,
        article,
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
      title={t('em.pageTitle')}
      subtitle={t('em.pageSubtitle')}
      command={
        <CommandBar>
          <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'payroll' })}>
            {t('menu.openPayroll')}
          </Button>
          <CommandSep />
          <Button icon={Icons.print}
            variant="primary"
            disabled={busy || !selectedRun}
            onClick={() => void print()}
          >
            {busy ? t('em.printing') : t('em.print')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <section className="mb-3 max-w-2xl border border-desk p-3">
          <h2 className="mb-2 text-sm font-semibold text-ink">{t('em.params')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('em.kind')}</span>
              <ToolbarSelect
                value={kind}
                onChange={(e) => setKind(e.target.value as MatrixReportKind)}
              >
                <option value="initiale">{t('em.kindInitiale')}</option>
                <option value="complementaire">{t('em.kindComp')}</option>
                <option value="engagement">{t('em.kindEngagement')}</option>
                <option value="effectifs">{t('em.kindEffectifs')}</option>
              </ToolbarSelect>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('em.month')}</span>
              <ToolbarSelect value={runKey} onChange={(e) => setRunKey(e.target.value)}>
                {runs.length === 0 ? (
                  <option value="">{t('em.noRun')}</option>
                ) : (
                  runs.map((r) => (
                    <option key={r.id} value={`${r.year}-${r.month}`}>
                      {String(r.month).padStart(2, '0')}/{r.year}
                    </option>
                  ))
                )}
              </ToolbarSelect>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('em.printLocale')}</span>
              <ToolbarSelect
                value={locale}
                onChange={(e) => setLocale(e.target.value as DocumentLocale)}
              >
                <option value="ar">العربية</option>
                <option value="fr">Français</option>
              </ToolbarSelect>
            </label>
            {kind === 'engagement' || kind === 'effectifs' ? (
              <>
                <label className="flex flex-col gap-0.5">
                  <span className="font-medium text-ink">{t('em.chapitre')}</span>
                  <TextField
                    value={chapitre}
                    onChange={(e) => setChapitre(e.target.value)}
                    dir="ltr"
                  />
                </label>
                {kind === 'engagement' ? (
                  <label className="flex flex-col gap-0.5">
                    <span className="font-medium text-ink">{t('em.article')}</span>
                    <TextField
                      value={article}
                      onChange={(e) => setArticle(e.target.value)}
                      dir="ltr"
                    />
                  </label>
                ) : null}
              </>
            ) : null}
          </div>
          <p className="mt-3 text-[13px] text-ink-muted">{t('em.hint')}</p>
        </section>
      </div>
    </PageFrame>
  );
}
