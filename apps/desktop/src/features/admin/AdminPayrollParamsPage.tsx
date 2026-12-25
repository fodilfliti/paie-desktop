/**
 * Admin — Editable payroll calculation parameters (add/edit only, no delete).
 * Stored in SQLite and cached once in memory at app startup (~5 KB RAM).
 * Supports standalone JSON Export/Import so params can be copied without touching the DB.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_PAYROLL_CONFIG,
  type CategoryScaleRow,
  type PayrollRuntimeConfig,
} from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  Icons,
  PageFrame,
  useFlashMsg,
} from '../../components/ui';
import {
  exportPayrollParamsJson,
  importPayrollParamsJson,
  loadCategoryScaleRows,
  loadPayrollConfigIntoMemory,
  saveCategoryScaleRows,
  savePayrollConfigToDb,
} from '../payroll/payrollConfigStore';

type TabKey = 'scale' | 'rates' | 'indemnities' | 'irg';

const ECHELONS = [
  'e1', 'e2', 'e3', 'e4', 'e5', 'e6',
  'e7', 'e8', 'e9', 'e10', 'e11', 'e12',
] as const;

const NUM_CLS =
  'w-full rounded-sm border border-strong bg-desk-raised px-1.5 py-1 text-end text-xs tabular-nums text-ink focus:border-[var(--accent)] focus:outline-none';

export function AdminPayrollParamsPage() {
  const { t } = useTranslation();
  const { setMsg, setMsgTone } = useFlashMsg();
  const [tab, setTab] = useState<TabKey>('scale');
  const [cfg, setCfg] = useState<PayrollRuntimeConfig>(DEFAULT_PAYROLL_CONFIG);
  const [scales, setScales] = useState<CategoryScaleRow[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const [c, s] = await Promise.all([
        loadPayrollConfigIntoMemory(),
        loadCategoryScaleRows(),
      ]);
      setCfg(c);
      setScales(s);
    })();
  }, []);

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  async function handleSave() {
    setBusy(true);
    try {
      const saved = await savePayrollConfigToDb(cfg);
      await saveCategoryScaleRows(scales);
      setCfg(saved);
      flash(t('admin.payrollParamsSaved'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    setBusy(true);
    try {
      const ok = await exportPayrollParamsJson(cfg, scales);
      if (ok) flash(t('admin.payrollParamsExported'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setBusy(true);
    try {
      const res = await importPayrollParamsJson();
      if (res.cancelled) return;
      if (!res.ok) {
        flash(res.error ?? t('admin.payrollParamsImportErr'), 'error');
        return;
      }
      if (res.config) setCfg(res.config);
      if (res.categoryScale) setScales(res.categoryScale);
      flash(t('admin.payrollParamsImported'));
    } finally {
      setBusy(false);
    }
  }

  function handleResetDefaults() {
    setCfg({
      ...DEFAULT_PAYROLL_CONFIG,
      ifcByCategory: { ...DEFAULT_PAYROLL_CONFIG.ifcByCategory },
      indemnityRates: { ...DEFAULT_PAYROLL_CONFIG.indemnityRates },
      irgBands: DEFAULT_PAYROLL_CONFIG.irgBands.map((b) => ({ ...b })),
    });
    flash(t('admin.payrollParamsResetHint'));
  }

  function addCategoryRow() {
    const maxCat = scales.reduce((m, r) => Math.max(m, r.category_no), 0);
    const nextCat = maxCat + 1;
    setScales((prev) => [
      ...prev,
      {
        category_no: nextCat,
        base_index: 0,
        e1: 0, e2: 0, e3: 0, e4: 0, e5: 0, e6: 0,
        e7: 0, e8: 0, e9: 0, e10: 0, e11: 0, e12: 0,
      },
    ]);
  }

  function updateScaleCell(
    catNo: number,
    field: 'base_index' | (typeof ECHELONS)[number],
    val: string,
  ) {
    const num = Number(val);
    setScales((prev) =>
      prev.map((r) =>
        r.category_no === catNo
          ? { ...r, [field]: Number.isFinite(num) ? num : 0 }
          : r,
      ),
    );
  }

  function updateIfc(catNo: number, val: string) {
    const num = Number(val);
    setCfg((prev) => ({
      ...prev,
      ifcByCategory: {
        ...prev.ifcByCategory,
        [catNo]: Number.isFinite(num) ? num : 0,
      },
    }));
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'scale', label: t('admin.payrollTabScale') },
    { key: 'rates', label: t('admin.payrollTabRates') },
    { key: 'indemnities', label: t('admin.payrollTabIndemnities') },
    { key: 'irg', label: t('admin.payrollTabIrg') },
  ];

  return (
    <PageFrame
      title={t('admin.payrollParamsTitle')}
      subtitle={t('admin.payrollParamsSubtitle')}
      command={
        <CommandBar>
          <Button icon={Icons.save} variant="primary" disabled={busy} onClick={() => void handleSave()}>
            {t('common.save')}
          </Button>
          <CommandSep />
          <Button icon={Icons.export} variant="secondary" disabled={busy} onClick={() => void handleExport()}>
            {t('admin.payrollParamsExport')}
          </Button>
          <Button icon={Icons.folder} variant="secondary" disabled={busy} onClick={() => void handleImport()}>
            {t('admin.payrollParamsImport')}
          </Button>
          <CommandSep />
          <Button icon={Icons.refresh} variant="secondary" disabled={busy} onClick={handleResetDefaults}>
            {t('admin.payrollParamsReset')}
          </Button>
        </CommandBar>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3">
        <div className="flex flex-wrap gap-1.5 border-b border-strong pb-2">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-sm border px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === item.key
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-strong bg-desk-raised text-ink hover:bg-[var(--control-hover)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'scale' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-navy">{t('admin.payrollIfcDefault')}:</span>
                <input
                  type="number"
                  className={`${NUM_CLS} !w-24`}
                  value={cfg.ifcDefaultHighCat}
                  onChange={(e) =>
                    setCfg((p) => ({ ...p, ifcDefaultHighCat: Number(e.target.value) || 0 }))
                  }
                />
                <span className="text-ink-muted">DA</span>
              </div>
              <Button icon={Icons.add} variant="secondary" onClick={addCategoryRow}>
                {t('admin.payrollAddCategory')}
              </Button>
            </div>
            <div className="overflow-x-auto rounded-sm border border-strong bg-desk-raised">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-strong bg-desk-chrome text-navy">
                    <th className="px-2 py-1.5 text-center">الصنف</th>
                    <th className="px-2 py-1.5 text-center">القاعدي</th>
                    <th className="px-2 py-1.5 text-center">IFC (DA)</th>
                    {ECHELONS.map((ek, i) => (
                      <th key={ek} className="px-1.5 py-1.5 text-center">د{i + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scales.map((row) => {
                    const ifcVal =
                      cfg.ifcByCategory[row.category_no] ?? cfg.ifcDefaultHighCat;
                    return (
                      <tr key={row.category_no} className="border-b border-desk last:border-b-0">
                        <td className="px-2 py-1 text-center font-bold text-navy">
                          {row.category_no}
                        </td>
                        <td className="p-1">
                          <input
                            type="number"
                            className={`${NUM_CLS} !w-16`}
                            value={row.base_index}
                            onChange={(e) => updateScaleCell(row.category_no, 'base_index', e.target.value)}
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="number"
                            className={`${NUM_CLS} !w-20`}
                            value={ifcVal}
                            onChange={(e) => updateIfc(row.category_no, e.target.value)}
                          />
                        </td>
                        {ECHELONS.map((ek) => (
                          <td key={ek} className="p-1">
                            <input
                              type="number"
                              className={`${NUM_CLS} !w-14`}
                              value={row[ek] ?? 0}
                              onChange={(e) => updateScaleCell(row.category_no, ek, e.target.value)}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'rates' && (
          <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
            {(
              [
                ['pointValueDa', 'قيمة النقطة الاستدلالية (DA)', 1],
                ['contractIepPerYear', 'الخبرة للمتعاقدين (‰ / سنة — 14 = 1.40%)', 0.1],
                ['cnasEmployeeRate', 'نسبة الضمان الاجتماعي CNAS (0.09 = 9%)', 0.01],
                ['afPerChild', 'المنح العائلية للطفل (DA)', 1],
                ['suWithChildren', 'الأجر الوحيد مع أطفال (DA)', 1],
                ['suNoChildren', 'الأجر الوحيد بدون أطفال (DA)', 0.5],
                ['majorationPerChildOver10', 'زيادة الطفل ≥ 10 سنوات (DA)', 0.25],
                ['majorationMaxChildren', 'الحد الأقصى لأطفال الزيادة', 1],
                ['afMaxAgeYears', 'السن الأقصى للمنح (ذكور)', 1],
                ['majorationMinAgeYears', 'السن الأدنى للزيادة', 1],
              ] as const
            ).map(([key, label, step]) => (
              <label key={key} className="flex flex-col gap-1 rounded-sm border border-desk bg-desk-raised p-2.5 text-xs">
                <span className="font-semibold text-navy">{label}</span>
                <input
                  type="number"
                  step={step}
                  className={NUM_CLS}
                  value={cfg[key]}
                  onChange={(e) =>
                    setCfg((p) => ({ ...p, [key]: Number(e.target.value) || 0 }))
                  }
                />
              </label>
            ))}
          </div>
        )}

        {tab === 'indemnities' && (
          <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
            {(
              [
                ['adminIsaa', 'إداري — ISAA (0.10 = 10%)', 0.01],
                ['adminIfsLow', 'إداري — IFS صنف < 11 (0.25 = 25%)', 0.01],
                ['adminIfsHigh', 'إداري — IFS صنف ≥ 11 (0.40 = 40%)', 0.01],
                ['adminIfsHighFromCat', 'إداري — عتبة الصنف لـ IFS المرتفع', 1],
                ['techIra', 'تقني — IRA / TP (0.20 = 20%)', 0.01],
                ['techNuisance', 'تقني — الضرر Nuisance (0.20 = 20%)', 0.01],
                ['techIfsLow', 'تقني — IFS صنف < 11 (0.30 = 30%)', 0.01],
                ['techIfsHigh', 'تقني — IFS صنف ≥ 11 (0.40 = 40%)', 0.01],
                ['techIfsHighFromCat', 'تقني — عتبة الصنف لـ IFS المرتفع', 1],
                ['contractIsaa', 'متعاقد — ISAA (0.10 = 10%)', 0.01],
                ['contractGradeRate', 'متعاقد — علاوة الرتبة (0.25 = 25%)', 0.01],
              ] as const
            ).map(([key, label, step]) => (
              <label key={key} className="flex flex-col gap-1 rounded-sm border border-desk bg-desk-raised p-2.5 text-xs">
                <span className="font-semibold text-navy">{label}</span>
                <input
                  type="number"
                  step={step}
                  className={NUM_CLS}
                  value={cfg.indemnityRates[key]}
                  onChange={(e) =>
                    setCfg((p) => ({
                      ...p,
                      indemnityRates: {
                        ...p.indemnityRates,
                        [key]: Number(e.target.value) || 0,
                      },
                    }))
                  }
                />
              </label>
            ))}
          </div>
        )}

        {tab === 'irg' && (
          <div className="max-w-2xl overflow-x-auto rounded-sm border border-strong bg-desk-raised">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-strong bg-desk-chrome text-navy">
                  <th className="px-2 py-1.5 text-center">#</th>
                  <th className="px-2 py-1.5 text-center">من (سنوي DA)</th>
                  <th className="px-2 py-1.5 text-center">إلى (فارغ = مفتوح)</th>
                  <th className="px-2 py-1.5 text-center">النسبة (0.23 = 23%)</th>
                </tr>
              </thead>
              <tbody>
                {cfg.irgBands.map((b, i) => (
                  <tr key={i} className="border-b border-desk last:border-b-0">
                    <td className="px-2 py-1 text-center font-bold text-navy">{i + 1}</td>
                    <td className="p-1">
                      <input
                        type="number"
                        className={NUM_CLS}
                        value={b.annualFrom}
                        onChange={(e) =>
                          setCfg((p) => ({
                            ...p,
                            irgBands: p.irgBands.map((row, idx) =>
                              idx === i ? { ...row, annualFrom: Number(e.target.value) || 0 } : row,
                            ),
                          }))
                        }
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        className={NUM_CLS}
                        value={b.annualTo ?? ''}
                        placeholder="∞"
                        onChange={(e) =>
                          setCfg((p) => ({
                            ...p,
                            irgBands: p.irgBands.map((row, idx) =>
                              idx === i
                                ? {
                                    ...row,
                                    annualTo: e.target.value === '' ? null : Number(e.target.value) || 0,
                                  }
                                : row,
                            ),
                          }))
                        }
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        step="0.01"
                        className={NUM_CLS}
                        value={b.rate}
                        onChange={(e) =>
                          setCfg((p) => ({
                            ...p,
                            irgBands: p.irgBands.map((row, idx) =>
                              idx === i ? { ...row, rate: Number(e.target.value) || 0 } : row,
                            ),
                          }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageFrame>
  );
}
