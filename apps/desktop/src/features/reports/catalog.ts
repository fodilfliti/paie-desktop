/** Report catalog from paie_new .fr3 inventory. */

export interface ReportItem {
  id: string;
  group: string;
  name_ar: string;
  name_fr: string;
  legacyFr3: string;
  /** ready = printable from payslip; soon/planned = catalog only */
  status: 'ready' | 'planned' | 'soon';
}

export const REPORT_CATALOG: ReportItem[] = [
  { id: 'payslip', group: 'payroll', name_ar: 'كشف راتب', name_fr: 'Bulletin de paie', legacyFr3: 'paie_print.fr3', status: 'ready' },
  { id: 'decompte_adm', group: 'payroll', name_ar: 'تفصيل الحساب — إداري', name_fr: 'Décompte admin', legacyFr3: 'r_decompte_adm.fr3', status: 'ready' },
  { id: 'decompte_tec', group: 'payroll', name_ar: 'تفصيل الحساب — تقني', name_fr: 'Décompte technique', legacyFr3: 'r_decompte_tec.fr3', status: 'ready' },
  { id: 'decompte_cont', group: 'payroll', name_ar: 'تفصيل الحساب — متعاقدون', name_fr: 'Décompte contractuels', legacyFr3: 'r_decompte_cont.fr3', status: 'ready' },
  { id: 'paie_all', group: 'payroll', name_ar: 'كشوف الكل', name_fr: 'Tous les bulletins', legacyFr3: 'r_paie_all.fr3', status: 'ready' },
  { id: 'paie_mensuelle', group: 'payroll', name_ar: 'كشف شهري', name_fr: 'Paie mensuelle', legacyFr3: 'r_paie_mensuelle.fr3', status: 'ready' },
  { id: 'paie_global', group: 'payroll', name_ar: 'نفقات الراتب (شامل)', name_fr: 'Nafaqat salaires (global T1)', legacyFr3: 'RECAP / Excel مرتب شهر', status: 'ready' },
  { id: 'paie_tresor', group: 'payroll', name_ar: 'قائمة التسديد', name_fr: 'Liste de paie', legacyFr3: 'r_paie_tresor.fr3', status: 'ready' },
  { id: 'cnas', group: 'payroll', name_ar: 'قائمة CNAS', name_fr: 'CNAS global', legacyFr3: 'r_cnas_global.fr3', status: 'ready' },
  { id: 'bank_list', group: 'payroll', name_ar: 'قائمة الحسابات', name_fr: 'Comptes employés', legacyFr3: 'r_compte_emp.fr3', status: 'ready' },
  { id: 'af', group: 'payroll', name_ar: 'المنح العائلية', name_fr: 'Allocations familiales', legacyFr3: 'r_allocation.fr3', status: 'ready' },
  { id: 'prelev', group: 'payroll', name_ar: 'اقتطاعات', name_fr: 'Prélèvements', legacyFr3: 'r_prelevements.fr3', status: 'ready' },
  { id: 'tresor_avis', group: 'payroll', name_ar: 'بيان بالتحويل', name_fr: 'Avis de virement', legacyFr3: 'ETAT VIRMENT', status: 'ready' },
  { id: 'tresor_sosial', group: 'payroll', name_ar: 'مساهمة الخدمات الاجتماعية', name_fr: 'Cotisation SOSIAL', legacyFr3: 'SOSIAL', status: 'ready' },
  { id: 'tresor_cnas25', group: 'payroll', name_ar: 'مساهمة الضمان 25%', name_fr: 'Cotisation SS 25%', legacyFr3: 'Excel لشهر', status: 'ready' },
  { id: 'settlement_affs', group: 'payroll', name_ar: 'Virement Aff.S — تسوية', name_fr: 'Virement Aff.S décomptes', legacyFr3: 'qreport083NVVV', status: 'ready' },
  { id: 'settlement_affs_cheque', group: 'payroll', name_ar: 'شيك Aff.S — تسوية', name_fr: 'Chèque Aff.S décomptes', legacyFr3: 'qreport083NVV', status: 'ready' },
  { id: 'settlement_affs_bancaire', group: 'payroll', name_ar: 'Bancaire Aff.S 2', name_fr: 'Bancaire Aff.S 2', legacyFr3: 'QReport085NVVVV', status: 'ready' },
  { id: 'settlement_0711nv', group: 'payroll', name_ar: '0711NV IFR — تسوية', name_fr: '0711NV IFR décomptes', legacyFr3: 'QReport0711NV', status: 'ready' },
  { id: 'settlement_0711nvv', group: 'payroll', name_ar: 'Recape Aff.S (0711NVV)', name_fr: 'Recape Aff.S (0711NVV)', legacyFr3: 'qreport0711NVV', status: 'ready' },
  { id: 'mandat', group: 'payroll', name_ar: 'حوالة التسديد', name_fr: 'Mandat paie', legacyFr3: 'mandat_paie.fr3', status: 'ready' },
  { id: 'mandat_pri', group: 'payroll', name_ar: 'حوالة المردودية', name_fr: 'Mandat rendement', legacyFr3: 'mandat_pri.fr3', status: 'ready' },
  { id: 'rendement', group: 'payroll', name_ar: 'المردودية', name_fr: 'Rendement', legacyFr3: 'r_rendement.fr3', status: 'ready' },
  { id: 'attestation', group: 'hr', name_ar: 'شهادة عمل', name_fr: 'Attestation de travail', legacyFr3: 'r_travail.fr3', status: 'ready' },
  { id: 'experience', group: 'hr', name_ar: 'خبرة', name_fr: 'Expérience', legacyFr3: 'r_experience.fr3', status: 'ready' },
  { id: 'conge', group: 'hr', name_ar: 'عطلة', name_fr: 'Congé', legacyFr3: 'r_conge.fr3', status: 'ready' },
  { id: 'absence', group: 'hr', name_ar: 'غيابات', name_fr: 'Absences', legacyFr3: 'r_liste_absence.fr3', status: 'ready' },
  { id: 'list_tit', group: 'hr', name_ar: 'قائمة المرسمين', name_fr: 'Liste titulaires', legacyFr3: 'r_titulaire.fr3', status: 'ready' },
  { id: 'list_cont', group: 'hr', name_ar: 'قائمة المتعاقدين', name_fr: 'Liste contractuels', legacyFr3: 'r_contractuel.fr3', status: 'ready' },
  { id: 'employe', group: 'hr', name_ar: 'بطاقة موظف', name_fr: 'Fiche employé', legacyFr3: 'r_employe.fr3', status: 'ready' },
  { id: 'maladie', group: 'hr', name_ar: 'مرض', name_fr: 'Maladie', legacyFr3: 'r_maladie.fr3', status: 'ready' },
  { id: 'retraite', group: 'hr', name_ar: 'تقاعد', name_fr: 'Retraite', legacyFr3: 'r_retraite.fr3', status: 'ready' },
  { id: 'service', group: 'refs', name_ar: 'مصالح', name_fr: 'Services', legacyFr3: 'r_service.fr3', status: 'ready' },
  { id: 'grade', group: 'refs', name_ar: 'رتب', name_fr: 'Grades', legacyFr3: 'r_grade.fr3', status: 'ready' },
  { id: 'ps', group: 'refs', name_ar: 'مناصب عليا', name_fr: 'Postes supérieurs', legacyFr3: 'r_ps.fr3', status: 'ready' },
];
