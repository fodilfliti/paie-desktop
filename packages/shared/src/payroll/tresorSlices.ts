/**
 * Trésor dossier slices: worker kind × payment channel.
 * Empty slices are skipped when building packs.
 */
import {
  PAYMENT_CHANNELS,
  paymentChannelOf,
  type PaymentChannel,
} from './paymentChannel';

export type TresorWorkerKind = 'titulaire' | 'contractuel';

export interface TresorSliceKey {
  workerKind: TresorWorkerKind;
  channel: PaymentChannel;
}

/** Stable order for wizard checklist / print packs. */
export const TRESOR_SLICE_ORDER: TresorSliceKey[] = (
  ['titulaire', 'contractuel'] as TresorWorkerKind[]
).flatMap((workerKind) =>
  PAYMENT_CHANNELS.map((channel) => ({ workerKind, channel })),
);

export function tresorSliceId(slice: TresorSliceKey): string {
  return `${slice.workerKind}:${slice.channel}`;
}

export function matchesTresorSlice(
  isContractuel: boolean,
  paymentMethodCode: string | null | undefined,
  slice: TresorSliceKey,
): boolean {
  const kindOk =
    slice.workerKind === 'contractuel' ? isContractuel : !isContractuel;
  return kindOk && paymentChannelOf(paymentMethodCode) === slice.channel;
}

export function filterSlipsForTresorSlice<
  T extends {
    isContractuel: boolean;
    paymentMethodCode: string | null | undefined;
  },
>(slips: T[], slice: TresorSliceKey): T[] {
  return slips.filter((s) =>
    matchesTresorSlice(s.isContractuel, s.paymentMethodCode, slice),
  );
}

export function paymentModeLabel(
  channel: PaymentChannel,
  locale: 'ar' | 'fr',
): string {
  if (locale === 'fr') {
    if (channel === 'CCP') return 'CCP';
    if (channel === 'TRESOR') return 'Trésor';
    return 'Bancaire';
  }
  // MSA / official admin wording (not dialect abbreviations like «ج ب ج»).
  if (channel === 'CCP') return 'الحساب الجاري البريدي';
  if (channel === 'TRESOR') return 'الخزينة العمومية';
  return 'التحويل البنكي';
}

export function workerKindLabel(
  kind: TresorWorkerKind,
  locale: 'ar' | 'fr',
): string {
  if (locale === 'fr') {
    return kind === 'contractuel' ? 'Contractuels' : 'Titulaires';
  }
  return kind === 'contractuel' ? 'المتعاقدون' : 'الموظفون المرسمون';
}

/** Folder / file-safe slice label for dossier export (AR or FR). */
export function tresorSliceFolderLabel(
  slice: TresorSliceKey,
  locale: 'ar' | 'fr',
): string {
  const i = TRESOR_SLICE_ORDER.findIndex(
    (s) => s.workerKind === slice.workerKind && s.channel === slice.channel,
  );
  const n = String((i >= 0 ? i : 0) + 1).padStart(2, '0');
  return `${n}_${workerKindLabel(slice.workerKind, locale)}-${paymentModeLabel(slice.channel, locale)}`;
}

/** Pad رقم الحوالة to 3 digits (e.g. 69 → 069). */
export function padTresorMandatNo(n: number | string): string {
  const d = String(n).replace(/\D/g, '') || '0';
  return d.padStart(3, '0').slice(-3);
}

/**
 * رقم الحوالة for the i-th non-empty slice (0-based).
 * When increment=false, every slice reuses the starting number.
 */
export function tresorMandatNoForSlice(
  start: string,
  sliceIndex: number,
  increment: boolean,
): string {
  const base = parseInt(String(start).replace(/\D/g, '') || '0', 10);
  const n = increment ? base + sliceIndex : base;
  return padTresorMandatNo(n);
}
