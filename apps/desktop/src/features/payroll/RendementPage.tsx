import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  buildMandatPriDocuments,
  calculateRendement,
  DEFAULT_PAYROLL_SCOPE,
  filterByPayrollScope,
  PAYMENT_CHANNEL_FILTERS,
  quarterLabelAr,
  quarterLabelFr,
  type PaymentChannelFilter,
  type PayrollListScope,
  type RendementQuarter,
  type WorkerScope,
} from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  DataGrid,
  PageFrame,
  StatusMsg,
  ToolbarField,
  ToolbarSelect,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { useAuth } from '../auth/types';
import { loadOrgHeader } from '../print/loadOrgHeader';
import {
  loadPrintLocale,
  openMandatPriPrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import type { DocumentLocale } from '../../types/printTemplate';
import { calcForWorker, parseDa, type SlipAdj, type WorkerCalcRow } from './payrollCalc';

interface PeriodRow {
  id: string;
  year: number;
  quarter: number;
  status: string;
}

interface LineRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  note: number;
  absence_days: number;
  brut_mensuel: number;
  brut_trimestriel: number;
  ss: number;
  irg: number;
  absence_deduction: number;
  net: number;
  net_mensuel: number;
  employment_type: string | null;
  filiere_code: string | null;
  payment_method_code: string | null;
}

const EMPTY_ADJ: SlipAdj = {
  absence_days: 0,
  mutuelle_da: 0,
  oeuvre_social_da: 0,
  other_deduction_da: 0,
};

function currentQuarter(): RendementQuarter {
  return (Math.floor(new Date().getMonth() / 3) + 1) as RendementQuarter;
}

export function RendementPage() {
  const { t, i18n } = useTranslation();
  const { go, hasRole } = useAuth();
  const canEdit = hasRole('accountant', 'admin');
  const [year, setYear] = useState(new Date().getFullYear());
  const [quarter, setQuarter] = useState<RendementQuarter>(currentQuarter());
  const [period, setPeriod] = useState<PeriodRow | null>(null);
  const [lines, setLines] = useState<LineRow[]>([]);
  const [noteDraft, setNoteDraft] = useState<Record<string, number>>({});
  const [joursDraft, setJoursDraft] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [busy, setBusy] = useState(false);
  const [listScope, setListScope] = useState<PayrollListScope>(DEFAULT_PAYROLL_SCOPE);
  const [printLocale, setPrintLocale] = useState<DocumentLocale>(() => loadPrintLocale('ar'));

  const immutable = period?.status === 'closed';

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  function qLabel(q: number): string {
    const qq = q as RendementQuarter;
    return i18n.language.startsWith('fr') ? quarterLabelFr(qq) : quarterLabelAr(qq);
  }

  async function reloadPeriod(y: number, q: RendementQuarter) {
    const rows = await queryAll<PeriodRow>(
      `SELECT id, year, quarter, status FROM rendement_periods
       WHERE year=? AND quarter=? AND is_deleted=0 LIMIT 1`,
      [y, q],
    );
    const p = rows[0] ?? null;
    setPeriod(p);
    if (!p) {
      setLines([]);
      setNoteDraft({});
      setJoursDraft({});
      return;
    }
    const list = await queryAll<LineRow>(
      `SELECT r.id, r.employee_id, r.note, r.absence_days,
              r.brut_mensuel, r.brut_trimestriel, r.ss, r.irg, r.absence_deduction,
              r.net, r.net_mensuel,
              e.matricule, e.last_name_ar, e.first_name_ar,
              e.employment_type, e.filiere_code,
              pm.code AS payment_method_code
       FROM rendement_lines r
       JOIN employees e ON e.id = r.employee_id
       LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
       WHERE r.period_id=? AND r.is_deleted=0
       ORDER BY e.last_name_ar`,
      [p.id],
    );
    setLines(list);
    setNoteDraft({});
    setJoursDraft({});
  }

  useEffect(() => {
    void reloadPeriod(year, quarter);
  }, [year, quarter]);

  async function openOrCreatePeriod() {
    if (!canEdit) return;
    setBusy(true);
    try {
      const existing = await queryAll<PeriodRow>(
        `SELECT id, year, quarter, status FROM rendement_periods
         WHERE year=? AND quarter=? AND is_deleted=0 LIMIT 1`,
        [year, quarter],
      );
      if (existing[0]) {
        setPeriod(existing[0]);
        await reloadPeriod(year, quarter);
        flash(t('rendement.periodExists'));
        return;
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await runSql(
        `INSERT INTO rendement_periods (id, year, quarter, status, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, 'draft', ?, ?, 0, 0)`,
        [id, year, quarter, now, now],
      );
      await reloadPeriod(year, quarter);
      flash(t('rendement.periodOpened'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function noteValue(row: LineRow): number {
    if (Object.prototype.hasOwnProperty.call(noteDraft, row.id)) return noteDraft[row.id]!;
    return parseDa(row.note);
  }

  function joursValue(row: LineRow): number {
    if (Object.prototype.hasOwnProperty.call(joursDraft, row.id)) return joursDraft[row.id]!;
    return parseDa(row.absence_days);
  }

  async function calculateAll() {
    if (!canEdit || !period || immutable) return;
    setBusy(true);
    try {
      const workersRaw = await queryAll<WorkerCalcRow>(
        `SELECT e.id, e.children_count, e.children_over_10, e.spouse_unemployed, e.filiere_code,
                e.employment_type, e.marital_status, e.is_handicapped,
                pm.code AS payment_method_code,
                c.category_no, c.echelon_index, c.base_index, c.poste_superieur_index,
                g.name_ar AS grade_name_ar
         FROM employees e
         LEFT JOIN employee_career c ON c.id = (
           SELECT c2.id FROM employee_career c2
           WHERE c2.employee_id = e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
           ORDER BY c2.updated_at DESC
           LIMIT 1
         )
         LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
         LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
         WHERE e.is_deleted=0`,
      );
      // Guard: one row per employee even if career join ever duplicates
      const deduped = [...new Map(workersRaw.map((w) => [w.id, w])).values()];
      const workers = filterByPayrollScope(deduped, listScope);
      const now = new Date().toISOString();
      const existing = await queryAll<{ id: string; employee_id: string; note: number; absence_days: number }>(
        `SELECT id, employee_id, note, absence_days FROM rendement_lines
         WHERE period_id=? AND is_deleted=0`,
        [period.id],
      );
      const byEmp = new Map(existing.map((r) => [r.employee_id, r]));

      for (const w of workers) {
        const prev = byEmp.get(w.id);
        const note = prev
          ? Object.prototype.hasOwnProperty.call(noteDraft, prev.id)
            ? noteDraft[prev.id]!
            : parseDa(prev.note)
          : 30;
        const absenceDays = prev
          ? Object.prototype.hasOwnProperty.call(joursDraft, prev.id)
            ? joursDraft[prev.id]!
            : parseDa(prev.absence_days)
          : 0;
        const pay = calcForWorker(w, EMPTY_ADJ);
        const calc = calculateRendement({
          baseSalary: pay.sb,
          iep: pay.iep,
          note,
          absenceDays,
        });
        if (prev) {
          await runSql(
            `UPDATE rendement_lines SET
              note=?, absence_days=?, base_salary=?, iep=?,
              brut_mensuel=?, brut_trimestriel=?, ss=?, irg=?,
              absence_deduction=?, total_deductions=?, net=?, net_mensuel=?,
              updated_at=?
             WHERE id=?`,
            [
              calc.note,
              calc.absenceDays,
              calc.baseSalary,
              calc.iep,
              calc.brutMensuel,
              calc.brutTrimestriel,
              calc.ss,
              calc.irg,
              calc.absenceDeduction,
              calc.totalDeductions,
              calc.net,
              calc.netMensuel,
              now,
              prev.id,
            ],
          );
        } else {
          const lineId = crypto.randomUUID();
          await runSql(
            `INSERT INTO rendement_lines (
              id, period_id, employee_id, note, absence_days, base_salary, iep,
              brut_mensuel, brut_trimestriel, ss, irg, absence_deduction,
              total_deductions, net, net_mensuel, created_at, updated_at, is_deleted, is_synced
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [
              lineId,
              period.id,
              w.id,
              calc.note,
              calc.absenceDays,
              calc.baseSalary,
              calc.iep,
              calc.brutMensuel,
              calc.brutTrimestriel,
              calc.ss,
              calc.irg,
              calc.absenceDeduction,
              calc.totalDeductions,
              calc.net,
              calc.netMensuel,
              now,
              now,
            ],
          );
          byEmp.set(w.id, {
            id: lineId,
            employee_id: w.id,
            note: calc.note,
            absence_days: calc.absenceDays,
          });
        }
      }

      await runSql(`UPDATE rendement_periods SET status='calculated', updated_at=? WHERE id=?`, [
        now,
        period.id,
      ]);
      await reloadPeriod(year, quarter);
      flash(t('rendement.calculated'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function closePeriod() {
    if (!canEdit || !period || immutable) return;
    await runSql(`UPDATE rendement_periods SET status='closed', updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      period.id,
    ]);
    await reloadPeriod(year, quarter);
    flash(t('rendement.closed'));
  }

  function fmt(n: number): string {
    return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const displayLines = filterByPayrollScope(lines, listScope);

  async function printMandatPri() {
    if (!period || displayLines.length === 0) {
      flash(t('rendement.printEmpty'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = displayLines.map((line) => {
        const code = (line.payment_method_code ?? '').toUpperCase() || '—';
        const isContractuel =
          (line.filiere_code ?? '').toLowerCase() === 'contractuel' ||
          (line.employment_type ?? '').toLowerCase().includes('contract');
        return {
          net: parseDa(line.net),
          ss: parseDa(line.ss),
          brut: parseDa(line.brut_trimestriel),
          irg: parseDa(line.irg),
          paymentMethodCode: line.payment_method_code,
          bankLabel_ar: code,
          bankLabel_fr: code,
          isContractuel,
        };
      });
      const docs = buildMandatPriDocuments({
        year,
        quarter,
        org,
        slips,
      });
      if (docs.length === 0) {
        flash(t('rendement.printEmpty'), 'error');
        return;
      }
      const ok = await openMandatPriPrint(docs, printLocale);
      if (!ok) {
        flash(t('rendement.printBlocked'), 'error');
        return;
      }
      flash(t('rendement.printMandatOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageFrame
      title={t('rendement.title')}
      subtitle={t('rendement.subtitle')}
      command={
        <CommandBar>
          <Button variant="secondary" onClick={() => go({ page: 'payroll' })}>
            {t('rendement.backPayroll')}
          </Button>
          <CommandSep />
          <ToolbarField
            className="!w-20"
            type="number"
            title={t('common.year')}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
          <ToolbarSelect
            className="!w-40"
            value={String(quarter)}
            onChange={(e) => setQuarter(Number(e.target.value) as RendementQuarter)}
            aria-label={t('rendement.quarter')}
          >
            {([1, 2, 3, 4] as RendementQuarter[]).map((q) => (
              <option key={q} value={q}>
                {qLabel(q)}
              </option>
            ))}
          </ToolbarSelect>
          <CommandSep />
          <ToolbarSelect
            className="!w-28"
            value={listScope.workerScope}
            onChange={(e) =>
              setListScope({ ...listScope, workerScope: e.target.value as WorkerScope })
            }
            aria-label={t('payroll.scopeWorker')}
          >
            <option value="all">{t('payroll.scopeAll')}</option>
            <option value="titulaire">{t('personnel.typeTitulaire')}</option>
            <option value="contractuel">{t('personnel.typeContractuel')}</option>
          </ToolbarSelect>
          <ToolbarSelect
            className="!w-28"
            value={listScope.paymentChannel}
            onChange={(e) =>
              setListScope({
                ...listScope,
                paymentChannel: e.target.value as PaymentChannelFilter,
              })
            }
            aria-label={t('payroll.scopePayment')}
          >
            <option value="all">{t('payroll.scopePayAll')}</option>
            {PAYMENT_CHANNEL_FILTERS.map((c) => (
              <option key={c} value={c}>
                {t(`payroll.channel${c === 'BANKS' ? 'Banks' : c === 'TRESOR' ? 'Tresor' : 'Ccp'}`)}
              </option>
            ))}
          </ToolbarSelect>
          {period && (
            <span className="inline-flex h-7 items-center text-[11px] text-ink-secondary">
              {t('payroll.status')}:{' '}
              <strong className="ms-1">
                {period.status === 'draft'
                  ? t('payroll.statusDraft')
                  : period.status === 'calculated'
                    ? t('payroll.statusCalculated')
                    : t('payroll.statusClosed')}
              </strong>
            </span>
          )}
          {canEdit && (
            <>
              <CommandSep />
              <Button variant="secondary" disabled={busy} onClick={() => void openOrCreatePeriod()}>
                {t('rendement.openPeriod')}
              </Button>
              <Button
                variant="primary"
                disabled={busy || !period || immutable}
                onClick={() => void calculateAll()}
              >
                {t('rendement.calculate')}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || !period || immutable}
                onClick={() => void closePeriod()}
              >
                {t('rendement.close')}
              </Button>
            </>
          )}
          <CommandSep />
          <ToolbarSelect
            className="!w-16"
            value={printLocale}
            onChange={(e) => {
              const loc = e.target.value as DocumentLocale;
              setPrintLocale(loc);
              savePrintLocale(loc);
            }}
            aria-label={t('payroll.printLocale')}
            title={t('payroll.printLocale')}
          >
            <option value="ar">ع</option>
            <option value="fr">FR</option>
          </ToolbarSelect>
          <Button
            variant="secondary"
            disabled={busy || !period || displayLines.length === 0}
            onClick={() => void printMandatPri()}
          >
            {t('rendement.printMandat')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <DataGrid
        rows={displayLines}
        empty={period ? t('rendement.empty') : t('rendement.needPeriod')}
        columns={[
          {
            key: 'mat',
            header: t('personnel.colMatricule'),
            width: '90px',
            className: 'font-mono',
            cell: (r) => r.matricule,
          },
          {
            key: 'name',
            header: t('personnel.colName'),
            cell: (r) => `${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`,
          },
          {
            key: 'note',
            header: t('rendement.colNote'),
            width: '64px',
            stopRowClick: true,
            cell: (r) =>
              canEdit && !immutable ? (
                <input
                  type="number"
                  min={0}
                  max={40}
                  step={1}
                  className="desk-control h-6 w-12 px-1 text-end font-mono text-[11px]"
                  value={noteValue(r)}
                  onChange={(e) =>
                    setNoteDraft((prev) => ({ ...prev, [r.id]: Number(e.target.value) }))
                  }
                />
              ) : (
                <span className="font-mono">{parseDa(r.note)}</span>
              ),
          },
          {
            key: 'jours',
            header: t('rendement.colJours'),
            width: '64px',
            stopRowClick: true,
            cell: (r) =>
              canEdit && !immutable ? (
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  className="desk-control h-6 w-12 px-1 text-end font-mono text-[11px]"
                  value={joursValue(r)}
                  onChange={(e) =>
                    setJoursDraft((prev) => ({ ...prev, [r.id]: Number(e.target.value) }))
                  }
                />
              ) : (
                <span className="font-mono">{parseDa(r.absence_days)}</span>
              ),
          },
          {
            key: 'brutM',
            header: t('rendement.colBrutM'),
            width: '88px',
            className: 'font-mono',
            cell: (r) => fmt(parseDa(r.brut_mensuel)),
          },
          {
            key: 'brutT',
            header: t('rendement.colBrutT'),
            width: '88px',
            className: 'font-mono',
            cell: (r) => fmt(parseDa(r.brut_trimestriel)),
          },
          {
            key: 'net',
            header: t('rendement.colNet'),
            width: '88px',
            className: 'font-mono font-semibold',
            cell: (r) => fmt(parseDa(r.net)),
          },
          {
            key: 'netM',
            header: t('rendement.colNetM'),
            width: '88px',
            className: 'font-mono',
            cell: (r) => fmt(parseDa(r.net_mensuel)),
          },
        ]}
      />
    </PageFrame>
  );
}
