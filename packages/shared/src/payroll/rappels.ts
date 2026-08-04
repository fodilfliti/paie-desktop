/**
 * Epic RAP v1 — Rappel multi-barème (point-value delta across months).
 * Compares engine amounts at old vs new valeur du point; not full 1989 archive scales.
 */
export interface RappelMonthInput {
  employeeId: string;
  matricule: string;
  fullName: string;
  year: number;
  month: number;
  /** Amounts as paid / under old barème */
  paidSp: number;
  paidPrimes: number;
  paidNet: number;
  /** Amounts due under new barème */
  dueSp: number;
  duePrimes: number;
  dueNet: number;
}

export interface RappelRow {
  lineNo: number;
  matricule: string;
  fullName: string;
  monthsCount: number;
  paidSp: number;
  dueSp: number;
  deltaSp: number;
  paidPrimes: number;
  duePrimes: number;
  deltaPrimes: number;
  paidNet: number;
  dueNet: number;
  deltaNet: number;
}

export interface RappelDocument {
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
  oldPointValue: number;
  newPointValue: number;
  printDate: string;
  ordonnateurCode: string;
  rows: RappelRow[];
  headcount: number;
  totalDeltaSp: number;
  totalDeltaPrimes: number;
  totalDeltaNet: number;
  title_ar: string;
  title_fr: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function todayPrint(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function periodLabel(y: number, m: number): string {
  return `${String(m).padStart(2, '0')}/${y}`;
}

/**
 * Aggregate month lines → one row per employee (only if net delta ≠ 0).
 */
export function buildRappelDocument(opts: {
  months: RappelMonthInput[];
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
  oldPointValue: number;
  newPointValue: number;
  ordonnateurCode?: string;
  printDate?: string;
}): RappelDocument | null {
  if (opts.months.length === 0) return null;
  if (!(opts.newPointValue > 0) || !(opts.oldPointValue > 0)) return null;

  type Acc = {
    matricule: string;
    fullName: string;
    monthsCount: number;
    paidSp: number;
    dueSp: number;
    paidPrimes: number;
    duePrimes: number;
    paidNet: number;
    dueNet: number;
  };
  const byEmp = new Map<string, Acc>();
  for (const m of opts.months) {
    const cur = byEmp.get(m.employeeId) ?? {
      matricule: m.matricule,
      fullName: m.fullName,
      monthsCount: 0,
      paidSp: 0,
      dueSp: 0,
      paidPrimes: 0,
      duePrimes: 0,
      paidNet: 0,
      dueNet: 0,
    };
    cur.monthsCount += 1;
    cur.paidSp = round2(cur.paidSp + m.paidSp);
    cur.dueSp = round2(cur.dueSp + m.dueSp);
    cur.paidPrimes = round2(cur.paidPrimes + m.paidPrimes);
    cur.duePrimes = round2(cur.duePrimes + m.duePrimes);
    cur.paidNet = round2(cur.paidNet + m.paidNet);
    cur.dueNet = round2(cur.dueNet + m.dueNet);
    byEmp.set(m.employeeId, cur);
  }

  const rows: RappelRow[] = [];
  let lineNo = 0;
  const sorted = [...byEmp.entries()].sort((a, b) =>
    a[1].fullName.localeCompare(b[1].fullName, 'ar'),
  );
  for (const [, a] of sorted) {
    const deltaNet = round2(a.dueNet - a.paidNet);
    if (Math.abs(deltaNet) < 0.005) continue;
    lineNo += 1;
    rows.push({
      lineNo,
      matricule: a.matricule,
      fullName: a.fullName,
      monthsCount: a.monthsCount,
      paidSp: round2(a.paidSp),
      dueSp: round2(a.dueSp),
      deltaSp: round2(a.dueSp - a.paidSp),
      paidPrimes: round2(a.paidPrimes),
      duePrimes: round2(a.duePrimes),
      deltaPrimes: round2(a.duePrimes - a.paidPrimes),
      paidNet: round2(a.paidNet),
      dueNet: round2(a.dueNet),
      deltaNet,
    });
  }

  if (rows.length === 0) return null;

  const totalDeltaSp = round2(rows.reduce((s, r) => s + r.deltaSp, 0));
  const totalDeltaPrimes = round2(rows.reduce((s, r) => s + r.deltaPrimes, 0));
  const totalDeltaNet = round2(rows.reduce((s, r) => s + r.deltaNet, 0));
  const from = periodLabel(opts.fromYear, opts.fromMonth);
  const to = periodLabel(opts.toYear, opts.toMonth);

  return {
    fromYear: opts.fromYear,
    fromMonth: opts.fromMonth,
    toYear: opts.toYear,
    toMonth: opts.toMonth,
    oldPointValue: opts.oldPointValue,
    newPointValue: opts.newPointValue,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    rows,
    headcount: rows.length,
    totalDeltaSp,
    totalDeltaPrimes,
    totalDeltaNet,
    title_ar: `حالة تعديل الرواتب (تذكير) — من ${from} إلى ${to}`,
    title_fr: `État modificatif des rappels — de ${from} à ${to}`,
  };
}

/** Inclusive calendar months between two periods. */
export function listMonthsInclusive(
  fromYear: number,
  fromMonth: number,
  toYear: number,
  toMonth: number,
): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = [];
  let y = fromYear;
  let m = fromMonth;
  if (y > toYear || (y === toYear && m > toMonth)) return out;
  while (y < toYear || (y === toYear && m <= toMonth)) {
    out.push({ year: y, month: m });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}
