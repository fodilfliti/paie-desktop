/**
 * Amount-in-words for mandat footer (legacy NoToTxt).
 * Covers typical payroll DA amounts; not a full linguistics library.
 */

const UNITS_AR = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];
const TENS_AR = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
/** Standard Arabic hundreds with مئة (ست مئة), spaced for comptable print. */
const HUNDREDS_AR = [
  '',
  'مئة',
  'مئتان',
  'ثلاث مئة',
  'أربع مئة',
  'خمس مئة',
  'ست مئة',
  'سبع مئة',
  'ثمان مئة',
  'تسع مئة',
];

const UNITS_FR = [
  '',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
];
const TENS_FR = [
  '',
  '',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
];

function underThousandAr(n: number): string {
  if (n <= 0) return '';
  if (n < 20) return UNITS_AR[n]!;
  if (n < 100) {
    const u = n % 10;
    const t = Math.floor(n / 10);
    if (u === 0) return TENS_AR[t]!;
    if (t === 2) return `${UNITS_AR[u]} و${TENS_AR[t]}`;
    return `${UNITS_AR[u]} و${TENS_AR[t]}`;
  }
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (r === 0) return HUNDREDS_AR[h]!;
  return `${HUNDREDS_AR[h]} و${underThousandAr(r)}`;
}

function underThousandFr(n: number): string {
  if (n <= 0) return '';
  if (n < 20) return UNITS_FR[n]!;
  if (n < 100) {
    const u = n % 10;
    const t = Math.floor(n / 10);
    if (t === 7 || t === 9) {
      const base = t === 7 ? 60 : 80;
      const rest = n - base;
      if (rest === 0) return t === 7 ? 'soixante' : 'quatre-vingts';
      if (t === 7) return `soixante-${underThousandFr(rest)}`;
      return rest === 1 ? 'quatre-vingt-un' : `quatre-vingt-${underThousandFr(rest)}`;
    }
    if (u === 0) return t === 8 ? 'quatre-vingts' : TENS_FR[t]!;
    if (u === 1 && t !== 8) return `${TENS_FR[t]}-et-un`;
    return `${TENS_FR[t]}-${UNITS_FR[u]}`;
  }
  const h = Math.floor(n / 100);
  const r = n % 100;
  const hundred = h === 1 ? 'cent' : `${UNITS_FR[h]} cent${r === 0 && h > 1 ? 's' : ''}`;
  if (r === 0) return hundred;
  return `${h === 1 ? 'cent' : `${UNITS_FR[h]} cent`} ${underThousandFr(r)}`;
}

function integerAr(n: number): string {
  if (n === 0) return 'صفر';
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  if (millions === 1) parts.push('مليون');
  else if (millions === 2) parts.push('مليونان');
  else if (millions > 2) parts.push(`${underThousandAr(millions)} ملايين`);
  if (thousands === 1) parts.push('ألف');
  else if (thousands === 2) parts.push('ألفان');
  else if (thousands > 2 && thousands < 11) parts.push(`${underThousandAr(thousands)} آلاف`);
  else if (thousands >= 11) parts.push(`${underThousandAr(thousands)} ألف`);
  if (rest > 0) parts.push(underThousandAr(rest));
  return parts.join(' و');
}

function integerFr(n: number): string {
  if (n === 0) return 'zéro';
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  if (millions === 1) parts.push('un million');
  else if (millions > 1) parts.push(`${underThousandFr(millions)} millions`);
  if (thousands === 1) parts.push('mille');
  else if (thousands > 1) parts.push(`${underThousandFr(thousands)} mille`);
  if (rest > 0) parts.push(underThousandFr(rest));
  return parts.join(' ');
}

const EASTERN_ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Western digits → Eastern Arabic-Indic (١٢٣). Other characters unchanged. */
export function toArabicIndicDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => EASTERN_ARABIC_DIGITS[Number(d)] ?? d);
}

/** Convert DA amount to words (AR or FR). */
export function amountInWords(amount: number, locale: 'ar' | 'fr'): string {
  const n = Math.round(Math.abs(amount) * 100) / 100;
  const whole = Math.floor(n);
  const cents = Math.round((n - whole) * 100);
  if (locale === 'fr') {
    let s = `${integerFr(whole)} dinar${whole > 1 ? 's' : ''}`;
    if (cents > 0) s += ` et ${integerFr(cents)} centime${cents > 1 ? 's' : ''}`;
    return s;
  }
  let s = `${integerAr(whole)} دينار جزائري`;
  if (cents > 0) s += ` و${integerAr(cents)} سنتيم`;
  return s;
}
