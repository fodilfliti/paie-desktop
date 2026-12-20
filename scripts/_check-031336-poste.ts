import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  brutComptable,
  calculatePayslipReference,
  calculatePrimePoste,
} from '../packages/shared/src/payroll/engine.ts';

function decode(enc: unknown): number | null {
  if (enc == null || enc === '') return null;
  const s = String(enc);
  if (s.startsWith('dev:')) return Number(Buffer.from(s.slice(4), 'base64').toString('utf8'));
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

const mat = '031336';
for (const [y, m] of [
  [2026, 11],
  [2026, 12],
] as const) {
  const slip = db
    .prepare(
      `SELECT p.id, p.net_enc, p.gross_enc, p.oeuvre_social_da
       FROM payslips p
       JOIN payroll_runs r ON r.id=p.run_id AND r.year=? AND r.month=?
       JOIN employees e ON e.id=p.employee_id
       WHERE e.matricule=?`,
    )
    .get(y, m, mat) as Record<string, unknown>;
  const lines = db
    .prepare(`SELECT code, amount_enc FROM payslip_lines WHERE payslip_id=?`)
    .all(slip.id) as { code: string; amount_enc: string }[];
  const by = Object.fromEntries(lines.map((l) => [l.code, decode(l.amount_enc)]));
  console.log(`${y}-${m}`, {
    net: decode(slip.net_enc),
    gross: decode(slip.gross_enc),
    os: slip.oeuvre_social_da,
    SB: by.SB ?? by.BASE,
    IEP: by.IEP,
    POSTE: by.POSTE ?? by.ICR ?? 0,
    IRA_or_TP: by.IRA ?? by.TP,
    NUIS: by.NUIS ?? by.NUISANCE,
  });
}

const career = db
  .prepare(
    `SELECT c.base_index, c.echelon_index, c.poste_superieur_index
     FROM employees e
     JOIN employee_career c ON c.id=(
       SELECT c2.id FROM employee_career c2 WHERE c2.employee_id=e.id AND c2.is_deleted=0
       AND c2.effective_to IS NULL ORDER BY c2.updated_at DESC LIMIT 1)
     WHERE e.matricule=?`,
  )
  .get(mat) as {
  base_index: number;
  echelon_index: number;
  poste_superieur_index: number | null;
};
console.log('CAREER', career);

const base = {
  pointCategorie: 579,
  pointEchelon: 174,
  categoryNo: 8,
  filiere: 'technique' as const,
  gradeLabel: 'عون الأستغلال',
  married: true,
  single: false,
  spouseUnemployed: true,
  childrenCount: 1,
  childrenOver10: 1,
  isHandicapped: false,
  mutuelle: 0,
  oeuvreSocial: 0,
  autresPrelevements: 0,
};

const noPoste = calculatePayslipReference({ ...base, primePoste: 0 });
const withPoste = calculatePayslipReference({
  ...base,
  primePoste: calculatePrimePoste(career.poste_superieur_index),
});

console.log('SAME 579/174 — NO poste (like Nov paper ICR=0)', {
  brut: brutComptable(noPoste),
  net: noPoste.net,
  paper: { brut: 62515.75, net: 49604.35 },
  matchBrut: brutComptable(noPoste) === 62515.75,
  matchNet: Math.abs(noPoste.net - 49604.35) < 0.02,
});
console.log('SAME 579/174 — WITH career poste', {
  postePts: career.poste_superieur_index,
  posteDa: withPoste.primePoste,
  brut: brutComptable(withPoste),
  net: withPoste.net,
  gapBrut: Math.round((brutComptable(withPoste) - 62515.75) * 100) / 100,
  gapNet: Math.round((withPoste.net - 49604.35) * 100) / 100,
});
db.close();
