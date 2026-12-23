/**
 * Trésor dossier print meta — institution codes shared by R1/R2/R3.
 * TX4: Excel T1 imputation + hawala counter (sequential, not channel-fixed).
 */
export const TRESOR_SETTING_KEYS = {
  treasurerAr: 'tresor.treasurer_ar',
  treasurerFr: 'tresor.treasurer_fr',
  compteTresor: 'tresor.compte_tresor',
  rit: 'tresor.rit',
  nif: 'tresor.nif',
  identityVisibility: 'tresor.identity_visibility',
  programPortfolio: 'tresor.program_portfolio',
  program: 'tresor.program',
  subProgram: 'tresor.sub_program',
  activity: 'tresor.activity',
  subActivity: 'tresor.sub_activity',
  cosAccount: 'tresor.cos_account',
  cnasAccount: 'tresor.cnas_account',
  articleSalary: 'tresor.article_salary',
  articleIndemnity: 'tresor.article_indemnity',
  /** Contractuels (متعاقدين) — LOLF 11210 / 12210 */
  articleSalaryContractuel: 'tresor.article_salary_contractuel',
  articleIndemnityContractuel: 'tresor.article_indemnity_contractuel',
  articleFamily: 'tresor.article_family',
  articleCos: 'tresor.article_cos',
  articleOther: 'tresor.article_other',
  /** Group 7 — CNAS employer hawala 14100/14000 */
  articleSs: 'tresor.article_ss',
  cnasBeneficiaryAccount: 'tresor.cnas_beneficiary_account',
  irgBeneficiaryAccount: 'tresor.irg_beneficiary_account',
  /** R1 بيان الراتب column-label accounts (10 digits). */
  accountSs: 'tresor.account_ss',
  accountMonthlyPrior: 'tresor.account_monthly_prior',
  accountMonthlyCurrent: 'tresor.account_monthly_current',
  accountIrg: 'tresor.account_irg',
  chapitre: 'tresor.chapitre',
  hawalaNext: 'tresor.hawala_next',
  hawalaYear: 'tresor.hawala_year',
  hawalaAutoIncrement: 'tresor.hawala_auto_increment',
  /** R5 إشعار بالتحويل — COS committee beneficiary name */
  cosCommitteeAr: 'tresor.cos_committee_ar',
  cosCommitteeFr: 'tresor.cos_committee_fr',
  /** LOLF تسمية (header table col التسمية) */
  programPortfolioLabelAr: 'tresor.program_portfolio_label_ar',
  programPortfolioLabelFr: 'tresor.program_portfolio_label_fr',
  programLabelAr: 'tresor.program_label_ar',
  programLabelFr: 'tresor.program_label_fr',
  subProgramLabelAr: 'tresor.sub_program_label_ar',
  subProgramLabelFr: 'tresor.sub_program_label_fr',
  activityLabelAr: 'tresor.activity_label_ar',
  activityLabelFr: 'tresor.activity_label_fr',
  subActivityLabelAr: 'tresor.sub_activity_label_ar',
  subActivityLabelFr: 'tresor.sub_activity_label_fr',
} as const;

export type TresorSettingKey = (typeof TRESOR_SETTING_KEYS)[keyof typeof TRESOR_SETTING_KEYS];

export const TRESOR_SETTING_KEY_LIST: TresorSettingKey[] = Object.values(TRESOR_SETTING_KEYS);

export interface TresorMeta {
  treasurer_ar: string;
  treasurer_fr: string;
  compte_tresor: string;
  rit: string;
  nif: string;
  show_rit: boolean;
  show_nif: boolean;
  identity_visibility: TresorIdentityVisibilityMap;
  program_portfolio: string;
  program: string;
  sub_program: string;
  activity: string;
  sub_activity: string;
  cos_account: string;
  cnas_account: string;
  /** Titulaires (مرسمين): traitements 11110/11100 */
  article_salary: string;
  /** Titulaires (مرسمين): primes / IRG 12110/12100 */
  article_indemnity: string;
  /** Contractuels (متعاقدين): traitements 11210/11200 */
  article_salary_contractuel: string;
  /** Contractuels (متعاقدين): primes / IRG 12210/12200 */
  article_indemnity_contractuel: string;
  article_family: string;
  /** Excel T1: COS / لجنة خدمات (13100/13000) */
  article_cos: string;
  /** Excel T1: other retenues (15130/15000) */
  article_other: string;
  /** Group 7 hawala: cotisations SS employeur (14100/14000) */
  article_ss: string;
  /** Treasury beneficiary account for CNASAT line */
  cnas_beneficiary_account: string;
  /** Treasury beneficiary account for IRG line */
  irg_beneficiary_account: string;
  /**
   * R1 worker-list column label accounts (SS / monthly prior+current / IRG).
   * Default `0000000000` until Admin sets the real Trésor accounts.
   */
  account_ss: string;
  account_monthly_prior: string;
  account_monthly_current: string;
  account_irg: string;
  /** Budget chapter for engagement / CNAS-style prints */
  chapitre: string;
  /** R5 COS beneficiary (إشعار بالتحويل) */
  cos_committee_ar: string;
  cos_committee_fr: string;
  /** LOLF تسمية — header table (التصنيف / الرمز / التسمية) */
  program_portfolio_label_ar: string;
  program_portfolio_label_fr: string;
  program_label_ar: string;
  program_label_fr: string;
  sub_program_label_ar: string;
  sub_program_label_fr: string;
  activity_label_ar: string;
  activity_label_fr: string;
  sub_activity_label_ar: string;
  sub_activity_label_fr: string;
  /** From export.ordonnateur_code */
  ordonnateur_code: string;
}

export const DEFAULT_TRESOR_META: TresorMeta = {
  treasurer_ar: 'أمين الخزينة لولاية تلمسان',
  treasurer_fr: 'Trésorier de la Wilaya de Tlemcen',
  compte_tresor: '12-3000',
  rit: '00813001913100002192',
  nif: '',
  show_rit: true,
  show_nif: true,
  identity_visibility: {
    r1: { show_rit: true, show_nif: true },
    r2: { show_rit: true, show_nif: true },
    r4: { show_rit: true, show_nif: true },
    r4Bank: { show_rit: true, show_nif: true },
    r5: { show_rit: true, show_nif: true },
    r6: { show_rit: true, show_nif: true },
    r3Cnas: { show_rit: true, show_nif: true },
    r3CnasDetail: { show_rit: true, show_nif: true },
    r3CosGlobal: { show_rit: true, show_nif: true },
    r3Cos: { show_rit: true, show_nif: true },
    cnas14100: { show_rit: true, show_nif: true },
    cnas25Sanad: { show_rit: true, show_nif: true },
    cnas25Bayan: { show_rit: true, show_nif: true },
    hawalaTable: { show_rit: true, show_nif: true },
  },
  program_portfolio: '05',
  program: '19',
  sub_program: '02',
  activity: '2013',
  sub_activity: '00',
  cos_account: '00813001113000024138',
  cnas_account: '',
  article_salary: '11110/11100',
  article_indemnity: '12110/12100',
  article_salary_contractuel: '11210/11200',
  article_indemnity_contractuel: '12210/12200',
  article_family: '15110/15000',
  article_cos: '13100/13000',
  article_other: '15130/15000',
  article_ss: '14100/14000',
  cnas_beneficiary_account: '4418100000',
  irg_beneficiary_account: '5831000000',
  account_ss: '0000000000',
  account_monthly_prior: '0000000000',
  account_monthly_current: '0000000000',
  account_irg: '0000000000',
  chapitre: '31',
  cos_committee_ar:
    'لجنة الخدمات الاجتماعية لمديرية المواصلات السلكية واللاسلكية تلمسان',
  cos_committee_fr:
    'Comité des œuvres sociales — direction des télécommunications Tlemcen',
  program_portfolio_label_ar: 'وزارة الداخلية و الجماعات المحلية',
  program_portfolio_label_fr:
    'Ministère de l’Intérieur et des Collectivités locales',
  program_label_ar:
    'المديرية العامة للمواصلات السلكية و اللاسلكية الوطنية',
  program_label_fr:
    'Direction générale des télécommunications nationales',
  sub_program_label_ar: 'الدعم الاداري واللوجيستي',
  sub_program_label_fr: 'Soutien administratif et logistique',
  activity_label_ar:
    'مديرية المواصلات السلكية و اللاسلكية الوطنية لولاية تلمسان',
  activity_label_fr:
    'Direction des télécommunications nationales de la wilaya de Tlemcen',
  sub_activity_label_ar: '',
  sub_activity_label_fr: '',
  ordonnateur_code: '107413',
};

const KEY_TO_FIELD: Partial<Record<TresorSettingKey, keyof TresorMeta>> = {
  [TRESOR_SETTING_KEYS.treasurerAr]: 'treasurer_ar',
  [TRESOR_SETTING_KEYS.treasurerFr]: 'treasurer_fr',
  [TRESOR_SETTING_KEYS.compteTresor]: 'compte_tresor',
  [TRESOR_SETTING_KEYS.rit]: 'rit',
  [TRESOR_SETTING_KEYS.nif]: 'nif',
  [TRESOR_SETTING_KEYS.programPortfolio]: 'program_portfolio',
  [TRESOR_SETTING_KEYS.program]: 'program',
  [TRESOR_SETTING_KEYS.subProgram]: 'sub_program',
  [TRESOR_SETTING_KEYS.activity]: 'activity',
  [TRESOR_SETTING_KEYS.subActivity]: 'sub_activity',
  [TRESOR_SETTING_KEYS.cosAccount]: 'cos_account',
  [TRESOR_SETTING_KEYS.cnasAccount]: 'cnas_account',
  [TRESOR_SETTING_KEYS.articleSalary]: 'article_salary',
  [TRESOR_SETTING_KEYS.articleIndemnity]: 'article_indemnity',
  [TRESOR_SETTING_KEYS.articleSalaryContractuel]: 'article_salary_contractuel',
  [TRESOR_SETTING_KEYS.articleIndemnityContractuel]: 'article_indemnity_contractuel',
  [TRESOR_SETTING_KEYS.articleFamily]: 'article_family',
  [TRESOR_SETTING_KEYS.articleCos]: 'article_cos',
  [TRESOR_SETTING_KEYS.articleOther]: 'article_other',
  [TRESOR_SETTING_KEYS.articleSs]: 'article_ss',
  [TRESOR_SETTING_KEYS.cnasBeneficiaryAccount]: 'cnas_beneficiary_account',
  [TRESOR_SETTING_KEYS.irgBeneficiaryAccount]: 'irg_beneficiary_account',
  [TRESOR_SETTING_KEYS.accountSs]: 'account_ss',
  [TRESOR_SETTING_KEYS.accountMonthlyPrior]: 'account_monthly_prior',
  [TRESOR_SETTING_KEYS.accountMonthlyCurrent]: 'account_monthly_current',
  [TRESOR_SETTING_KEYS.accountIrg]: 'account_irg',
  [TRESOR_SETTING_KEYS.chapitre]: 'chapitre',
  [TRESOR_SETTING_KEYS.cosCommitteeAr]: 'cos_committee_ar',
  [TRESOR_SETTING_KEYS.cosCommitteeFr]: 'cos_committee_fr',
  [TRESOR_SETTING_KEYS.programPortfolioLabelAr]: 'program_portfolio_label_ar',
  [TRESOR_SETTING_KEYS.programPortfolioLabelFr]: 'program_portfolio_label_fr',
  [TRESOR_SETTING_KEYS.programLabelAr]: 'program_label_ar',
  [TRESOR_SETTING_KEYS.programLabelFr]: 'program_label_fr',
  [TRESOR_SETTING_KEYS.subProgramLabelAr]: 'sub_program_label_ar',
  [TRESOR_SETTING_KEYS.subProgramLabelFr]: 'sub_program_label_fr',
  [TRESOR_SETTING_KEYS.activityLabelAr]: 'activity_label_ar',
  [TRESOR_SETTING_KEYS.activityLabelFr]: 'activity_label_fr',
  [TRESOR_SETTING_KEYS.subActivityLabelAr]: 'sub_activity_label_ar',
  [TRESOR_SETTING_KEYS.subActivityLabelFr]: 'sub_activity_label_fr',
};

export function resolveTresorMeta(
  map: Record<string, string | null | undefined> = {},
): TresorMeta {
  const out: TresorMeta = { ...DEFAULT_TRESOR_META };
  for (const key of TRESOR_SETTING_KEY_LIST) {
    const field = KEY_TO_FIELD[key];
    if (!field) continue;
    const raw = map[key];
    if (raw == null) continue;
    const v = String(raw).trim();
    const allowEmpty =
      field === 'nif' ||
      field === 'cnas_account' ||
      field === 'program_portfolio' ||
      String(field).endsWith('_label_ar') ||
      String(field).endsWith('_label_fr');
    if (!v && !allowEmpty) continue;
    (out as unknown as Record<string, string>)[field] = v;
  }
  out.identity_visibility = parseTresorIdentityVisibility(
    map[TRESOR_SETTING_KEYS.identityVisibility],
  );
  out.show_rit = true;
  out.show_nif = true;
  const ord = map['export.ordonnateur_code'];
  if (ord != null && String(ord).trim()) {
    out.ordonnateur_code = String(ord).trim();
  }
  return out;
}

export function tresorMetaDefaultsAsMap(): Record<string, string> {
  const d = DEFAULT_TRESOR_META;
  return {
    [TRESOR_SETTING_KEYS.treasurerAr]: d.treasurer_ar,
    [TRESOR_SETTING_KEYS.treasurerFr]: d.treasurer_fr,
    [TRESOR_SETTING_KEYS.compteTresor]: d.compte_tresor,
    [TRESOR_SETTING_KEYS.rit]: d.rit,
    [TRESOR_SETTING_KEYS.nif]: d.nif,
    [TRESOR_SETTING_KEYS.programPortfolio]: d.program_portfolio,
    [TRESOR_SETTING_KEYS.program]: d.program,
    [TRESOR_SETTING_KEYS.subProgram]: d.sub_program,
    [TRESOR_SETTING_KEYS.activity]: d.activity,
    [TRESOR_SETTING_KEYS.subActivity]: d.sub_activity,
    [TRESOR_SETTING_KEYS.cosAccount]: d.cos_account,
    [TRESOR_SETTING_KEYS.cnasAccount]: d.cnas_account,
    [TRESOR_SETTING_KEYS.articleSalary]: d.article_salary,
    [TRESOR_SETTING_KEYS.articleIndemnity]: d.article_indemnity,
    [TRESOR_SETTING_KEYS.articleSalaryContractuel]: d.article_salary_contractuel,
    [TRESOR_SETTING_KEYS.articleIndemnityContractuel]: d.article_indemnity_contractuel,
    [TRESOR_SETTING_KEYS.articleFamily]: d.article_family,
    [TRESOR_SETTING_KEYS.articleCos]: d.article_cos,
    [TRESOR_SETTING_KEYS.articleOther]: d.article_other,
    [TRESOR_SETTING_KEYS.articleSs]: d.article_ss,
    [TRESOR_SETTING_KEYS.cnasBeneficiaryAccount]: d.cnas_beneficiary_account,
    [TRESOR_SETTING_KEYS.irgBeneficiaryAccount]: d.irg_beneficiary_account,
    [TRESOR_SETTING_KEYS.accountSs]: d.account_ss,
    [TRESOR_SETTING_KEYS.accountMonthlyPrior]: d.account_monthly_prior,
    [TRESOR_SETTING_KEYS.accountMonthlyCurrent]: d.account_monthly_current,
    [TRESOR_SETTING_KEYS.accountIrg]: d.account_irg,
    [TRESOR_SETTING_KEYS.chapitre]: d.chapitre,
    [TRESOR_SETTING_KEYS.cosCommitteeAr]: d.cos_committee_ar,
    [TRESOR_SETTING_KEYS.cosCommitteeFr]: d.cos_committee_fr,
    [TRESOR_SETTING_KEYS.programPortfolioLabelAr]: d.program_portfolio_label_ar,
    [TRESOR_SETTING_KEYS.programPortfolioLabelFr]: d.program_portfolio_label_fr,
    [TRESOR_SETTING_KEYS.programLabelAr]: d.program_label_ar,
    [TRESOR_SETTING_KEYS.programLabelFr]: d.program_label_fr,
    [TRESOR_SETTING_KEYS.subProgramLabelAr]: d.sub_program_label_ar,
    [TRESOR_SETTING_KEYS.subProgramLabelFr]: d.sub_program_label_fr,
    [TRESOR_SETTING_KEYS.activityLabelAr]: d.activity_label_ar,
    [TRESOR_SETTING_KEYS.activityLabelFr]: d.activity_label_fr,
    [TRESOR_SETTING_KEYS.subActivityLabelAr]: d.sub_activity_label_ar,
    [TRESOR_SETTING_KEYS.subActivityLabelFr]: d.sub_activity_label_fr,
    [TRESOR_SETTING_KEYS.hawalaNext]: '1',
    [TRESOR_SETTING_KEYS.hawalaYear]: '',
    [TRESOR_SETTING_KEYS.hawalaAutoIncrement]: '1',
    'export.ordonnateur_code': d.ordonnateur_code,
  };
}

/** Locale pick for a bilingual LOLF تسمية field. */
export function lolfLabel(
  meta: TresorMeta,
  field:
    | 'program_portfolio'
    | 'program'
    | 'sub_program'
    | 'activity'
    | 'sub_activity',
  locale: 'ar' | 'fr' = 'ar',
): string {
  const arKey = `${field}_label_ar` as keyof TresorMeta;
  const frKey = `${field}_label_fr` as keyof TresorMeta;
  const v = locale === 'fr' ? meta[frKey] : meta[arKey];
  return String(v ?? '').trim();
}

/**
 * R4/R5 worker-table cell «البرنامج الفرعي»:
 * sub_program code + Admin تسمية البرنامج الفرعي (not النشاط).
 */
export function formatSubProgramCell(
  meta: TresorMeta,
  locale: 'ar' | 'fr' = 'ar',
): string {
  const code = (meta.sub_program ?? '').trim();
  const label = (
    locale === 'fr' ? meta.sub_program_label_fr : meta.sub_program_label_ar
  ).trim();
  if (code && label) return `${code} ${label}`;
  return code || label;
}

/** النشاط cell: activity code + Admin تسمية النشاط. */
export function formatTresorActivityCell(
  meta: TresorMeta,
  locale: 'ar' | 'fr' = 'ar',
): string {
  const code = (meta.activity ?? '').trim();
  const label = (
    locale === 'fr' ? meta.activity_label_fr : meta.activity_label_ar
  ).trim();
  if (code && label) return `${code} ${label}`;
  return code || label;
}

/** النشاط الفرعي cell. */
export function formatTresorSubActivityCell(meta: TresorMeta): string {
  return (meta.sub_activity ?? '').trim();
}

export function formatTresorProgramCodes(meta: TresorMeta): string {
  return [
    meta.program_portfolio,
    meta.program,
    meta.sub_program,
    meta.activity,
    meta.sub_activity,
  ].join('/');
}

function padDigits(raw: string | undefined, width: number): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  return d.padStart(width, '0').slice(-width);
}

/**
 * Compact LOLF chain for R6 header (photo: `005019022013000013`).
 * portfolio(3) + program(3) + sub_program(2) + activity(4) + sub_activity(6).
 * Same order as `formatHawalaTableNo` / Admin defaults 05/19/02/2013/00.
 */
export function formatTresorImputationCompact(meta: TresorMeta): string {
  return [
    padDigits(meta.program_portfolio, 3),
    padDigits(meta.program, 3),
    padDigits(meta.sub_program, 2),
    padDigits(meta.activity, 4),
    padDigits(meta.sub_activity, 6),
  ].join('');
}

/**
 * LOLF pay articles for titulaires vs contractuels.
 * Official nomenclature + Paie_old etat01 / etat10:
 *   مرسمين 11110 + 12110 · متعاقدين 11210 + 12210
 */
export function tresorPayArticlesForKind(
  meta: TresorMeta,
  kind: 'titulaire' | 'contractuel' | boolean,
): { article_salary: string; article_indemnity: string } {
  const contractuel = kind === true || kind === 'contractuel';
  if (contractuel) {
    return {
      article_salary:
        meta.article_salary_contractuel?.trim() ||
        DEFAULT_TRESOR_META.article_salary_contractuel,
      article_indemnity:
        meta.article_indemnity_contractuel?.trim() ||
        DEFAULT_TRESOR_META.article_indemnity_contractuel,
    };
  }
  return {
    article_salary: meta.article_salary || DEFAULT_TRESOR_META.article_salary,
    article_indemnity: meta.article_indemnity || DEFAULT_TRESOR_META.article_indemnity,
  };
}

/** Copy of meta with salary/indemnity set for this corps (R1/R2/R6 headers). */
export function tresorMetaForWorkerKind(
  meta: TresorMeta,
  kind: 'titulaire' | 'contractuel' | boolean,
): TresorMeta {
  const a = tresorPayArticlesForKind(meta, kind);
  return { ...meta, article_salary: a.article_salary, article_indemnity: a.article_indemnity };
}

/** Primary article codes for R6 body — same R1/T1 chain (split `11110/11100` → `11110`). */
export function formatTresorArticleCodesList(meta: TresorMeta): string {
  const primary = (raw: string | undefined): string => {
    const first = (raw ?? '').split('/')[0]?.trim() ?? '';
    return first.replace(/\D/g, '') || first;
  };
  return [
    primary(meta.article_salary),
    primary(meta.article_indemnity),
    '13100', // الزيادات / poste (13000/13100 — not 13110)
    primary(meta.article_family) || '15110',
    primary(meta.article_other) || '15130',
  ]
    .filter(Boolean)
    .join(' / ');
}

/** Default engagement imputation from Admin Trésor settings (epic BUD). */
export function engagementImputationFromMeta(meta: TresorMeta): {
  chapitre: string;
  article: string;
  programCodes: string;
  articleSalaryCode: string;
  articleIndemnityCode: string;
  articleFamilyCode: string;
  articleCosCode: string;
  articleOtherCode: string;
} {
  return {
    chapitre: meta.chapitre || DEFAULT_TRESOR_META.chapitre,
    article: meta.article_salary || DEFAULT_TRESOR_META.article_salary,
    programCodes: formatTresorProgramCodes(meta),
    articleSalaryCode: meta.article_salary,
    articleIndemnityCode: meta.article_indemnity,
    articleFamilyCode: meta.article_family,
    articleCosCode: meta.article_cos,
    articleOtherCode: meta.article_other,
  };
}

/** Runtime options for one Trésor pack print. */
export interface TresorPackOptions {
  year: number;
  month: number;
  /** رقم الحوالة — 1..999 padded */
  mandatNo: string;
  mandatDate: string;
  paymentMode?: string;
  subject_ar?: string;
  subject_fr?: string;
}

/** Persisted hawala counter (TX4). Sequential across slices — not CCP=83 constants. */
export interface TresorHawalaState {
  /** Next number to offer (1..999) for the active fiscal year */
  next: number;
  /** Civil year this counter applies to; empty/mismatch → treat as fresh year */
  year: number;
  /** Default wizard checkbox */
  autoIncrement: boolean;
}

function parsePositiveInt(raw: string | null | undefined, fallback: number): number {
  const n = parseInt(String(raw ?? '').replace(/\D/g, '') || '', 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(999, n);
}

/**
 * Resolve hawala counter for a fiscal year.
 * Continues within the same civil year; resets to 1 when the year changes.
 */
export function resolveTresorHawala(
  map: Record<string, string | null | undefined> = {},
  fiscalYear: number,
): TresorHawalaState {
  const storedYear = parseInt(String(map[TRESOR_SETTING_KEYS.hawalaYear] ?? '').trim(), 10);
  const autoRaw = String(map[TRESOR_SETTING_KEYS.hawalaAutoIncrement] ?? '1').trim();
  const autoIncrement = !(autoRaw === '0' || autoRaw.toLowerCase() === 'false');
  const yearOk = Number.isFinite(storedYear) && storedYear === fiscalYear;
  const next = yearOk
    ? parsePositiveInt(map[TRESOR_SETTING_KEYS.hawalaNext], 1)
    : 1;
  return {
    next,
    year: fiscalYear,
    autoIncrement,
  };
}

/**
 * After printing `packCount` packs starting at `start`, what should hawala_next become?
 * - auto-increment on: start + packCount (e.g. 83,84,85 → next 86)
 * - auto-increment off: start + 1 (one number consumed even if reused on every slice)
 */
export function hawalaNextAfterPrint(
  start: number,
  packCount: number,
  increment: boolean,
): number {
  const base = Math.max(1, Math.min(999, Math.floor(start) || 1));
  if (packCount <= 0) return base;
  const advanced = increment ? base + packCount : base + 1;
  return Math.min(999, advanced);
}

/** Map to persist after a successful pack print. */
export function tresorHawalaPersistMap(
  state: TresorHawalaState,
): Record<string, string> {
  return {
    [TRESOR_SETTING_KEYS.hawalaNext]: String(state.next),
    [TRESOR_SETTING_KEYS.hawalaYear]: String(state.year),
    [TRESOR_SETTING_KEYS.hawalaAutoIncrement]: state.autoIncrement ? '1' : '0',
  };
}

export type TresorIdentityReportKey =
  | 'r1'
  | 'r2'
  | 'r4'
  | 'r4Bank'
  | 'r5'
  | 'r6'
  | 'r3Cnas'
  | 'r3CnasDetail'
  | 'r3CosGlobal'
  | 'r3Cos'
  | 'cnas14100'
  | 'cnas25Sanad'
  | 'cnas25Bayan'
  | 'hawalaTable';

export const TRESOR_IDENTITY_REPORT_KEYS: readonly TresorIdentityReportKey[] = [
  'r1',
  'r2',
  'r4',
  'r4Bank',
  'r5',
  'r6',
  'r3Cnas',
  'r3CnasDetail',
  'r3CosGlobal',
  'r3Cos',
  'cnas14100',
  'cnas25Sanad',
  'cnas25Bayan',
  'hawalaTable',
] as const;

export interface TresorIdentityFlags {
  show_rit: boolean;
  show_nif: boolean;
}

export type TresorIdentityVisibilityMap = Record<
  TresorIdentityReportKey,
  TresorIdentityFlags
>;

export function defaultTresorIdentityVisibility(): TresorIdentityVisibilityMap {
  return {
    r1: { show_rit: true, show_nif: true },
    r2: { show_rit: true, show_nif: true },
    r4: { show_rit: true, show_nif: true },
    r4Bank: { show_rit: true, show_nif: true },
    r5: { show_rit: true, show_nif: true },
    r6: { show_rit: true, show_nif: true },
    r3Cnas: { show_rit: true, show_nif: true },
    r3CnasDetail: { show_rit: true, show_nif: true },
    r3CosGlobal: { show_rit: true, show_nif: true },
    r3Cos: { show_rit: true, show_nif: true },
    cnas14100: { show_rit: true, show_nif: true },
    cnas25Sanad: { show_rit: true, show_nif: true },
    cnas25Bayan: { show_rit: true, show_nif: true },
    hawalaTable: { show_rit: true, show_nif: true },
  };
}

export function parseTresorIdentityVisibility(
  raw: string | null | undefined,
): TresorIdentityVisibilityMap {
  const base = defaultTresorIdentityVisibility();
  if (!raw || !String(raw).trim()) return base;
  try {
    const parsed = JSON.parse(String(raw)) as Record<string, Partial<TresorIdentityFlags>>;
    if (!parsed || typeof parsed !== 'object') return base;
    for (const k of TRESOR_IDENTITY_REPORT_KEYS) {
      const entry = parsed[k];
      if (entry && typeof entry === 'object') {
        base[k] = {
          show_rit: entry.show_rit !== false,
          show_nif: entry.show_nif !== false,
        };
      }
    }
  } catch {
    // ignore malformed JSON
  }
  return base;
}

export function serializeTresorIdentityVisibility(
  map: TresorIdentityVisibilityMap,
): string {
  return JSON.stringify(map);
}

export function metaForReport(
  meta: TresorMeta,
  report: TresorIdentityReportKey,
): TresorMeta {
  const vis = meta.identity_visibility?.[report];
  return {
    ...meta,
    show_rit: vis ? vis.show_rit : true,
    show_nif: vis ? vis.show_nif : true,
  };
}
