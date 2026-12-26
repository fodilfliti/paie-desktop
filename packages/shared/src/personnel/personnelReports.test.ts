/**
 * Smoke tests for personnel Phase A builders.
 */
import { describe, expect, it } from 'vitest';
import {
  allocateAttestationNumber,
  formatAttestationNo,
} from './attestationSeq';
import { buildAttestationDocument, ATTESTATION_AR } from './attestation';
import { buildAttestationHtml } from './attestationHtml';
import { buildListTitContDocument, LIST_TIT_CONT_AR } from './listTitCont';
import { buildListTitContHtml } from './listTitContHtml';
import { PERSONNEL_LIST_ROWS_PER_PAGE } from './personnelListPages';
import { buildFicheEmployeDocument, FICHE_EMPLOYE_AR } from './ficheEmploye';
import { buildFicheEmployeHtml } from './ficheEmployeHtml';
import { buildExperienceDocument, EXPERIENCE_AR } from './experience';
import { buildExperienceHtml } from './experienceHtml';
import { canPrintExperience, canPrintWorkAttestation } from './careerState';
import { buildListeAbsenceDocument, LISTE_ABSENCE_AR } from './listeAbsence';
import { buildListeAbsenceHtml } from './listeAbsenceHtml';
import { buildCongeDocument, CONGE_AR } from './conge';
import { buildCongeHtml } from './congeHtml';

describe('attestationSeq', () => {
  it('formats and reuses same-year number', () => {
    expect(formatAttestationNo(1)).toBe('01');
    expect(formatAttestationNo(12)).toBe('12');
    const reuse = allocateAttestationNumber(
      { attestation_no: 3, attestation_year: 2026 },
      2026,
      9,
    );
    expect(reuse).toEqual({
      no: 3,
      year: 2026,
      displayNo: '03',
      allocated: false,
    });
  });

  it('increments from max when year changes', () => {
    const next = allocateAttestationNumber(
      { attestation_no: 5, attestation_year: 2025 },
      2026,
      4,
    );
    expect(next).toEqual({
      no: 5,
      year: 2026,
      displayNo: '05',
      allocated: true,
    });
  });
});

describe('personnel HTML builders', () => {
  it('builds attestation HTML', () => {
    const doc = buildAttestationDocument({
      input: {
        fullName: 'بن عمر أحمد',
        birthDate: '01/01/1980',
        birthPlace: 'تلمسان',
        gradeLabel: 'متصرف',
        hireDate: '15/03/2010',
        attestationNo: '01',
        attestationYear: 2026,
      },
      locale: 'ar',
    });
    const html = buildAttestationHtml(doc, 'ar');
    expect(html).toContain(ATTESTATION_AR.title);
    expect(html).toContain('بن عمر أحمد');
    expect(html).toContain('01');
  });

  it('builds list titulaire HTML', () => {
    const doc = buildListTitContDocument({
      kind: 'titulaire',
      rows: [
        {
          matricule: '100',
          lastName: 'علي',
          firstName: 'سعيد',
          gradeLabel: 'تقني',
          serviceLabel: 'مصلحة',
          hireDate: '2015-01-01',
        },
      ],
    });
    expect(doc).not.toBeNull();
    const html = buildListTitContHtml(doc!, 'ar');
    expect(html).toContain(LIST_TIT_CONT_AR.titleTitulaire);
    expect(html).toContain('علي');
    expect(html).toContain('class="page"');
    expect(html).not.toContain('class="meta"');
    expect(html).not.toContain(doc!.printDate);
  });

  it('splits a long titulaire list into A4 pages without count or print date', () => {
    const rows = Array.from({ length: PERSONNEL_LIST_ROWS_PER_PAGE + 3 }, (_, i) => ({
      matricule: String(1000 + i),
      lastName: `لقب${i}`,
      firstName: `اسم${i}`,
      gradeLabel: 'تقني',
      serviceLabel: 'مصلحة',
      hireDate: '2015-01-01',
    }));
    const doc = buildListTitContDocument({
      kind: 'contractuel',
      rows,
      printDate: '2026/12/26',
    });
    expect(doc).not.toBeNull();
    const html = buildListTitContHtml(doc!, 'ar');
    expect(html.match(/class="page(?: break)?"/g)?.length).toBe(2);
    expect(html).not.toContain('class="meta"');
    expect(html).not.toContain('2026/12/26');
  });

  it('builds fiche employé HTML', () => {
    const doc = buildFicheEmployeDocument({
      input: {
        matricule: '100',
        lastNameAr: 'علي',
        firstNameAr: 'سعيد',
        lastNameFr: 'Ali',
        firstNameFr: 'Said',
        nin: '',
        birthDate: '',
        birthPlace: '',
        address: '',
        phone: '',
        cnas: '',
        hireDate: '2015-01-01',
        employmentType: 'titulaire',
        statusCode: 'active',
        filiere: 'admin',
        serviceLabel: '—',
        gradeLabel: '—',
        categoryNo: '10',
        echelon: '5',
        baseIndex: '400',
        maritalStatus: '',
        childrenCount: '0',
      },
    });
    const html = buildFicheEmployeHtml(doc, 'ar');
    expect(html).toContain(FICHE_EMPLOYE_AR.title);
    expect(html).toContain('علي');
  });

  it('gates expérience vs work attestation', () => {
    expect(canPrintWorkAttestation(null)).toBe(true);
    expect(canPrintExperience(null)).toBe(false);
    expect(canPrintExperience('retraité')).toBe(true);
    expect(canPrintWorkAttestation('retraité')).toBe(false);
  });

  it('builds experience / absence list / congé HTML', () => {
    const exp = buildExperienceDocument({
      input: {
        fullName: 'بن عمر',
        birthDate: '01/01/1980',
        birthPlace: 'تلمسان',
        gradeLabel: 'متصرف',
        hireDate: '01/01/2010',
        endDate: '31/12/2024',
        attestationNo: '02',
        attestationYear: 2026,
      },
    });
    expect(buildExperienceHtml(exp, 'ar')).toContain(EXPERIENCE_AR.title);

    const abs = buildListeAbsenceDocument({
      year: 2026,
      month: 2,
      rows: [
        {
          fullName: 'علي',
          serviceLabel: 'مصلحة',
          dateFrom: '01/02/2026',
          dateTo: '03/02/2026',
          days: 3,
        },
      ],
    });
    const absHtml = buildListeAbsenceHtml(abs!, 'ar');
    expect(absHtml).toContain(LISTE_ABSENCE_AR.title);
    expect(absHtml).toContain('class="page"');
    expect(absHtml).not.toContain('class="meta"');
    expect(absHtml).not.toContain(abs!.printDate);

    const conge = buildCongeDocument({
      input: {
        fullName: 'علي',
        gradeLabel: 'تقني',
        serviceLabel: 'مصلحة',
        leaveType: 'سنوية',
        nature: 'داخل الوطن',
        interim: '—',
        dateFrom: '01/07/2026',
        dateTo: '15/07/2026',
        daysTaken: 15,
        daysRemaining: 15,
        totalDays: 30,
        debtYears: 0,
        addressAbroad: '',
        certNo: '01',
        certYear: 2026,
      },
    });
    expect(buildCongeHtml(conge, 'ar')).toContain(CONGE_AR.title);
  });
});
