import { useMemo, useState, type ReactNode } from 'react';
import {
  calculatePayslipReference,
  calculatePrimePoste,
  getPayrollConfig,
  type PayslipCalcInput,
} from '@paie/shared';
import { Button, CommandBar, Icons, PageFrame } from '../../components/ui';
import { useAuth } from '../auth/types';

type GuideTab = 'flow' | 'filieres' | 'deductions' | 'special' | 'glossary';

interface AbbrInfo {
  code: string;
  ar: string;
  fr: string;
  desc: string;
}

const ABBR_MAP: Record<string, AbbrInfo> = {
  SB: { code: 'SB', ar: 'الراتب القاعدي', fr: 'Salaire de Base', desc: 'الرقم الاستدلالي القاعدي × قيمة النقطة الاستدلالية.' },
  IEP: { code: 'IEP', ar: 'تعويض الخبرة المهنية', fr: 'Indemnité d’Expérience Professionnelle', desc: 'للمرسمين: نقاط الدرجة × قيمة النقطة. للمتعاقدين: الراتب القاعدي × (النسبة السنوية × سنوات الخبرة).' },
  SP: { code: 'SP', ar: 'الراتب الرئيسي', fr: 'Salaire Principal', desc: 'الراتب القاعدي + تعويض الخبرة المهنية (SB + IEP). تُحسب منه معظم العلاوات.' },
  ISAA: { code: 'ISAA', ar: 'تعويض الخدمات الإدارية المشتركة', fr: 'Indemnité de Services Administratifs Communs', desc: 'نسبة من الراتب الرئيسي للشعبة الإدارية والمتعاقدين.' },
  IFS: { code: 'IFS', ar: 'تعويض الخدمة الدائمة / النوعية', fr: 'Indemnité de Fonction Spécifique / Sujétion', desc: 'نسبة من الراتب الرئيسي تختلف حسب الصنف (أقل من العتبة أو من العتبة فما فوق).' },
  IRA: { code: 'IRA', ar: 'تعويض المسؤولية / التقني (TP)', fr: 'Indemnité de Responsabilité / Technique', desc: 'نسبة من الراتب الرئيسي للشعبة التقنية.' },
  IFC: { code: 'IFC', ar: 'التعويض الجزافي التعويضي', fr: 'Indemnité Forfaitaire Compensatrice', desc: 'مبلغ ثابت بالدينار حسب الصنف (من سلم الأصناف، أو المبلغ الافتراضي للأصناف العليا).' },
  CNAS: { code: 'CNAS', ar: 'اقتطاع الضمان الاجتماعي', fr: 'Caisse Nationale des Assurances Sociales', desc: 'نسبة من الأجر الخاضع للاقتطاع (حالياً 9%).' },
  IRG: { code: 'IRG', ar: 'الضريبة على الدخل الإجمالي', fr: 'Impôt sur le Revenu Global', desc: 'ضريبة تصاعدية حسب الشرائح السنوية مع التخفيض القانوني.' },
  AF: { code: 'AF', ar: 'المنح العائلية', fr: 'Allocations Familiales', desc: 'مبلغ شهري لكل طفل مؤهل (غير خاضعة للضمان ولا للضريبة).' },
  SU: { code: 'SU', ar: 'منحة الأجر الوحيد', fr: 'Salaire Unique', desc: 'للمتزوج الذي زوجته ماكثة بالبيت (مبلغ أكبر بوجود أطفال).' },
  ICR: { code: 'ICR', ar: 'علاوة المنصب العالي', fr: 'Indemnité de Charge / Poste Supérieur', desc: 'نقاط المنصب العالي × قيمة النقطة الاستدلالية.' },
};

function Abbr({ code }: { code: keyof typeof ABBR_MAP }) {
  const info = ABBR_MAP[code];
  if (!info) return <span>{code}</span>;
  const full = `${info.ar} — ${info.fr}`;
  return (
    <span className="group relative inline-flex items-center">
      <span
        title={full}
        className="cursor-help rounded-sm border-b border-dotted border-navy/60 bg-navy/5 px-1.5 py-0.5 font-mono text-[11.5px] font-bold text-navy"
      >
        {info.code}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full start-1/2 z-30 mb-1.5 w-64 -translate-x-1/2 rounded-sm border border-strong bg-navy px-2.5 py-1.5 text-start text-[11.5px] leading-snug text-white opacity-0 shadow-md transition-opacity group-hover:visible group-hover:opacity-100"
      >
        <span className="block font-bold">{info.ar}</span>
        <span className="block text-[10.5px] text-white/80" dir="ltr">{info.fr}</span>
      </span>
    </span>
  );
}

function fmtDa(n: number): string {
  return n.toLocaleString('fr-DZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pct(fraction: number): string {
  return `${Number((fraction * 100).toFixed(2))} %`;
}

interface ExamplePreset {
  id: string;
  title: string;
  badge: string;
  summary: string;
  input: PayslipCalcInput;
}

function buildPresets(): ExamplePreset[] {
  return [
    {
      id: 'admin',
      title: 'مرسم — الشعبة الإدارية',
      badge: 'صنف 11 • درجة 5',
      summary: 'متزوج (الزوجة ماكثة بالبيت) • طفلان (أحدهما فوق 10 سنوات)',
      input: {
        pointCategorie: 498,
        pointEchelon: 125,
        categoryNo: 11,
        filiere: 'administratif',
        married: true,
        spouseUnemployed: true,
        childrenCount: 2,
        childrenOver10: 1,
      },
    },
    {
      id: 'tech',
      title: 'مرسم — الشعبة التقنية + منصب عالي',
      badge: 'صنف 10 • درجة 4 • منصب 145',
      summary: 'أعزب • بدون أطفال • يشغل منصباً عالياً (145 نقطة)',
      input: {
        pointCategorie: 453,
        pointEchelon: 91,
        categoryNo: 10,
        filiere: 'technique',
        primePoste: calculatePrimePoste(145),
        married: false,
        single: true,
        spouseUnemployed: false,
        childrenCount: 0,
        childrenOver10: 0,
      },
    },
    {
      id: 'contract',
      title: 'متعاقد (عامل مهني / سائق)',
      badge: 'صنف 1 • خبرة 16 سنة',
      summary: 'متزوج (الزوجة ماكثة بالبيت) • طفل واحد • خبرة 16 سنة (224 ‰)',
      input: {
        pointCategorie: 200,
        pointEchelon: 224,
        categoryNo: 1,
        filiere: 'contractuel',
        gradeLabel: 'عامل مهني',
        married: true,
        spouseUnemployed: true,
        childrenCount: 1,
        childrenOver10: 0,
      },
    },
    {
      id: 'special',
      title: 'حالة خاصة (غياب + ذوو الاحتياجات + صندوق)',
      badge: 'صنف 8 • غياب 3 أيام',
      summary: 'غياب 3 أيام • ذوو الاحتياجات الخاصة • علاوة مسؤول الصندوق 2,000 دج',
      input: {
        pointCategorie: 379,
        pointEchelon: 76,
        categoryNo: 8,
        filiere: 'administratif',
        regie: 2000,
        absenceDays: 3,
        isHandicapped: true,
        married: false,
        single: true,
        spouseUnemployed: false,
        childrenCount: 0,
        childrenOver10: 0,
      },
    },
  ];
}

function StepCard({
  step,
  title,
  formula,
  total,
  tone = 'navy',
  children,
}: {
  step: number;
  title: ReactNode;
  formula: ReactNode;
  total: string;
  tone?: 'navy' | 'emerald' | 'amber' | 'danger';
  children: ReactNode;
}) {
  const badgeCls =
    tone === 'emerald'
      ? 'bg-emerald-600 text-white'
      : tone === 'amber'
        ? 'bg-amber-600 text-white'
        : tone === 'danger'
          ? 'bg-danger text-white'
          : 'bg-navy text-white';
  return (
    <div className="rounded-sm border border-strong bg-desk-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk bg-desk-chrome px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold ${badgeCls}`}>
            {step}
          </span>
          <span className="text-[13px] font-bold text-navy">{title}</span>
        </div>
        <span className="font-mono text-[13px] font-bold tabular-nums text-navy">{total}</span>
      </div>
      <div className="space-y-2 px-3.5 py-2.5 text-[12.5px]">
        <div className="rounded-sm bg-desk-chrome/60 px-2.5 py-1.5 text-[12px] text-ink-secondary">{formula}</div>
        <div className="space-y-1">{children}</div>
      </div>
    </div>
  );
}

function CalcRow({ label, value, muted }: { label: ReactNode; value: string; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 py-0.5 ${muted ? 'text-ink-muted' : 'text-ink'}`}>
      <span className="flex flex-wrap items-center gap-1.5">{label}</span>
      <span className="font-mono font-semibold tabular-nums">{value}</span>
    </div>
  );
}

export function PayrollGuidePage() {
  const { go, canAccess } = useAuth();
  const [tab, setTab] = useState<GuideTab>('flow');
  const [presetId, setPresetId] = useState<string>('admin');

  const cfg = getPayrollConfig();
  const presets = useMemo(() => buildPresets(), [cfg]);
  const preset = presets.find((p) => p.id === presetId) ?? presets[0]!;
  const res = useMemo(() => calculatePayslipReference(preset.input), [preset, cfg]);

  const tabs: { key: GuideTab; label: string }[] = [
    { key: 'flow', label: 'مسار الحساب + مثال حي' },
    { key: 'filieres', label: 'الأسلاك والشعب' },
    { key: 'deductions', label: 'الاقتطاعات و IRG' },
    { key: 'special', label: 'الحالات الخاصة' },
    { key: 'glossary', label: 'قاموس المختصرات' },
  ];

  const r = cfg.indemnityRates;

  return (
    <PageFrame
      title="دليل حساب الراتب"
      subtitle="شرح مبسط بالخطوات والأمثلة الحية لكيفية حساب الراتب في OjorDesk — مرّر الفأرة على أي مختصر لمعرفة اسمه الكامل"
      command={
        canAccess('admin-payroll-params') ? (
          <CommandBar>
            <Button icon={Icons.payroll} variant="secondary" onClick={() => go({ page: 'admin-payroll-params' })}>
              فتح معايير الحساب
            </Button>
          </CommandBar>
        ) : undefined
      }
      tabs={
        <div className="flex flex-wrap gap-1 border-b border-strong bg-desk-chrome px-3 pt-1.5">
          {tabs.map((x) => {
            const active = tab === x.key;
            return (
              <button
                key={x.key}
                type="button"
                onClick={() => setTab(x.key)}
                className={`rounded-t-sm border border-b-0 px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  active
                    ? 'border-strong bg-desk text-navy'
                    : 'border-transparent bg-transparent text-ink-secondary hover:bg-[var(--control-hover)] hover:text-ink'
                }`}
              >
                {x.label}
              </button>
            );
          })}
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pe-1 pb-6">
        {tab === 'flow' && (
          <div className="flex max-w-5xl flex-col gap-4">
            {/* Interactive preset picker first so the user picks who they want to understand */}
            <div>
              <div className="mb-2 text-[13px] font-bold text-navy">
                1. اختر نوع العامل لتشاهد كيف يُحسب راتبه خطوة بخطوة:
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {presets.map((p) => {
                  const active = p.id === preset.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPresetId(p.id)}
                      className={`rounded-sm border px-3 py-2.5 text-start transition-colors ${
                        active
                          ? 'border-2 border-navy bg-navy/10 text-navy'
                          : 'border-strong bg-desk-raised text-ink hover:bg-[var(--control-hover)]'
                      }`}
                    >
                      <div className="text-[12.5px] font-bold">{p.title}</div>
                      <div className="mt-0.5 text-[11px] font-semibold text-ink-secondary">{p.badge}</div>
                      <div className="mt-1 text-[11px] leading-snug text-ink-muted">{p.summary}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual 5-step RTL pipeline with live numbers */}
            <div className="rounded-sm border border-strong bg-desk-raised p-3.5">
              <div className="mb-2.5 text-[13px] font-bold text-navy">
                2. ملخص الحساب بنظرة واحدة (من اليمين إلى اليسار):
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <div className="rounded-sm border border-navy/30 bg-navy/5 p-2.5 text-center">
                  <div className="text-[11px] font-bold text-navy">① الراتب الرئيسي</div>
                  <div className="mt-0.5 text-[10.5px] text-ink-muted">القاعدي + الخبرة</div>
                  <div className="mt-1.5 font-mono text-[13px] font-bold tabular-nums text-navy" dir="ltr">
                    {fmtDa(res.salairePrincipal)}
                  </div>
                </div>
                <div className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-center">
                  <div className="text-[11px] font-bold text-emerald-900">② + العلاوات</div>
                  <div className="mt-0.5 text-[10.5px] text-ink-muted">التعويضات والمنصب</div>
                  <div className="mt-1.5 font-mono text-[13px] font-bold tabular-nums text-emerald-900" dir="ltr">
                    + {fmtDa(res.totalPrimes)}
                  </div>
                </div>
                <div className="rounded-sm border border-danger/40 bg-danger/10 p-2.5 text-center">
                  <div className="text-[11px] font-bold text-danger">③ − الاقتطاعات</div>
                  <div className="mt-0.5 text-[10.5px] text-ink-muted">الضمان + الضريبة</div>
                  <div className="mt-1.5 font-mono text-[13px] font-bold tabular-nums text-danger" dir="ltr">
                    − {fmtDa(res.ss + res.irg)}
                  </div>
                </div>
                <div className="rounded-sm border border-amber-500/40 bg-amber-500/10 p-2.5 text-center">
                  <div className="text-[11px] font-bold text-amber-900">④ + المنح العائلية</div>
                  <div className="mt-0.5 text-[10.5px] text-ink-muted">الأطفال والأجر الوحيد</div>
                  <div className="mt-1.5 font-mono text-[13px] font-bold tabular-nums text-amber-900" dir="ltr">
                    + {fmtDa(res.totalAllocations)}
                  </div>
                </div>
                <div className="col-span-2 rounded-sm bg-navy p-2.5 text-center text-white sm:col-span-1">
                  <div className="text-[11px] font-bold text-white/90">⑤ = الصافي للدفع</div>
                  <div className="mt-0.5 text-[10.5px] text-white/75">ما يستلمه العامل</div>
                  <div className="mt-1.5 font-mono text-[14px] font-bold tabular-nums" dir="ltr">
                    {fmtDa(res.net)} دج
                  </div>
                </div>
              </div>
            </div>

            {/* Step-by-step worked example */}
            <div className="text-[13px] font-bold text-navy">3. تفصيل كل خطوة بالأرقام:</div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <StepCard
                step={1}
                title={<>الراتب الرئيسي <Abbr code="SP" /></>}
                formula={
                  preset.input.filiere === 'contractuel'
                    ? 'نضرب الرقم الاستدلالي في قيمة النقطة للحصول على الراتب القاعدي، ثم نضيف خبرة المتعاقد (نسبة مئوية عن كل سنة عمل).'
                    : 'نضرب الرقم الاستدلالي القاعدي في قيمة النقطة، ونضرب نقاط الدرجة في قيمة النقطة، ثم نجمعهما.'
                }
                total={`${fmtDa(res.salairePrincipal)} دج`}
              >
                <CalcRow
                  label={
                    <>
                      الراتب القاعدي <Abbr code="SB" />
                      <span className="text-[11px] text-ink-muted" dir="ltr">
                        ({preset.input.pointCategorie} × {cfg.pointValueDa})
                      </span>
                    </>
                  }
                  value={`${fmtDa(res.sb)} دج`}
                />
                <CalcRow
                  label={
                    <>
                      تعويض الخبرة <Abbr code="IEP" />
                      <span className="text-[11px] text-ink-muted" dir="ltr">
                        {preset.input.filiere === 'contractuel'
                          ? `(${preset.input.pointEchelon}‰)`
                          : `(${preset.input.pointEchelon} × ${cfg.pointValueDa})`}
                      </span>
                    </>
                  }
                  value={`${fmtDa(res.iep)} دج`}
                />
                {preset.input.absenceDays ? (
                  <CalcRow
                    label={`تم خصم ${preset.input.absenceDays} أيام غياب من أصل 30 يوماً`}
                    value={`${30 - preset.input.absenceDays} / 30`}
                    muted
                  />
                ) : null}
              </StepCard>

              <StepCard
                step={2}
                title="العلاوات والتعويضات"
                formula="تُحسب النسب المئوية من الراتب الرئيسي حسب شعبة العامل، ويُضاف إليها التعويض الجزافي الثابت حسب الصنف."
                total={`${fmtDa(res.totalPrimes)} دج`}
                tone="emerald"
              >
                {res.indemnities.isaa > 0 ? <CalcRow label={<>الخدمات الإدارية <Abbr code="ISAA" /></>} value={`${fmtDa(res.indemnities.isaa)} دج`} /> : null}
                {res.indemnities.ira > 0 ? <CalcRow label={<>التعويض التقني <Abbr code="IRA" /></>} value={`${fmtDa(res.indemnities.ira)} دج`} /> : null}
                {res.indemnities.nuisance > 0 ? <CalcRow label="تعويض الضرر" value={`${fmtDa(res.indemnities.nuisance)} دج`} /> : null}
                {res.indemnities.ifs > 0 ? <CalcRow label={<>الخدمة الدائمة <Abbr code="IFS" /></>} value={`${fmtDa(res.indemnities.ifs)} دج`} /> : null}
                {res.indemnities.ifc > 0 ? <CalcRow label={<>التعويض الجزافي <Abbr code="IFC" /> (صنف {preset.input.categoryNo})</>} value={`${fmtDa(res.indemnities.ifc)} دج`} /> : null}
                {res.primePoste > 0 ? <CalcRow label={<>علاوة المنصب العالي <Abbr code="ICR" /></>} value={`${fmtDa(res.primePoste)} دج`} /> : null}
                {res.regie > 0 ? <CalcRow label="علاوة مسؤول الصندوق" value={`${fmtDa(res.regie)} دج`} /> : null}
              </StepCard>

              <StepCard
                step={3}
                title="الاقتطاعات (الضمان والضريبة)"
                formula="نجمع الراتب الرئيسي + العلاوات لنحصل على «الأجر الخاضع»، ثم نقتطع منه الضمان الاجتماعي أولاً، وبعدها الضريبة على الدخل."
                total={`− ${fmtDa(res.ss + res.irg)} دج`}
                tone="danger"
              >
                <CalcRow label="الأجر الخاضع للاقتطاع" value={`${fmtDa(res.baseImposable)} دج`} />
                <CalcRow
                  label={<>الضمان الاجتماعي <Abbr code="CNAS" /> ({pct(cfg.cnasEmployeeRate)})</>}
                  value={`− ${fmtDa(res.ss)} دج`}
                />
                <CalcRow
                  label={
                    <>
                      الضريبة على الدخل <Abbr code="IRG" />
                      {preset.input.isHandicapped ? ' (تخفيض ذوي الاحتياجات)' : ''}
                    </>
                  }
                  value={`− ${fmtDa(res.irg)} دج`}
                />
              </StepCard>

              <StepCard
                step={4}
                title="المنح العائلية"
                formula="لا يُقتطع منها لا ضمان اجتماعي ولا ضريبة؛ تُضاف كاملة مباشرة إلى الراتب الصافي."
                total={`+ ${fmtDa(res.totalAllocations)} دج`}
                tone="amber"
              >
                <CalcRow label={<>المنحة العائلية <Abbr code="AF" /> ({preset.input.childrenCount ?? 0} طفل)</>} value={`${fmtDa(res.af)} دج`} />
                <CalcRow label={<>الأجر الوحيد <Abbr code="SU" /></>} value={`${fmtDa(res.salaireUnique)} دج`} />
                <CalcRow label="الزيادة للأطفال فوق 10 سنوات" value={`${fmtDa(res.majoration)} دج`} />
              </StepCard>
            </div>

            {/* Gross & Budget Articles 11 / 12 / 13 / 14 / 15 */}
            <div className="rounded-sm border border-strong bg-desk-raised">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk bg-desk-chrome px-3.5 py-2">
                <span className="text-[13px] font-bold text-navy">
                  الأجر الخام المحاسبي وتوزيع بنود الميزانية (11 • 12 • 13 • 14 • 15)
                </span>
                <span className="font-mono text-[13px] font-bold tabular-nums text-navy" dir="ltr">
                  Brut: {fmtDa(res.baseImposable + res.totalAllocations)} DA
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 p-3 text-[12px] sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-sm border border-desk bg-desk-chrome/40 px-3 py-2">
                  <div className="flex items-center justify-between font-bold text-navy">
                    <span>البند {preset.input.filiere === 'contractuel' ? '11210' : '11110'}</span>
                    <span className="font-mono tabular-nums" dir="ltr">{fmtDa(res.salairePrincipal)} DA</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">الراتب الرئيسي (SB + IEP)</div>
                </div>
                <div className="rounded-sm border border-desk bg-desk-chrome/40 px-3 py-2">
                  <div className="flex items-center justify-between font-bold text-navy">
                    <span>البند {preset.input.filiere === 'contractuel' ? '12210' : '12110'}</span>
                    <span className="font-mono tabular-nums" dir="ltr">{fmtDa(Math.max(0, res.totalPrimes - res.primePoste))} DA</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">العلاوات والتعويضات (بدون المنصب العالي)</div>
                </div>
                <div className="rounded-sm border border-desk bg-desk-chrome/40 px-3 py-2">
                  <div className="flex items-center justify-between font-bold text-navy">
                    <span>البند 13100</span>
                    <span className="font-mono tabular-nums" dir="ltr">{fmtDa(res.primePoste)} DA</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">الزيادات — علاوة المنصب العالي (ICR)</div>
                </div>
                <div className="rounded-sm border border-desk bg-desk-chrome/40 px-3 py-2">
                  <div className="flex items-center justify-between font-bold text-navy">
                    <span>البند 15110</span>
                    <span className="font-mono tabular-nums" dir="ltr">{fmtDa(res.af + res.majoration)} DA</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">المنح العائلية + الزيادة (AF + Maj)</div>
                </div>
                <div className="rounded-sm border border-desk bg-desk-chrome/40 px-3 py-2">
                  <div className="flex items-center justify-between font-bold text-navy">
                    <span>البند 15130</span>
                    <span className="font-mono tabular-nums" dir="ltr">{fmtDa(res.salaireUnique)} DA</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">منحة الأجر الوحيد (SU)</div>
                </div>
                <div className="rounded-sm border border-sky-500/40 bg-sky-500/5 px-3 py-2">
                  <div className="flex items-center justify-between font-bold text-navy">
                    <span>البند 14100 (رب العمل)</span>
                    <span className="font-mono tabular-nums" dir="ltr">{fmtDa(res.baseImposable * 0.26)} DA</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">حصة الهيئة في الضمان (26% — لا تُقتطع من العامل)</div>
                </div>
              </div>
              <div className="border-t border-desk bg-desk-chrome/30 px-3.5 py-2 text-[11.5px] text-ink-secondary">
                <strong>الأجر الخام المحاسبي (Brut)</strong> = الأجر الخاضع (<span className="font-mono" dir="ltr">{fmtDa(res.baseImposable)}</span>) + المنح العائلية (<span className="font-mono" dir="ltr">{fmtDa(res.totalAllocations)}</span>) = <strong className="font-mono text-navy" dir="ltr">{fmtDa(res.baseImposable + res.totalAllocations)} DA</strong>.
              </div>
            </div>

            {/* Final Net Banner with clean LTR math symbols */}
            <div className="rounded-sm border-2 border-navy bg-navy px-4 py-3 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[12px] text-white/80">النتيجة النهائية — الصافي للدفع (Net à Payer)</div>
                  <div
                    dir="ltr"
                    className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[13px] font-semibold tabular-nums"
                  >
                    <span className="rounded-sm bg-white/15 px-2 py-0.5">{fmtDa(res.baseImposable)}</span>
                    <span>−</span>
                    <span className="rounded-sm bg-white/15 px-2 py-0.5">{fmtDa(res.ss)}</span>
                    <span>−</span>
                    <span className="rounded-sm bg-white/15 px-2 py-0.5">{fmtDa(res.irg)}</span>
                    <span>+</span>
                    <span className="rounded-sm bg-white/15 px-2 py-0.5">{fmtDa(res.totalAllocations)}</span>
                    <span>=</span>
                    <span className="rounded-sm bg-white px-2.5 py-0.5 font-bold text-navy">{fmtDa(res.net)} DA</span>
                  </div>
                </div>
                <div className="font-mono text-[22px] font-bold tabular-nums" dir="ltr">
                  {fmtDa(res.net)} DA
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'filieres' && (
          <div className="grid max-w-5xl grid-cols-1 gap-3 lg:grid-cols-3">
            {/* Administratif */}
            <div className="rounded-sm border border-emerald-500/40 bg-desk-raised p-4">
              <div className="mb-1 inline-block rounded-sm bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                المرسمون (الأسلاك)
              </div>
              <h3 className="text-[14px] font-bold text-navy">الشعبة الإدارية</h3>
              <p className="mt-1 text-[12px] text-ink-muted">
                تشمل الإداريين وتقنيي الإعلام الآلي وكل من لا ينتمي للشعبة التقنية.
              </p>
              <div className="mt-3 space-y-1.5 border-t border-desk pt-2.5 text-[12.5px]">
                <CalcRow label={<><Abbr code="SB" /></>} value={`الرقم القاعدي × ${cfg.pointValueDa} دج`} />
                <CalcRow label={<><Abbr code="IEP" /></>} value={`نقاط الدرجة × ${cfg.pointValueDa} دج`} />
                <CalcRow label={<><Abbr code="ISAA" /></>} value={`${pct(r.adminIsaa)} من SP`} />
                <CalcRow label={<><Abbr code="IFS" /> (أقل من صنف {r.adminIfsHighFromCat})</>} value={`${pct(r.adminIfsLow)} من SP`} />
                <CalcRow label={<><Abbr code="IFS" /> (صنف {r.adminIfsHighFromCat} فما فوق)</>} value={`${pct(r.adminIfsHigh)} من SP`} />
                <CalcRow label={<><Abbr code="IFC" /></>} value="ثابت حسب الصنف" />
              </div>
            </div>

            {/* Technique */}
            <div className="rounded-sm border border-sky-500/40 bg-desk-raised p-4">
              <div className="mb-1 inline-block rounded-sm bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-900">
                المرسمون (الأسلاك)
              </div>
              <h3 className="text-[14px] font-bold text-navy">الشعبة التقنية</h3>
              <p className="mt-1 text-[12px] text-ink-muted">
                تشمل التقنيين ومهندسي الاستغلال والتقنيين السامين (باستثناء تقني الإعلام الآلي).
              </p>
              <div className="mt-3 space-y-1.5 border-t border-desk pt-2.5 text-[12.5px]">
                <CalcRow label={<><Abbr code="SB" /></>} value={`الرقم القاعدي × ${cfg.pointValueDa} دج`} />
                <CalcRow label={<><Abbr code="IEP" /></>} value={`نقاط الدرجة × ${cfg.pointValueDa} دج`} />
                <CalcRow label={<><Abbr code="IRA" /> (TP)</>} value={`${pct(r.techIra)} من SP`} />
                <CalcRow label="تعويض الضرر" value={`${pct(r.techNuisance)} من SP`} />
                <CalcRow label={<><Abbr code="IFS" /> (أقل من صنف {r.techIfsHighFromCat})</>} value={`${pct(r.techIfsLow)} من SP`} />
                <CalcRow label={<><Abbr code="IFS" /> (صنف {r.techIfsHighFromCat} فما فوق)</>} value={`${pct(r.techIfsHigh)} من SP`} />
                <CalcRow label={<><Abbr code="IFC" /></>} value="ثابت حسب الصنف" />
              </div>
            </div>

            {/* Contractuels */}
            <div className="rounded-sm border border-amber-500/40 bg-desk-raised p-4">
              <div className="mb-1 inline-block rounded-sm bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                المتعاقدون
              </div>
              <h3 className="text-[14px] font-bold text-navy">العمال المتعاقدون</h3>
              <p className="mt-1 text-[12px] text-ink-muted">
                الدرجة 99 في النظام. الخبرة تُحسب كنسبة مئوية لكل سنة عمل وليس بنقاط الدرجات.
              </p>
              <div className="mt-3 space-y-1.5 border-t border-desk pt-2.5 text-[12.5px]">
                <CalcRow label={<><Abbr code="SB" /></>} value={`الرقم القاعدي × ${cfg.pointValueDa} دج`} />
                <CalcRow
                  label={<><Abbr code="IEP" /> لكل سنة</>}
                  value={`${Number((cfg.contractIepPerYear / 10).toFixed(2))} % × سنوات العمل`}
                />
                <CalcRow label={<><Abbr code="ISAA" /></>} value={`${pct(r.contractIsaa)} من SP`} />
                <CalcRow label="علاوة الرتبة" value={`${pct(r.contractGradeRate)} (عامل مهني / حارس / سائق…)`} />
                <CalcRow label={<><Abbr code="IFC" /></>} value="ثابت حسب الصنف" />
              </div>
            </div>
          </div>
        )}

        {tab === 'deductions' && (
          <div className="flex max-w-4xl flex-col gap-3">
            <div className="rounded-sm border border-strong bg-desk-raised p-4">
              <h3 className="text-[14px] font-bold text-navy">1. اقتطاع الضمان الاجتماعي (<Abbr code="CNAS" />)</h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-secondary">
                يُقتطع بنسبة <strong className="text-navy">{pct(cfg.cnasEmployeeRate)}</strong> من الأجر الخاضع (الراتب الرئيسي + كل العلاوات، بدون المنح العائلية).
              </p>
              <div className="mt-2 rounded-sm bg-desk-chrome px-3 py-2 text-[12px] text-ink">
                <strong>مثال:</strong> إذا كان الأجر الخاضع <code>50,000 دج</code> ←{' '}
                <code>CNAS = 50,000 × {pct(cfg.cnasEmployeeRate)} = {fmtDa(50000 * cfg.cnasEmployeeRate)} دج</code>.
              </div>
            </div>

            <div className="rounded-sm border border-strong bg-desk-raised p-4">
              <h3 className="text-[14px] font-bold text-navy">2. الضريبة على الدخل الإجمالي (<Abbr code="IRG" />)</h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-secondary">
                تُحسب على المبلغ المتبقي بعد الضمان الاجتماعي (يُقرّب للأسفل إلى أقرب 10 دج)، يُضرب في 12 للحصول على الدخل السنوي، ثم يُقسَّم على الشرائح التالية:
              </p>
              <div className="mt-2.5 overflow-x-auto rounded-sm border border-strong">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-strong bg-desk-chrome text-navy">
                      <th className="px-2.5 py-1.5 text-center">الشريحة</th>
                      <th className="px-2.5 py-1.5 text-center">من (سنوياً)</th>
                      <th className="px-2.5 py-1.5 text-center">إلى (سنوياً)</th>
                      <th className="px-2.5 py-1.5 text-center">النسبة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cfg.irgBands.map((b, i) => (
                      <tr key={i} className="border-b border-desk last:border-b-0">
                        <td className="px-2.5 py-1.5 text-center font-bold text-navy">{i + 1}</td>
                        <td className="px-2.5 py-1.5 text-center tabular-nums">{fmtDa(b.annualFrom)} دج</td>
                        <td className="px-2.5 py-1.5 text-center tabular-nums">{b.annualTo == null ? '∞ مفتوحة' : `${fmtDa(b.annualTo)} دج`}</td>
                        <td className="px-2.5 py-1.5 text-center font-bold tabular-nums text-navy">{pct(b.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 rounded-sm border border-sky-500/40 bg-sky-500/5 px-3 py-2.5 text-[12px] leading-relaxed text-ink-secondary">
                <div className="font-bold text-navy">التخفيضات القانونية على IRG الشهري:</div>
                <ul className="mt-1 list-inside list-disc space-y-0.5">
                  <li><strong>التخفيض العام:</strong> 40% من IRG الشهري (الحد الأدنى 1,000 دج والحد الأقصى 1,500 دج).</li>
                  <li><strong>العامل العادي (30,000 – 35,000 دج/شهر):</strong> (IRG − التخفيض) × 137 ÷ 51 − 27,925 ÷ 8.</li>
                  <li><strong>ذوو الاحتياجات الخاصة (30,000 – 42,500 دج/شهر):</strong> (IRG − التخفيض) × 93 ÷ 61 − 81,213 ÷ 41.</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {tab === 'special' && (
          <div className="grid max-w-5xl grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-sm border border-strong bg-desk-raised p-4">
              <h3 className="text-[13.5px] font-bold text-navy">الغياب (Absence)</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
                عند وجود أيام غياب، يُحسب الراتب بنسبة <code>(30 − أيام الغياب) ÷ 30</code> على الراتب الرئيسي والعلاوات وعلاوة المنصب، ثم تُحسب <Abbr code="CNAS" /> و <Abbr code="IRG" /> على المبلغ المخفض.
              </p>
              <div className="mt-2 rounded-sm bg-desk-chrome px-2.5 py-1.5 text-[12px]">
                <strong>مهم:</strong> المنح العائلية (<Abbr code="AF" /> و <Abbr code="SU" />) تبقى كاملة ولا تُخصم بسبب الغياب (إلا في الغياب الكامل 30 يوماً).
              </div>
            </div>

            <div className="rounded-sm border border-strong bg-desk-raised p-4">
              <h3 className="text-[13.5px] font-bold text-navy">المنصب العالي (<Abbr code="ICR" />)</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
                إذا كان للعامل منصب عالٍ، يُضرب عدد نقاط المنصب في قيمة النقطة الاستدلالية (<code>{cfg.pointValueDa} دج</code>).
              </p>
              <div className="mt-2 rounded-sm bg-desk-chrome px-2.5 py-1.5 text-[12px]">
                <strong>مثال:</strong> منصب بـ <code>145 نقطة</code> ← <code>145 × {cfg.pointValueDa} = {fmtDa(145 * cfg.pointValueDa)} دج</code> (تظهر في خانة الزيادات).
              </div>
            </div>

            <div className="rounded-sm border border-strong bg-desk-raised p-4">
              <h3 className="text-[13.5px] font-bold text-navy">علاوة مسؤول الصندوق (Régie)</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
                مبلغ ثابت بالدينار يُحدَّد مباشرة في بطاقة العامل (الموارد البشرية). يُضاف للأجر الخاضع للاقتطاع ويُخفض بنسبة أيام الغياب إن وُجدت.
              </p>
            </div>

            <div className="rounded-sm border border-strong bg-desk-raised p-4">
              <h3 className="text-[13.5px] font-bold text-navy">المنح العائلية وأعمار الأطفال</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
                تُحسب تلقائياً من بطاقة أفراد العائلة:
              </p>
              <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-[12px] text-ink-secondary">
                <li><Abbr code="AF" />: <strong>{fmtDa(cfg.afPerChild)} دج</strong> لكل طفل أقل من {cfg.afMaxAgeYears} سنة.</li>
                <li>الزيادة: <strong>{fmtDa(cfg.majorationPerChildOver10)} دج</strong> لكل طفل من {cfg.majorationMinAgeYears} سنوات فما فوق (بحد أقصى {cfg.majorationMaxChildren} أطفال).</li>
                <li><Abbr code="SU" />: <strong>{fmtDa(cfg.suWithChildren)} دج</strong> مع أطفال، أو <strong>{fmtDa(cfg.suNoChildren)} دج</strong> بدون أطفال (إذا كانت الزوجة ماكثة بالبيت).</li>
              </ul>
            </div>

            <div className="rounded-sm border border-strong bg-desk-raised p-4 md:col-span-2">
              <h3 className="text-[13.5px] font-bold text-navy">الفرق بين «الأجر الخاضع» و «الأجر الخام المحاسبي»</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
                <strong>الأجر الخاضع (Base Imposable)</strong> = الراتب الرئيسي + العلاوات فقط، وهو الذي تُحسب عليه <Abbr code="CNAS" /> و <Abbr code="IRG" />.
                أما <strong>الأجر الخام المحاسبي (Brut Comptable)</strong> فيساوي الأجر الخاضع + المنح العائلية، ويُعرض في كشوفات الخزينة والرواتب.
              </p>
            </div>
          </div>
        )}

        {tab === 'glossary' && (
          <div className="grid max-w-5xl grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {Object.values(ABBR_MAP).map((item) => (
              <div key={item.code} className="rounded-sm border border-strong bg-desk-raised p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-sm bg-navy px-2 py-0.5 font-mono text-[12px] font-bold text-white">
                    {item.code}
                  </span>
                  <span className="text-[11px] text-ink-muted" dir="ltr">{item.fr}</span>
                </div>
                <div className="mt-1.5 text-[13px] font-bold text-navy">{item.ar}</div>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-secondary">{item.desc}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageFrame>
  );
}
