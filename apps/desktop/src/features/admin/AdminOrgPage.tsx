/**
 * Admin — print header institution texts (own Save; not mixed with sync).
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ORG_SETTING_KEYS,
  ORG_SETTING_KEY_LIST,
  orgHeaderDefaultsAsMap,
  orgHeaderToSettingsMap,
  resolveOrgHeader,
  type OrgSettingKey,
} from '@paie/shared';
import { Button, CommandBar, CommandSep, PageFrame, StatusMsg } from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { useAuth } from '../auth/types';
import { scheduleAfterMutation } from '../sync';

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

export function AdminOrgPage() {
  const { t } = useTranslation();
  const { go } = useAuth();
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [orgDraft, setOrgDraft] = useState<Record<OrgSettingKey, string>>(orgHeaderDefaultsAsMap);
  const [loadedOrg, setLoadedOrg] = useState<Record<OrgSettingKey, string>>(orgHeaderDefaultsAsMap);

  useEffect(() => {
    void (async () => {
      const rows = await queryAll<{ key: string; value_plain: string | null }>(
        `SELECT key, value_plain FROM app_settings WHERE is_deleted=0`,
      );
      const map: Record<string, string | null> = {};
      for (const r of rows) {
        if (ORG_SETTING_KEY_LIST.includes(r.key as OrgSettingKey)) {
          map[r.key] = r.value_plain;
        }
      }
      const orgMap = orgHeaderToSettingsMap(resolveOrgHeader(map));
      setOrgDraft(orgMap);
      setLoadedOrg(orgMap);
    })();
  }, []);

  async function save() {
    try {
      for (const key of ORG_SETTING_KEY_LIST) {
        await upsertSetting(key, orgDraft[key] ?? '');
      }
      setLoadedOrg({ ...orgDraft });
      setMsg(t('admin.saved'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  function discard() {
    setOrgDraft({ ...loadedOrg });
    setMsg(t('common.discard'));
    setMsgTone('ok');
  }

  function setOrgField(key: OrgSettingKey, value: string) {
    setOrgDraft((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <PageFrame
      title={t('admin.orgPageTitle')}
      subtitle={t('admin.orgPageSubtitle')}
      command={
        <CommandBar>
          <Button variant="ghost" onClick={() => go({ page: 'admin' })}>
            ← {t('admin.title')}
          </Button>
          <CommandSep />
          <Button variant="primary" onClick={() => void save()}>
            {t('common.save')}
          </Button>
          <Button variant="secondary" onClick={discard}>
            {t('common.discard')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <section className="max-w-3xl border border-desk p-3">
          <h2 className="mb-0.5 text-sm font-semibold text-ink">{t('admin.orgHeaderTitle')}</h2>
          <p className="mb-3 text-[11px] text-ink-muted">{t('admin.orgHeaderHint')}</p>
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
      </div>
    </PageFrame>
  );
}
