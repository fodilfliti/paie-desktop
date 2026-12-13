/**
 * One-off: verify Brahim 031330 after poste ICR heal.
 *   npx tsx scripts/verify-brahim-calc.ts
 */
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  brutComptable,
  calculatePayslipReference,
  calculatePrimePoste,
  isMarriedForAllowances,
  isSingleForAllowances,
  type Filiere,
} from '../packages/shared/src/payroll/engine.ts';
import { resolvePayIndices, type CategoryScaleRow } from '../packages/shared/src/payroll/categoryScale.ts';

const dbPath = path.join(
  process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming'),
  'dz.wilaya.ojordesk',
  'ojordesk.db',
);
const db = new DatabaseSync(dbPath);
const row = db
  .prepare(
    `SELECT e.matricule, e.marital_status, e.children_count, e.children_over_10, e.spouse_unemployed,
            e.is_handicapped, e.filiere_code,
            c.category_no, c.base_index, c.echelon, c.echelon_index, c.poste_superieur_index,
            g.name_ar AS grade_ar,
            s.base_index AS scale_base_index,
            s.e1, s.e2, s.e3, s.e4, s.e5, s.e6, s.e7, s.e8, s.e9, s.e10, s.e11, s.e12
     FROM employees e
     LEFT JOIN employee_career c ON c.id = (
       SELECT c2.id FROM employee_career c2
       WHERE c2.employee_id = e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
       ORDER BY c2.updated_at DESC LIMIT 1
     )
     LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
     LEFT JOIN ref_category_scale s ON s.category_no = c.category_no AND s.is_deleted=0
     WHERE e.matricule='031330' AND e.is_deleted=0`,
  )
  .get() as Record<string, unknown>;

function filiereOf(code: unknown): Filiere {
  const c = String(code ?? '').toLowerCase();
  if (c.includes('tech') || c === 'technique') return 'technique';
  if (c.includes('cont')) return 'contractuel';
  return 'administratif';
}

const scale: CategoryScaleRow | null =
  row.category_no != null && row.scale_base_index != null
    ? {
        category_no: Number(row.category_no),
        base_index: Number(row.scale_base_index),
        e1: (row.e1 as number) ?? null,
        e2: (row.e2 as number) ?? null,
        e3: (row.e3 as number) ?? null,
        e4: (row.e4 as number) ?? null,
        e5: (row.e5 as number) ?? null,
        e6: (row.e6 as number) ?? null,
        e7: (row.e7 as number) ?? null,
        e8: (row.e8 as number) ?? null,
        e9: (row.e9 as number) ?? null,
        e10: (row.e10 as number) ?? null,
        e11: (row.e11 as number) ?? null,
        e12: (row.e12 as number) ?? null,
      }
    : null;

const idx = resolvePayIndices(
  {
    categoryNo: row.category_no as number | null,
    echelon: row.echelon as number | null,
    base_index: row.base_index as number | null,
    echelon_index: row.echelon_index as number | null,
  },
  scale,
);

const input = {
  pointCategorie: idx.pointCategorie,
  pointEchelon: idx.pointEchelon,
  categoryNo: Number(row.category_no),
  filiere: filiereOf(row.filiere_code),
  gradeLabel: (row.grade_ar as string) ?? undefined,
  married: isMarriedForAllowances(row.marital_status as string),
  single: isSingleForAllowances(row.marital_status as string),
  spouseUnemployed: !!row.spouse_unemployed,
  childrenCount: Number(row.children_count ?? 0),
  childrenOver10: Number(row.children_over_10 ?? 0),
  isHandicapped: !!row.is_handicapped,
  primePoste: calculatePrimePoste(row.poste_superieur_index as number | null),
};

const sansOs = calculatePayslipReference({ ...input, oeuvreSocial: 0 });
const avecOs = calculatePayslipReference({ ...input, oeuvreSocial: 25000 });

console.log(
  JSON.stringify(
    {
      career: {
        cat: row.category_no,
        baseStored: row.base_index,
        iepStored: row.echelon_index,
        pointsUsed: idx,
        poste: row.poste_superieur_index,
        children: row.children_count,
        over10: row.children_over_10,
        spouseUnemployed: row.spouse_unemployed,
        marital: row.marital_status,
        filiere: row.filiere_code,
      },
      engine: {
        primePoste: sansOs.primePoste,
        baseImposable: sansOs.baseImposable,
        brutComptable: brutComptable(sansOs),
        ss: sansOs.ss,
        irg: sansOs.irg,
        af: sansOs.af,
        su: sansOs.salaireUnique,
        maj: sansOs.majoration,
        netSansOs: sansOs.net,
        netAvecOs25000: avecOs.net,
      },
      paper: { brut: 94747.5, net: 45565.22 },
      deltas: {
        brutVsPaper: brutComptable(sansOs) - 94747.5,
        netVsPaperAvecOs: avecOs.net - 45565.22,
        oldWrongUiBase: 91297.5,
        baseGapFromOld: sansOs.baseImposable - 91297.5,
      },
    },
    null,
    2,
  ),
);
