import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { amountInWords } from './amountWords';

describe('amountInWords Arabic comptable', () => {
  it('uses spaced hundreds with مئة (ست مئة)', () => {
    assert.match(amountInWords(600, 'ar'), /ست مئة/);
    assert.doesNotMatch(amountInWords(600, 'ar'), /مائة|ستمائة/);
    assert.match(amountInWords(300, 'ar'), /ثلاث مئة/);
    assert.match(amountInWords(800, 'ar'), /ثمان مئة/);
  });

  it('keeps مئة / مئتان and joins remainder with و', () => {
    assert.match(amountInWords(100, 'ar'), /^مئة دينار/);
    assert.match(amountInWords(200, 'ar'), /^مئتان دينار/);
    assert.match(amountInWords(615, 'ar'), /ست مئة وخمسة عشر/);
  });

  it('covers thousands used on payroll footers', () => {
    const s = amountInWords(1625.5, 'ar');
    assert.match(s, /ألف/);
    assert.match(s, /ست مئة/);
    assert.match(s, /سنتيم/);
  });
});
