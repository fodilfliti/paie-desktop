import { legacyPk } from './hash';

/** Stable anonymization keyed by legacy id (keeps payroll math realistic). */

const AR_LAST = ['بن علي', 'بوزيد', 'خليفي', 'منصوري', 'عمراني', 'سعيدي'];
const AR_FIRST = ['أحمد', 'محمد', 'فاطمة', 'سارة', 'يوسف', 'أمينة'];
const FR_LAST = ['Benali', 'Bouzid', 'Khelifi', 'Mansouri', 'Amrani', 'Saidi'];
const FR_FIRST = ['Ahmed', 'Mohamed', 'Fatima', 'Sara', 'Youssef', 'Amina'];

function idx(legacyId: string, mod: number): number {
  let n = 0;
  for (let i = 0; i < legacyId.length; i++) n = (n + legacyId.charCodeAt(i) * (i + 1)) % 997;
  return n % mod;
}

export function anonymizePersonnel<T extends Record<string, unknown>>(row: T): T {
  const id = legacyPk(row.id);
  const i = idx(id, AR_LAST.length);
  const j = idx(id + 'f', AR_FIRST.length);
  return {
    ...row,
    nom_emp: AR_LAST[i],
    prenom_emp: AR_FIRST[j],
    nom_fr: FR_LAST[i],
    prenom_fr: FR_FIRST[j],
    nin_emp: `99${id.padStart(16, '0')}`.slice(0, 18),
    num_tel_emp: `0555${id.padStart(6, '0')}`.slice(0, 10),
    adr_emp: `Adresse test ${id}`,
    lieu_nais_emp: 'Wilaya test',
    cnas_emp: `CNAS${id.padStart(8, '0')}`,
    num_compte: `000000${id.padStart(10, '0')}`.slice(0, 20),
    cni_emp: `CNI${id}`,
  };
}

export function anonymizeEnfant<T extends Record<string, unknown>>(row: T): T {
  const id = legacyPk(row.id);
  const j = idx(id, AR_FIRST.length);
  return {
    ...row,
    nom: `طفل ${AR_FIRST[j]} ${id}`,
  };
}
