/**
 * Payment channels for filters / mandat / CNAS / COS / ASCII export.
 * Legacy: CCP | TRESOR (incl. ORDER) | everything else = BANKS.
 */

export type PaymentChannel = 'CCP' | 'TRESOR' | 'BANKS';

export type PaymentChannelFilter = 'all' | PaymentChannel;

export const PAYMENT_CHANNELS: PaymentChannel[] = ['CCP', 'TRESOR', 'BANKS'];

/** Map ref_payment_method.code → channel (ORDER → Trésor, like Paie_old / mandat). */
export function paymentChannelOf(
  paymentMethodCode: string | null | undefined,
): PaymentChannel {
  const c = (paymentMethodCode ?? '').trim().toUpperCase();
  if (c === 'CCP') return 'CCP';
  if (c === 'TRESOR' || c === 'ORDER') return 'TRESOR';
  return 'BANKS';
}

export function matchesPaymentChannel(
  paymentMethodCode: string | null | undefined,
  filter: PaymentChannelFilter,
): boolean {
  if (filter === 'all') return true;
  return paymentChannelOf(paymentMethodCode) === filter;
}
