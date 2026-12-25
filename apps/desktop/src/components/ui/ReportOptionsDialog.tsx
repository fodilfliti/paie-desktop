import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_PAYROLL_SCOPE,
  PAYMENT_CHANNEL_FILTERS,
  matchesWorkforceFilter,
  quarterLabelAr,
  quarterLabelFr,
  type BankExportFormat,
  type PaymentChannelFilter,
  type RendementQuarter,
  type WorkerScope,
  type WorkforceFilter,
} from '@paie/shared';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Checkbox, Select, TextField } from './FormControls';
import { SearchableSelect } from './SearchableSelect';
import type { DocumentLocale } from '../../types/printTemplate';
import type { ReportFieldId } from '../../features/payroll/payrollReports';
import { pickDefaultPayrollRun } from '../../features/payroll/runPayrollReport';
import { matchesWorkerSearch } from '../../lib/workerSearch';
import { formatMonthOption } from '../../lib/labels';

import { Icons } from './icons';
export interface ReportRunOption {
  id: string;
  year: number;
  month: number;
  status: string;
}

export interface ReportQuarterOption {
  id: string;
  year: number;
  quarter: number;
  status: string;
}

export interface ReportWorkerOption {
  id: string;
  label: string;
  status_code?: string | null;
}

export interface ReportRefOption {
  id: string;
  label: string;
}

/** Unified values for payroll (month), rendement (quarter), and personnel option popups. */
export interface ReportDialogValues {
  year: number;
  month: number;
  quarter: RendementQuarter;
  workerId: string;
  serviceId: string;
  gradeId: string;
  psId: string;
  workerScope: WorkerScope;
  paymentChannel: PaymentChannelFilter;
  locale: DocumentLocale;
  bordereau: string;
  exportFormat: BankExportFormat;
  workforceFilter: WorkforceFilter;
  includeArchived: boolean;
}

function defaultQuarter(now = new Date()): RendementQuarter {
  return (Math.floor(now.getMonth() / 3) + 1) as RendementQuarter;
}

/**
 * Report options popup. Prefill once from `initial` on mount/open;
 * async runs/quarters only fill period fields that were omitted from initial.
 * Confirm always uses local dialog state (never page toolbar).
 */
export function ReportOptionsDialog({
  open,
  title,
  fields,
  initial,
  runs = [],
  quarters = [],
  workers = [],
  services = [],
  grades = [],
  postes = [],
  lockWorker = false,
  confirmLabel,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  fields: ReportFieldId[];
  initial?: Partial<ReportDialogValues>;
  runs?: ReportRunOption[];
  quarters?: ReportQuarterOption[];
  workers?: ReportWorkerOption[];
  services?: ReportRefOption[];
  grades?: ReportRefOption[];
  postes?: ReportRefOption[];
  /** Worker fixed by caller: show it read-only instead of search + picker. */
  lockWorker?: boolean;
  confirmLabel?: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (values: ReportDialogValues) => void | Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const now = new Date();
  const frUi = i18n.language.startsWith('fr');

  const hasYear = initial?.year != null;
  const hasMonth = initial?.month != null;
  const hasQuarter = initial?.quarter != null;

  const [year, setYear] = useState(() => initial?.year ?? now.getFullYear());
  const [month, setMonth] = useState(() => initial?.month ?? now.getMonth() + 1);
  const [quarter, setQuarter] = useState<RendementQuarter>(
    () => initial?.quarter ?? defaultQuarter(now),
  );
  const [workerId, setWorkerId] = useState(() => initial?.workerId ?? '');
  const [serviceId, setServiceId] = useState(() => initial?.serviceId ?? '');
  const [gradeId, setGradeId] = useState(() => initial?.gradeId ?? '');
  const [psId, setPsId] = useState(() => initial?.psId ?? '');
  const [workerScope, setWorkerScope] = useState<WorkerScope>(
    () => initial?.workerScope ?? DEFAULT_PAYROLL_SCOPE.workerScope,
  );
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannelFilter>(
    () => initial?.paymentChannel ?? DEFAULT_PAYROLL_SCOPE.paymentChannel,
  );
  // Always Arabic unless this open session was given an explicit override.
  const [locale, setLocale] = useState<DocumentLocale>(
    () => initial?.locale ?? 'ar',
  );
  const [bordereau, setBordereau] = useState(() => initial?.bordereau ?? '000010');
  const [exportFormat, setExportFormat] = useState<BankExportFormat>(
    () => initial?.exportFormat ?? 'txt',
  );
  const [workforceFilter, setWorkforceFilter] = useState<WorkforceFilter>(
    () => initial?.workforceFilter ?? 'active',
  );
  const [includeArchived, setIncludeArchived] = useState(
    () => initial?.includeArchived ?? false,
  );
  const [workerSearch, setWorkerSearch] = useState('');

  /** Fill missing period / worker only once when async lists arrive. */
  const filledFromLists = useRef(false);
  useEffect(() => {
    if (!open || filledFromLists.current) return;
    if (
      runs.length === 0 &&
      quarters.length === 0 &&
      workers.length === 0 &&
      services.length === 0 &&
      grades.length === 0 &&
      postes.length === 0
    )
      return;

    let changed = false;
    const defRun = pickDefaultPayrollRun(runs);
    if (!hasYear) {
      const y = defRun?.year ?? quarters[0]?.year;
      if (y != null) {
        setYear(y);
        changed = true;
      }
    }
    if (!hasMonth && defRun?.month != null) {
      setMonth(defRun.month);
      changed = true;
    }
    if (!hasQuarter && quarters[0]?.quarter != null) {
      setQuarter(quarters[0].quarter as RendementQuarter);
      changed = true;
    }
    if (!initial?.workerId && !workerId && workers[0]?.id) {
      setWorkerId(workers[0].id);
      changed = true;
    }
    if (!initial?.serviceId && !serviceId && services[0]?.id) {
      setServiceId(services[0].id);
      changed = true;
    }
    if (!initial?.gradeId && !gradeId && grades[0]?.id) {
      setGradeId(grades[0].id);
      changed = true;
    }
    if (!initial?.psId && !psId && postes[0]?.id) {
      setPsId(postes[0].id);
      changed = true;
    }
    if (
      changed ||
      runs.length > 0 ||
      quarters.length > 0 ||
      workers.length > 0 ||
      services.length > 0 ||
      grades.length > 0 ||
      postes.length > 0
    ) {
      filledFromLists.current = true;
    }
  }, [
    open,
    runs,
    quarters,
    workers,
    services,
    grades,
    postes,
    hasYear,
    hasMonth,
    hasQuarter,
    initial?.workerId,
    initial?.serviceId,
    initial?.gradeId,
    initial?.psId,
    workerId,
    serviceId,
    gradeId,
    psId,
  ]);

  const show = (id: ReportFieldId) => fields.includes(id);
  const monthStandalone =
    show('month') && (show('year') || runs.length === 0);

  const filteredWorkers = workers.filter((w) => {
    if (!(matchesWorkerSearch(workerSearch, w.label) || w.id === workerId)) return false;
    if (show('includeArchived') && !includeArchived && w.id !== workerId) {
      return matchesWorkforceFilter(w.status_code, 'active');
    }
    return true;
  });

  const qLabel = (q: number) =>
    frUi ? quarterLabelFr(q as RendementQuarter) : quarterLabelAr(q as RendementQuarter);

  function statusLabel(status: string): string {
    if (status === 'draft') return t('payroll.statusDraft');
    if (status === 'calculated') return t('payroll.statusCalculated');
    if (status === 'closed') return t('payroll.statusClosed');
    return status;
  }

  const monthOptions = (() => {
    const fromRuns =
      runs.length > 0
        ? runs.map((r) => ({
            key: `${r.year}-${r.month}`,
            year: r.year,
            month: r.month,
            label: `${r.year} · ${formatMonthOption(r.month, i18n.language)} (${statusLabel(r.status)})`,
          }))
        : Array.from({ length: 12 }, (_, i) => {
            const m = i + 1;
            return {
              key: `${year}-${m}`,
              year,
              month: m,
              label: `${year} · ${formatMonthOption(m, i18n.language)}`,
            };
          });
    const key = `${year}-${month}`;
    if (!fromRuns.some((o) => o.key === key)) {
      return [
        {
          key,
          year,
          month,
          label: `${year} · ${formatMonthOption(month, i18n.language)}`,
        },
        ...fromRuns,
      ];
    }
    return fromRuns;
  })();

  const quarterOptions = (() => {
    const fromPeriods =
      quarters.length > 0
        ? quarters.map((r) => ({
            key: `${r.year}-${r.quarter}`,
            year: r.year,
            quarter: r.quarter as RendementQuarter,
            label: `${r.year} · ${qLabel(r.quarter)} (${statusLabel(r.status)})`,
          }))
        : ([1, 2, 3, 4] as RendementQuarter[]).map((q) => ({
            key: `${year}-${q}`,
            year,
            quarter: q,
            label: `${year} · ${qLabel(q)}`,
          }));
    const key = `${year}-${quarter}`;
    if (!fromPeriods.some((o) => o.key === key)) {
      return [
        {
          key,
          year,
          quarter,
          label: `${year} · ${qLabel(quarter)}`,
        },
        ...fromPeriods,
      ];
    }
    return fromPeriods;
  })();

  const yearChoices = (() => {
    const y = now.getFullYear();
    const set = new Set<number>([year, y, y - 1, y - 2, y + 1]);
    return [...set].sort((a, b) => b - a);
  })();

  return (
    <Dialog
      open={open}
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button icon={Icons.cancel} variant="secondary" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button icon={Icons.reports}
            variant="primary"
            disabled={busy}
            onClick={() =>
              void onConfirm({
                year,
                month,
                quarter,
                workerId,
                serviceId,
                gradeId,
                psId,
                workerScope,
                paymentChannel,
                locale,
                bordereau: bordereau.replace(/\D/g, '').padStart(6, '0').slice(-6),
                exportFormat,
                workforceFilter,
                includeArchived,
              })
            }
          >
            {busy ? t('common.loading') : (confirmLabel ?? t('payroll.runReport'))}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2.5">
        {(show('year') || monthStandalone) && (
          <Select
            label={t('common.year')}
            value={String(year)}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {yearChoices.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        )}
        {show('month') && monthStandalone && (
          <Select
            label={t('common.month')}
            value={String(month)}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {formatMonthOption(m, i18n.language)}
              </option>
            ))}
          </Select>
        )}
        {show('month') && !monthStandalone && (
          <Select
            label={t('payroll.reportMonth')}
            value={`${year}-${month}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split('-').map(Number);
              setYear(y);
              setMonth(m);
            }}
          >
            {monthOptions.map((o) => (
              <option key={o.key} value={`${o.year}-${o.month}`}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
        {show('quarter') && (
          <Select
            label={t('rendement.quarter')}
            value={`${year}-${quarter}`}
            onChange={(e) => {
              const [y, q] = e.target.value.split('-').map(Number);
              setYear(y);
              setQuarter(q as RendementQuarter);
            }}
          >
            {quarterOptions.map((o) => (
              <option key={o.key} value={`${o.year}-${o.quarter}`}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
        {show('workerId') && lockWorker && workerId && (
          <TextField
            label={t('personnel.reportWorker')}
            value={
              workers.length === 0
                ? t('common.loading')
                : (workers.find((w) => w.id === workerId)?.label ?? workerId)
            }
            readOnly
            disabled
          />
        )}
        {show('workerId') && !(lockWorker && workerId) && (
          <>
            {workers.length > 12 ? (
              <TextField
                label={t('common.searchWorker')}
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
              />
            ) : null}
            {show('includeArchived') && (
              <Checkbox
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                label={t('personnel.includeArchived')}
              />
            )}
            <Select
              label={t('personnel.reportWorker')}
              value={workerId}
              onChange={(e) => setWorkerId(e.target.value)}
            >
              <option value="">{t('personnel.reportPickWorker')}</option>
              {filteredWorkers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
              {workerId && !workers.some((w) => w.id === workerId) && (
                <option value={workerId}>{workerId}</option>
              )}
            </Select>
          </>
        )}
        {show('workforceFilter') && (
          <Select
            label={t('personnel.workforceFilter')}
            value={workforceFilter}
            onChange={(e) => setWorkforceFilter(e.target.value as WorkforceFilter)}
          >
            <option value="active">{t('personnel.active')}</option>
            <option value="archived">{t('personnel.archived')}</option>
            <option value="all">{t('personnel.allStatuses')}</option>
          </Select>
        )}
        {show('serviceId') && (
          <Select
            label={t('personnel.reportService')}
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
          >
            <option value="">{t('personnel.reportPickRef')}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        )}
        {show('gradeId') && (
          <SearchableSelect
            label={t('personnel.reportGrade')}
            value={gradeId}
            placeholder={t('personnel.reportPickRef')}
            searchPlaceholder={locale === 'fr' ? 'Rechercher un grade…' : 'بحث عن الرتبة…'}
            options={grades.map((g) => ({ value: g.id, label: g.label }))}
            onChange={(v) => setGradeId(v)}
          />
        )}
        {show('psId') && (
          <Select
            label={t('personnel.reportPs')}
            value={psId}
            onChange={(e) => setPsId(e.target.value)}
          >
            <option value="">{t('personnel.reportPickRef')}</option>
            {postes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        )}
        {show('workerScope') && (
          <Select
            label={t('payroll.scopeWorker')}
            value={workerScope}
            onChange={(e) => setWorkerScope(e.target.value as WorkerScope)}
          >
            <option value="all">{t('payroll.scopeAll')}</option>
            <option value="titulaire">{t('personnel.typeTitulaire')}</option>
            <option value="contractuel">{t('personnel.typeContractuel')}</option>
          </Select>
        )}
        {show('paymentChannel') && (
          <Select
            label={t('payroll.scopePayment')}
            value={paymentChannel}
            onChange={(e) => setPaymentChannel(e.target.value as PaymentChannelFilter)}
          >
            <option value="all">{t('payroll.scopePayAll')}</option>
            {PAYMENT_CHANNEL_FILTERS.map((c) => (
              <option key={c} value={c}>
                {t(
                  `payroll.channel${c === 'BANKS' ? 'Banks' : c === 'TRESOR' ? 'Tresor' : 'Ccp'}`,
                )}
              </option>
            ))}
          </Select>
        )}
        {show('locale') && (
          <Select
            label={t('payroll.printLocale')}
            value={locale}
            onChange={(e) => setLocale(e.target.value as DocumentLocale)}
          >
            <option value="ar">العربية</option>
            <option value="fr">Français</option>
          </Select>
        )}
        {show('bordereau') && (
          <TextField
            label={t('payroll.bordereau')}
            value={bordereau}
            maxLength={6}
            inputMode="numeric"
            className="font-mono"
            onChange={(e) => setBordereau(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        )}
        {show('exportFormat') && (
          <Select
            label={t('payroll.exportFormat')}
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as BankExportFormat)}
          >
            <option value="txt">{t('payroll.exportFormatTxt')}</option>
            <option value="excel">{t('payroll.exportFormatExcel')}</option>
          </Select>
        )}
      </div>
    </Dialog>
  );
}
