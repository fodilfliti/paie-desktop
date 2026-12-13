/**
 * Unit tests — legacy type_compte Arabic abr → bank / payment method.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildBankResolvers, type BankResolveRow } from './bankResolve';

const BANKS: BankResolveRow[] = [
  {
    id: 'b-ccp',
    code: 'CCP',
    abr_fr: 'CCP',
    abr_ar: 'ح ب ج',
    legacy_code: '10', // Paie_new coding — not Paradox
    payment_method_id: 'pm-ccp',
  },
  {
    id: 'b-bea',
    code: 'BEA',
    abr_fr: 'BEA',
    abr_ar: 'ب خ ج',
    legacy_code: '4',
    payment_method_id: 'pm-bea',
  },
  {
    id: 'b-tresor',
    code: 'TRESOR',
    abr_fr: 'TRESOR',
    abr_ar: 'خزينة',
    legacy_code: '11', // Paie_new — conflicts with Paradox CCP=11
    payment_method_id: 'pm-tresor',
  },
];

describe('bankResolve', () => {
  it('resolves Latin code and Arabic abr_ar', () => {
    const r = buildBankResolvers(BANKS);
    assert.equal(r.resolveBankId('CCP'), 'b-ccp');
    assert.equal(r.resolvePaymentMethodId('ح ب ج'), 'pm-ccp');
    assert.equal(r.resolveBankId('ب خ ج'), 'b-bea');
    assert.equal(r.resolveBankId('ب.خ.ج'), 'b-bea');
    assert.equal(r.resolvePaymentMethodId('خزينة'), 'pm-tresor');
    assert.equal(r.resolveBankId('4'), 'b-bea');
  });

  it('returns null for unknown', () => {
    const r = buildBankResolvers(BANKS);
    assert.equal(r.resolveBankId('UNKNOWN'), null);
    assert.equal(r.resolvePaymentMethodId(null), null);
  });
});
