/**
 * Global نفقات الراتب — Excel `مرتب شهر…` / PAY `RECAP\` (not worker lines).
 * One T1 page per non-empty channel × corps: CCP/خزينة/بنك nets +
 * CNAS / IRG / sosial + articles `11110/11100`, `12110/12100`, …
 */
import type { OrgHeader } from '../config/orgHeader';
import {
  DEFAULT_TRESOR_META,
  tresorMetaForWorkerKind,
  type TresorMeta,
} from '../config/tresorSettings';
import {
  buildTresorMandatRecap,
  type TresorRecapDocument,
  type TresorRecapSlipInput,
} from './tresorMandatRecap';
import {
  TRESOR_SLICE_ORDER,
  filterSlipsForTresorSlice,
  paymentModeLabel,
  tresorMandatNoForSlice,
  workerKindLabel,
} from './tresorSlices';
import { payrollSubjectAr, payrollSubjectFr } from './payrollMonthNames';

export function buildTresorNafaqatGlobalDocuments(opts: {
  slips: TresorRecapSlipInput[];
  year: number;
  month: number;
  org?: OrgHeader;
  meta?: TresorMeta;
  /** Starting رقم الحوالة (Admin counter). */
  mandatStart?: string;
  mandatDate?: string;
  /** When true (default), each non-empty slice gets start+i. */
  incrementHawala?: boolean;
}): TresorRecapDocument[] {
  const out: TresorRecapDocument[] = [];
  let sliceIdx = 0;
  const increment = opts.incrementHawala !== false;
  const start = opts.mandatStart ?? '1';

  for (const slice of TRESOR_SLICE_ORDER) {
    const filtered = filterSlipsForTresorSlice(opts.slips, slice);
    if (filtered.length === 0) continue;

    const mandatNo = tresorMandatNoForSlice(start, sliceIdx, increment);
    const paymentMode = paymentModeLabel(slice.channel, 'fr');
    const kindAr = workerKindLabel(slice.workerKind, 'ar');
    const kindFr = workerKindLabel(slice.workerKind, 'fr');
    const modeAr = paymentModeLabel(slice.channel, 'ar');
    const subject_ar = `${payrollSubjectAr('دفع مرتب شهر ', opts.month, opts.year)} — ${kindAr} · ${modeAr}`;
    const subject_fr = `${payrollSubjectFr('Paiement salaires ', opts.month, opts.year)} — ${kindFr} · ${paymentMode}`;

    const doc = buildTresorMandatRecap({
      slips: filtered,
      org: opts.org,
      meta: tresorMetaForWorkerKind(
        opts.meta ?? DEFAULT_TRESOR_META,
        slice.workerKind,
      ),
      pack: {
        year: opts.year,
        month: opts.month,
        mandatNo,
        mandatDate: opts.mandatDate ?? '',
        paymentMode,
        subject_ar,
        subject_fr,
      },
    });
    if (!doc) continue;
    out.push(doc);
    sliceIdx += 1;
  }

  return out;
}
