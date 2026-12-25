import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CONTRACT_ECHELON,
  CONTRACT_IEP_PER_YEAR,
  echelonPointsFromScale,
  isSavableCareerEchelon,
  type CategoryScaleRow,
} from '@paie/shared';
import { Button, Dialog, Icons, SearchableSelect, Select, TextField } from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { pickArFr } from '../../lib/labels';
import { scheduleAfterMutation } from '../sync';
import type { AttendanceDialogWorker } from './WorkerAttendanceDialog';
import { resolvePosteId } from './posteSuperieur';
import {
  EMPTY_GRADE_OPTIONS,
  gradeSelectValue,
  loadGradeOptions,
  type GradeOptions,
} from './gradeOptions';

export type CareerDialogMode = 'upgrade' | 'edit';

export interface SidebarCareerSummary {
  id: string;
  grade_id: string | null;
  grade_name_ar: string | null;
  grade_name_fr: string | null;
  poste_name_ar: string | null;
  category_no: number | null;
  echelon: number | null;
  section: string | null;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  poste_superieur_id: string | null;
  effective_from: string;
  effective_to: string | null;
}

interface CategoryScaleUi extends CategoryScaleRow {
  category_no: number;
  base_index: number;
}

interface PosteRef {
  id: string;
  name_ar: string;
  name_fr: string | null;
  points: number;
  scale_code: string;
}

interface CareerDraft {
  grade_id: string | null;
  category_no: number;
  echelon: number;
  section: string;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  poste_superieur_id: string | null;
  effective_from: string;
  effective_to: string;
}

export function WorkerCareerDialog({
  open,
  mode,
  worker,
  current,
  canEdit,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: CareerDialogMode;
  worker: AttendanceDialogWorker | null;
  current: SidebarCareerSummary | null;
  canEdit: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [categories, setCategories] = useState<CategoryScaleUi[]>([]);
  const [grades, setGrades] = useState<GradeOptions>(EMPTY_GRADE_OPTIONS);
  const [postes, setPostes] = useState<PosteRef[]>([]);
  const [draft, setDraft] = useState<CareerDraft>({
    grade_id: null,
    category_no: 1,
    echelon: 1,
    section: '',
    base_index: null,
    echelon_index: null,
    poste_superieur_index: null,
    poste_superieur_id: null,
    effective_from: new Date().toISOString().slice(0, 10),
    effective_to: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      const [cats, grds, psts] = await Promise.all([
        queryAll<CategoryScaleUi>(
          `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
           FROM ref_category_scale WHERE is_deleted=0 ORDER BY category_no`,
        ),
        loadGradeOptions(),
        queryAll<{ id: string; name_ar: string; points: number; scale_code: string }>(
          `SELECT id, name_ar, points, scale_code
           FROM ref_poste_superieur WHERE is_deleted=0 AND COALESCE(is_hidden,0)=0 ORDER BY points DESC, scale_code DESC, name_ar`,
        ).then((rows) => rows.map((r) => ({ ...r, name_fr: null }))),
      ]);
      if (cancelled) return;
      setCategories(cats);
      setGrades(grds);
      setPostes(psts);

      const today = new Date().toISOString().slice(0, 10);
      if (mode === 'edit' && current) {
        setDraft({
          grade_id: current.grade_id,
          category_no: current.category_no ?? 1,
          echelon: current.echelon ?? 1,
          section: current.section ?? '',
          base_index: current.base_index,
          echelon_index: current.echelon_index,
          poste_superieur_index: current.poste_superieur_index,
          poste_superieur_id: current.poste_superieur_id,
          effective_from: (current.effective_from || today).slice(0, 10),
          effective_to: (current.effective_to || '').slice(0, 10),
        });
      } else {
        const catNo = current?.category_no ?? 1;
        const echelon = current?.echelon && current.echelon > 0 ? current.echelon : 1;
        const scale = cats.find((c) => c.category_no === catNo) ?? null;
        setDraft({
          grade_id: current?.grade_id ?? null,
          category_no: catNo,
          echelon,
          section: current?.section ?? '',
          base_index: current?.base_index ?? scale?.base_index ?? null,
          echelon_index: current?.echelon_index ?? echelonPointsFromScale(scale, echelon),
          poste_superieur_index: current?.poste_superieur_index ?? null,
          poste_superieur_id: current?.poste_superieur_id ?? null,
          effective_from: today,
          effective_to: '',
        });
      }
      setError(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, mode, current, worker?.id]);

  function onCategoryChange(catNo: number) {
    const scale = categories.find((c) => c.category_no === catNo) ?? null;
    setDraft((prev) => ({
      ...prev,
      category_no: catNo,
      base_index: scale?.base_index ?? null,
      echelon_index:
        prev.echelon === CONTRACT_ECHELON
          ? prev.echelon_index
          : echelonPointsFromScale(scale, prev.echelon),
    }));
  }

  function onEchelonChange(echelon: number) {
    const scale = categories.find((c) => c.category_no === draft.category_no) ?? null;
    setDraft((prev) => ({
      ...prev,
      echelon,
      echelon_index:
        echelon === CONTRACT_ECHELON ? prev.echelon_index : echelonPointsFromScale(scale, echelon),
    }));
  }

  const isContractEchelon = draft.echelon === CONTRACT_ECHELON;

  function posteSelectValue(): string {
    return resolvePosteId(postes, draft.poste_superieur_index, draft.poste_superieur_id);
  }

  function posteIdToSave(): string | null {
    const val = posteSelectValue();
    return !val || val.startsWith('__pts:') ? null : val;
  }

  async function save() {
    if (!canEdit || !worker?.id || saving) return;
    if (!draft.category_no || !draft.echelon || !draft.effective_from) {
      setError(t('personnel.validationCareer'));
      return;
    }
    if (!isSavableCareerEchelon(draft.echelon)) {
      setError(t('personnel.validationCareer'));
      return;
    }
    if (draft.effective_to && draft.effective_to < draft.effective_from) {
      setError(t('personnel.validationCareerDates'));
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      if (mode === 'edit' && current) {
        await runSql(
          `UPDATE employee_career SET grade_id=?, category_no=?, echelon=?, section=?, base_index=?, echelon_index=?,
            poste_superieur_index=?, poste_superieur_id=?, effective_from=?, effective_to=?, updated_at=?, is_synced=0
           WHERE id=?`,
          [
            draft.grade_id,
            draft.category_no,
            draft.echelon,
            draft.section || null,
            draft.base_index,
            draft.echelon_index,
            draft.poste_superieur_index,
            posteIdToSave(),
            draft.effective_from,
            draft.effective_to || null,
            now,
            current.id,
          ],
        );
        scheduleAfterMutation('employee_career', current.id);
      } else {
        if (current) {
          await runSql(
            `UPDATE employee_career SET effective_to=?, updated_at=?, is_synced=0 WHERE id=?`,
            [draft.effective_from, now, current.id],
          );
          scheduleAfterMutation('employee_career', current.id);
        }
        const newId = crypto.randomUUID();
        await runSql(
          `INSERT INTO employee_career (
            id, employee_id, grade_id, category_no, echelon, section, base_index, echelon_index,
            poste_superieur_index, poste_superieur_id, effective_from, effective_to, created_at, updated_at,
            is_deleted, is_synced
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
          [
            newId,
            worker.id,
            draft.grade_id,
            draft.category_no,
            draft.echelon,
            draft.section || null,
            draft.base_index,
            draft.echelon_index,
            draft.poste_superieur_index,
            posteIdToSave(),
            draft.effective_from,
            draft.effective_to || null,
            now,
            now,
          ],
        );
        scheduleAfterMutation('employee_career', newId);
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  const workerName = worker
    ? `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''} (${worker.matricule ?? ''})`.trim()
    : '';
  const titlePrefix =
    mode === 'edit' ? t('personnel.editCurrentPost') : t('personnel.upgradePost');

  return (
    <Dialog
      open={open && !!worker}
      wide
      title={`${titlePrefix} — ${workerName}`}
      onClose={onClose}
      footer={
        <>
          <Button icon={Icons.cancel} variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {canEdit && (
            <Button icon={Icons.save} variant="primary" disabled={saving} onClick={() => void save()}>
              {t('common.save')}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-2">
        {error && (
          <div className="rounded-sm border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
            {error}
          </div>
        )}
        <div className="grid gap-1.5 sm:grid-cols-3">
          <SearchableSelect
            label={t('personnel.careerGrade')}
            className="sm:col-span-2"
            disabled={!canEdit}
            value={gradeSelectValue(grades, draft.grade_id)}
            searchPlaceholder={lang === 'fr' ? 'Rechercher un grade…' : 'بحث عن الرتبة…'}
            options={grades.list.map((g) => ({
              value: g.id,
              label: pickArFr(lang, g.name_ar, g.name_fr),
              searchText: `${g.name_ar} ${g.name_fr ?? ''}`,
            }))}
            onChange={(v) => setDraft({ ...draft, grade_id: v || null })}
          />
          <Select
            label={t('personnel.careerCategory')}
            disabled={!canEdit}
            value={String(draft.category_no)}
            onChange={(e) => onCategoryChange(Number(e.target.value) || 1)}
          >
            {categories.map((c) => (
              <option key={c.category_no} value={c.category_no}>
                {c.category_no} ({c.base_index})
              </option>
            ))}
          </Select>
          <Select
            label={t('personnel.careerEchelon')}
            disabled={!canEdit}
            value={String(draft.echelon)}
            onChange={(e) => {
              const v = Number(e.target.value);
              onEchelonChange(Number.isFinite(v) ? v : 0);
            }}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            <option value={CONTRACT_ECHELON}>{t('personnel.careerEchelonContract')}</option>
          </Select>
          <div className="grid grid-cols-1 items-end gap-1.5 sm:col-span-2 sm:grid-cols-[3fr_5fr]">
            <TextField
              label={t('personnel.careerBaseIndex')}
              type="number"
              min={0}
              readOnly
              disabled
              value={String(draft.base_index ?? '')}
            />
            {isContractEchelon ? (
              <div className="flex items-end gap-1">
                <TextField
                  className="min-w-0 flex-1"
                  label={t('personnel.careerContractYears')}
                  type="number"
                  min={0}
                  step={1}
                  disabled={!canEdit}
                  value={String(Math.round((draft.echelon_index ?? 0) / CONTRACT_IEP_PER_YEAR))}
                  onChange={(e) => {
                    const years = Math.max(0, Math.round(Number(e.target.value) || 0));
                    setDraft({ ...draft, echelon_index: years * CONTRACT_IEP_PER_YEAR });
                  }}
                />
                <span
                  dir="ltr"
                  className="flex h-[26px] min-w-[3.5rem] shrink-0 items-center justify-center rounded-sm border border-desk bg-desk-sunken px-1.5 font-mono text-xs text-desk-muted tabular-nums"
                >
                  {(((draft.echelon_index ?? 0) / 10) || 0).toLocaleString(lang, {
                    maximumFractionDigits: 2,
                  })}
                  %
                </span>
              </div>
            ) : (
              <TextField
                label={t('personnel.careerEchelonIndex')}
                type="number"
                min={0}
                readOnly
                disabled
                value={String(draft.echelon_index ?? '')}
              />
            )}
          </div>
          <SearchableSelect
            label={t('personnel.careerPoste')}
            className="sm:col-span-2"
            disabled={!canEdit}
            value={posteSelectValue()}
            placeholder={t('personnel.careerPosteNone')}
            searchPlaceholder={lang === 'fr' ? 'Rechercher un poste…' : 'بحث عن المنصب…'}
            options={[
              { value: '', label: t('personnel.careerPosteNone') },
              ...postes.map((p) => ({
                value: p.id,
                label: `${pickArFr(lang, p.name_ar, p.name_fr)} (${p.points}${
                  p.scale_code === 'ancienne' ? ` — ${t('personnel.careerPosteScaleAncienne')}` : ''
                })`,
                searchText: `${p.name_ar} ${p.name_fr ?? ''} ${p.points}`,
              })),
              ...(draft.poste_superieur_index != null &&
              draft.poste_superieur_index > 0 &&
              !postes.some((p) => p.points === draft.poste_superieur_index)
                ? [
                    {
                      value: `__pts:${draft.poste_superieur_index}`,
                      label: String(draft.poste_superieur_index),
                    },
                  ]
                : []),
            ]}
            onChange={(val) => {
              if (val.startsWith('__pts:')) return;
              const poste = val ? postes.find((p) => p.id === val) : undefined;
              setDraft({
                ...draft,
                poste_superieur_index: poste?.points ?? null,
                poste_superieur_id: poste?.id ?? null,
              });
            }}
          />
          <TextField
            label={t('personnel.careerFrom')}
            type="date"
            disabled={!canEdit}
            value={draft.effective_from}
            onChange={(e) => setDraft({ ...draft, effective_from: e.target.value })}
          />
        </div>
      </div>
    </Dialog>
  );
}
