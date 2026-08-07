import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  encryptField,
  generateAesKey,
  isDevCiphertext,
  isV1Ciphertext,
} from './aesGcm.ts';
import {
  encColumnsForTable,
  isEncipheredFieldValue,
  LOCAL_ENC_COLUMNS,
  toPlainFieldValueSync,
} from './fieldEncoding.ts';
import { encodeDevField } from '../legacy/applyBatch.ts';

describe('fieldEncoding', () => {
  it('registers payslip and employee enc columns', () => {
    assert.ok(LOCAL_ENC_COLUMNS.payslips.includes('net_enc'));
    assert.deepEqual(encColumnsForTable('payslip_lines'), ['amount_enc']);
    assert.deepEqual(encColumnsForTable('unknown_table'), []);
  });

  it('detects cipher formats', () => {
    assert.equal(isEncipheredFieldValue('1234.5'), false);
    assert.equal(isEncipheredFieldValue(encodeDevField('99')), true);
    assert.ok(isDevCiphertext(encodeDevField('99')));
  });

  it('toPlainFieldValueSync handles plain and dev', () => {
    assert.equal(toPlainFieldValueSync('52383.56'), '52383.56');
    assert.equal(toPlainFieldValueSync(encodeDevField('42')), '42');
    assert.equal(toPlainFieldValueSync(null), null);
  });

  it('toPlainFieldValueSync returns null for v1 (needs async decrypt)', async () => {
    const { key } = await generateAesKey();
    const cipher = await encryptField('11.25', key);
    assert.ok(isV1Ciphertext(cipher));
    assert.equal(toPlainFieldValueSync(cipher), null);
    assert.equal(isEncipheredFieldValue(cipher), true);
  });
});
