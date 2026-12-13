import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  estimateFrFirstUnitCount,
  estimateFrLastUnitCount,
  mergeArabicNameUnits,
  splitArabicFullName,
} from './splitArabicFullName.ts';

describe('splitArabicFullName', () => {
  it('merges بن and عبد compounds', () => {
    assert.deepEqual(mergeArabicNameUnits(['بن', 'عيسي', 'براهيم']), ['بن عيسي', 'براهيم']);
    assert.deepEqual(mergeArabicNameUnits(['عميمر', 'عبد', 'الحفيظ']), [
      'عميمر',
      'عبد الحفيظ',
    ]);
    assert.deepEqual(mergeArabicNameUnits(['عبدالحفيظ']), ['عبدالحفيظ']);
  });

  it('estimates FR unit counts for BEN* and ABD*', () => {
    assert.equal(estimateFrLastUnitCount('BENAISSA'), 2);
    assert.equal(estimateFrLastUnitCount('AMIMER'), 1);
    assert.equal(estimateFrFirstUnitCount('ABDELHAFID'), 2);
    assert.equal(estimateFrFirstUnitCount('BRAHIM'), 1);
    assert.equal(estimateFrFirstUnitCount('KAMEL EDDINE'), 3); // KAMEL=1 + EDDINE=2
  });

  it('splits AMIMER / ABDELHAFID', () => {
    const r = splitArabicFullName({
      fullAr: 'عميمر عبد الحفيظ',
      lastNameFr: 'AMIMER',
      firstNameFr: 'ABDELHAFID',
    });
    assert.equal(r.lastNameAr, 'عميمر');
    assert.equal(r.firstNameAr, 'عبد الحفيظ');
  });

  it('splits BENAISSA / BRAHIM', () => {
    const r = splitArabicFullName({
      fullAr: 'بن عيسي براهيم',
      lastNameFr: 'BENAISSA',
      firstNameFr: 'BRAHIM',
    });
    assert.equal(r.lastNameAr, 'بن عيسي');
    assert.equal(r.firstNameAr, 'براهيم');
  });

  it('splits BENKAHLA / NAIMA (drops زوجة…)', () => {
    const r = splitArabicFullName({
      fullAr: 'بن كحلة  نعيمة زوجة سهولي',
      lastNameFr: 'BENKAHLA',
      firstNameFr: 'NAIMA',
    });
    assert.equal(r.lastNameAr, 'بن كحلة');
    assert.equal(r.firstNameAr, 'نعيمة');
  });

  it('splits BELHADJ / ABDALLAH', () => {
    const r = splitArabicFullName({
      fullAr: 'بلحاج  عبد الله',
      lastNameFr: 'BELHADJ',
      firstNameFr: 'ABDALLAH',
    });
    assert.equal(r.lastNameAr, 'بلحاج');
    assert.equal(r.firstNameAr, 'عبد الله');
  });

  it('splits ABBASE / KAMEL EDDINE', () => {
    const r = splitArabicFullName({
      fullAr: 'عباس  كمال  الدين',
      lastNameFr: 'ABBASE',
      firstNameFr: 'KAMEL  EDDINE',
    });
    assert.equal(r.lastNameAr, 'عباس');
    assert.ok(r.firstNameAr?.includes('كمال'));
    assert.ok(r.firstNameAr?.includes('الدين'));
  });

  it('splits MEDJAHED / DJAMEL ABDENNACER', () => {
    const r = splitArabicFullName({
      fullAr: 'مجاهد جمال عبد الناصر',
      lastNameFr: 'MEDJAHED',
      firstNameFr: 'DJAMEL ABDENNACER',
    });
    assert.equal(r.lastNameAr, 'مجاهد');
    assert.ok(r.firstNameAr?.includes('جمال'));
    assert.ok(r.firstNameAr?.includes('عبد'));
  });

  it('prefers SQL hints when tokens match', () => {
    const r = splitArabicFullName({
      fullAr: 'عميمر عبد الحفيظ',
      lastNameFr: 'AMIMER',
      firstNameFr: 'ABDELHAFID',
      hintLastAr: 'عميمر',
      hintFirstAr: 'عبد الحفيظ',
    });
    assert.equal(r.confidence, 'high');
    assert.equal(r.lastNameAr, 'عميمر');
    assert.equal(r.firstNameAr, 'عبد الحفيظ');
  });
});
