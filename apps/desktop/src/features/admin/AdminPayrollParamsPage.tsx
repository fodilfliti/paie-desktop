/**
 * Admin — payroll calculation parameters (core engine values).
 * Read-only until "تعديل"; every save goes through validation + a confirm listing the changes.
 * Nothing is deleted: categories and IRG brackets can be added and edited only.
 * Point value is owned by References (ref_point_value) and shown here read-only.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  chainIrgBands,
  DEFAULT_PAYROLL_CONFIG,
  fromDisplayValue,
  PAYROLL_PARAM_FIELDS,
  readPayrollParam,
  toDisplayValue,
  validatePayrollConfig,
  writePayrollParam,
  type CategoryScaleRow,
  type IrgBandConfig,
  type PayrollParamFieldSpec,
  type PayrollParamScope,
  type PayrollRuntimeConfig,
} from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  Dialog,
  Icons,
  PageFrame,
  useFlashMsg,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import {
  exportPayrollParamsJson,
  importPayrollParamsJson,
  loadCategoryScaleRows,
  loadPayrollConfigIntoMemory,
  saveCategoryScaleRows,
  savePayrollConfigToDb,
} from '../payroll/payrollConfigStore';

type TabKey = 'all' | 'titulaire' | 'contractuel' | 'scale' | 'irg';

const ECHELONS = [
  'e1', 'e2', 'e3', 'e4', 'e5', 'e6',
  'e7', 'e8', 'e9', 'e10', 'e11', 'e12',
] as const;

const INPUT_CLS =
  'w-full rounded-sm border bg-desk-raised px-2 py-1.5 text-end text-[13px] tabular-nums text-ink focus:outline-none disabled:cursor-not-allowed disabled:bg-desk-chrome disabled:text-ink-secondary';

const SCOPE_STYLE: Record<PayrollParamScope, { cls: string; text: string }> = {
  all: {
    cls: 'border-sky-500/50 bg-sky-50 text-sky-900',
    text: 'يُطبَّق على جميع العمال (المرسمون والمتعاقدون)',
  },
  titulaire: {
    cls: 'border-emerald-500/50 bg-emerald-50 text-emerald-900',
    text: 'يُطبَّق على المرسمين (الأسلاك) فقط',
  },
  contractuel: {
    cls: 'border-amber-500/60 bg-amber-50 text-amber-900',
    text: 'يُطبَّق على المتعاقدين فقط',
  },
};

const INT_UNITS: Record<string, string> = {
  majorationMaxChildren: 'طفل',
  afMaxAgeYears: 'سنة',
  majorationMinAgeYears: 'سنة',
  'indemnityRates.adminIfsHighFromCat': 'صنف',
  'indemnityRates.techIfsHighFromCat': 'صنف',
};

function unitOf(f: PayrollParamFieldSpec): string {
  if (f.kind === 'percent') return '%';
  if (f.kind === 'permilleYear') return '% / سنة';
  if (f.kind === 'da') return 'دج';
  return INT_UNITS[f.path] ?? '';
}

function fmt(n: number): string {
  return Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : '';
}

function parseInput(raw: string): number {
  const s = raw.trim().replace(',', '.');
  if (s === '') return Number.NaN;
  return Number(s);
}

function fmtDa(n: number | null): string {
  if (n == null) return '∞';
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

type Drafts = Record<string, string>;
type IrgDraftRow = { to: string; rate: string };

function draftsFrom(cfg: PayrollRuntimeConfig): Drafts {
  const d: Drafts = {};
  for (const f of PAYROLL_PARAM_FIELDS) {
    d[f.path] = fmt(toDisplayValue(f.kind, readPayrollParam(cfg, f.path)));
  }
  return d;
}

function irgDraftFrom(bands: IrgBandConfig[]): IrgDraftRow[] {
  return bands.map((b) => ({
    to: b.annualTo == null ? '' : fmt(b.annualTo),
    rate: fmt(b.rate * 100),
  }));
}

function bandsFromDraft(rows: IrgDraftRow[]): IrgBandConfig[] {
  return chainIrgBands(
    rows.map((r, i) => ({
      annualFrom: 0,
      annualTo: i === rows.length - 1 ? null : parseInput(r.to),
      rate: fromDisplayValue('percent', parseInput(r.rate)),
    })),
  );
}

function applyDrafts(base: PayrollRuntimeConfig, drafts: Drafts, irg: IrgDraftRow[]): PayrollRuntimeConfig {
  let next: PayrollRuntimeConfig = { ...base };
  for (const f of PAYROLL_PARAM_FIELDS) {
    next = writePayrollParam(next, f.path, fromDisplayValue(f.kind, parseInput(drafts[f.path] ?? '')));
  }
  return { ...next, irgBands: bandsFromDraft(irg) };
}

function Banner({ tone, children }: { tone: 'info' | 'warn'; children: ReactNode }) {
  return (
    <div
      className={`flex items-start gap-2 rounded-sm border px-3 py-2 text-[13px] leading-relaxed ${
        tone === 'warn'
          ? 'border-amber-500/60 bg-amber-50 text-amber-900'
          : 'border-strong bg-desk-chrome text-ink-secondary'
      }`}
    >
      <Icons.help size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

function ScopeBanner({ scope }: { scope: PayrollParamScope }) {
  const s = SCOPE_STYLE[scope];
  return (
    <div className={`rounded-sm border px-3 py-1.5 text-[13px] font-semibold ${s.cls}`}>{s.text}</div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-sm border border-strong bg-desk-raised p-3 shadow-sm">
      <h3 className="mb-2.5 border-b border-desk pb-1.5 text-[14px] font-bold text-navy">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  );
}

function ParamField({
  spec,
  value,
  error,
  editing,
  onChange,
}: {
  spec: PayrollParamFieldSpec;
  value: string;
  error?: string;
  editing: boolean;
  onChange: (v: string) => void;
}) {
  const unit = unitOf(spec);
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[13px] font-semibold text-ink">{spec.label_ar}</span>
      <div className="flex items-stretch">
        <input
          type="text"
          inputMode="decimal"
          disabled={!editing}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${INPUT_CLS} ${
            error ? 'border-danger focus:border-danger' : 'border-strong focus:border-[var(--accent)]'
          } ${unit ? 'rounded-e-none' : ''}`}
        />
        {unit ? (
          <span className="inline-flex min-w-[3rem] items-center justify-center rounded-e-sm border border-s-0 border-strong bg-desk-chrome px-2 text-[12px] font-semibold text-ink-secondary">
            {unit}
          </span>
        ) : null}
      </div>
      {error ? (
        <span className="text-[12px] font-medium text-danger">{error}</span>
      ) : (
        <span className="text-[12px] leading-snug text-ink-muted">
          {spec.hint_ar}
          {spec.kind === 'percent' ? ' (من 0 إلى 100)' : ` (من ${spec.min} إلى ${spec.max})`}
        </span>
      )}
    </label>
  );
}

type CatDraft = {
  isNew: boolean;
  category_no: string;
  base_index: string;
  ifc: string;
  e: string[];
};

export function AdminPayrollParamsPage() {
  const { t } = useTranslation();
  const { go } = useAuth();
  const { setMsg, setMsgTone } = useFlashMsg();
  const [tab, setTab] = useState<TabKey>('all');
  const [cfg, setCfg] = useState<PayrollRuntimeConfig>(DEFAULT_PAYROLL_CONFIG);
  const [scales, setScales] = useState<CategoryScaleRow[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Drafts>(() => draftsFrom(DEFAULT_PAYROLL_CONFIG));
  const [irgDraft, setIrgDraft] = useState<IrgDraftRow[]>(() => irgDraftFrom(DEFAULT_PAYROLL_CONFIG.irgBands));
  const [savedIrgCount, setSavedIrgCount] = useState(DEFAULT_PAYROLL_CONFIG.irgBands.length);
  const [confirmSave, setConfirmSave] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [catDialog, setCatDialog] = useState<CatDraft | null>(null);

  function syncDrafts(c: PayrollRuntimeConfig) {
    setDrafts(draftsFrom(c));
    setIrgDraft(irgDraftFrom(c.irgBands));
    setSavedIrgCount(c.irgBands.length);
  }

  async function reloadFromDb() {
    const [c, s] = await Promise.all([loadPayrollConfigIntoMemory(), loadCategoryScaleRows()]);
    setCfg(c);
    setScales(s);
    syncDrafts(c);
  }

  useEffect(() => {
    void reloadFromDb();
  }, []);

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  const candidate = useMemo(() => applyDrafts(cfg, drafts, irgDraft), [cfg, drafts, irgDraft]);
  const errors = useMemo(() => (editing ? validatePayrollConfig(candidate) : []), [editing, candidate]);
  const errorByPath = useMemo(() => {
    const m: Record<string, string> = {};
    for (const e of errors) if (!m[e.path]) m[e.path] = e.message_ar;
    return m;
  }, [errors]);
  const irgErrors = errors.filter((e) => e.path.startsWith('irgBands'));

  const changes = useMemo(() => {
    const out: { label: string; from: string; to: string }[] = [];
    for (const f of PAYROLL_PARAM_FIELDS) {
      const a = toDisplayValue(f.kind, readPayrollParam(cfg, f.path));
      const b = toDisplayValue(f.kind, readPayrollParam(candidate, f.path));
      if (fmt(a) !== fmt(b)) {
        const scope = f.scope === 'all' ? 'عام' : f.scope === 'titulaire' ? 'مرسمون' : 'متعاقدون';
        out.push({ label: `${scope} — ${f.group} — ${f.label_ar}`, from: `${fmt(a)} ${unitOf(f)}`, to: `${fmt(b)} ${unitOf(f)}` });
      }
    }
    if (JSON.stringify(cfg.irgBands) !== JSON.stringify(candidate.irgBands)) {
      out.push({
        label: 'جدول IRG',
        from: `${cfg.irgBands.length} شرائح`,
        to: `${candidate.irgBands.length} شرائح (تم تعديل القيم)`,
      });
    }
    return out;
  }, [cfg, candidate]);

  function startEdit() {
    syncDrafts(cfg);
    setEditing(true);
  }

  function cancelEdit() {
    syncDrafts(cfg);
    setEditing(false);
  }

  function requestSave() {
    if (errors.length > 0) {
      flash(`لا يمكن الحفظ: ${errors.length} خطأ — صحّح الحقول المعلّمة بالأحمر`, 'error');
      return;
    }
    if (changes.length === 0) {
      setEditing(false);
      flash('لا يوجد أي تغيير للحفظ');
      return;
    }
    setConfirmSave(true);
  }

  async function doSave() {
    setConfirmSave(false);
    setBusy(true);
    try {
      const saved = await savePayrollConfigToDb(candidate);
      const fresh = await loadPayrollConfigIntoMemory();
      setCfg(fresh ?? saved);
      syncDrafts(fresh ?? saved);
      setEditing(false);
      flash(t('admin.payrollParamsSaved'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function doResetDefaults() {
    setConfirmReset(false);
    setDrafts(draftsFrom(DEFAULT_PAYROLL_CONFIG));
    setIrgDraft(irgDraftFrom(DEFAULT_PAYROLL_CONFIG.irgBands));
    flash(t('admin.payrollParamsResetHint'));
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
        flash(`${t('admin.payrollParamsImportErr')} ${res.error ?? ''}`.trim(), 'error');
        return;
      }
      if (res.config) {
        setCfg(res.config);
        syncDrafts(res.config);
      }
      if (res.categoryScale) setScales(res.categoryScale);
      flash(t('admin.payrollParamsImported'));
    } finally {
      setBusy(false);
    }
  }

  function setDraft(path: string, v: string) {
    setDrafts((d) => ({ ...d, [path]: v }));
  }

  function addIrgRow() {
    setIrgDraft((rows) => {
      const bands = bandsFromDraft(rows);
      const last = bands[bands.length - 1]!;
      const suggested = last.annualFrom > 0 ? last.annualFrom * 2 : 240000;
      const next = rows.map((r, i) => (i === rows.length - 1 ? { ...r, to: fmt(suggested) } : r));
      return [...next, { to: '', rate: rows[rows.length - 1]?.rate ?? '0' }];
    });
  }

  function removeIrgRow(index: number) {
    setIrgDraft((rows) => {
      const next = rows.filter((_, i) => i !== index);
      return next.map((r, i) => (i === next.length - 1 ? { ...r, to: '' } : r));
    });
  }

  // ---------- category dialog ----------
  function openAddCategoryDialog() {
    const maxCat = scales.reduce((m, r) => Math.max(m, r.category_no), 0);
    setCatDialog({
      isNew: true,
      category_no: String(maxCat + 1),
      base_index: '',
      ifc: fmt(cfg.ifcDefaultHighCat),
      e: ECHELONS.map(() => ''),
    });
  }

  function openEditCategoryDialog(row: CategoryScaleRow) {
    setCatDialog({
      isNew: false,
      category_no: String(row.category_no),
      base_index: fmt(row.base_index),
      ifc: fmt(cfg.ifcByCategory[row.category_no] ?? cfg.ifcDefaultHighCat),
      e: ECHELONS.map((k) => (row[k] == null ? '' : fmt(Number(row[k])))),
    });
  }

  const catErrors = useMemo(() => {
    const err: Record<string, string> = {};
    if (!catDialog) return err;
    const cat = parseInput(catDialog.category_no);
    if (!Number.isInteger(cat) || cat < 1 || cat > 99) err.category_no = 'رقم الصنف: عدد صحيح من 1 إلى 99';
    else if (catDialog.isNew && scales.some((r) => r.category_no === cat)) err.category_no = `الصنف ${cat} موجود — استعمل زر تعديل`;
    const base = parseInput(catDialog.base_index);
    if (!Number.isInteger(base) || base < 1 || base > 5000) err.base_index = 'الرقم الاستدلالي: عدد صحيح من 1 إلى 5000';
    const ifc = parseInput(catDialog.ifc);
    if (!Number.isFinite(ifc) || ifc < 0 || ifc > 1000000) err.ifc = 'IFC: من 0 إلى 1000000 دج';
    catDialog.e.forEach((v, i) => {
      if (v.trim() === '') return;
      const n = parseInput(v);
      if (!Number.isInteger(n) || n < 0 || n > 5000) err[`e${i + 1}`] = 'عدد صحيح 0–5000';
    });
    return err;
  }, [catDialog, scales]);

  async function saveCategoryDialog() {
    if (!catDialog || Object.keys(catErrors).length > 0) return;
    const catNo = parseInput(catDialog.category_no);
    const row: CategoryScaleRow = {
      category_no: catNo,
      base_index: parseInput(catDialog.base_index),
      e1: null, e2: null, e3: null, e4: null, e5: null, e6: null,
      e7: null, e8: null, e9: null, e10: null, e11: null, e12: null,
    };
    ECHELONS.forEach((k, i) => {
      const v = catDialog.e[i]!.trim();
      row[k] = v === '' ? null : parseInput(v);
    });
    setBusy(true);
    try {
      await saveCategoryScaleRows([row]);
      const saved = await savePayrollConfigToDb({
        ...cfg,
        ifcByCategory: { ...cfg.ifcByCategory, [catNo]: parseInput(catDialog.ifc) },
      });
      setCfg(saved);
      setScales(await loadCategoryScaleRows());
      setCatDialog(null);
      flash(t('admin.payrollParamsSaved'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  const tabs: { key: TabKey; label: string; scope: PayrollParamScope }[] = [
    { key: 'all', label: 'عام — كل العمال', scope: 'all' },
    { key: 'titulaire', label: 'المرسمون (الأسلاك)', scope: 'titulaire' },
    { key: 'contractuel', label: 'المتعاقدون', scope: 'contractuel' },
    { key: 'scale', label: 'سلم الأصناف و IFC', scope: 'all' },
    { key: 'irg', label: 'جدول IRG', scope: 'all' },
  ];
  const activeScope = tabs.find((x) => x.key === tab)!.scope;

  function renderFields(scope: PayrollParamScope) {
    const fields = PAYROLL_PARAM_FIELDS.filter((f) => f.scope === scope);
    const groups = [...new Set(fields.map((f) => f.group))];
    return groups.map((g) => (
      <Section key={g} title={g}>
        {fields
          .filter((f) => f.group === g)
          .map((f) => (
            <ParamField
              key={f.path}
              spec={f}
              editing={editing}
              value={editing ? (drafts[f.path] ?? '') : fmt(toDisplayValue(f.kind, readPayrollParam(cfg, f.path)))}
              error={errorByPath[f.path]}
              onChange={(v) => setDraft(f.path, v)}
            />
          ))}
      </Section>
    ));
  }

  const viewBands = editing ? candidate.irgBands : cfg.irgBands;

  return (
    <PageFrame
      title={t('admin.payrollParamsTitle')}
      subtitle={t('admin.payrollParamsSubtitle')}
      command={
        <CommandBar>
          <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'admin' })}>
            {t('admin.title')}
          </Button>
          <CommandSep />
          {!editing ? (
            <Button icon={Icons.edit} variant="primary" disabled={busy} onClick={startEdit}>
              {t('common.edit')}
            </Button>
          ) : (
            <>
              <Button icon={Icons.save} variant="primary" disabled={busy} onClick={requestSave}>
                {t('common.save')}
                {errors.length > 0 ? ` (${errors.length} خطأ)` : changes.length > 0 ? ` (${changes.length})` : ''}
              </Button>
              <Button icon={Icons.cancel} variant="secondary" disabled={busy} onClick={cancelEdit}>
                {t('common.cancel')}
              </Button>
              <Button icon={Icons.refresh} variant="secondary" disabled={busy} onClick={() => setConfirmReset(true)}>
                {t('admin.payrollParamsReset')}
              </Button>
            </>
          )}
          <CommandSep />
          <Button icon={Icons.help} variant="secondary" disabled={busy} onClick={() => go({ page: 'payroll-guide' })}>
            دليل الحساب
          </Button>
          <Button icon={Icons.export} variant="secondary" disabled={busy || editing} onClick={() => void handleExport()}>
            {t('admin.payrollParamsExport')}
          </Button>
          <Button icon={Icons.folder} variant="secondary" disabled={busy || editing} onClick={() => void handleImport()}>
            {t('admin.payrollParamsImport')}
          </Button>
        </CommandBar>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3">
        {editing ? (
          <Banner tone="warn">
            <b>وضع التعديل مفعّل.</b> لم يُحفظ أي شيء بعد. راجع القيم ثم اضغط «حفظ» — ستظهر لك قائمة
            بكل التغييرات قبل التأكيد. الحقول الخاطئة تظهر باللون الأحمر ولا يمكن الحفظ قبل تصحيحها.
          </Banner>
        ) : (
          <Banner tone="info">
            هذه القيم هي أساس حساب كل الرواتب. اضغط «تعديل» لتغييرها. التغييرات تُطبَّق عند إعادة حساب
            الشهر. النسب تُكتب كأرقام عادية (مثال: 9 تعني 9%) ولا يمكن أن تتجاوز 100.
          </Banner>
        )}

        <div className="flex flex-wrap gap-1.5 border-b border-strong pb-2">
          {tabs.map((item) => {
            const tabErrors = editing
              ? errors.filter((e) => {
                  if (item.key === 'irg') return e.path.startsWith('irgBands');
                  if (item.key === 'scale') return e.path.startsWith('ifcByCategory');
                  const spec = PAYROLL_PARAM_FIELDS.find((f) => f.path === e.path);
                  return spec?.scope === item.key;
                }).length
              : 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded-sm border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                  tab === item.key
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-strong bg-desk-raised text-ink hover:bg-[var(--control-hover)]'
                }`}
              >
                {item.label}
                {tabErrors > 0 ? (
                  <span className="ms-1.5 rounded-full bg-danger px-1.5 text-[11px] text-white">{tabErrors}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <ScopeBanner scope={activeScope} />

        {tab === 'all' && (
          <div className="flex flex-col gap-3">
            <section className="rounded-sm border border-strong bg-desk-raised p-3 shadow-sm">
              <h3 className="mb-2.5 border-b border-desk pb-1.5 text-[14px] font-bold text-navy">
                قيمة النقطة الاستدلالية
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[22px] font-bold tabular-nums text-navy">{fmt(cfg.pointValueDa)} دج</span>
                <span className="text-[12.5px] text-ink-muted">
                  تُدار من صفحة المراجع (مع تاريخ السريان). الراتب القاعدي = الرقم الاستدلالي × هذه القيمة.
                </span>
                <Button
                  icon={Icons.pointValue}
                  variant="secondary"
                  onClick={() => go({ page: 'references', refTab: 'point', refNonce: Date.now() })}
                >
                  تغيير من المراجع
                </Button>
              </div>
            </section>
            {renderFields('all')}
          </div>
        )}

        {tab === 'titulaire' && <div className="flex flex-col gap-3">{renderFields('titulaire')}</div>}

        {tab === 'contractuel' && (
          <div className="flex flex-col gap-3">
            {renderFields('contractuel')}
            <Banner tone="info">
              الضمان الاجتماعي، المنح العائلية، IFC وجدول IRG تُطبَّق أيضاً على المتعاقدين — تجدها في تبويب
              «عام» وفي «سلم الأصناف و IFC».
            </Banner>
          </div>
        )}

        {tab === 'scale' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12.5px] text-ink-muted">
                الأصناف التي ليس لها مبلغ IFC خاص تأخذ <b className="text-navy">{fmtDa(cfg.ifcDefaultHighCat)} دج</b>{' '}
                (يُعدَّل من تبويب «عام»). لا يمكن حذف صنف — فقط إضافة أو تعديل.
              </p>
              <Button icon={Icons.add} variant="primary" disabled={busy || editing} onClick={openAddCategoryDialog}>
                {t('admin.payrollAddCategory')}
              </Button>
            </div>
            <div className="overflow-x-auto rounded-sm border border-strong bg-desk-raised">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-strong bg-desk-chrome text-navy">
                    <th className="px-2 py-1.5 text-center">الصنف</th>
                    <th className="px-2 py-1.5 text-center">الرقم القاعدي</th>
                    <th className="px-2 py-1.5 text-center">الراتب القاعدي (دج)</th>
                    <th className="px-2 py-1.5 text-center">IFC (دج)</th>
                    {ECHELONS.map((ek, i) => (
                      <th key={ek} className="px-1.5 py-1.5 text-center">د{i + 1}</th>
                    ))}
                    <th className="px-2 py-1.5 text-center" />
                  </tr>
                </thead>
                <tbody>
                  {scales.map((row) => {
                    const own = cfg.ifcByCategory[row.category_no];
                    return (
                      <tr key={row.category_no} className="border-b border-desk last:border-b-0 hover:bg-[var(--control-hover)]">
                        <td className="px-2 py-1.5 text-center font-bold tabular-nums text-navy">{row.category_no}</td>
                        <td className="px-2 py-1.5 text-center tabular-nums">{row.base_index}</td>
                        <td className="px-2 py-1.5 text-center tabular-nums text-ink-secondary">
                          {fmtDa(row.base_index * cfg.pointValueDa)}
                        </td>
                        <td className="px-2 py-1.5 text-center font-semibold tabular-nums text-navy">
                          {fmtDa(own ?? cfg.ifcDefaultHighCat)}
                          {own == null ? <span className="ms-1 text-[11px] font-normal text-ink-muted">(افتراضي)</span> : null}
                        </td>
                        {ECHELONS.map((ek) => (
                          <td key={ek} className="px-1.5 py-1.5 text-center tabular-nums text-ink-secondary">
                            {row[ek] ?? '—'}
                          </td>
                        ))}
                        <td className="px-2 py-1 text-center">
                          <Button icon={Icons.edit} variant="secondary" disabled={busy || editing} onClick={() => openEditCategoryDialog(row)}>
                            {t('common.edit')}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'irg' && (
          <div className="flex max-w-4xl flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-strong bg-desk-raised px-3.5 py-2.5">
              <div className="space-y-0.5">
                <div className="text-[13px] font-bold text-navy">شرائح الضريبة على الدخل الإجمالي (IRG)</div>
                <div className="text-[12px] text-ink-muted">
                  كل شريحة تبدأ تلقائياً من نهاية الشريحة السابقة، وآخر شريحة مفتوحة (∞).
                  {!editing ? ' اضغط «تعديل» في الأعلى لتغيير القيم أو إضافة شريحة.' : ''}
                </div>
              </div>
              {editing ? (
                <Button icon={Icons.add} variant="primary" onClick={addIrgRow}>
                  إضافة شريحة
                </Button>
              ) : null}
            </div>

            <div className="overflow-x-auto rounded-sm border border-strong bg-desk-raised">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-strong bg-desk-chrome text-[12px] text-navy">
                    <th className="w-12 px-2.5 py-2 text-center">الشريحة</th>
                    <th className="px-3 py-2 text-center">من (سنوياً)</th>
                    <th className="px-3 py-2 text-center">إلى (سنوياً)</th>
                    <th className="px-3 py-2 text-center">المقابل الشهري</th>
                    <th className="w-32 px-3 py-2 text-center">النسبة</th>
                    {editing ? <th className="w-20 px-2 py-2 text-center" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {viewBands.map((b, i) => {
                    const last = i === viewBands.length - 1;
                    const rowErr = irgErrors.find((e) => e.path === `irgBands.${i}`);
                    const ratePct = fmt(b.rate * 100);
                    return (
                      <tr
                        key={i}
                        className={`border-b border-desk last:border-b-0 ${
                          rowErr ? 'bg-danger/5' : 'hover:bg-[var(--control-hover)]'
                        }`}
                      >
                        <td className="px-2.5 py-2 text-center font-bold tabular-nums text-navy">
                          {i + 1}
                        </td>
                        <td className="px-3 py-2 text-center tabular-nums text-ink-secondary">
                          {fmtDa(b.annualFrom)} <span className="text-[11px] text-ink-muted">دج</span>
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          {last ? (
                            <span className="inline-block rounded-sm bg-desk-chrome px-2.5 py-0.5 text-[12px] font-medium text-ink-muted">
                              ∞ مفتوحة
                            </span>
                          ) : editing ? (
                            <div className="mx-auto flex w-40 items-stretch">
                              <input
                                type="text"
                                inputMode="decimal"
                                className={`h-8 w-full rounded-s-sm border bg-desk-raised px-2 text-center text-[13px] font-semibold tabular-nums text-ink outline-none ${
                                  rowErr ? 'border-danger' : 'border-strong focus:border-[var(--accent)]'
                                }`}
                                value={irgDraft[i]?.to ?? ''}
                                onChange={(e) =>
                                  setIrgDraft((rows) => rows.map((r, idx) => (idx === i ? { ...r, to: e.target.value } : r)))
                                }
                              />
                              <span className="flex items-center rounded-e-sm border border-s-0 border-strong bg-desk-chrome px-2 text-[11px] text-ink-muted">
                                دج
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium tabular-nums text-ink">
                              {fmtDa(b.annualTo)} <span className="text-[11px] font-normal text-ink-muted">دج</span>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center text-[12px] tabular-nums text-ink-muted">
                          {fmtDa(Math.round(b.annualFrom / 12))} — {b.annualTo == null ? '∞' : fmtDa(Math.round(b.annualTo / 12))}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          {editing ? (
                            <div className="mx-auto flex w-24 items-stretch">
                              <input
                                type="text"
                                inputMode="decimal"
                                className={`h-8 w-full rounded-s-sm border bg-desk-raised px-2 text-center text-[13px] font-semibold tabular-nums text-ink outline-none ${
                                  rowErr ? 'border-danger' : 'border-strong focus:border-[var(--accent)]'
                                }`}
                                value={irgDraft[i]?.rate ?? ''}
                                onChange={(e) =>
                                  setIrgDraft((rows) => rows.map((r, idx) => (idx === i ? { ...r, rate: e.target.value } : r)))
                                }
                              />
                              <span className="flex items-center rounded-e-sm border border-s-0 border-strong bg-desk-chrome px-2 text-[11px] font-semibold text-ink-muted">
                                %
                              </span>
                            </div>
                          ) : (
                            <span
                              className={`inline-block rounded-sm px-2.5 py-0.5 font-bold tabular-nums ${
                                b.rate === 0 ? 'bg-desk-chrome text-ink-muted' : 'bg-navy/10 text-navy'
                              }`}
                            >
                              {ratePct} %
                            </span>
                          )}
                        </td>
                        {editing ? (
                          <td className="px-2 py-1.5 text-center">
                            {i >= savedIrgCount ? (
                              <Button icon={Icons.cancel} variant="secondary" onClick={() => removeIrgRow(i)}>
                                إزالة
                              </Button>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="rounded-sm border border-sky-500/40 bg-sky-500/5 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-secondary">
              <div className="mb-1.5 flex items-center gap-2 font-bold text-navy">
                <span>تخفيض IRG (ثابت في الحساب — للعلم فقط)</span>
              </div>
              <ul className="list-inside list-disc space-y-1">
                <li>
                  <span className="font-semibold text-ink">التخفيض العام لكل العمال:</span> 40% من IRG الشهري،
                  بحد أدنى 1,000 دج وحد أقصى 1,500 دج.
                </li>
                <li>
                  <span className="font-semibold text-ink">العامل العادي (الأجر الخاضع من 30,000 إلى 35,000 دج شهرياً):</span>{' '}
                  (IRG − التخفيض) × 137 ÷ 51 − 27,925 ÷ 8.
                </li>
                <li>
                  <span className="font-semibold text-ink">ذوو الاحتياجات الخاصة (الأجر الخاضع من 30,000 إلى 42,500 دج شهرياً):</span>{' '}
                  (IRG − التخفيض) × 93 ÷ 61 − 81,213 ÷ 41.
                </li>
                <li>
                  <span className="font-semibold text-ink">أكثر من ذلك:</span> يُطبق التخفيض العام فقط.
                </li>
              </ul>
              <div className="mt-1.5 text-[11.5px] text-ink-muted">
                صفة «ذوو الاحتياجات الخاصة» تُحدَّد لكل عامل من بطاقته الشخصية. هذه المعادلات مأخوذة من قانون المالية
                ومرتبطة بالمحرك، لذلك لا يمكن تعديلها من هذه الشاشة.
              </div>
            </div>

            {irgErrors.length > 0 ? (
              <ul className="list-inside list-disc rounded-sm border border-danger/40 bg-danger/5 px-3 py-2 text-[12.5px] text-danger">
                {irgErrors.map((e, i) => (
                  <li key={i}>{e.message_ar}</li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmSave}
        title="تأكيد حفظ معايير الحساب"
        message={
          <div className="space-y-2 text-[13px]">
            <div>سيتم تطبيق التغييرات التالية على حساب الرواتب:</div>
            <ul className="space-y-1 rounded-sm border border-strong bg-desk-chrome p-2">
              {changes.map((c, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold text-ink">{c.label}</span>
                  <span className="tabular-nums">
                    <span className="text-ink-muted line-through">{c.from}</span> ← <b className="text-navy">{c.to}</b>
                  </span>
                </li>
              ))}
            </ul>
            <div className="font-semibold text-navy">أعد حساب الشهر بعد الحفظ لتطبيق القيم الجديدة.</div>
          </div>
        }
        confirmLabel={t('common.save')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void doSave()}
        onCancel={() => setConfirmSave(false)}
      />

      <ConfirmDialog
        open={confirmReset}
        danger
        title="استعادة القيم الافتراضية"
        message="سيتم وضع القيم الافتراضية في النموذج (النسب، المنح، العلاوات، جدول IRG). قيمة النقطة وسلم الأصناف لا يتغيران. لن يُحفظ شيء حتى تضغط «حفظ»."
        confirmLabel={t('admin.payrollParamsReset')}
        cancelLabel={t('common.cancel')}
        onConfirm={doResetDefaults}
        onCancel={() => setConfirmReset(false)}
      />

      <Dialog
        open={Boolean(catDialog)}
        title={catDialog?.isNew ? t('admin.payrollAddCategory') : `تعديل الصنف ${catDialog?.category_no ?? ''}`}
        wide
        onClose={() => {
          if (!busy) setCatDialog(null);
        }}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" disabled={busy} onClick={() => setCatDialog(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              icon={Icons.save}
              variant="primary"
              disabled={busy || Object.keys(catErrors).length > 0}
              onClick={() => void saveCategoryDialog()}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        {catDialog && (
          <div className="space-y-3 text-[13px]">
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ['category_no', 'رقم الصنف', '', !catDialog.isNew],
                  ['base_index', 'الرقم الاستدلالي القاعدي', '', false],
                  ['ifc', 'IFC', 'دج', false],
                ] as const
              ).map(([key, label, unit, locked]) => (
                <label key={key} className="flex flex-col gap-1">
                  <span className="font-semibold text-ink">{label}</span>
                  <div className="flex items-stretch">
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={locked}
                      value={catDialog[key]}
                      onChange={(e) => setCatDialog((d) => (d ? { ...d, [key]: e.target.value } : d))}
                      className={`${INPUT_CLS} ${catErrors[key] ? 'border-danger' : 'border-strong focus:border-[var(--accent)]'} ${unit ? 'rounded-e-none' : ''}`}
                    />
                    {unit ? (
                      <span className="inline-flex items-center rounded-e-sm border border-s-0 border-strong bg-desk-chrome px-2 text-[12px] font-semibold text-ink-secondary">
                        {unit}
                      </span>
                    ) : null}
                  </div>
                  {catErrors[key] ? <span className="text-[12px] text-danger">{catErrors[key]}</span> : null}
                </label>
              ))}
            </div>
            {Number.isFinite(parseInput(catDialog.base_index)) ? (
              <div className="rounded-sm border border-desk bg-desk-chrome px-2.5 py-1.5 text-ink-secondary">
                الراتب القاعدي = {catDialog.base_index} × {fmt(cfg.pointValueDa)} ={' '}
                <b className="text-navy">{fmtDa(parseInput(catDialog.base_index) * cfg.pointValueDa)} دج</b>
              </div>
            ) : null}
            <div>
              <div className="mb-1.5 font-semibold text-ink">نقاط الدرجات (د1 → د12) — اترك الخانة فارغة إن لم تكن الدرجة موجودة</div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {ECHELONS.map((ek, i) => (
                  <label key={ek} className="flex flex-col gap-1">
                    <span className="text-ink-secondary">د{i + 1}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={catDialog.e[i] ?? ''}
                      onChange={(e) =>
                        setCatDialog((d) =>
                          d ? { ...d, e: d.e.map((v, idx) => (idx === i ? e.target.value : v)) } : d,
                        )
                      }
                      className={`${INPUT_CLS} ${catErrors[ek] ? 'border-danger' : 'border-strong focus:border-[var(--accent)]'}`}
                    />
                    {catErrors[ek] ? <span className="text-[11px] text-danger">{catErrors[ek]}</span> : null}
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </PageFrame>
  );
}
