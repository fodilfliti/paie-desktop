/** Legacy SQL Server → OjorDesk mapping types */

export type LegacyEntityType =
  | 'employee'
  | 'career'
  | 'dependent'
  | 'payroll_run'
  | 'payslip'
  | 'payslip_line';

export type ImportMode = 'full' | 'incremental';

export interface LegacyPersonnelRow {
  id: number | string;
  code_emp?: string | null;
  nom_emp?: string | null;
  prenom_emp?: string | null;
  nom_fr?: string | null;
  prenom_fr?: string | null;
  date_nais_emp?: string | null;
  lieu_nais_emp?: string | null;
  adr_emp?: string | null;
  cnas_emp?: string | null;
  date_entre_emp?: string | null;
  service_emp?: string | null;
  poste_sup_emp?: string | null;
  grade_emp?: string | null;
  echelon_emp?: string | null;
  num_tel_emp?: string | null;
  nin_emp?: string | null;
  statut_emp?: string | null;
  cat_emp?: string | null;
  date_ech_emp?: string | null;
  date_grade?: string | null;
  date_ps?: string | null;
  etat?: string | null;
  type_etat?: string | null;
  femme?: string | null;
  enfants?: string | null;
  enfant_10?: string | null;
  sexe?: string | null;
  type_compte?: string | null;
  num_compte?: string | null;
  point_ps?: string | null;
  /** Indice minimal catégorie (Delphi `pi`) → employee_career.base_index */
  pi?: string | number | null;
  /** Indice d'échelon (Delphi `p_echelon`) → employee_career.echelon_index */
  p_echelon?: string | number | null;
  filiere?: string | null;
  sante?: string | null;
  [key: string]: unknown;
}

export interface LegacyEnfantRow {
  id: number | string;
  id_personnel: number | string;
  nom?: string | null;
  date_naissance?: string | null;
  sexe?: string | null;
  statut?: string | null;
  scolarite?: string | null;
  [key: string]: unknown;
}

export interface LegacyRetraiteRow {
  id: number | string;
  id_employe: number | string;
  date_retraite?: string | null;
  type_retraite?: string | null;
  [key: string]: unknown;
}

export interface LegacyDemissionRow {
  id: number | string;
  id_employe: number | string;
  date_demission?: string | null;
  cause_demission?: string | null;
  type?: string | null;
  [key: string]: unknown;
}

export interface LegacyPaieRow {
  id: number | string;
  id_employe: number | string;
  annee?: string | null;
  mois?: string | null;
  sb?: string | null;
  prime1?: string | null;
  exp?: string | null;
  prime2?: string | null;
  prime_adm?: string | null;
  indemnite_tec?: string | null;
  prime_rend?: string | null;
  prime_resp?: string | null;
  prime_eng?: string | null;
  prime_unique?: string | null;
  prime_enfant?: string | null;
  prime_valeur?: string | null;
  s_brut?: string | null;
  irg?: string | null;
  sc?: string | null;
  mutuel?: string | null;
  oeuvre_social?: string | null;
  autre_prelv?: string | null;
  total_prelv?: string | null;
  s_net?: string | null;
  imposable?: string | null;
  /** Days of absence / unpaid leave (legacy JOURS). */
  nbr_j_prel?: string | null;
  /** Amount deducted for those days. */
  somme_j_prel?: string | null;
  note?: string | null;
  [key: string]: unknown;
}

export interface IdMapEntry {
  entity_type: LegacyEntityType;
  legacy_pk: string;
  new_id: string;
  content_hash: string;
}

export type SqlOp =
  | { kind: 'exec'; sql: string }
  | { kind: 'upsert_map'; entry: IdMapEntry };

export interface MapContext {
  /** existing map legacy_pk → entry for this entity type */
  getMappedId: (entityType: LegacyEntityType, legacyPk: string) => string | undefined;
  getMapHash: (entityType: LegacyEntityType, legacyPk: string) => string | undefined;
  /** grade name_ar or legacy id → ref_grade.id */
  resolveGradeId: (gradeLabel: string | null | undefined) => string | null;
  resolveServiceId: (serviceLabel: string | null | undefined) => string | null;
  resolveBankId: (typeCompte: string | null | undefined) => string | null;
  resolvePaymentMethodId: (typeCompte: string | null | undefined) => string | null;
  /** encode sensitive amount/account for storage (sync or async AES) */
  encodeField: (plain: string) => string | Promise<string>;
  nowIso: () => string;
  anonymize?: boolean;
  /** Paradox: CD_SERVICE → SERVICE label (for filière) */
  paradoxServiceLabel?: (cdService: string | null | undefined) => string | null;
  /** Paradox: CD_FONCTION → FONCTION label (for poste supérieur) */
  paradoxFonctionLabel?: (cdFonction: string | null | undefined) => string | null;
  /** Paradox: CD_GRADE → GRADE label (technique vs admin filière) */
  paradoxGradeLabel?: (cdGrade: string | null | undefined) => string | null;
}

export interface MapResult {
  ops: SqlOp[];
  action: 'insert' | 'update' | 'skip';
  newId?: string;
}

export interface ImportStats {
  employeesInserted: number;
  employeesUpdated: number;
  employeesSkipped: number;
  dependentsInserted: number;
  dependentsUpdated: number;
  dependentsSkipped: number;
  careerEventsApplied: number;
  careerRepaired: number;
  careerIndicesHealed: number;
  runsInserted: number;
  payslipsInserted: number;
  payslipsUpdated: number;
  payslipsSkipped: number;
  linesInserted: number;
  errors: string[];
}

export function emptyStats(): ImportStats {
  return {
    employeesInserted: 0,
    employeesUpdated: 0,
    employeesSkipped: 0,
    dependentsInserted: 0,
    dependentsUpdated: 0,
    dependentsSkipped: 0,
    careerEventsApplied: 0,
    careerRepaired: 0,
    careerIndicesHealed: 0,
    runsInserted: 0,
    payslipsInserted: 0,
    payslipsUpdated: 0,
    payslipsSkipped: 0,
    linesInserted: 0,
    errors: [],
  };
}
