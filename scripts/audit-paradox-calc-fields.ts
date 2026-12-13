/**
 * Audit live DB vs Paradox export for payroll-calc inputs.
 * Read-only. Prints mismatch counts + samples.
 *
 *   npx tsx scripts/audit-paradox-calc-fields.ts
 *   npx tsx scripts/audit-paradox-calc-fields.ts --export-dir .data/paradox-export
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { resolveParadoxCategoryNo } from '../packages/shared/src/legacy/paradoxCatSec.ts';
import { paymentChannelOf } from '../packages/shared/src/payroll/paymentChannel.ts';
import {
  countChildrenForAf,
  countChildrenForMajoration,
} from '../packages/shared/src/payroll/engine.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function appDbPath(): string {
  const appdata = process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
}

function readJsonl(file: string): Record<string, unknown>[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

function num(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

type SlipAgg = {
  mo: string;
  indice: number | null;
  nbreIep: number | null;
  nbreEnfants: number | null;
  base: number | null;
  iepAmt: number | null;
  net: number | null;
};

function loadLatestSlips(exportDir: string): Map<string, SlipAgg> {
  const out = new Map<string, SlipAgg>();
  for (const file of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    for (const r of readJsonl(path.join(exportDir, file))) {
      const mat = str(r.MATRICULE);
      const mo = str(r.MOIS_ANNEE);
      if (!mat || !mo) continue;
      const prev = out.get(mat);
      if (prev && prev.mo >= mo) continue;
      out.set(mat, {
        mo,
        indice: num(r.INDICE) != null ? Math.round(Number(r.INDICE)) : null,
        nbreIep: num(r.NBRE_IEP) != null ? Math.round(Number(r.NBRE_IEP)) : null,
        nbreEnfants: num(r.NBRE_ENFANTS) != null ? Math.round(Number(r.NBRE_ENFANTS)) : null,
        base: num(r.BASE),
        iepAmt: num(r.IEP),
        net: num(r.NET),
      });
    }
  }
  return out;
}

function femmeFoyerToFlag(v: unknown): number {
  const f = str(v)?.toUpperCase() ?? '';
  return f === 'O' || f === '1' || f === 'OUI' || String(v ?? '').includes('عاطل') ? 1 : 0;
}

function main() {
  const exportDir = arg('--export-dir') ?? path.join(ROOT, '.data', 'paradox-export');
  const db = new DatabaseSync(appDbPath());

  const personnel = new Map(
    readJsonl(path.join(exportDir, 'personnel.jsonl')).map((r) => [str(r.MATRICULE)!, r]),
  );
  const slips = loadLatestSlips(exportDir);
  const enfantsByMat = new Map<string, number>();
  const enfantsBirths = new Map<string, string[]>();
  for (const r of readJsonl(path.join(exportDir, 'enfants.jsonl'))) {
    const m = str(r.MATRICULE);
    if (!m) continue;
    enfantsByMat.set(m, (enfantsByMat.get(m) ?? 0) + 1);
    const b = str(r.DT_NAISSANCE);
    if (!b) continue;
    const list = enfantsBirths.get(m) ?? [];
    list.push(b);
    enfantsBirths.set(m, list);
  }

  const live = db
    .prepare(
      `SELECT e.matricule, e.name_ar_full, e.cat_sec_origine, e.children_count, e.children_over_10,
              e.spouse_unemployed, e.marital_status, e.filiere_code, e.employment_type,
              e.is_handicapped, e.fonction_code, e.status_code, e.career_state,
              pm.code AS pm_code, b.code AS bank_code,
              c.category_no, c.echelon, c.section, c.base_index, c.echelon_index,
              c.poste_superieur_index, c.effective_to, g.code AS grade_code, g.name_ar AS grade_ar,
              (SELECT count(*) FROM employee_dependents d
                WHERE d.employee_id=e.id AND d.is_deleted=0) AS dep_n
       FROM employees e
       LEFT JOIN employee_career c ON c.id = (
         SELECT c2.id FROM employee_career c2
         WHERE c2.employee_id=e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
         ORDER BY c2.updated_at DESC LIMIT 1
       )
       LEFT JOIN ref_grade g ON g.id=c.grade_id
       LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id
       LEFT JOIN ref_bank b ON b.id=e.bank_id
       WHERE e.is_deleted=0`,
    )
    .all() as Record<string, unknown>[];

  type Bucket = { n: number; samples: string[] };
  const buckets: Record<string, Bucket> = {};
  const bump = (key: string, sample: string) => {
    if (!buckets[key]) buckets[key] = { n: 0, samples: [] };
    buckets[key].n++;
    if (buckets[key].samples.length < 5) buckets[key].samples.push(sample);
  };

  let noCareerJoin = 0;
  let ok = 0;

  for (const row of live) {
    const mat = String(row.matricule);
    const px = personnel.get(mat);
    const slip = slips.get(mat);
    const name = String(row.name_ar_full ?? mat);

    if (row.category_no == null && row.base_index == null) {
      noCareerJoin++;
      bump('NO_ACTIVE_CAREER (effective_to filter)', `${mat} ${name}`);
      continue;
    }

    // 1) category vs CAT_SEC new_cat
    const expectCat = resolveParadoxCategoryNo(
      px ? str(px.CAT_SEC_ORIGINE) : str(row.cat_sec_origine),
      px?.CATEGORIE ?? row.category_no,
    );
    if (expectCat != null && Number(row.category_no) !== expectCat) {
      bump(
        'category_no ≠ CAT_SEC new_cat',
        `${mat} live=${row.category_no} expect=${expectCat}`,
      );
    }

    // 2) base_index vs latest INDICE
    if (slip?.indice != null && Number(row.base_index) !== slip.indice) {
      bump(
        'base_index ≠ latest INDICE (الرقم الاستدلالي)',
        `${mat} live=${row.base_index} slip=${slip.indice} (${slip.mo})`,
      );
    }

    // 3) echelon_index vs NBRE_IEP
    if (slip?.nbreIep != null && Number(row.echelon_index) !== slip.nbreIep) {
      bump(
        'echelon_index ≠ latest NBRE_IEP (درجة)',
        `${mat} live=${row.echelon_index} slip=${slip.nbreIep}`,
      );
    }

    // 4) echelon ordinal vs personnel
    if (px) {
      const ech = num(px.ECHELON);
      if (ech != null && ech !== 99 && Number(row.echelon) !== ech) {
        bump('echelon ordinal ≠ personnel.ECHELON', `${mat} live=${row.echelon} px=${ech}`);
      }
    }

    // 5) children: live vs age-eligible Paradox enfants (AF <22 / majoration 10–21)
    const births = enfantsBirths.get(mat) ?? [];
    const expectAf = countChildrenForAf(births);
    const expectO10 = countChildrenForMajoration(births);
    const liveKids = Number(row.children_count ?? 0);
    const liveO10 = Number(row.children_over_10 ?? 0);
    const depN = Number(row.dep_n ?? 0);
    if (liveKids !== expectAf) {
      bump(
        'children_count ≠ AF-eligible enfants (<22)',
        `${mat} live=${liveKids} expect=${expectAf} raw_rows=${enfantsByMat.get(mat) ?? 0} deps=${depN}`,
      );
    }
    if (liveO10 !== expectO10) {
      bump(
        'children_over_10 ≠ majoration-eligible (10–21)',
        `${mat} live=${liveO10} expect=${expectO10}`,
      );
    }

    // 6) spouse_unemployed
    if (px) {
      const expectSu = femmeFoyerToFlag(px.FEMME_FOYER);
      if (Number(row.spouse_unemployed ?? 0) !== expectSu) {
        bump(
          'spouse_unemployed ≠ FEMME_FOYER',
          `${mat} live=${row.spouse_unemployed} expect=${expectSu} raw=${px.FEMME_FOYER}`,
        );
      }
    }

    // 7) marital SF
    if (px) {
      const sf = str(px.SF);
      const liveSf = str(row.marital_status);
      if (sf && liveSf && sf.toUpperCase() !== liveSf.toUpperCase()) {
        // allow Arabic vs M/C normalization differences — only flag if both look coded
        const norm = (x: string) => {
          const u = x.toUpperCase();
          if (u === 'M' || u.includes('زوج') || u === 'MARIE') return 'M';
          if (u === 'C' || u.includes('عزب') || u === 'CELIB') return 'C';
          return u;
        };
        if (norm(sf) !== norm(liveSf)) {
          bump('marital_status ≠ SF', `${mat} live=${liveSf} px=${sf}`);
        }
      }
    }

    // 8) payment method null
    if (!row.pm_code) {
      bump('payment_method NULL', `${mat} bank=${row.bank_code}`);
    }

    // 9) poste points — only real fonctions (not 000 / empty)
    if (px) {
      const cf = str(px.CD_FONCTION);
      if (cf && !/^0+$/.test(cf)) {
        const pts = Number(row.poste_superieur_index ?? 0);
        if (!pts) {
          bump(
            'poste_superieur_index 0/null with real CD_FONCTION',
            `${mat} fonction=${cf} pts=${row.poste_superieur_index}`,
          );
        }
      }
    }

    // 10) filiere null
    if (!row.filiere_code) {
      bump('filiere_code NULL', `${mat} service px=${px ? px.CD_SERVICE : '?'}`);
    }

    // 11) SB sanity: BASE ≈ indice*45 (when both present on slip)
    if (slip?.indice != null && slip.base != null && slip.indice > 0) {
      const expectBase = slip.indice * 45;
      if (Math.abs(slip.base - expectBase) > 1) {
        bump(
          'slip BASE ≠ INDICE×45 (archive note)',
          `${mat} BASE=${slip.base} INDICE*45=${expectBase}`,
        );
      }
    }

    // 12) children_over_10 all zero?
    // counted globally later

    ok++;
  }

  const over10 = db
    .prepare(
      `SELECT sum(CASE WHEN children_over_10>0 THEN 1 ELSE 0 END) AS n,
              sum(children_over_10) AS sum_o10,
              sum(children_count) AS sum_ch
       FROM employees WHERE is_deleted=0`,
    )
    .get() as { n: number; sum_o10: number; sum_ch: number };

  const pmDist = db
    .prepare(
      `SELECT COALESCE(pm.code,'(null)') pm, count(*) n
       FROM employees e LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id
       WHERE e.is_deleted=0 GROUP BY 1 ORDER BY n DESC`,
    )
    .all();

  const careerClosed = db
    .prepare(
      `SELECT count(*) n FROM employee_career WHERE is_deleted=0 AND effective_to IS NOT NULL`,
    )
    .get() as { n: number };

  console.log('=== AUDIT Paradox calc inputs ===');
  console.log('workers', live.length, '| with active career join', ok, '| no career join', noCareerJoin);
  console.log('careers with effective_to set', careerClosed.n);
  console.log('children_over_10: workers with >0 =', over10.n, 'sum=', over10.sum_o10, 'children_count sum=', over10.sum_ch);
  console.log('payment methods', pmDist);
  console.log('\n--- mismatch buckets ---');
  const sorted = Object.entries(buckets).sort((a, b) => b[1].n - a[1].n);
  for (const [k, v] of sorted) {
    console.log(`\n[${v.n}] ${k}`);
    for (const s of v.samples) console.log('   ', s);
  }
  if (!sorted.length) console.log('(none)');

  // channel summary for tresor
  const channels = { CCP: 0, TRESOR: 0, BANKS: 0 };
  for (const row of live) {
    channels[paymentChannelOf(row.pm_code as string)]++;
  }
  console.log('\nchannels', channels);
}

main();
