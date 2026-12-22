/**
 * Admin — print header institution texts + Trésor dossier meta.
 * JSON export/import moves the same strings to another PC.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ORG_SETTING_KEYS,
  ORG_SETTING_KEY_LIST,
  orgHeaderDefaultsAsMap,
  orgHeaderToSettingsMap,
  resolveOrgHeader,
  TRESOR_SETTING_KEYS,
  TRESOR_SETTING_KEY_LIST,
  tresorMetaDefaultsAsMap,
  resolveTresorMeta,
  buildReportDefaultsPack,
  parseReportDefaultsPack,
  splitReportDefaultsApplied,
  stringifyReportDefaultsPack,
  DEFAULT_BANK_ASCII_CONFIG,
  EXPORT_SETTING_KEYS,
  type OrgSettingKey,
  type TresorSettingKey,
} from '@paie/shared';
import { Button, CommandBar, CommandSep, PageFrame, Icons, useFlashMsg } from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { useAuth } from '../auth/types';
import { scheduleAfterMutation } from '../sync';
import { saveTextFile } from '../export/saveTextFile';
import { openTextFile } from '../export/openTextFile';

const ORG_FIELD_PAIRS: {
  ar: OrgSettingKey;
  fr: OrgSettingKey;
  labelKey:
    | 'admin.orgRepublic'
    | 'admin.orgMinistry'
    | 'admin.orgDirection'
    | 'admin.orgOffice'
    | 'admin.orgOfficeSecondary'
    | 'admin.orgPlace';
}[] = [
  { ar: ORG_SETTING_KEYS.republicAr, fr: ORG_SETTING_KEYS.republicFr, labelKey: 'admin.orgRepublic' },
  { ar: ORG_SETTING_KEYS.ministryAr, fr: ORG_SETTING_KEYS.ministryFr, labelKey: 'admin.orgMinistry' },
  {
    ar: ORG_SETTING_KEYS.directionAr,
    fr: ORG_SETTING_KEYS.directionFr,
    labelKey: 'admin.orgDirection',
  },
  { ar: ORG_SETTING_KEYS.officeAr, fr: ORG_SETTING_KEYS.officeFr, labelKey: 'admin.orgOffice' },
  {
    ar: ORG_SETTING_KEYS.officeSecondaryAr,
    fr: ORG_SETTING_KEYS.officeSecondaryFr,
    labelKey: 'admin.orgOfficeSecondary',
  },
  { ar: ORG_SETTING_KEYS.placeAr, fr: ORG_SETTING_KEYS.placeFr, labelKey: 'admin.orgPlace' },
];

const G50_FIELDS: {
  key: OrgSettingKey;
  label: string;
  dir?: 'rtl' | 'ltr';
}[] = [
  { key: ORG_SETTING_KEYS.g50InspectionFr, label: 'Inspection (G50)', dir: 'ltr' },
  { key: ORG_SETTING_KEYS.g50RecetteFr, label: 'Recette (G50)', dir: 'ltr' },
  { key: ORG_SETTING_KEYS.g50ActivityAr, label: 'النشاط / Activité (G50)', dir: 'rtl' },
  { key: ORG_SETTING_KEYS.g50AddressAr, label: 'العنوان / Adresse (G50)', dir: 'rtl' },
  { key: ORG_SETTING_KEYS.g50Nif, label: 'NIF (G50)', dir: 'ltr' },
  { key: ORG_SETTING_KEYS.g50Article, label: 'Article d\'imposition (G50)', dir: 'ltr' },
  { key: ORG_SETTING_KEYS.g50CodeActivity, label: 'Code activité (G50)', dir: 'ltr' },
];

const LOLF_FIELDS: {
  key: TresorSettingKey;
  label: string;
  dir?: 'rtl' | 'ltr';
}[] = [
  { key: TRESOR_SETTING_KEYS.programPortfolio, label: 'رمز محفظة البرامج / Code portefeuille', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.programPortfolioLabelAr, label: 'تسمية محفظة البرامج AR', dir: 'rtl' },
  { key: TRESOR_SETTING_KEYS.programPortfolioLabelFr, label: 'Libellé portefeuille FR', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.program, label: 'رمز البرنامج / Code programme', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.programLabelAr, label: 'تسمية البرنامج AR', dir: 'rtl' },
  { key: TRESOR_SETTING_KEYS.programLabelFr, label: 'Libellé programme FR', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.subProgram, label: 'رمز البرنامج الفرعي / Code sous-programme', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.subProgramLabelAr, label: 'تسمية البرنامج الفرعي AR', dir: 'rtl' },
  { key: TRESOR_SETTING_KEYS.subProgramLabelFr, label: 'Libellé sous-programme FR', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.activity, label: 'رمز النشاط / Code activité', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.activityLabelAr, label: 'تسمية النشاط AR', dir: 'rtl' },
  { key: TRESOR_SETTING_KEYS.activityLabelFr, label: 'Libellé activité FR', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.subActivity, label: 'رمز النشاط الفرعي / Code sous-activité', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.subActivityLabelAr, label: 'تسمية النشاط الفرعي AR', dir: 'rtl' },
  { key: TRESOR_SETTING_KEYS.subActivityLabelFr, label: 'Libellé sous-activité FR', dir: 'ltr' },
];

const EXPORT_KEYS = [
  EXPORT_SETTING_KEYS.ordonnateurCode,
  EXPORT_SETTING_KEYS.ccpDebit,
  EXPORT_SETTING_KEYS.tresorDebit,
] as const;

function exportDefaultsAsMap(): Record<string, string> {
  return {
    [EXPORT_SETTING_KEYS.ordonnateurCode]: DEFAULT_BANK_ASCII_CONFIG.ordonnateurCode,
    [EXPORT_SETTING_KEYS.ccpDebit]: DEFAULT_BANK_ASCII_CONFIG.ccpDebit,
    [EXPORT_SETTING_KEYS.tresorDebit]: DEFAULT_BANK_ASCII_CONFIG.tresorDebit,
  };
}

const TRESOR_FIELDS: {
  key: TresorSettingKey | (typeof EXPORT_KEYS)[number];
  labelKey: string;
  dir?: 'rtl' | 'ltr';
}[] = [
  { key: TRESOR_SETTING_KEYS.treasurerAr, labelKey: 'admin.tresorTreasurerAr', dir: 'rtl' },
  { key: TRESOR_SETTING_KEYS.treasurerFr, labelKey: 'admin.tresorTreasurerFr', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.compteTresor, labelKey: 'admin.tresorCompte', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.rit, labelKey: 'admin.tresorRit', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.nif, labelKey: 'admin.tresorNif', dir: 'ltr' },
  { key: EXPORT_SETTING_KEYS.ordonnateurCode, labelKey: 'admin.tresorOrdonnateur', dir: 'ltr' },
  { key: EXPORT_SETTING_KEYS.ccpDebit, labelKey: 'admin.exportCcpDebit', dir: 'ltr' },
  { key: EXPORT_SETTING_KEYS.tresorDebit, labelKey: 'admin.exportTresorDebit', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.cosAccount, labelKey: 'admin.tresorCosAccount', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.cosCommitteeAr, labelKey: 'admin.tresorCosCommitteeAr', dir: 'rtl' },
  { key: TRESOR_SETTING_KEYS.cosCommitteeFr, labelKey: 'admin.tresorCosCommitteeFr', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.cnasAccount, labelKey: 'admin.tresorCnasAccount', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.cnasBeneficiaryAccount, labelKey: 'admin.tresorCnasBenefAccount', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.irgBeneficiaryAccount, labelKey: 'admin.tresorIrgBenefAccount', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.accountSs, labelKey: 'admin.tresorAccountSs', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.accountMonthlyPrior, labelKey: 'admin.tresorAccountMonthlyPrior', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.accountMonthlyCurrent, labelKey: 'admin.tresorAccountMonthlyCurrent', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.accountIrg, labelKey: 'admin.tresorAccountIrg', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleSalary, labelKey: 'admin.tresorArtSalary', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleIndemnity, labelKey: 'admin.tresorArtIndemnity', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleSalaryContractuel, labelKey: 'admin.tresorArtSalaryCont', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleIndemnityContractuel, labelKey: 'admin.tresorArtIndemnityCont', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleFamily, labelKey: 'admin.tresorArtFamily', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleCos, labelKey: 'admin.tresorArtCos', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleOther, labelKey: 'admin.tresorArtOther', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.articleSs, labelKey: 'admin.tresorArtSs', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.chapitre, labelKey: 'admin.tresorChapitre', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.hawalaNext, labelKey: 'admin.tresorHawalaNext', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.hawalaYear, labelKey: 'admin.tresorHawalaYear', dir: 'ltr' },
  { key: TRESOR_SETTING_KEYS.hawalaAutoIncrement, labelKey: 'admin.tresorHawalaAutoInc', dir: 'ltr' },
];

async function upsertSetting(key: string, value: string) {
  const existing = await queryAll<{ id: string }>(
    `SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    [key],
  );
  const now = new Date().toISOString();
  let settingId: string;
  if (existing[0]) {
    settingId = existing[0].id;
    await runSql(`UPDATE app_settings SET value_plain=?, updated_at=?, is_synced=0 WHERE id=?`, [
      value,
      now,
      settingId,
    ]);
  } else {
    settingId = crypto.randomUUID();
    await runSql(
      `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, ?, ?, 0, 0)`,
      [settingId, key, value, now, now],
    );
  }
  scheduleAfterMutation('app_settings', settingId);
}

type TresorDraft = Record<string, string>;

export function AdminOrgPage() {
  const { t } = useTranslation();
  const { go } = useAuth();
  const { setMsg, setMsgTone } = useFlashMsg();
  const [orgDraft, setOrgDraft] = useState<Record<OrgSettingKey, string>>(orgHeaderDefaultsAsMap);
  const [loadedOrg, setLoadedOrg] = useState<Record<OrgSettingKey, string>>(orgHeaderDefaultsAsMap);
  const [tresorDraft, setTresorDraft] = useState<TresorDraft>(() => ({
    ...tresorMetaDefaultsAsMap(),
    ...exportDefaultsAsMap(),
  }));
  const [loadedTresor, setLoadedTresor] = useState<TresorDraft>(() => ({
    ...tresorMetaDefaultsAsMap(),
    ...exportDefaultsAsMap(),
  }));

  useEffect(() => {
    void (async () => {
      const rows = await queryAll<{ key: string; value_plain: string | null }>(
        `SELECT key, value_plain FROM app_settings WHERE is_deleted=0`,
      );
      const map: Record<string, string | null> = {};
      for (const r of rows) {
        map[r.key] = r.value_plain;
      }
      const orgMap = orgHeaderToSettingsMap(
        resolveOrgHeader(
          Object.fromEntries(
            ORG_SETTING_KEY_LIST.map((k) => [k, map[k] ?? null]),
          ),
        ),
      );
      setOrgDraft(orgMap);
      setLoadedOrg(orgMap);

      const tresorResolved = resolveTresorMeta(map);
      const defaults = { ...tresorMetaDefaultsAsMap(), ...exportDefaultsAsMap() };
      const td: TresorDraft = { ...defaults };
      for (const key of TRESOR_SETTING_KEY_LIST) {
        if (map[key] != null) td[key] = String(map[key]);
      }
      td[EXPORT_SETTING_KEYS.ordonnateurCode] = tresorResolved.ordonnateur_code;
      for (const key of EXPORT_KEYS) {
        if (map[key] != null && String(map[key]).trim()) td[key] = String(map[key]);
      }
      setTresorDraft(td);
      setLoadedTresor({ ...td });
    })();
  }, []);

  async function save() {
    try {
      for (const key of ORG_SETTING_KEY_LIST) {
        await upsertSetting(key, orgDraft[key] ?? '');
      }
      for (const field of TRESOR_FIELDS) {
        await upsertSetting(field.key, tresorDraft[field.key] ?? '');
      }
      for (const field of LOLF_FIELDS) {
        await upsertSetting(field.key, tresorDraft[field.key] ?? '');
      }
      setLoadedOrg({ ...orgDraft });
      setLoadedTresor({ ...tresorDraft });
      setMsg(t('admin.saved'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  function discard() {
    setOrgDraft({ ...loadedOrg });
    setTresorDraft({ ...loadedTresor });
    setMsg(t('common.discard'));
    setMsgTone('ok');
  }

  async function exportJson() {
    try {
      const pack = buildReportDefaultsPack({ ...orgDraft, ...tresorDraft });
      const ok = await saveTextFile(
        `ojordesk-report-defaults-${new Date().toISOString().slice(0, 10)}.json`,
        stringifyReportDefaultsPack(pack),
        {
          filters: [{ name: 'JSON', extensions: ['json'] }],
          mime: 'application/json;charset=utf-8',
        },
      );
      if (!ok) {
        setMsg(t('admin.reportDefaultsCancelled'));
        setMsgTone('ok');
        return;
      }
      setMsg(t('admin.reportDefaultsExported'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  async function importJson() {
    try {
      const picked = await openTextFile({
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (!picked) {
        setMsg(t('admin.reportDefaultsCancelled'));
        setMsgTone('ok');
        return;
      }
      const parsed = parseReportDefaultsPack(picked.text);
      if (!parsed.ok) {
        setMsg(t('admin.reportDefaultsImportFail'));
        setMsgTone('error');
        return;
      }
      const { org, tresor } = splitReportDefaultsApplied(parsed.applied);
      setOrgDraft((prev) => ({ ...prev, ...org }));
      setTresorDraft((prev) => ({ ...prev, ...tresor }));
      setMsg(
        t('admin.reportDefaultsImported', {
          count: Object.keys(parsed.applied).length,
        }),
      );
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  function setOrgField(key: OrgSettingKey, value: string) {
    setOrgDraft((prev) => ({ ...prev, [key]: value }));
  }

  function setTresorField(key: string, value: string) {
    setTresorDraft((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <PageFrame
      title={t('admin.orgPageTitle')}
      subtitle={t('admin.orgPageSubtitle')}
      command={
        <CommandBar>
          <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'admin' })}>
            {t('admin.title')}
          </Button>
          <CommandSep />
          <Button icon={Icons.save} variant="primary" onClick={() => void save()}>
            {t('common.save')}
          </Button>
          <Button icon={Icons.discard} variant="secondary" onClick={discard}>
            {t('common.discard')}
          </Button>
          <CommandSep />
          <Button icon={Icons.export} variant="secondary" onClick={() => void exportJson()}>
            {t('admin.reportDefaultsExport')}
          </Button>
          <Button icon={Icons.import} variant="secondary" onClick={() => void importJson()}>
            {t('admin.reportDefaultsImport')}
          </Button>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <section className="mb-3 max-w-3xl rounded-sm border border-strong bg-desk-raised p-4 shadow-sm">
          <h2 className="mb-1 text-sm font-semibold text-navy">{t('admin.orgHeaderTitle')}</h2>
          <p className="mb-3 text-[13px] text-ink-muted">{t('admin.orgHeaderHint')}</p>
          <div className="space-y-3">
            {ORG_FIELD_PAIRS.map((pair) => (
              <div key={pair.ar} className="grid gap-2 sm:grid-cols-2">
                <label className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary">
                  <span className="font-medium leading-tight text-ink">
                    {t(pair.labelKey)} — {t('admin.orgAr')}
                  </span>
                  <textarea
                    className="desk-control min-h-[3.25rem] resize-y py-1.5 leading-snug"
                    dir="rtl"
                    rows={pair.labelKey === 'admin.orgPlace' ? 1 : 2}
                    value={orgDraft[pair.ar]}
                    onChange={(e) => setOrgField(pair.ar, e.target.value)}
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary">
                  <span className="font-medium leading-tight text-ink">
                    {t(pair.labelKey)} — {t('admin.orgFr')}
                  </span>
                  <textarea
                    className="desk-control min-h-[3.25rem] resize-y py-1.5 leading-snug"
                    dir="ltr"
                    rows={pair.labelKey === 'admin.orgPlace' ? 1 : 2}
                    value={orgDraft[pair.fr]}
                    onChange={(e) => setOrgField(pair.fr, e.target.value)}
                  />
                </label>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-3 max-w-3xl rounded-sm border border-strong bg-desk-raised p-4 shadow-sm">
          <h2 className="mb-1 text-sm font-semibold text-navy">G50 — Données d'inspection</h2>
          <p className="mb-3 text-[13px] text-ink-muted">Inspection, recette, NIF et activité utilisés dans la déclaration G50.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {G50_FIELDS.map((field) => (
              <label
                key={field.key}
                className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary"
              >
                <span className="font-medium leading-tight text-ink">{field.label}</span>
                <input
                  className="desk-control py-1.5"
                  dir={field.dir ?? 'ltr'}
                  value={orgDraft[field.key] ?? ''}
                  onChange={(e) => setOrgField(field.key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </section>

        <section className="mb-3 max-w-3xl rounded-sm border border-strong bg-desk-raised p-4 shadow-sm">
          <h2 className="mb-1 text-sm font-semibold text-navy">التصنيف حسب النشاط — Classification budgétaire (LOLF)</h2>
          <p className="mb-3 text-[13px] text-ink-muted">محفظة البرامج، البرنامج، البرنامج الفرعي، النشاط، النشاط الفرعي — تظهر في كل التقارير</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {LOLF_FIELDS.map((field) => (
              <label
                key={field.key}
                className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary"
              >
                <span className="font-medium leading-tight text-ink">{field.label}</span>
                <input
                  className="desk-control py-1.5"
                  dir={field.dir ?? 'ltr'}
                  value={tresorDraft[field.key] ?? ''}
                  onChange={(e) => setTresorField(field.key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </section>

        <section className="max-w-3xl rounded-sm border border-strong bg-desk-raised p-4 shadow-sm">
          <h2 className="mb-1 text-sm font-semibold text-navy">{t('admin.tresorTitle')}</h2>
          <p className="mb-3 text-[13px] text-ink-muted">{t('admin.tresorHint')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {TRESOR_FIELDS.map((field) => (
              <label
                key={field.key}
                className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary"
              >
                <span className="font-medium leading-tight text-ink">{t(field.labelKey)}</span>
                <input
                  className="desk-control py-1.5"
                  dir={field.dir ?? 'ltr'}
                  value={tresorDraft[field.key] ?? ''}
                  onChange={(e) => setTresorField(field.key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </section>
      </div>
    </PageFrame>
  );
}
