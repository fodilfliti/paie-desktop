/**
 * Smoke test for r_rendement list builder.
 */
import { describe, expect, it } from 'vitest';
import {
  buildRendementListDocument,
  RENDEMENT_LIST_AR,
  RENDEMENT_LIST_EMPLOYER_RATE,
} from './rendementList';
import { buildRendementListHtml } from './rendementListHtml';

describe('rendementList', () => {
  it('builds document with 25% employer footer', () => {
    const doc = buildRendementListDocument({
      year: 2026,
      quarter: 1,
      rows: [
        {
          matricule: '100',
          fullName: 'علي سعيد',
          gradeLabel: 'متصرف',
          note: 30,
          categoryNo: '12',
          baseIndex: '500',
          echelon: '5',
          maritalStatus: 'متزوج',
          brutMensuel: 10000,
          brutTrimestriel: 30000,
          ss: 2700,
          irg: 3000,
          net: 24300,
        },
      ],
    });
    expect(doc).not.toBeNull();
    expect(doc!.totals.employerShare).toBe(30000 * RENDEMENT_LIST_EMPLOYER_RATE);
    expect(doc!.totals.brutWithEmployer).toBe(37500);
    const html = buildRendementListHtml(doc!, 'ar');
    expect(html).toContain(RENDEMENT_LIST_AR.net);
    expect(html).toContain('علي سعيد');
    expect(doc!.legacyFr3).toBe('r_rendement.fr3');
    expect(html).toContain('print-hint');
    expect(html).toContain('A3');
  });
});
