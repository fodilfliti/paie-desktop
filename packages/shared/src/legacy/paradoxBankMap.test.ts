/**
 * Unit tests — Paradox tb_banque CD_BANQUE → seeded ref_bank.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compactBankAbrKey,
  PARADOX_CD_BANQUE_TO_SEED_CODE,
  resolveParadoxBankSeed,
  type ParadoxBankSeedLike,
} from './paradoxBankMap';
import { normalizeBankAbrArKey } from './bankResolve';

const SEEDS: ParadoxBankSeedLike[] = [
  { id: 'b-ord', code: 'ORD', abr_fr: 'ORD PAIEMENT', abr_ar: 'أمر بالدفع', payment_method_id: 'pm-ord' },
  { id: 'b-ccp', code: 'CCP', abr_fr: 'CCP', abr_ar: 'ح ب ج', payment_method_id: 'pm-ccp' },
  { id: 'b-bna', code: 'BNA', abr_fr: 'BNA', abr_ar: 'ب و ج', payment_method_id: 'pm-bna' },
  { id: 'b-bea', code: 'BEA', abr_fr: 'BEA', abr_ar: 'ب خ ج', payment_method_id: 'pm-bea' },
  { id: 'b-tresor', code: 'TRESOR', abr_fr: 'TRESOR', abr_ar: 'خزينة', payment_method_id: 'pm-tresor' },
  { id: 'b-agb', code: 'AGB', abr_fr: 'AGB', abr_ar: 'بنك الخليج', payment_method_id: 'pm-agb' },
];

describe('paradoxBankMap', () => {
  it('maps Paie_old CD_BANQUE (not Paie_new legacy_code)', () => {
    assert.equal(PARADOX_CD_BANQUE_TO_SEED_CODE['10'], 'ORD');
    assert.equal(PARADOX_CD_BANQUE_TO_SEED_CODE['11'], 'CCP');
    assert.equal(PARADOX_CD_BANQUE_TO_SEED_CODE['15'], 'TRESOR');
    assert.equal(resolveParadoxBankSeed('11', 'ح ب ج', SEEDS)?.id, 'b-ccp');
    assert.equal(resolveParadoxBankSeed('10', 'ORD PAIEMENT', SEEDS)?.id, 'b-ord');
    assert.equal(resolveParadoxBankSeed('15', 'خزينة', SEEDS)?.id, 'b-tresor');
    assert.equal(resolveParadoxBankSeed('11', null, SEEDS)?.payment_method_id, 'pm-ccp');
  });

  it('matches abr with dots / mixed AGB label', () => {
    assert.equal(normalizeBankAbrArKey('ب.خ.ج'), 'ب خ ج');
    assert.equal(compactBankAbrKey('ب.خ.ج'), compactBankAbrKey('ب خ ج'));
    assert.equal(resolveParadoxBankSeed('99', 'ب.خ.ج', SEEDS)?.id, 'b-bea');
    assert.equal(resolveParadoxBankSeed('99', 'بنك خليج جAGB', SEEDS)?.id, 'b-agb');
  });
});
