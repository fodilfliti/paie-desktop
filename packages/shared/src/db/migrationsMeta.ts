export const MIGRATIONS = [
  { version: 1, name: '001_init_schema', file: '001_init_schema.sql' },
  { version: 2, name: '002_seed_statutory_payment', file: '002_seed_statutory_payment.sql' },
  { version: 3, name: '003_seed_from_paie_new', file: '003_seed_from_paie_new.sql' },
  { version: 4, name: '004_legacy_import_meta', file: '004_legacy_import_meta.sql' },
  { version: 5, name: '005_seed_app_logins', file: '005_seed_anonymized_sample.sql' },
  { version: 6, name: '006_payslip_adjustments', file: '006_payslip_adjustments.sql' },
  { version: 7, name: '007_rendement', file: '007_rendement.sql' },
  { version: 8, name: '008_family_dependents', file: '008_family_dependents.sql' },
  { version: 9, name: '009_org_header_settings', file: '009_org_header_settings.sql' },
  { version: 10, name: '010_fix_service_ar_names', file: '010_fix_service_ar_names.sql' },
  { version: 11, name: '011_bank_ascii_export_settings', file: '011_bank_ascii_export_settings.sql' },
  { version: 12, name: '012_decomptes', file: '012_decomptes.sql' },
  { version: 13, name: '013_attestation_seq', file: '013_attestation_seq.sql' },
  { version: 14, name: '014_hr_leaves_career', file: '014_hr_leaves_career.sql' },
  { version: 15, name: '015_sick_leaves', file: '015_sick_leaves.sql' },
  { version: 16, name: '016_sync_outbox_envelope', file: '016_sync_outbox_envelope.sql' },
  { version: 17, name: '017_sync_conflict_log', file: '017_sync_conflict_log.sql' },
  { version: 18, name: '018_accountant_personnel_crud', file: '018_accountant_personnel_crud.sql' },
  { version: 19, name: '019_tresor_dossier_settings', file: '019_tresor_dossier_settings.sql' },
] as const;

export type MigrationMeta = (typeof MIGRATIONS)[number];
