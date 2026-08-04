/**
 * Trésor dossier print meta — institution codes shared by R1/R2/R3.
 */
export const TRESOR_SETTING_KEYS = {
  treasurerAr: 'tresor.treasurer_ar',
  treasurerFr: 'tresor.treasurer_fr',
  compteTresor: 'tresor.compte_tresor',
  rit: 'tresor.rit',
  nif: 'tresor.nif',
  programPortfolio: 'tresor.program_portfolio',
  program: 'tresor.program',
  subProgram: 'tresor.sub_program',
  activity: 'tresor.activity',
  subActivity: 'tresor.sub_activity',
  cosAccount: 'tresor.cos_account',
  cnasAccount: 'tresor.cnas_account',
  articleSalary: 'tresor.article_salary',
  articleIndemnity: 'tresor.article_indemnity',
  articleFamily: 'tresor.article_family',
  chapitre: 'tresor.chapitre',
} as const;

export type TresorSettingKey = (typeof TRESOR_SETTING_KEYS)[keyof typeof TRESOR_SETTING_KEYS];

export const TRESOR_SETTING_KEY_LIST: TresorSettingKey[] = Object.values(TRESOR_SETTING_KEYS);

export interface TresorMeta {
  treasurer_ar: string;
  treasurer_fr: string;
  compte_tresor: string;
  rit: string;
  nif: string;
  program_portfolio: string;
  program: string;
  sub_program: string;
  activity: string;
  sub_activity: string;
  cos_account: string;
  cnas_account: string;
  article_salary: string;
  article_indemnity: string;
  article_family: string;
  /** Budget chapter for engagement / CNAS-style prints */
  chapitre: string;
  /** From export.ordonnateur_code */
  ordonnateur_code: string;
}

export const DEFAULT_TRESOR_META: TresorMeta = {
  treasurer_ar: 'أمين الخزينة لولاية تلمسان',
  treasurer_fr: 'Trésorier de la Wilaya de Tlemcen',
  compte_tresor: '12-3000',
  rit: '00813001913100002192',
  nif: '',
  program_portfolio: '005',
  program: '019',
  sub_program: '2013',
  activity: '02',
  sub_activity: '000',
  cos_account: '00813001113000024138',
  cnas_account: '',
  article_salary: '11210/11200',
  article_indemnity: '12210/12200',
  article_family: '15110/15000',
  chapitre: '31',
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
  [TRESOR_SETTING_KEYS.articleFamily]: 'article_family',
  [TRESOR_SETTING_KEYS.chapitre]: 'chapitre',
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
    if (!v && field !== 'nif' && field !== 'cnas_account') continue;
    out[field] = v;
  }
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
    [TRESOR_SETTING_KEYS.articleFamily]: d.article_family,
    [TRESOR_SETTING_KEYS.chapitre]: d.chapitre,
    'export.ordonnateur_code': d.ordonnateur_code,
  };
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

/** Default engagement imputation from Admin Trésor settings (epic BUD). */
export function engagementImputationFromMeta(meta: TresorMeta): {
  chapitre: string;
  article: string;
  programCodes: string;
  articleSalaryCode: string;
  articleIndemnityCode: string;
  articleFamilyCode: string;
} {
  return {
    chapitre: meta.chapitre || DEFAULT_TRESOR_META.chapitre,
    article: meta.article_salary || DEFAULT_TRESOR_META.article_salary,
    programCodes: formatTresorProgramCodes(meta),
    articleSalaryCode: meta.article_salary,
    articleIndemnityCode: meta.article_indemnity,
    articleFamilyCode: meta.article_family,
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
