import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  decryptField,
  decryptSyncPayload,
  encryptField,
  encryptSyncPayload,
  generateAesKey,
  importAesKeyFromHex,
  isDevCiphertext,
  isV1Ciphertext,
} from './aesGcm.ts';
import { decodeDevField, encodeDevField } from '../legacy/applyBatch.ts';

describe('aesGcm field crypto', () => {
  it('round-trips plaintext', async () => {
    const { key, exportB64 } = await generateAesKey();
    const cipher = await encryptField('12345.67', key);
    assert.ok(isV1Ciphertext(cipher));
    assert.equal(await decryptField(cipher, exportB64), '12345.67');
  });

  it('round-trips via hex key import', async () => {
    const hex = 'a'.repeat(64);
    const key = await importAesKeyFromHex(hex);
    const cipher = await encryptField('CCP-99', key);
    assert.ok(isV1Ciphertext(cipher));
    assert.equal(await decryptField(cipher, key), 'CCP-99');
  });

  it('copies buffers still round-trip short amounts', async () => {
    const { key } = await generateAesKey();
    for (const sample of ['0', '11.25', '52383.56']) {
      const cipher = await encryptField(sample, key);
      assert.equal(await decryptField(cipher, key), sample);
    }
  });

  it('rejects bad format', async () => {
    const { key } = await generateAesKey();
    await assert.rejects(() => decryptField('dev:abc', key));
  });
});

describe('aesGcm sync envelope', () => {
  it('round-trips full row JSON', async () => {
    const { key } = await generateAesKey();
    const row = {
      id: 'emp-1',
      first_name: 'أحمد',
      bank_account_enc: 'v1.xxx',
      net: 52383.56,
      is_deleted: 0,
      updated_at: '2026-07-29T12:00:00.000Z',
    };
    const blob = await encryptSyncPayload(row, key);
    assert.ok(isV1Ciphertext(blob));
    assert.deepEqual(await decryptSyncPayload(blob, key), row);
  });

  it('rejects non-object JSON after decrypt', async () => {
    const { key } = await generateAesKey();
    const blob = await encryptField('[1,2]', key);
    await assert.rejects(() => decryptSyncPayload(blob, key));
  });
});

describe('dev field encoding', () => {
  it('round-trips', () => {
    const enc = encodeDevField('CCP-001');
    assert.ok(isDevCiphertext(enc));
    assert.equal(decodeDevField(enc), 'CCP-001');
  });
});
