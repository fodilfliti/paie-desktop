/**
 * Shared G50A field values for HTML print and Excel export.
 */
import type { DeclarationG50Document } from './declarationG50';
import { formatG50Amount, formatG50Nif } from './declarationG50Overlay';

export type G50FieldId =
  | 'wilaya'
  | 'inspection'
  | 'recette'
  | 'commune'
  | 'monthFr'
  | 'year'
  | 'monthYear'
  | 'nif'
  | 'taxpayer'
  | 'activity'
  | 'address'
  | 'taxableBase'
  | 'irgAmount'
  | 'table4Total'
  | 'recapTotal'
  | 'certDate'
  | 'certCity'
  | 'certDateOnly'
  | 'workerType'
  | 'nifDisplay'
  | 'articleDisplay'
  | 'quittanceNo'
  | 'mandatNo'
  | 'hawalaNo'
  | 'paymentMode'
  | 'article'
  | 'codeActivity';

export function g50FieldValue(doc: DeclarationG50Document, id: G50FieldId): string {
  const amt = formatG50Amount(doc.totalIrg);
  const base = formatG50Amount(doc.totalBase);
  const monthCap = doc.monthNameFr.charAt(0).toUpperCase() + doc.monthNameFr.slice(1);

  switch (id) {
    case 'wilaya':
      return doc.wilaya_fr;
    case 'inspection':
      return doc.inspection_fr;
    case 'recette':
      return doc.recette_fr;
    case 'commune':
      return doc.commune_fr;
    case 'monthFr':
      return monthCap;
    case 'year':
      return String(doc.year);
    case 'monthYear':
      return `Mois ${monthCap} ${doc.year}`;
    case 'nif':
      return formatG50Nif(doc.nif);
    case 'taxpayer':
      return doc.taxpayer_ar;
    case 'activity':
      return doc.activity_ar;
    case 'address':
      return doc.address_ar;
    case 'taxableBase':
      return base;
    case 'irgAmount':
      return amt;
    case 'table4Total':
      return amt;
    case 'recapTotal':
      return amt;
    case 'certDate':
      return `A ${doc.commune_fr} le ${doc.printDate}`;
    case 'certCity':
      return doc.commune_fr;
    case 'certDateOnly':
      return doc.printDate;
    case 'workerType':
      return doc.workerType;
    case 'nifDisplay': {
      const digits = doc.nif.replace(/\D/g, '');
      return /^0+$/.test(digits) || !digits ? '' : formatG50Nif(doc.nif);
    }
    case 'articleDisplay': {
      const d = doc.nif.replace(/\D/g, '');
      return /^0+$/.test(d) || !d ? '' : formatG50Nif(doc.nif);
    }
    case 'quittanceNo':
      return doc.quittanceNo;
    case 'mandatNo':
    case 'hawalaNo':
      return (doc.mandatNo || doc.quittanceNo || '').trim();
    case 'paymentMode':
      return doc.paymentMode;
    case 'article':
      return doc.article;
    case 'codeActivity':
      return doc.codeActivity;
    default:
      return '';
  }
}
