/**
 * Institutional PDF header (ministry / DTN / wilaya) — AR + FR.
 * Stored in app_settings; syncable via is_synced.
 */
import { FR3_ADM } from '../payroll/decompteFr3';
import { BULLETIN_FR } from '../payroll/bulletinFr3';

export const ORG_SETTING_KEYS = {
  republicAr: 'org.republic_ar',
  republicFr: 'org.republic_fr',
  ministryAr: 'org.ministry_ar',
  ministryFr: 'org.ministry_fr',
  directionAr: 'org.direction_ar',
  directionFr: 'org.direction_fr',
  officeAr: 'org.office_ar',
  officeFr: 'org.office_fr',
  officeSecondaryAr: 'org.office_secondary_ar',
  officeSecondaryFr: 'org.office_secondary_fr',
  placeAr: 'org.place_ar',
  placeFr: 'org.place_fr',
} as const;

export type OrgSettingKey = (typeof ORG_SETTING_KEYS)[keyof typeof ORG_SETTING_KEYS];

export const ORG_SETTING_KEY_LIST: OrgSettingKey[] = Object.values(ORG_SETTING_KEYS);

/** Full bilingual org block used by décompte / bulletin / future PDFs. */
export interface OrgHeader {
  republic_ar: string;
  ministry_ar: string;
  direction_ar: string;
  office_ar: string;
  office_secondary_ar: string;
  place_ar: string;
  republic_fr: string;
  ministry_fr: string;
  direction_fr: string;
  office_fr: string;
  office_secondary_fr: string;
  place_fr: string;
}

/** DTN Tlemcen defaults (AR from fr3; FR as operational French headers). */
export const DEFAULT_ORG_HEADER: OrgHeader = {
  republic_ar: FR3_ADM.republic,
  ministry_ar: FR3_ADM.ministry,
  direction_ar: FR3_ADM.direction,
  office_ar: FR3_ADM.office,
  office_secondary_ar: FR3_ADM.officeSecondary,
  place_ar: 'تلمسان',
  republic_fr: BULLETIN_FR.republic,
  ministry_fr: BULLETIN_FR.ministry,
  direction_fr: BULLETIN_FR.direction,
  office_fr: BULLETIN_FR.office,
  office_secondary_fr: BULLETIN_FR.officeSecondary,
  place_fr: 'Tlemcen',
};

const KEY_TO_FIELD: Record<OrgSettingKey, keyof OrgHeader> = {
  [ORG_SETTING_KEYS.republicAr]: 'republic_ar',
  [ORG_SETTING_KEYS.republicFr]: 'republic_fr',
  [ORG_SETTING_KEYS.ministryAr]: 'ministry_ar',
  [ORG_SETTING_KEYS.ministryFr]: 'ministry_fr',
  [ORG_SETTING_KEYS.directionAr]: 'direction_ar',
  [ORG_SETTING_KEYS.directionFr]: 'direction_fr',
  [ORG_SETTING_KEYS.officeAr]: 'office_ar',
  [ORG_SETTING_KEYS.officeFr]: 'office_fr',
  [ORG_SETTING_KEYS.officeSecondaryAr]: 'office_secondary_ar',
  [ORG_SETTING_KEYS.officeSecondaryFr]: 'office_secondary_fr',
  [ORG_SETTING_KEYS.placeAr]: 'place_ar',
  [ORG_SETTING_KEYS.placeFr]: 'place_fr',
};

/** Merge app_settings key→value map over defaults (empty strings ignored). */
export function resolveOrgHeader(
  map: Record<string, string | null | undefined> = {},
): OrgHeader {
  const out: OrgHeader = { ...DEFAULT_ORG_HEADER };
  for (const key of ORG_SETTING_KEY_LIST) {
    const raw = map[key];
    if (raw == null) continue;
    const v = String(raw).trim();
    if (!v) continue;
    out[KEY_TO_FIELD[key]] = v;
  }
  return out;
}

/** Flat key → default value for seeding / admin forms. */
export function orgHeaderDefaultsAsMap(): Record<OrgSettingKey, string> {
  const h = DEFAULT_ORG_HEADER;
  return {
    [ORG_SETTING_KEYS.republicAr]: h.republic_ar,
    [ORG_SETTING_KEYS.republicFr]: h.republic_fr,
    [ORG_SETTING_KEYS.ministryAr]: h.ministry_ar,
    [ORG_SETTING_KEYS.ministryFr]: h.ministry_fr,
    [ORG_SETTING_KEYS.directionAr]: h.direction_ar,
    [ORG_SETTING_KEYS.directionFr]: h.direction_fr,
    [ORG_SETTING_KEYS.officeAr]: h.office_ar,
    [ORG_SETTING_KEYS.officeFr]: h.office_fr,
    [ORG_SETTING_KEYS.officeSecondaryAr]: h.office_secondary_ar,
    [ORG_SETTING_KEYS.officeSecondaryFr]: h.office_secondary_fr,
    [ORG_SETTING_KEYS.placeAr]: h.place_ar,
    [ORG_SETTING_KEYS.placeFr]: h.place_fr,
  };
}

export function orgHeaderToSettingsMap(h: OrgHeader): Record<OrgSettingKey, string> {
  return {
    [ORG_SETTING_KEYS.republicAr]: h.republic_ar,
    [ORG_SETTING_KEYS.republicFr]: h.republic_fr,
    [ORG_SETTING_KEYS.ministryAr]: h.ministry_ar,
    [ORG_SETTING_KEYS.ministryFr]: h.ministry_fr,
    [ORG_SETTING_KEYS.directionAr]: h.direction_ar,
    [ORG_SETTING_KEYS.directionFr]: h.direction_fr,
    [ORG_SETTING_KEYS.officeAr]: h.office_ar,
    [ORG_SETTING_KEYS.officeFr]: h.office_fr,
    [ORG_SETTING_KEYS.officeSecondaryAr]: h.office_secondary_ar,
    [ORG_SETTING_KEYS.officeSecondaryFr]: h.office_secondary_fr,
    [ORG_SETTING_KEYS.placeAr]: h.place_ar,
    [ORG_SETTING_KEYS.placeFr]: h.place_fr,
  };
}
