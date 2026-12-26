import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  displayOfficeServiceLabel,
  indexSqlPersonnelServices,
  isParadoxRosterServiceLabel,
  matchSqlPersonnelService,
  planSqlPersonnelServiceOverlay,
  employeeIdsOnParadoxRosterService,
} from './sqlPersonnelService';

describe('sql personnel service overlay', () => {
  it('treats Paradox roster buckets as not an office service', () => {
    assert.equal(isParadoxRosterServiceLabel('المــــرســـــمين'), true);
    assert.equal(isParadoxRosterServiceLabel('متعاقدين بتوقيت كامل'), true);
    assert.equal(isParadoxRosterServiceLabel('Service 06'), true);
    assert.equal(isParadoxRosterServiceLabel('مصلحة الإستغلال'), false);
    assert.equal(displayOfficeServiceLabel('المــــرســـــمين'), '');
    assert.equal(displayOfficeServiceLabel('مصلحة الإستغلال'), 'مصلحة الإستغلال');
  });

  it('matches SQL service_emp by CNAS digits, then names', () => {
    const index = indexSqlPersonnelServices([
      {
        nom_fr: 'ABROUR',
        prenom_fr: 'WARDA',
        nom_emp: 'أبرور',
        prenom_emp: 'وردة',
        cnas_emp: '84 03 80 008 440',
        service_emp: 'مصلحة الإستغلال',
      },
    ]);
    assert.equal(
      matchSqlPersonnelService(
        { id: '1', cnas_number: '840380008440' },
        index,
      ),
      'مصلحة الإستغلال',
    );
    assert.equal(
      matchSqlPersonnelService(
        { id: '2', last_name_ar: 'أبرور', first_name_ar: 'وردة' },
        index,
      ),
      'مصلحة الإستغلال',
    );
  });

  it('matches a uniquely split Arabic full name', () => {
    const index = indexSqlPersonnelServices([
      {
        nom_emp: 'اليبدري',
        prenom_emp: 'سيدي محمد شكري',
        nom_fr: 'ELYABDRI',
        prenom_fr: 'SIDI MOHAMED CHOKRI',
        cnas_emp: '81 38 23 00 06 55',
        service_emp: 'مصلحة الإستغلال',
      },
    ]);
    assert.equal(
      matchSqlPersonnelService(
        {
          id: '031348',
          last_name_ar: 'اليبدري سيدي',
          first_name_ar: 'محمد شكري',
          last_name_fr: 'ELYEBDRI',
          first_name_fr: 'SIDI MOHAMED CHOUKRI',
          cnas_number: '813823000556',
        },
        index,
      ),
      'مصلحة الإستغلال',
    );
  });

  it('overlays roster buckets and keeps a real office service', () => {
    const sql = [
      {
        nom_fr: 'ABROUR',
        prenom_fr: 'WARDA',
        cnas_emp: '840380008440',
        service_emp: 'مصلحة الإستغلال',
      },
    ];
    const plan = planSqlPersonnelServiceOverlay(
      [
        { id: 'a', cnas_number: '840380008440', service_label: 'المــــرســـــمين' },
        { id: 'b', cnas_number: '840380008440', service_label: 'مصلحة الصيانة' },
      ],
      sql,
    );
    assert.deepEqual(plan, [{ employeeId: 'a', serviceLabel: 'مصلحة الإستغلال' }]);
  });

  it('lists unmatched roster buckets so they can be cleared', () => {
    const ids = employeeIdsOnParadoxRosterService(
      [
        { id: 'a', service_label: 'المــــرســـــمين' },
        { id: 'b', service_label: 'مصلحة الإستغلال' },
        { id: 'c', service_label: 'متعاقدين بتوقيت كامل' },
      ],
      new Set(['a']),
    );
    assert.deepEqual(ids, ['c']);
  });
});
