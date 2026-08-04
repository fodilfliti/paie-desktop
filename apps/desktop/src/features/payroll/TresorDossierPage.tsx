/**
 * Epic TD — Dossier Trésor wizard: month → slices → print R1→R2→R3.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  PageFrame,
  StatusMsg,
  TextField,
  ToolbarSelect,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import { loadPrintLocale, savePrintLocale } from '../print/openDecomptePrint';
import type { DocumentLocale } from '../../types/printTemplate';
import {
  listPayrollRuns,
  previewTresorSlices,
  runTresorDossier,
  type TresorSlicePreview,
} from './runTresorDossier';

function todayDdMmYyyy(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function TresorDossierPage() {
  const { t, i18n } = useTranslation();
  const { go } = useAuth();
  const [runs, setRuns] = useState<{ id: string; year: number; month: number }[]>(
    [],
  );
  const [runKey, setRunKey] = useState('');
  const [mandatNo, setMandatNo] = useState('001');
  const [mandatDate, setMandatDate] = useState(todayDdMmYyyy);
  const [increment, setIncrement] = useState(true);
  const [locale, setLocale] = useState<DocumentLocale>(() => loadPrintLocale());
  const [slices, setSlices] = useState<TresorSlicePreview[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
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
      if (list[0]) {
        setRunKey(`${list[0].year}-${list[0].month}`);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedRun) {
      setSlices([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await previewTresorSlices(selectedRun.year, selectedRun.month);
      if (cancelled) return;
      if (!res.ok) {
        setSlices([]);
        setSelected({});
        setMsg(t(res.messageKey ?? 'tresor.noRun'));
        setMsgTone('error');
        return;
      }
      setSlices(res.slices);
      const next: Record<string, boolean> = {};
      for (const s of res.slices) next[s.id] = true;
      setSelected(next);
      setMsg(
        res.slices.length
          ? t('tresor.slicesFound', { count: res.slices.length })
          : t('tresor.noSlices'),
      );
      setMsgTone(res.slices.length ? 'ok' : 'error');
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRun, t]);

  function toggleSlice(id: string) {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function printPack() {
    if (!selectedRun) return;
    const sliceIds = slices.filter((s) => selected[s.id]).map((s) => s.id);
    if (sliceIds.length === 0) {
      setMsg(t('tresor.noneSelected'));
      setMsgTone('error');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      savePrintLocale(locale);
      const res = await runTresorDossier({
        year: selectedRun.year,
        month: selectedRun.month,
        mandatNoStart: mandatNo,
        mandatDate,
        incrementPerSlice: increment,
        locale,
        sliceIds,
      });
      setMsg(
        t(res.messageKey, res.messageParams as Record<string, string | number>),
      );
      setMsgTone(res.tone);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  const uiLocale = (i18n.language?.startsWith('fr') ? 'fr' : 'ar') as 'ar' | 'fr';

  return (
    <PageFrame
      title={t('tresor.pageTitle')}
      subtitle={t('tresor.pageSubtitle')}
      command={
        <CommandBar>
          <Button variant="ghost" onClick={() => go({ page: 'payroll' })}>
            ← {t('menu.openPayroll')}
          </Button>
          <CommandSep />
          <Button
            variant="primary"
            disabled={busy || !selectedRun}
            onClick={() => void printPack()}
          >
            {busy ? t('tresor.printing') : t('tresor.printPack')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <section className="mb-3 max-w-3xl border border-desk p-3">
          <h2 className="mb-2 text-sm font-semibold text-ink">{t('tresor.params')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('tresor.month')}</span>
              <ToolbarSelect
                value={runKey}
                onChange={(e) => setRunKey(e.target.value)}
              >
                {runs.length === 0 ? (
                  <option value="">{t('tresor.noRun')}</option>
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
              <span className="font-medium text-ink">{t('tresor.mandatNo')}</span>
              <TextField
                value={mandatNo}
                onChange={(e) => setMandatNo(e.target.value)}
                dir="ltr"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('tresor.mandatDate')}</span>
              <TextField
                value={mandatDate}
                onChange={(e) => setMandatDate(e.target.value)}
                dir="ltr"
                placeholder="JJ/MM/AAAA"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('tresor.printLocale')}</span>
              <ToolbarSelect
                value={locale}
                onChange={(e) => setLocale(e.target.value as DocumentLocale)}
              >
                <option value="ar">العربية</option>
                <option value="fr">Français</option>
              </ToolbarSelect>
            </label>
          </div>
          <label className="mt-3 flex items-center gap-2">
            <Checkbox
              checked={increment}
              onChange={(e) => setIncrement(e.target.checked)}
              label={t('tresor.incrementHint')}
            />
          </label>
          <p className="mt-2 text-[11px] text-ink-muted">{t('tresor.orderHint')}</p>
        </section>

        <section className="max-w-3xl border border-desk p-3">
          <h2 className="mb-2 text-sm font-semibold text-ink">{t('tresor.slicesTitle')}</h2>
          {slices.length === 0 ? (
            <p className="text-ink-muted">{t('tresor.noSlices')}</p>
          ) : (
            <ul className="space-y-1">
              {slices.map((s) => (
                <li key={s.id}>
                  <Checkbox
                    checked={!!selected[s.id]}
                    onChange={() => toggleSlice(s.id)}
                    label={
                      <span>
                        <span className="font-medium text-ink">
                          {uiLocale === 'fr' ? s.label_fr : s.label_ar}
                        </span>{' '}
                        <span className="text-ink-muted">
                          ({t('tresor.headcount', { count: s.headcount })})
                        </span>
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PageFrame>
  );
}
