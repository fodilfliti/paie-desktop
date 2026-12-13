/** Paradox Paie_old (bddold) row shapes — JSONL dump fields are upper-case. */

export interface ParadoxPersonnelRow {
  MATRICULE?: string | null;
  CD_BUDGET?: string | null;
  CD_SERVICE?: string | null;
  CD_GRADE?: string | null;
  CD_FONCTION?: string | null;
  CAT_SEC_ORIGINE?: string | null;
  NOM?: string | null;
  PRENOM?: string | null;
  DATE_NAISSANCE?: string | null;
  LIEU_NAISSANCE?: string | null;
  SEXE?: string | null;
  SF?: string | null;
  DT_RECRUTE?: string | null;
  DT_NOMINATION?: string | null;
  DT_SORTIE?: string | null;
  CD_SORTIE?: string | null;
  CATEGORIE?: string | null;
  SECTION?: string | null;
  ECHELON?: string | null;
  DT_EFFET?: string | null;
  ALN_OC_FLN?: string | null;
  F_V_CHAHID?: string | null;
  N_SS?: string | null;
  N_MUTUELLE?: string | null;
  CD_MUTUELLE?: string | null;
  FILS_DE?: string | null;
  ET_DE?: string | null;
  ADRESSE?: string | null;
  FEMME_FOYER?: string | null;
  HANDICAPE?: string | null;
  CD_BANQUE?: string | null;
  NUMERO_COMPTE?: string | null;
  NOM_PRENOM_ARABE?: string | null;
  [key: string]: unknown;
}

export interface ParadoxEnfantRow {
  Cle?: number | string | null;
  MATRICULE?: string | null;
  DT_NAISSANCE?: string | null;
  SCOLARISE?: string | null;
  [key: string]: unknown;
}

export interface ParadoxPaieRow {
  Cle?: number | string | null;
  MATRICULE?: string | null;
  MOIS_ANNEE?: string | null;
  NBRE_ENFANTS?: string | number | null;
  INDICE?: string | number | null;
  BASE?: string | number | null;
  NBRE_IEP?: string | number | null;
  IEP?: string | number | null;
  ICR?: string | number | null;
  IPSU?: string | number | null;
  TP?: string | number | null;
  NUISANCE?: string | number | null;
  SP?: string | number | null;
  SUJESTION?: string | number | null;
  AUTRES_INDEMNITES?: string | number | null;
  AF?: string | number | null;
  SU?: string | number | null;
  MAJORATION?: string | number | null;
  BRUT?: string | number | null;
  BASE_IMPOSABLE?: string | number | null;
  IRG?: string | number | null;
  SS?: string | number | null;
  MUTUELLE?: string | number | null;
  SOLIDARITE?: string | number | null;
  RETENUES?: string | number | null;
  RETENUES_OS?: string | number | null;
  NET?: string | number | null;
  N1?: string | number | null;
  N2?: string | number | null;
  N3?: string | number | null;
  N4?: string | number | null;
  N5?: string | number | null;
  A1?: string | number | null;
  A2?: string | number | null;
  A3?: string | number | null;
  A4?: string | number | null;
  A5?: string | number | null;
  BRUT1?: string | number | null;
  BRUT2?: string | number | null;
  BRUT3?: string | number | null;
  BRUT4?: string | number | null;
  BRUT_AN?: string | number | null;
  SS1?: string | number | null;
  SS2?: string | number | null;
  SS3?: string | number | null;
  SS4?: string | number | null;
  RETENUES1?: string | number | null;
  RETENUES2?: string | number | null;
  RETENUES3?: string | number | null;
  RETENUES4?: string | number | null;
  RETENUES_AN?: string | number | null;
  _source?: 'elements' | 'historique';
  [key: string]: unknown;
}

export interface ParadoxDecompteRow {
  Cle?: number | string | null;
  MATRICULE?: string | null;
  MOIS_ANNEE?: string | null;
  BASE?: string | number | null;
  IRG?: string | number | null;
  MONTANT?: string | number | null;
  IFR?: string | number | null;
  SS?: string | number | null;
  [key: string]: unknown;
}

export interface ParadoxRefGradeRow {
  CD_GRADE?: string | null;
  GRADE?: string | null;
}

export interface ParadoxRefBankRow {
  CD_BANQUE?: string | null;
  BANQUE?: string | null;
}

export interface ParadoxRefServiceRow {
  CD_SERVICE?: string | null;
  SERVICE?: string | null;
}

export interface ParadoxRefFonctionRow {
  CD_FONCTION?: string | null;
  FONCTION?: string | null;
}

export interface ParadoxBundle {
  personnel: ParadoxPersonnelRow[];
  enfants: ParadoxEnfantRow[];
  /** Deduped; elements already preferred over historique */
  paie: ParadoxPaieRow[];
  decomptes: ParadoxDecompteRow[];
  grades?: ParadoxRefGradeRow[];
  banks?: ParadoxRefBankRow[];
  services?: ParadoxRefServiceRow[];
  fonctions?: ParadoxRefFonctionRow[];
}

export interface ParadoxImportStats {
  employeesInserted: number;
  employeesUpdated: number;
  employeesSkipped: number;
  dependentsInserted: number;
  dependentsSkipped: number;
  runsInserted: number;
  payslipsInserted: number;
  payslipsUpdated: number;
  payslipsSkipped: number;
  linesInserted: number;
  decomptesInserted: number;
  refsInserted: number;
  careerIndicesHealed: number;
  errors: string[];
}

export function emptyParadoxStats(): ParadoxImportStats {
  return {
    employeesInserted: 0,
    employeesUpdated: 0,
    employeesSkipped: 0,
    dependentsInserted: 0,
    dependentsSkipped: 0,
    runsInserted: 0,
    payslipsInserted: 0,
    payslipsUpdated: 0,
    payslipsSkipped: 0,
    linesInserted: 0,
    decomptesInserted: 0,
    refsInserted: 0,
    careerIndicesHealed: 0,
    errors: [],
  };
}
