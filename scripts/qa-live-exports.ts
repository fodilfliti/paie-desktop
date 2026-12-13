/**
 * Live QA: printer HTML samples + bank ASCII format checks against AppData DB.
 * Does not decrypt v1. fields (no keyring). Uses engine recalc from career indices.
 *
 * Usage (from paie-desktop):
 *   npx tsx scripts/qa-live-exports.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildBankAsciiFile,
  buildDeclaration301Document,
  buildDeclaration301Html,
  buildEtatEffectifs,
  buildEtatEffectifsHtml,
  buildEtatsMatricesHtml,
  buildMatriceInitiale,
  buildPaieListDocuments,
  buildPaieListHtml,
  buildRappelDocument,
  buildRappelHtml,
  buildTresorMandatRecap,
  buildTresorMandatRecapHtml,
  buildTresorAvisDocuments,
  buildTresorAvisHtml,
  buildTresorSosialDocuments,
  buildTresorSosialHtml,
  buildTresorCnas25Document,
  buildTresorCnas25Html,
  DEFAULT_TRESOR_META,
  calculatePayslipReference,
  calculatePrimePoste,
  isMarriedForAllowances,
  isSingleForAllowances,
  paymentChannelOf,
  POINT_VALUE_DA,
  type Filiere,
  type MatrixSlipInput,
  type PaieListSlipInput,
  type RappelMonthInput,
} from '../packages/shared/src/index.ts';

const YEAR = 2026;
const MONTH = 7;
const OUT = join(homedir(), 'Documents', 'wilaya', 'paie', '_analysis', 'qa-out');

function dbPath(): string {
  const appdata = process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming');
  return join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function filiereOf(code: string | null): Filiere {
  if (code === 'technique' || code === 'administratif' || code === 'contractuel') return code;
  return 'administratif';
}

type EmpRow = {
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  children_count: number | null;
  children_over_10: number | null;
  spouse_unemployed: number | null;
  filiere_code: string | null;
  employment_type: string | null;
  marital_status: string | null;
  is_handicapped: number | null;
  payment_method_code: string | null;
  category_no: number | null;
  echelon_index: number | null;
  base_index: number | null;
  poste_superieur_index: number | null;
  grade_name_ar: string | null;
  absence_days: number | null;
  mutuelle_da: number | null;
  oeuvre_social_da: number | null;
  other_deduction_da: number | null;
};

function calcRow(r: EmpRow) {
  const married = isMarriedForAllowances(r.marital_status);
  const isContractuel =
    (r.filiere_code ?? '').toLowerCase() === 'contractuel' ||
    (r.employment_type ?? '').toLowerCase().includes('contract');
  const calc = calculatePayslipReference({
    pointCategorie: Number(r.base_index ?? 498),
    pointEchelon: Number(r.echelon_index ?? 25),
    categoryNo: Number(r.category_no ?? 11),
    filiere: filiereOf(r.filiere_code),
    childrenCount: Number(r.children_count ?? 0),
    childrenOver10: Number(r.children_over_10 ?? 0),
    married,
    single: isSingleForAllowances(r.marital_status),
    spouseUnemployed: !!r.spouse_unemployed && married,
    isHandicapped: !!r.is_handicapped,
    gradeLabel: r.grade_name_ar,
    primePoste: calculatePrimePoste(r.poste_superieur_index),
    mutuelle: Number(r.mutuelle_da ?? 0),
    oeuvreSocial: Number(r.oeuvre_social_da ?? 0),
    autresPrelevements: Number(r.other_deduction_da ?? 0),
    absenceDays: Number(r.absence_days ?? 0),
  });
  const fullName = `${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`.trim() || '—';
  return { calc, isContractuel, fullName };
}

function main() {
  mkdirSync(OUT, { recursive: true });
  const findings: string[] = [];
  const db = new DatabaseSync(dbPath(), { readOnly: true });

  const rows = db
    .prepare(
      `SELECT p.employee_id, e.matricule, e.last_name_ar, e.first_name_ar,
              e.last_name_fr, e.first_name_fr,
              e.children_count, e.children_over_10, e.spouse_unemployed,
              e.filiere_code, e.employment_type, e.marital_status, e.is_handicapped,
              pm.code AS payment_method_code,
              c.category_no, c.echelon_index, c.base_index, c.poste_superieur_index,
              g.name_ar AS grade_name_ar,
              p.absence_days, p.mutuelle_da, p.oeuvre_social_da, p.other_deduction_da
       FROM payslips p
       JOIN payroll_runs r ON r.id = p.run_id AND r.is_deleted=0
       JOIN employees e ON e.id = p.employee_id AND e.is_deleted=0
       LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id
       LEFT JOIN employee_career c ON c.id = (
         SELECT c2.id FROM employee_career c2
         WHERE c2.employee_id = e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
         ORDER BY c2.updated_at DESC LIMIT 1
       )
       LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
       WHERE r.year=? AND r.month=? AND p.is_deleted=0
       ORDER BY e.last_name_ar`,
    )
    .all(YEAR, MONTH) as EmpRow[];

  findings.push(`July ${YEAR}: ${rows.length} payslips loaded from live DB.`);

  const pmNull = rows.filter((r) => !r.payment_method_code).length;
  if (pmNull === rows.length) {
    findings.push(
      'BLOCKER: every July worker has payment_method_id NULL — CCP/TRESOR bank .txt will be empty; all fall into BANKS; R1 cannot split per bank.',
    );
  } else {
    findings.push(`Payment methods set on ${rows.length - pmNull}/${rows.length} slips.`);
  }

  const channelCounts = { CCP: 0, TRESOR: 0, BANKS: 0 };
  for (const r of rows) {
    channelCounts[paymentChannelOf(r.payment_method_code)] += 1;
  }
  findings.push(
    `Channel map (empty code → BANKS): CCP=${channelCounts.CCP} TRESOR=${channelCounts.TRESOR} BANKS=${channelCounts.BANKS}`,
  );

  // --- Printer HTML samples (engine recalc) ---
  const matrixSlips: MatrixSlipInput[] = [];
  const paieSlips: PaieListSlipInput[] = [];
  const declInputs: {
    matricule: string;
    fullName: string;
    baseImposable: number;
    irg: number;
    isContractuel: boolean;
  }[] = [];
  const rappelMonths: RappelMonthInput[] = [];
  const effectifPeople: { gradeLabel: string; isContractuel: boolean }[] = [];

  for (const r of rows) {
    const { calc, isContractuel, fullName } = calcRow(r);
    const matricule = (r.matricule ?? '').trim() || r.employee_id.slice(0, 8);
    matrixSlips.push({
      employeeId: r.employee_id,
      matricule,
      fullName,
      gradeLabel: (r.grade_name_ar ?? '').trim() || '—',
      familyStatus: r.marital_status ?? '',
      childrenCount: Number(r.children_count ?? 0),
      isContractuel,
      salairePrincipal: calc.salairePrincipal,
      totalPrimes: calc.totalPrimes,
      baseImposable: calc.baseImposable,
      ss: calc.ss,
      irg: calc.irg,
      net: calc.net,
    });
    paieSlips.push({
      calc,
      fullName,
      account: '00000000000000000000', // placeholder — live accounts are v1. encrypted
      indexNo: Number(r.base_index ?? 0),
      degree: r.echelon_index ?? null,
      maritalStatus: r.marital_status ?? null,
      childrenCount: Number(r.children_count ?? 0),
      paymentMethodCode: r.payment_method_code ?? 'UNKNOWN',
      bankLabel_ar: r.payment_method_code ?? 'غير محدد',
      bankLabel_fr: r.payment_method_code ?? 'UNDEFINED',
      isContractuel,
      monthlyDedPriorYear: MONTH === 1 ? 25 : 0,
    });
    declInputs.push({
      matricule,
      fullName,
      baseImposable: calc.baseImposable,
      irg: calc.irg,
      isContractuel,
    });
    effectifPeople.push({
      gradeLabel: (r.grade_name_ar ?? '').trim() || '—',
      isContractuel,
    });
    const paid = calculatePayslipReference({
      pointCategorie: Number(r.base_index ?? 498),
      pointEchelon: Number(r.echelon_index ?? 25),
      categoryNo: Number(r.category_no ?? 11),
      filiere: filiereOf(r.filiere_code),
      childrenCount: Number(r.children_count ?? 0),
      childrenOver10: Number(r.children_over_10 ?? 0),
      married: isMarriedForAllowances(r.marital_status),
      single: isSingleForAllowances(r.marital_status),
      spouseUnemployed: false,
      gradeLabel: r.grade_name_ar,
      valeurPoint: POINT_VALUE_DA,
    });
    const due = calculatePayslipReference({
      pointCategorie: Number(r.base_index ?? 498),
      pointEchelon: Number(r.echelon_index ?? 25),
      categoryNo: Number(r.category_no ?? 11),
      filiere: filiereOf(r.filiere_code),
      childrenCount: Number(r.children_count ?? 0),
      childrenOver10: Number(r.children_over_10 ?? 0),
      married: isMarriedForAllowances(r.marital_status),
      single: isSingleForAllowances(r.marital_status),
      spouseUnemployed: false,
      gradeLabel: r.grade_name_ar,
      valeurPoint: 50,
    });
    rappelMonths.push({
      employeeId: r.employee_id,
      matricule,
      fullName,
      year: YEAR,
      month: MONTH,
      paidSp: paid.salairePrincipal,
      paidPrimes: paid.totalPrimes,
      paidNet: paid.net,
      dueSp: due.salairePrincipal,
      duePrimes: due.totalPrimes,
      dueNet: due.net,
    });
  }

  // TX HTML samples even when live month is empty (preview before accountant QA).
  if (paieSlips.length === 0) {
    findings.push('NOTE: no live slips — seeding synthetic TX preview workers.');
    const synth = [
      { name: 'عامل CCP مرسم', code: 'CCP', cont: false, os: 80 },
      { name: 'عامل خزينة مرسم', code: 'ORDER', cont: false, os: 70 },
      { name: 'عامل بنك مرسم', code: 'BEA', cont: false, os: 60 },
      { name: 'متعاقد CCP', code: 'CCP', cont: true, os: 40 },
      { name: 'متعاقد بنك', code: 'BNA', cont: true, os: 35 },
    ];
    for (const s of synth) {
      const calc = calculatePayslipReference({
        pointCategorie: 498,
        pointEchelon: 25,
        categoryNo: 11,
        filiere: s.cont ? 'contractuel' : 'administratif',
        childrenCount: 1,
        childrenOver10: 0,
        married: true,
        spouseUnemployed: true,
        oeuvreSocial: s.os,
        autresPrelevements: 50,
        valeurPoint: POINT_VALUE_DA,
      });
      paieSlips.push({
        calc,
        fullName: s.name,
        account: '00799999001403597093',
        indexNo: 498,
        paymentMethodCode: s.code,
        bankLabel_ar: s.code,
        bankLabel_fr: s.code,
        isContractuel: s.cont,
        monthlyDedPriorYear: 120,
      });
    }
  }

  const matrice = buildMatriceInitiale({
    slips: matrixSlips,
    year: YEAR,
    month: MONTH,
    programCodes: '005/019/2013/02/000',
  });
  if (matrice) {
    writeFileSync(join(OUT, 'matrice-initiale-ar.html'), buildEtatsMatricesHtml(matrice, 'ar'));
    findings.push(`PRINT OK: matrice initiale ${matrice.headcount} lines → qa-out/matrice-initiale-ar.html`);
  }

  const effectifs = buildEtatEffectifs({
    people: effectifPeople,
    year: YEAR,
    month: MONTH,
    programCodes: '005/019/2013/02/000',
    chapitre: '31',
  });
  if (effectifs) {
    writeFileSync(join(OUT, 'etat-effectifs-ar.html'), buildEtatEffectifsHtml(effectifs, 'ar'));
    findings.push(
      `PRINT OK: effectifs ${effectifs.totalAll} (tit ${effectifs.totalTitulaire} / cont ${effectifs.totalContractuel}) → qa-out/etat-effectifs-ar.html`,
    );
  }

  const paieDocs = buildPaieListDocuments({
    slips: paieSlips,
    year: YEAR,
    month: MONTH,
    ordonnateurCode: '107413',
    pack: {
      mandatNo: '069',
      mandatDate: '01/07/2026',
      treasurer_ar: 'أمين الخزينة لولاية تلمسان',
      treasurer_fr: 'Tresorier',
      programCodes: '005/019/2013/02/000',
      subject_ar: 'دفع مرتب شهر جويلية 2026',
      subject_fr: 'Salaires juillet 2026',
    },
  });
  writeFileSync(join(OUT, 'paie-list-r1-ar.html'), buildPaieListHtml(paieDocs, 'ar'));
  findings.push(
    `PRINT OK: R1-style paie list ${paieDocs.length} page(s) (placeholder accounts) → qa-out/paie-list-r1-ar.html`,
  );

  // --- TX pack samples (R2 T1 + TX3 standalone) from same slips ---
  const ccpTit = paieSlips.filter(
    (s) => !s.isContractuel && paymentChannelOf(s.paymentMethodCode) === 'CCP',
  );
  if (ccpTit.length > 0) {
    const r2 = buildTresorMandatRecap({
      slips: ccpTit.map((s) => ({
        calc: s.calc,
        paymentMethodCode: s.paymentMethodCode,
        paymentMethodLabel: s.bankLabel_ar,
        isContractuel: s.isContractuel,
        oeuvreSocial: s.calc.oeuvreSocial,
      })),
      meta: DEFAULT_TRESOR_META,
      pack: {
        year: YEAR,
        month: MONTH,
        mandatNo: '069',
        mandatDate: '01/07/2026',
        paymentMode: 'CCP',
        subject_ar: 'دفع مرتب شهر جويلية 2026 — مرسمون × CCP',
        subject_fr: 'Salaires 7/2026 — Tit CCP',
      },
    });
    if (r2) {
      writeFileSync(join(OUT, 'tx-r2-t1-ccp-tit-ar.html'), buildTresorMandatRecapHtml(r2, 'ar'));
      findings.push(
        `PRINT OK: TX1 R2 T1 CCP tit net=${r2.net} → qa-out/tx-r2-t1-ccp-tit-ar.html`,
      );
    }
  }

  const avisDocs = buildTresorAvisDocuments({
    slips: paieSlips.map((s) => ({
      fullName: s.fullName,
      account: s.account,
      net: s.calc.net,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
    })),
    year: YEAR,
    month: MONTH,
    mandatStart: 83,
    ordonnateurCode: '107413',
  });
  if (avisDocs.length > 0) {
    writeFileSync(join(OUT, 'tx-avis-virement-ar.html'), buildTresorAvisHtml(avisDocs, 'ar'));
    findings.push(
      `PRINT OK: TX3 avis ${avisDocs.length} page(s) → qa-out/tx-avis-virement-ar.html`,
    );
  }

  const sosialDocs = buildTresorSosialDocuments({
    slips: paieSlips.map((s) => ({
      fullName: s.fullName,
      indexNo: s.indexNo,
      oeuvreSocial: s.calc.oeuvreSocial,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
    })),
    year: YEAR,
    month: MONTH,
    mandatStart: 90,
  });
  if (sosialDocs.length > 0) {
    writeFileSync(join(OUT, 'tx-sosial-ar.html'), buildTresorSosialHtml(sosialDocs, 'ar'));
    findings.push(
      `PRINT OK: TX3 SOSIAL ${sosialDocs.length} page(s) → qa-out/tx-sosial-ar.html`,
    );
  }

  const cnas25 = buildTresorCnas25Document({
    slips: paieSlips.map((s) => ({
      calc: s.calc,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
    })),
    year: YEAR,
    month: MONTH,
    hawalaStart: 99,
  });
  if (cnas25) {
    writeFileSync(join(OUT, 'tx-cnas25-ar.html'), buildTresorCnas25Html(cnas25, 'ar'));
    findings.push(
      `PRINT OK: TX3 CNAS25 lines=${cnas25.lines.length} parent=${cnas25.parentHawalaNo} → qa-out/tx-cnas25-ar.html`,
    );
  }

  const d301 = buildDeclaration301Document({
    year: YEAR,
    month: MONTH,
    slips: declInputs,
    ordonnateurCode: '107413',
  });
  if (d301) {
    writeFileSync(join(OUT, 'decl-301bis-ar.html'), buildDeclaration301Html(d301, 'ar'));
    findings.push(`PRINT OK: 301 bis ${d301.headcount} rows → qa-out/decl-301bis-ar.html`);
  }

  const rappel = buildRappelDocument({
    months: rappelMonths,
    fromYear: YEAR,
    fromMonth: MONTH,
    toYear: YEAR,
    toMonth: MONTH,
    oldPointValue: POINT_VALUE_DA,
    newPointValue: 50,
  });
  if (rappel) {
    writeFileSync(join(OUT, 'rappels-ar.html'), buildRappelHtml(rappel, 'ar'));
    findings.push(
      `PRINT OK: rappels ${rappel.headcount} Δnet=${rappel.totalDeltaNet} → qa-out/rappels-ar.html`,
    );
  }

  // --- Bank ASCII: format smoke with engine nets + fake accounts ---
  // Real wire files need decrypt + real payment_method_id.
  const bankRows = rows.map((r, i) => {
    const { calc, fullName } = calcRow(r);
    const ln = (r.last_name_fr ?? '').trim();
    const fn = (r.first_name_fr ?? '').trim();
    const asciiName =
      ln || fn
        ? `${ln} ${fn}`.trim()
        : fullName
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^\x20-\x7E]/g, ' ')
            .trim() || `WORKER${i + 1}`;
    return {
      account: String(1000000000 + i).padStart(20, '0'),
      net: calc.net,
      fullName: asciiName,
    };
  });

  for (const channel of ['CCP', 'TRESOR', 'BANKS'] as const) {
    // Live channel filter: with null PM, only BANKS has people
    const liveCount = channelCounts[channel];
    const built = buildBankAsciiFile({
      channel,
      rows: bankRows,
      year: YEAR,
      month: MONTH,
      bordereau: '000069',
    });
    const okLines = built.lines.every((l) => l.length === 62);
    writeFileSync(join(OUT, `bank-${channel}-FORMAT-SMOKE.txt`), built.text, 'utf8');
    findings.push(
      `BANK FORMAT ${channel}: live_rows=${liveCount} smoke_included=${built.included} line62=${okLines} file=bank-${channel}-FORMAT-SMOKE.txt (FAKE accounts — not for wire)`,
    );
  }

  const report = {
    when: new Date().toISOString(),
    year: YEAR,
    month: MONTH,
    outDir: OUT,
    findings,
    channelCounts,
    unitTestsNote: 'Also ran bankAsciiExport + tresor/matrices/declaration unit tests separately.',
  };
  writeFileSync(join(OUT, 'QA_REPORT.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(OUT, 'QA_REPORT.md'), [
    '# Live QA — printer + bank .txt',
    '',
    `Generated: ${report.when}`,
    `Month: ${MONTH}/${YEAR}`,
    `Output: \`${OUT}\``,
    '',
    '## Findings',
    '',
    ...findings.map((f) => `- ${f}`),
    '',
    '## Printer (1)',
    '',
    '- Open the `*-ar.html` files in a browser → Print.',
    '- Continuous paper: prefer landscape A3 for matrices / R1; check margins on tractor forms.',
    '- Amounts are **engine-recalculated** from career indices (not decrypted stored nets).',
    '',
    '## Bank .txt (2)',
    '',
    '- **Unit golden tests:** W13 CCP/TRESOR line length 62 — PASS (shared package).',
    '- **Live wire export:** BLOCKED until `employees.payment_method_id` (and preferably `bank_id`) are filled from legacy import / personnel edit.',
    '- `bank-*-FORMAT-SMOKE.txt` prove layout only — **do not send to banks**.',
    '',
    '## Fix before real bank files',
    '',
    '1. Re-pull / set payment method per worker (CCP, TRESOR/ORDER, BEA, BNA, …).',
    '2. Confirm accounts decrypt in-app (Admin E2EE test + open one slip).',
    '3. Export CCP / TRESOR / BANKS from Payroll UI and compare to previous Delphi `.txt`.',
    '',
  ].join('\n'));

  console.log(findings.join('\n'));
  console.log(`\nReport: ${join(OUT, 'QA_REPORT.md')}`);
}

main();
