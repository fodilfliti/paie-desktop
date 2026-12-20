import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildPayslipCalcFromArchiveLines,
  brutComptable,
  calculatePayslipReference,
  calculatePrimePoste,
  CONTRACTUEL_IEP_POINT_VALUE_DA,
  isMarriedForAllowances,
  isSingleForAllowances,
  resolvePayIndices,
  type CategoryScaleRow,
  type Filiere,
} from '../packages/shared/src/index.ts';
import { looksLikeTechniqueFiliere } from '../packages/shared/src/legacy/mapParadoxEmployee.ts';

function pad(m: string) {
  return m.replace(/\D/g, '').padStart(6, '0');
}
function money(v: unknown): number {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
function decode(enc: unknown): number | null {
  if (enc == null || enc === '') return null;
  const s = String(enc);
  if (s.startsWith('dev:')) return Number(Buffer.from(s.slice(4), 'base64').toString('utf8'));
  if (s.startsWith('v1.')) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const mats = ['031330', '031336'];
const exportDir = path.join('c:/Users/lemsa/Documents/wilaya/paie/paie-desktop/.data/paradox-export');
const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

function loadPaper(mm: string, mat: string) {
  let best: Record<string, unknown> | null = null;
  for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    const p = path.join(exportDir, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const o = JSON.parse(line) as Record<string, unknown>;
      if (pad(String(o.MATRICULE ?? '')) !== mat) continue;
      if (String(o.MOIS_ANNEE) !== mm) continue;
      best = o;
    }
  }
  return best;
}

function filiereOf(code: string | null, grade: string | null): Filiere {
  if (code === 'contractuel') return 'contractuel';
  if (code === 'technique' || looksLikeTechniqueFiliere(grade)) return 'technique';
  return 'administratif';
}

for (const mat of mats) {
  console.log('\n==========', mat, '==========');
  const p11 = loadPaper('112026', mat);
  const p12hist = loadPaper('122025', mat);
  if (p11) {
    console.log('PAPER Nov2026', {
      BASE: p11.BASE,
      IEP: p11.IEP,
      ICR: p11.ICR,
      TP: p11.TP,
      NUIS: p11.NUISANCE,
      SUJ: p11.SUJESTION,
      AUT: p11.AUTRES_INDEMNITES,
      SP: p11.SP,
      AF: p11.AF,
      SU: p11.SU,
      MAJ: p11.MAJORATION,
      BRUT: p11.BRUT,
      TAX: p11.BASE_IMPOSABLE,
      SS: p11.SS,
      IRG: p11.IRG,
      OS: p11.RETENUES_OS,
      MUT: p11.MUTUELLE,
      RET: p11.RETENUES,
      NET: p11.NET,
      IND: p11.INDICE,
      NIEP: p11.NBRE_IEP,
    });
  } else console.log('No paper 112026');
  if (p12hist) {
    console.log('PAPER Dec2025', {
      BRUT: p12hist.BRUT,
      NET: p12hist.NET,
      ICR: p12hist.ICR,
      OS: p12hist.RETENUES_OS,
      IND: p12hist.INDICE,
    });
  }

  const emp = db
    .prepare(
      `SELECT e.matricule, e.status_code, e.filiere_code, e.marital_status,
              e.children_count, e.children_over_10, e.spouse_unemployed, e.is_handicapped,
              c.category_no, c.echelon, c.base_index, c.echelon_index, c.poste_superieur_index,
              g.name_ar AS grade_ar,
              s.base_index AS scale_base, s.e1,s.e2,s.e3,s.e4,s.e5,s.e6,s.e7,s.e8,s.e9,s.e10,s.e11,s.e12
       FROM employees e
       LEFT JOIN employee_career c ON c.id=(
         SELECT c2.id FROM employee_career c2 WHERE c2.employee_id=e.id AND c2.is_deleted=0
         AND c2.effective_to IS NULL ORDER BY c2.updated_at DESC LIMIT 1)
       LEFT JOIN ref_grade g ON g.id=c.grade_id
       LEFT JOIN ref_category_scale s ON s.category_no=c.category_no AND s.is_deleted=0
       WHERE e.matricule=?`,
    )
    .get(mat) as Record<string, unknown>;
  console.log('EMP', {
    status: emp?.status_code,
    filiere: emp?.filiere_code,
    grade: emp?.grade_ar,
    cat: emp?.category_no,
    ech: emp?.echelon,
    base: emp?.base_index,
    iepPts: emp?.echelon_index,
    poste: emp?.poste_superieur_index,
    marital: emp?.marital_status,
    ch: emp?.children_count,
    o10: emp?.children_over_10,
    su: emp?.spouse_unemployed,
  });

  for (const [y, m] of [
    [2026, 11],
    [2026, 12],
  ] as const) {
    const slip = db
      .prepare(
        `SELECT p.id, p.net_enc, p.gross_enc, p.oeuvre_social_da, p.mutuelle_da,
                p.other_deduction_da, p.absence_days
         FROM payslips p
         JOIN payroll_runs r ON r.id=p.run_id AND r.year=? AND r.month=?
         JOIN employees e ON e.id=p.employee_id
         WHERE e.matricule=? AND p.is_deleted=0`,
      )
      .get(y, m, mat) as Record<string, unknown> | undefined;
    if (!slip) {
      console.log(`DB ${y}-${m}: no slip`);
      continue;
    }
    const lines = db
      .prepare(`SELECT code, amount_enc FROM payslip_lines WHERE payslip_id=? AND is_deleted=0`)
      .all(slip.id) as { code: string; amount_enc: string }[];
    const mapped = lines.map((l) => ({
      code: l.code,
      amount: decode(l.amount_enc) ?? 0,
    }));
    const by = Object.fromEntries(mapped.map((l) => [l.code, l.amount]));
    const arch = buildPayslipCalcFromArchiveLines(mapped, {
      mutuelle: Number(slip.mutuelle_da ?? 0),
      oeuvreSocial: Number(slip.oeuvre_social_da ?? 0),
      autresPrelevements: Number(slip.other_deduction_da ?? 0),
      absenceDays: Number(slip.absence_days ?? 0),
    });
    console.log(`DB ${y}-${m}`, {
      storedNet: decode(slip.net_enc),
      storedGross: decode(slip.gross_enc),
      os: slip.oeuvre_social_da,
      codes: Object.keys(by).sort().join(','),
      hasBASE: by.BASE != null,
      hasSB: by.SB != null,
      ICR: by.ICR ?? by.POSTE,
      archNet: arch?.net,
      archBrut: arch ? brutComptable(arch) : null,
      archBase: arch?.baseImposable,
    });
  }

  // Engine with current career + Nov OS from paper
  if (emp?.scale_base != null) {
    const scale: CategoryScaleRow = {
      category_no: Number(emp.category_no),
      base_index: Number(emp.scale_base),
      e1: emp.e1 as number,
      e2: emp.e2 as number,
      e3: emp.e3 as number,
      e4: emp.e4 as number,
      e5: emp.e5 as number,
      e6: emp.e6 as number,
      e7: emp.e7 as number,
      e8: emp.e8 as number,
      e9: emp.e9 as number,
      e10: emp.e10 as number,
      e11: emp.e11 as number,
      e12: emp.e12 as number,
    };
    const idx = resolvePayIndices(
      {
        category_no: emp.category_no as number,
        echelon: emp.echelon as number,
        base_index: emp.base_index as number,
        echelon_index: emp.echelon_index as number,
      },
      scale,
    );
    const filiere = filiereOf(emp.filiere_code as string, emp.grade_ar as string);
    const os = money(p11?.RETENUES_OS);
    const calc = calculatePayslipReference({
      pointCategorie: idx.pointCategorie,
      pointEchelon: idx.pointEchelon,
      categoryNo: Number(emp.category_no),
      filiere,
      gradeLabel: String(emp.grade_ar ?? ''),
      married: isMarriedForAllowances(emp.marital_status as string),
      single: isSingleForAllowances(emp.marital_status as string),
      spouseUnemployed: !!emp.spouse_unemployed,
      childrenCount: Number(emp.children_count ?? 0),
      childrenOver10: Number(emp.children_over_10 ?? 0),
      isHandicapped: !!emp.is_handicapped,
      primePoste: calculatePrimePoste(emp.poste_superieur_index as number | null),
      mutuelle: money(p11?.MUTUELLE),
      oeuvreSocial: os,
      autresPrelevements: money(p11?.RETENUES) + money(p11?.SOLIDARITE),
      rendementMensuel: money(p11?.SP),
      valeurPointIep: filiere === 'contractuel' ? CONTRACTUEL_IEP_POINT_VALUE_DA : undefined,
    });
    console.log('ENGINE current career + Nov OS/SP', {
      filiere,
      sb: calc.sb,
      iep: calc.iep,
      ind: calc.indemnities,
      poste: calc.primePoste,
      brut: brutComptable(calc),
      base: calc.baseImposable,
      ss: calc.ss,
      irg: calc.irg,
      af: calc.af,
      su: calc.salaireUnique,
      maj: calc.majoration,
      os,
      net: calc.net,
      paperNet: money(p11?.NET),
      paperBrut: money(p11?.BRUT),
      gapNet: Math.round((money(p11?.NET) - calc.net) * 100) / 100,
      gapBrut: Math.round((money(p11?.BRUT) - brutComptable(calc)) * 100) / 100,
    });

    // Engine with paper indices + paper ICR
    if (p11) {
      const postePts = money(p11.ICR) > 0 ? Math.round(money(p11.ICR) / 45) : null;
      const calc2 = calculatePayslipReference({
        pointCategorie: money(p11.INDICE) || Math.round(money(p11.BASE) / 45),
        pointEchelon: money(p11.NBRE_IEP),
        categoryNo: Number(emp.category_no),
        filiere: money(p11.TP) > 0 ? 'technique' : filiere,
        gradeLabel: String(emp.grade_ar ?? ''),
        married: isMarriedForAllowances(emp.marital_status as string),
        single: isSingleForAllowances(emp.marital_status as string),
        spouseUnemployed: !!emp.spouse_unemployed,
        childrenCount: Number(emp.children_count ?? 0),
        childrenOver10: Number(emp.children_over_10 ?? 0),
        isHandicapped: !!emp.is_handicapped,
        primePoste: calculatePrimePoste(postePts),
        mutuelle: money(p11.MUTUELLE),
        oeuvreSocial: money(p11.RETENUES_OS),
        autresPrelevements: money(p11.RETENUES) + money(p11.SOLIDARITE),
        rendementMensuel: money(p11.SP),
        valeurPointIep: filiere === 'contractuel' ? CONTRACTUEL_IEP_POINT_VALUE_DA : undefined,
      });
      console.log('ENGINE paper indices+ICR+TP signal', {
        brut: brutComptable(calc2),
        net: calc2.net,
        poste: calc2.primePoste,
        ind: calc2.indemnities,
        gapNet: Math.round((money(p11.NET) - calc2.net) * 100) / 100,
        gapBrut: Math.round((money(p11.BRUT) - brutComptable(calc2)) * 100) / 100,
      });
    }
  }
}
db.close();
