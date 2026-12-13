/**

 * R6 شهادة أداء الخدمة — one A4 portrait page per Trésor slice.

 * Body varies by payment channel (CCP / TRESOR / BANKS); mandat + articles from pack.

 */

import type { OrgHeader } from '../config/orgHeader';

import { DEFAULT_ORG_HEADER } from '../config/orgHeader';

import {

  formatTresorArticleCodesList,

  formatTresorImputationCompact,

  type TresorMeta,

} from '../config/tresorSettings';

import type { PaymentChannel } from './paymentChannel';

import { payrollSubjectAr, payrollSubjectFr } from './payrollMonthNames';

import { padTresorMandatNo, type TresorWorkerKind } from './tresorSlices';

import {

  tresorFormPackFromMeta,

  type TresorFormPackMeta,

} from './tresorFormHeaderHtml';



export interface TresorChahadatAdaaDocument {

  year: number;

  month: number;

  printDate: string;

  ordonnateurCode: string;

  ordonnateurImputation: string;

  mandatNo: string;

  mandatDate: string;

  channel: PaymentChannel;

  workerKind: TresorWorkerKind;

  employeesLabel_ar: string;

  employeesLabel_fr: string;

  subject_ar: string;

  subject_fr: string;

  paymentMode_ar: string;

  paymentMode_fr: string;

  bankLabel_ar: string;

  bankLabel_fr: string;

  certifier_ar: string;

  certifier_fr: string;

  articleCodes: string;

  paymentMedium_ar: string;

  paymentMedium_fr: string;

  pack: TresorFormPackMeta;

  org: OrgHeader;

}



export const TRESOR_CHAHADAT_AR = {

  title: 'شهادة أداء الخدمة',

  titleSub: 'النفقات المقيدة على الميزانية العامة للدولة',

  subjectPrefix: 'مرتب شهر ',

  mediumCcp: 'بالقرص المضغوط الخاص بالحساب البريدي الجاري ( CCP )',

  mediumTresor: 'بالدعامة الإلكترونية الخاصة بالخزينة',

  mediumBanks: 'بالدعامة الإلكترونية الخاصة بالحساب البنكي',

  body:

    'إن {certifier} يشهد بأن المعلومات المتواجدة {medium} ، تتطابق تماما مع القائمة الاسمية الخاصة ببيانات الدفع حسب الأبواب {articles} الحوالة رقم {mandatNo} بتاريخ {mandatDate} وعلى مطابقة أداء الخدمة للإلتزام إستنادا إلى أحكام القانون 07/23 المؤرخ في 21 جويلية 2023 المتعلق بقواعد المحاسبة العمومية و التسيير المالي لا سيما المادة 57 منه .',

  closing: 'سلمت هذه الشهادة في ما يسمح به القانون',

  placeOn: 'في',

  ordonnateurSign: 'الآمر بالصرف',

} as const;



export const TRESOR_CHAHADAT_FR = {

  title: 'Attestation de service fait',

  titleSub: 'Dépenses imputées sur le budget général de l’État',

  subjectPrefix: 'Salaire du mois ',

  mediumCcp: 'sur le support CD du compte courant postal (CCP)',

  mediumTresor: 'sur le support électronique Trésor',

  mediumBanks: 'sur le support électronique bancaire',

  body:

    'Le {certifier} certifie que les informations figurant {medium} correspondent exactement à la liste nominative des paiements selon les articles {articles}, mandat n° {mandatNo} du {mandatDate}, et que le service fait est conforme à l’engagement, en application de la loi 07/23 du 21 juillet 2023 relative aux règles de la comptabilité publique et de la gestion financière, notamment son article 57.',

  closing: 'La présente attestation est délivrée dans les limites prévues par la loi',

  placeOn: 'le',

  ordonnateurSign: 'Ordonnateur',

} as const;



export function tresorChahadatLabels(locale: 'ar' | 'fr') {

  return locale === 'fr' ? TRESOR_CHAHADAT_FR : TRESOR_CHAHADAT_AR;

}



/** Photo wording: «إن مدير المواصلات…» from org.office_ar. */

export function chahadatCertifierAr(officeAr: string): string {

  const t = officeAr.trim();

  if (t.startsWith('مديرية ')) return `مدير ${t.slice('مديرية '.length)}`;

  return t;

}



export function chahadatCertifierFr(officeFr: string): string {

  const t = officeFr.trim();

  if (/^direction\s+/i.test(t)) return `Directeur ${t.replace(/^direction\s+/i, '')}`;

  if (/^directeur\s+/i.test(t)) return t;

  return `Directeur ${t}`;

}



function paymentMedium(channel: PaymentChannel): { ar: string; fr: string } {

  if (channel === 'CCP') {

    return { ar: TRESOR_CHAHADAT_AR.mediumCcp, fr: TRESOR_CHAHADAT_FR.mediumCcp };

  }

  if (channel === 'TRESOR') {

    return {

      ar: TRESOR_CHAHADAT_AR.mediumTresor,

      fr: TRESOR_CHAHADAT_FR.mediumTresor,

    };

  }

  return {

    ar: TRESOR_CHAHADAT_AR.mediumBanks,

    fr: TRESOR_CHAHADAT_FR.mediumBanks,

  };

}



export function fillChahadatBody(

  template: string,

  vars: Record<string, string>,

): string {

  return template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');

}



export function buildTresorChahadatAdaaDocument(opts: {

  year: number;

  month: number;

  org?: Partial<OrgHeader>;

  meta: TresorMeta;

  mandatNo: string;

  mandatDate: string;

  channel: PaymentChannel;

  workerKind: TresorWorkerKind;

  paymentMode_ar: string;

  paymentMode_fr: string;

  employeesLabel_ar: string;

  employeesLabel_fr: string;

  bankLabel_ar: string;

  bankLabel_fr: string;

  printDate?: string;

}): TresorChahadatAdaaDocument {

  const org = { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader;

  const printDate =

    opts.printDate ??

    new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  const subject_ar = payrollSubjectAr(TRESOR_CHAHADAT_AR.subjectPrefix, opts.month, opts.year);

  const subject_fr = payrollSubjectFr(TRESOR_CHAHADAT_FR.subjectPrefix, opts.month, opts.year);

  const medium = paymentMedium(opts.channel);

  const pack = tresorFormPackFromMeta(opts.meta, {

    mandatNo: opts.mandatNo,

    mandatDate: opts.mandatDate,

    subject_ar,

    subject_fr,

    paymentMode_ar: opts.paymentMode_ar,

    paymentMode_fr: opts.paymentMode_fr,

  });



  return {

    year: opts.year,

    month: opts.month,

    printDate,

    ordonnateurCode: opts.meta.ordonnateur_code,

    ordonnateurImputation: formatTresorImputationCompact(opts.meta),

    mandatNo: padTresorMandatNo(opts.mandatNo),

    mandatDate: opts.mandatDate,

    channel: opts.channel,

    workerKind: opts.workerKind,

    employeesLabel_ar: opts.employeesLabel_ar,

    employeesLabel_fr: opts.employeesLabel_fr,

    subject_ar,

    subject_fr,

    paymentMode_ar: opts.paymentMode_ar,

    paymentMode_fr: opts.paymentMode_fr,

    bankLabel_ar: opts.bankLabel_ar,

    bankLabel_fr: opts.bankLabel_fr,

    certifier_ar: chahadatCertifierAr(org.office_ar),

    certifier_fr: chahadatCertifierFr(org.office_fr),

    articleCodes: formatTresorArticleCodesList(opts.meta),

    paymentMedium_ar: medium.ar,

    paymentMedium_fr: medium.fr,

    pack,

    org,

  };

}


