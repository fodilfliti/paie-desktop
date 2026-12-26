import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  ConfirmDialog,
  DataGrid,
  Dialog,
  FilterSearch,
  GridFilterBar,
  Icons,
  PageFrame,
  Select,
  TabStrip,
  TextField,
  useFlash,
} from '../../components/ui';
import { isPlaceholderGradeName } from '@paie/shared';
import { queryAll, runSql } from '../../db/client';
import { filiereLabel } from '../../lib/labels';
import { useAuth, type RefTab } from '../auth/types';
import { scheduleAfterMutation } from '../sync';
import { CAREER_ON_POSTE_SQL } from '../personnel/posteSuperieur';
import { loadPayrollConfigIntoMemory } from '../payroll/payrollConfigStore';

const COL_HEADER_KEYS: Record<string, string> = {
  category_no: 'references.colCategory',
  base_index: 'references.colBaseIndex',
  code: 'references.colCode',
  name_ar: 'references.colNameAr',
  name_fr: 'references.colNameFr',
  abr_ar: 'references.colAbrAr',
  abr_fr: 'references.colAbrFr',
  default_account: 'references.colDefaultAccount',
  sort_order: 'references.colSortOrder',
  legacy_code: 'references.colLegacy',
  points: 'references.colPoints',
  scale_code: 'references.colScale',
  filiere_code: 'references.colFiliere',
  value_da: 'references.colValueDa',
  effective_from: 'references.colEffectiveFrom',
};

const TAB_TABLE: Record<RefTab, string> = {
  categories: 'ref_category_scale',
  grades: 'ref_grade',
  banks: 'ref_bank',
  services: 'ref_service',
  posts: 'ref_post',
  ps: 'ref_poste_superieur',
  point: 'ref_point_value',
};

const TAB_ADD_KEY: Record<RefTab, string> = {
  categories: 'references.newCategory',
  grades: 'references.newGrade',
  banks: 'references.newBank',
  services: 'references.newService',
  posts: 'references.newPost',
  ps: 'references.newPs',
  point: 'references.newPoint',
};

const TAB_EDIT_KEY: Record<RefTab, string> = {
  categories: 'references.editCategory',
  grades: 'references.editGrade',
  banks: 'references.editBank',
  services: 'references.editService',
  posts: 'references.editPost',
  ps: 'references.editPs',
  point: 'references.editPoint',
};

const ECHELON_KEYS = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10', 'e11', 'e12'] as const;

type FormState = Record<string, string>;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyFormFor(tab: RefTab, latestPoint?: string): FormState {
  if (tab === 'categories') {
    const f: FormState = { category_no: '', base_index: '' };
    for (const k of ECHELON_KEYS) f[k] = '';
    return f;
  }
  if (tab === 'grades') return { code: '', name_ar: '', name_fr: '' };
  if (tab === 'banks') return { code: '', abr_ar: '', abr_fr: '', legacy_code: '', default_account: '', sort_order: '0' };
  if (tab === 'services') return { name_ar: '', name_fr: '' };
  if (tab === 'posts') return { name_ar: '', name_fr: '', category_no: '', filiere_code: 'administratif' };
  if (tab === 'ps') return { name_ar: '', points: '', scale_code: 'current' };
  return { value_da: latestPoint ?? '45', effective_from: todayIso() };
}

function formFromRow(tab: RefTab, row: Record<string, unknown>): FormState {
  const s = (k: string) => (row[k] == null ? '' : String(row[k]));
  if (tab === 'categories') {
    const f: FormState = { category_no: s('category_no'), base_index: s('base_index') };
    for (const k of ECHELON_KEYS) f[k] = s(k);
    return f;
  }
  if (tab === 'grades') return { code: s('code'), name_ar: s('name_ar'), name_fr: s('name_fr') };
  if (tab === 'banks') {
    return {
      code: s('code'),
      abr_ar: s('abr_ar'),
      abr_fr: s('abr_fr'),
      legacy_code: s('legacy_code'),
      default_account: s('default_account'),
      sort_order: s('sort_order') || '0',
    };
  }
  if (tab === 'services') return { name_ar: s('name_ar'), name_fr: s('name_fr') };
  if (tab === 'posts') {
    return {
      name_ar: s('name_ar'),
      name_fr: s('name_fr'),
      category_no: s('category_no'),
      filiere_code: s('filiere_code') || 'administratif',
    };
  }
  if (tab === 'ps') {
    return {
      name_ar: s('name_ar'),
      points: s('points'),
      scale_code: s('scale_code') || 'current',
    };
  }
  return { value_da: s('value_da'), effective_from: s('effective_from') || todayIso() };
}

function parseIntOrNull(v: string): number | null {
  const trimmed = v.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

export function ReferencesPage() {
  const { t, i18n } = useTranslation();
  const { hasRole, nav } = useAuth();
  const canEdit = hasRole('admin');
  const [tab, setTab] = useState<RefTab>(nav.refTab ?? 'categories');
  const [psFilter, setPsFilter] = useState<'active' | 'archived'>('active');
  const [listQuery, setListQuery] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [latestPoint, setLatestPoint] = useState('45');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({});
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    label: string;
    row: Record<string, unknown>;
  } | null>(null);

  const { flash } = useFlash();

  function openAdd(targetTab: RefTab = tab) {
    if (!canEdit) return;
    setEditingId(null);
    setForm(emptyFormFor(targetTab, latestPoint));
    setDialogOpen(true);
  }

  function openEdit(row: Record<string, unknown>) {
    if (!canEdit || !row.id) return;
    setEditingId(String(row.id));
    setForm(formFromRow(tab, row));
    setDialogOpen(true);
  }

  // Handle menu shortcuts: switch tab and optionally open "New" dialog
  useEffect(() => {
    if (nav.refTab) {
      setTab(nav.refTab);
      if (nav.refAction === 'new' && canEdit) {
        setEditingId(null);
        setForm(emptyFormFor(nav.refTab, latestPoint));
        setDialogOpen(true);
      }
    }
  }, [nav.refTab, nav.refAction, nav.refNonce, canEdit]);

  async function reload(activeTab: RefTab = tab) {
    if (activeTab === 'categories') {
      setRows(
        await queryAll(
          `SELECT id, category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
           FROM ref_category_scale WHERE is_deleted=0 ORDER BY category_no`,
        ),
      );
    } else if (activeTab === 'grades') {
      setRows(
        (
          await queryAll<{ id: string; code: string | null; name_ar: string; name_fr: string | null }>(
            `SELECT id, code, name_ar, name_fr FROM ref_grade WHERE is_deleted=0 ORDER BY code, name_ar`,
          )
        ).filter((r) => !isPlaceholderGradeName(r.name_ar)),
      );
    } else if (activeTab === 'banks') {
      setRows(
        await queryAll(
          `SELECT id, sort_order, code, abr_ar, abr_fr, legacy_code, default_account FROM ref_bank WHERE is_deleted=0 ORDER BY sort_order, code`,
        ),
      );
    } else if (activeTab === 'services') {
      const orderCol = i18n.language === 'ar' ? 'name_ar' : 'name_fr';
      setRows(
        await queryAll(
          `SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0 ORDER BY ${orderCol}`,
        ),
      );
    } else if (activeTab === 'ps') {
      setRows(
        await queryAll(
          `SELECT id, name_ar, points, scale_code, COALESCE(is_hidden, 0) AS is_hidden
             FROM ref_poste_superieur WHERE is_deleted=0 ORDER BY is_hidden ASC, points DESC, name_ar`,
        ),
      );
    } else if (activeTab === 'posts') {
      setRows(
        await queryAll(
          `SELECT id, name_ar, name_fr, category_no, filiere_code FROM ref_post WHERE is_deleted=0 ORDER BY category_no, name_ar`,
        ),
      );
    } else {
      const p = await queryAll<{ id: string; value_da: number; effective_from: string }>(
        `SELECT id, value_da, effective_from FROM ref_point_value WHERE is_deleted=0 ORDER BY effective_from DESC, created_at DESC`,
      );
      setRows(p);
      if (p[0]) setLatestPoint(String(p[0].value_da));
    }
  }

  useEffect(() => {
    setListQuery('');
    void reload(tab);
  }, [tab, i18n.language]);

  async function handleSave() {
    if (!canEdit) return;
    const now = new Date().toISOString();
    const table = TAB_TABLE[tab];

    try {
      if (tab === 'point') {
        const n = Number(form.value_da);
        if (!Number.isFinite(n) || n <= 0) {
          flash(t('references.invalidPoint'), 'error');
          return;
        }
        const effFrom = (form.effective_from || todayIso()).trim();
        if (editingId) {
          await runSql(
            `UPDATE ref_point_value SET value_da=?, effective_from=?, updated_at=?, is_synced=0 WHERE id=?`,
            [n, effFrom, now, editingId],
          );
          scheduleAfterMutation(table, editingId);
          flash(t('references.itemUpdated'));
        } else {
          const id = crypto.randomUUID();
          await runSql(
            `UPDATE ref_point_value SET effective_to=?, updated_at=?, is_synced=0
             WHERE is_deleted=0 AND effective_to IS NULL`,
            [effFrom, now],
          );
          await runSql(
            `INSERT INTO ref_point_value (id, value_da, effective_from, effective_to, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, NULL, ?, ?, 0, 0)`,
            [id, n, effFrom, now, now],
          );
          scheduleAfterMutation(table, id);
          flash(t('references.pointAdded'));
        }
        await loadPayrollConfigIntoMemory();
      } else if (tab === 'categories') {
        const catNo = parseIntOrNull(form.category_no ?? '');
        const baseIdx = parseIntOrNull(form.base_index ?? '');
        if (catNo == null || catNo <= 0 || baseIdx == null || baseIdx <= 0) {
          flash(t('references.invalidCategory'), 'error');
          return;
        }
        const eVals = ECHELON_KEYS.map((k) => parseIntOrNull(form[k] ?? ''));
        if (editingId) {
          await runSql(
            `UPDATE ref_category_scale
             SET category_no=?, base_index=?, e1=?, e2=?, e3=?, e4=?, e5=?, e6=?, e7=?, e8=?, e9=?, e10=?, e11=?, e12=?,
                 updated_at=?, is_synced=0
             WHERE id=?`,
            [catNo, baseIdx, ...eVals, now, editingId],
          );
          scheduleAfterMutation(table, editingId);
          flash(t('references.itemUpdated'));
        } else {
          const id = crypto.randomUUID();
          await runSql(
            `INSERT INTO ref_category_scale
             (id, category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [id, catNo, baseIdx, ...eVals, now, now],
          );
          scheduleAfterMutation(table, id);
          flash(t('references.itemAdded'));
        }
      } else if (tab === 'grades') {
        const nameAr = (form.name_ar ?? '').trim();
        const nameFr = (form.name_fr ?? '').trim() || nameAr;
        const code = (form.code ?? '').trim() || null;
        if (!nameAr) {
          flash(t('references.invalidName'), 'error');
          return;
        }
        if (editingId) {
          await runSql(
            `UPDATE ref_grade SET code=?, name_ar=?, name_fr=?, updated_at=?, is_synced=0 WHERE id=?`,
            [code, nameAr, nameFr, now, editingId],
          );
          scheduleAfterMutation(table, editingId);
          flash(t('references.itemUpdated'));
        } else {
          const id = crypto.randomUUID();
          await runSql(
            `INSERT INTO ref_grade (id, code, name_ar, name_fr, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, ?, ?, ?, 0, 0)`,
            [id, code, nameAr, nameFr, now, now],
          );
          scheduleAfterMutation(table, id);
          flash(t('references.itemAdded'));
        }
      } else if (tab === 'banks') {
        const code = (form.code ?? '').trim();
        const abrAr = (form.abr_ar ?? '').trim() || code;
        const abrFr = (form.abr_fr ?? '').trim() || code;
        const legacy = (form.legacy_code ?? '').trim() || null;
        const defAcc = (form.default_account ?? '').trim() || null;
        const sortOrder = Math.floor(Number(form.sort_order ?? 0)) || 0;
        if (!code && !abrAr) {
          flash(t('references.invalidBank'), 'error');
          return;
        }
        if (editingId) {
          await runSql(
            `UPDATE ref_bank SET code=?, abr_ar=?, abr_fr=?, legacy_code=?, default_account=?, sort_order=?, updated_at=?, is_synced=0 WHERE id=?`,
            [code || abrAr, abrAr, abrFr, legacy, defAcc, sortOrder, now, editingId],
          );
          scheduleAfterMutation(table, editingId);
          flash(t('references.itemUpdated'));
        } else {
          const id = crypto.randomUUID();
          await runSql(
            `INSERT INTO ref_bank (id, code, abr_ar, abr_fr, legacy_code, default_account, sort_order, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [id, code || abrAr, abrAr, abrFr, legacy, defAcc, sortOrder, now, now],
          );
          scheduleAfterMutation(table, id);
          flash(t('references.itemAdded'));
        }
      } else if (tab === 'services') {
        const nameAr = (form.name_ar ?? '').trim();
        const nameFr = (form.name_fr ?? '').trim() || nameAr;
        if (!nameAr) {
          flash(t('references.invalidService'), 'error');
          return;
        }
        if (editingId) {
          await runSql(
            `UPDATE ref_service SET name_ar=?, name_fr=?, updated_at=?, is_synced=0 WHERE id=?`,
            [nameAr, nameFr, now, editingId],
          );
          scheduleAfterMutation(table, editingId);
          flash(t('references.itemUpdated'));
        } else {
          const id = crypto.randomUUID();
          await runSql(
            `INSERT INTO ref_service (id, name_ar, name_fr, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, ?, ?, 0, 0)`,
            [id, nameAr, nameFr, now, now],
          );
          scheduleAfterMutation(table, id);
          flash(t('references.itemAdded'));
        }
      } else if (tab === 'posts') {
        const nameAr = (form.name_ar ?? '').trim();
        const nameFr = (form.name_fr ?? '').trim() || nameAr;
        const catNo = parseIntOrNull(form.category_no ?? '');
        const filiere = (form.filiere_code ?? '').trim() || 'administratif';
        if (!nameAr) {
          flash(t('references.invalidName'), 'error');
          return;
        }
        if (editingId) {
          await runSql(
            `UPDATE ref_post SET name_ar=?, name_fr=?, category_no=?, filiere_code=?, updated_at=?, is_synced=0 WHERE id=?`,
            [nameAr, nameFr, catNo, filiere, now, editingId],
          );
          scheduleAfterMutation(table, editingId);
          flash(t('references.itemUpdated'));
        } else {
          const id = crypto.randomUUID();
          await runSql(
            `INSERT INTO ref_post (id, name_ar, name_fr, category_no, filiere_code, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [id, nameAr, nameFr, catNo, filiere, now, now],
          );
          scheduleAfterMutation(table, id);
          flash(t('references.itemAdded'));
        }
      } else if (tab === 'ps') {
        const nameAr = (form.name_ar ?? '').trim();
        const pts = parseIntOrNull(form.points ?? '');
        const scale = (form.scale_code ?? '').trim() || 'current';
        if (!nameAr || pts == null || pts < 0) {
          flash(t('references.invalidPs'), 'error');
          return;
        }
        if (editingId) {
          await runSql(
            `UPDATE ref_poste_superieur SET name_ar=?, points=?, scale_code=?, updated_at=?, is_synced=0 WHERE id=?`,
            [nameAr, pts, scale, now, editingId],
          );
          scheduleAfterMutation(table, editingId);
          flash(t('references.itemUpdated'));
        } else {
          const id = crypto.randomUUID();
          await runSql(
            `INSERT INTO ref_poste_superieur (id, name_ar, points, scale_code, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, ?, ?, ?, 0, 0)`,
            [id, nameAr, pts, scale, now, now],
          );
          scheduleAfterMutation(table, id);
          flash(t('references.itemAdded'));
        }
      }

      setDialogOpen(false);
      await reload(tab);
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function countWorkersUsing(activeTab: RefTab, row: Record<string, unknown>): Promise<number> {
    const id = String(row.id ?? '');
    if (activeTab === 'grades') {
      const r = await queryAll<{ n: number }>(
        `SELECT COUNT(DISTINCT c.employee_id) AS n
         FROM employee_career c
         JOIN employees e ON e.id = c.employee_id AND e.is_deleted=0
         WHERE c.is_deleted=0 AND c.grade_id=?`,
        [id],
      );
      return Number(r[0]?.n ?? 0);
    }
    if (activeTab === 'banks') {
      const r = await queryAll<{ n: number }>(
        `SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0 AND bank_id=?`,
        [id],
      );
      return Number(r[0]?.n ?? 0);
    }
    if (activeTab === 'services') {
      const r = await queryAll<{ n: number }>(
        `SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0 AND service_id=?`,
        [id],
      );
      return Number(r[0]?.n ?? 0);
    }
    if (activeTab === 'ps') {
      const pts = Number(row.points ?? 0);
      if (!Number.isFinite(pts) || pts <= 0) return 0;
      const r = await queryAll<{ n: number }>(
        `SELECT COUNT(DISTINCT c.employee_id) AS n
         FROM employee_career c
         JOIN employees e ON e.id = c.employee_id AND e.is_deleted=0
         WHERE c.is_deleted=0 AND ${CAREER_ON_POSTE_SQL}`,
        [id, pts],
      );
      return Number(r[0]?.n ?? 0);
    }
    if (activeTab === 'posts') {
      const catNo = row.category_no == null ? null : Number(row.category_no);
      const fil = String(row.filiere_code ?? '').trim();
      if (catNo == null || !Number.isFinite(catNo)) return 0;
      const r = await queryAll<{ n: number }>(
        `SELECT COUNT(DISTINCT c.employee_id) AS n
         FROM employee_career c
         JOIN employees e ON e.id = c.employee_id AND e.is_deleted=0
         WHERE c.is_deleted=0 AND c.category_no=? AND (? = '' OR IFNULL(e.filiere_code,'') = ?)`,
        [catNo, fil, fil],
      );
      return Number(r[0]?.n ?? 0);
    }
    return 0;
  }

  async function requestDelete(row: Record<string, unknown> & { id: string }) {
    if (!canEdit) return;
    const used = await countWorkersUsing(tab, row);
    if (used > 0) {
      flash(t('references.cannotDeleteInUse', { count: used }), 'error');
      return;
    }
    setDeleteTarget({
      id: row.id,
      label: String(row.name_ar ?? row.abr_ar ?? row.code ?? row.id),
      row,
    });
  }

  async function confirmDelete() {
    if (!canEdit || !deleteTarget) return;
    const used = await countWorkersUsing(tab, deleteTarget.row);
    if (used > 0) {
      setDeleteTarget(null);
      flash(t('references.cannotDeleteInUse', { count: used }), 'error');
      return;
    }
    const table = TAB_TABLE[tab];
    const now = new Date().toISOString();
    await runSql(`UPDATE ${table} SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`, [
      now,
      deleteTarget.id,
    ]);
    scheduleAfterMutation(table, deleteTarget.id);
    setDeleteTarget(null);
    flash(t('references.itemDeleted'));
    await reload(tab);
  }

  const canDeleteTab = tab !== 'point' && tab !== 'categories';

  const visibleKeys =
    rows[0] != null
      ? Object.keys(rows[0]).filter((k) => {
          if (k === 'id' || k === 'is_hidden') return false;
          // Keep categories table readable; all 12 echelons are editable in the dialog
          return true;
        })
      : [];

  const dataCols =
    visibleKeys.length > 0
      ? visibleKeys.map((k) => ({
          key: k,
          header: COL_HEADER_KEYS[k] ? t(COL_HEADER_KEYS[k]) : k,
          cell: (r: Record<string, unknown> & { id: string }) => {
            if (k === 'filiere_code') {
              return filiereLabel(String(r[k] ?? ''), i18n.language);
            }
            if (k === 'scale_code') {
              const v = String(r[k] ?? '');
              if (v === 'current') return t('references.scaleCurrent');
              if (v === 'ancienne') return t('references.scaleAncienne');
              return v;
            }
            return String(r[k] ?? '');
          },
        }))
      : [{ key: '_', header: '—', cell: () => '' }];

  async function togglePsHidden(row: Record<string, unknown> & { id: string }) {
    if (!canEdit) return;
    const hide = Number(row.is_hidden ?? 0) ? 0 : 1;
    const nextScale = hide ? 'ancienne' : 'current';
    await runSql(
      `UPDATE ref_poste_superieur SET is_hidden=?, scale_code=?, updated_at=?, is_synced=0 WHERE id=?`,
      [hide, nextScale, new Date().toISOString(), row.id],
    );
    scheduleAfterMutation('ref_poste_superieur', row.id);
    flash(
      hide
        ? i18n.language === 'fr'
          ? 'Poste archivé (masqué des listes)'
          : 'تمت أرشفة المنصب (مخفي من القوائم)'
        : i18n.language === 'fr'
          ? 'Poste restauré (actif)'
          : 'تمت استعادة المنصب (نشط)',
    );
    await reload('ps');
  }

  const cols = canEdit
    ? [
        ...dataCols,
        {
          key: '__actions',
          header: t('common.actions'),
          width: tab === 'ps' ? '230px' : canDeleteTab ? '150px' : '90px',
          stopRowClick: true,
          cell: (r: Record<string, unknown> & { id: string }) => (
            <div className="flex items-center gap-1">
              <Button variant="secondary" className="!px-2 !py-0.5 text-[13px]" icon={Icons.edit} onClick={() => openEdit(r)}>
                {t('common.edit')}
              </Button>
              {tab === 'ps' && (
                <Button
                  variant="secondary"
                  className="!px-2 !py-0.5 text-[13px]"
                  onClick={() => void togglePsHidden(r)}
                >
                  {Number(r.is_hidden ?? 0)
                    ? i18n.language === 'fr'
                      ? 'Restaurer'
                      : 'استعادة'
                    : i18n.language === 'fr'
                      ? 'Archiver'
                      : 'أرشفة'}
                </Button>
              )}
              {canDeleteTab && (
                <Button
                  variant="dangerOutline"
                  className="!px-2 !py-0.5 text-[13px]"
                  icon={Icons.delete}
                  onClick={() => void requestDelete(r)}
                >
                  {t('common.delete')}
                </Button>
              )}
            </div>
          ),
        },
      ]
    : dataCols;

  const psActiveCount = tab === 'ps' ? rows.filter((r) => !Number((r as { is_hidden?: number }).is_hidden ?? 0)).length : 0;
  const psArchivedCount = tab === 'ps' ? rows.length - psActiveCount : 0;
  const filteredRows =
    tab === 'ps'
      ? rows.filter((r) =>
          psFilter === 'archived'
            ? Number((r as { is_hidden?: number }).is_hidden ?? 0) === 1
            : Number((r as { is_hidden?: number }).is_hidden ?? 0) === 0,
        )
      : rows;

  const q = listQuery.trim().toLowerCase();
  const searchedRows = q
    ? filteredRows.filter((r) =>
        Object.values(r as Record<string, unknown>)
          .filter((v) => v != null && typeof v !== 'object')
          .some((v) => String(v).toLowerCase().includes(q)),
      )
    : filteredRows;

  const gridRows = searchedRows.map((r, i) => ({
    ...(r as Record<string, unknown>),
    id: String((r as { id?: string }).id ?? i),
  }));

  function setField(k: string, v: string) {
    setForm((prev) => ({ ...prev, [k]: v }));
  }

  return (
    <PageFrame
      title={t('references.title')}
      subtitle={canEdit ? t('references.subtitleEdit') : t('references.subtitleRead')}
    >
      <TabStrip
        value={tab}
        onChange={setTab}
        actions={
          canEdit ? (
            <Button variant="primary" icon={Icons.add} onClick={() => openAdd(tab)}>
              {t(TAB_ADD_KEY[tab])}
            </Button>
          ) : undefined
        }
        tabs={[
          { id: 'categories', label: t('references.tabCategories'), icon: Icons.categories },
          { id: 'grades', label: t('references.tabGrades'), icon: Icons.grades },
          { id: 'banks', label: t('references.tabBanks'), icon: Icons.banks },
          { id: 'services', label: t('references.tabServices'), icon: Icons.services },
          { id: 'posts', label: t('references.tabPosts'), icon: Icons.posts },
          { id: 'ps', label: t('references.tabPs'), icon: Icons.posteSup },
          { id: 'point', label: t('references.tabPoint'), icon: Icons.pointValue },
        ]}
      />
      {tab === 'ps' && (
        <div className="flex items-center gap-2 border-b border-desk bg-desk-raised px-2 py-1.5 text-xs">
          <Button
            variant={psFilter === 'active' ? 'primary' : 'secondary'}
            className="!h-7 !px-2.5 text-xs"
            onClick={() => setPsFilter('active')}
          >
            {i18n.language === 'fr' ? `Actifs (${psActiveCount})` : `المناصب النشطة (${psActiveCount})`}
          </Button>
          <Button
            variant={psFilter === 'archived' ? 'primary' : 'secondary'}
            className="!h-7 !px-2.5 text-xs"
            onClick={() => setPsFilter('archived')}
          >
            {i18n.language === 'fr' ? `Archivés / anciens (${psArchivedCount})` : `المؤرشفة / القديمة (${psArchivedCount})`}
          </Button>
        </div>
      )}
      <DataGrid
        rows={gridRows}
        columns={cols}
        empty={t('references.empty')}
        onSelect={canEdit ? (r) => openEdit(r) : undefined}
        toolbar={
          <GridFilterBar>
            <FilterSearch
              placeholder={t('references.search')}
              value={listQuery}
              onChange={setListQuery}
            />
          </GridFilterBar>
        }
      />

      <Dialog
        open={dialogOpen}
        title={t(editingId ? TAB_EDIT_KEY[tab] : TAB_ADD_KEY[tab])}
        wide={tab === 'categories'}
        onClose={() => setDialogOpen(false)}
        footer={
          <>
            <Button variant="secondary" icon={Icons.cancel} onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" icon={Icons.save} onClick={() => void handleSave()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        {tab === 'point' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label={`${t('references.colValueDa')} (${t('references.pointUnit')})`}
              type="number"
              min={0}
              step="0.01"
              value={form.value_da ?? ''}
              onChange={(e) => setField('value_da', e.target.value)}
            />
            <TextField
              label={t('references.colEffectiveFrom')}
              type="date"
              value={form.effective_from ?? ''}
              onChange={(e) => setField('effective_from', e.target.value)}
            />
          </div>
        )}

        {tab === 'categories' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label={t('references.colCategory')}
                type="number"
                min={1}
                value={form.category_no ?? ''}
                onChange={(e) => setField('category_no', e.target.value)}
              />
              <TextField
                label={t('references.colBaseIndex')}
                type="number"
                min={1}
                value={form.base_index ?? ''}
                onChange={(e) => setField('base_index', e.target.value)}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {ECHELON_KEYS.map((k) => (
                <TextField
                  key={k}
                  label={k.toUpperCase()}
                  type="number"
                  min={0}
                  value={form[k] ?? ''}
                  onChange={(e) => setField(k, e.target.value)}
                />
              ))}
            </div>
          </div>
        )}

        {tab === 'grades' && (
          <div className="space-y-3">
            <TextField
              label={t('references.colCode')}
              value={form.code ?? ''}
              onChange={(e) => setField('code', e.target.value)}
            />
            <TextField
              label={t('references.colNameAr')}
              value={form.name_ar ?? ''}
              onChange={(e) => setField('name_ar', e.target.value)}
            />
            <TextField
              label={t('references.colNameFr')}
              value={form.name_fr ?? ''}
              onChange={(e) => setField('name_fr', e.target.value)}
            />
          </div>
        )}

        {tab === 'banks' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label={t('references.colCode')}
              value={form.code ?? ''}
              onChange={(e) => setField('code', e.target.value)}
            />
            <TextField
              label={t('references.colLegacy')}
              value={form.legacy_code ?? ''}
              onChange={(e) => setField('legacy_code', e.target.value)}
            />
            <TextField
              label={t('references.colAbrAr')}
              value={form.abr_ar ?? ''}
              onChange={(e) => setField('abr_ar', e.target.value)}
            />
            <TextField
              label={t('references.colAbrFr')}
              value={form.abr_fr ?? ''}
              onChange={(e) => setField('abr_fr', e.target.value)}
            />
            <TextField
              label={t('references.colDefaultAccount')}
              value={form.default_account ?? ''}
              onChange={(e) => setField('default_account', e.target.value)}
            />
            <TextField
              label={t('references.colSortOrder')}
              type="number"
              value={form.sort_order ?? '0'}
              onChange={(e) => setField('sort_order', e.target.value)}
            />
          </div>
        )}

        {tab === 'services' && (
          <div className="space-y-3">
            <TextField
              label={t('references.colNameAr')}
              value={form.name_ar ?? ''}
              onChange={(e) => setField('name_ar', e.target.value)}
            />
            <TextField
              label={t('references.colNameFr')}
              value={form.name_fr ?? ''}
              onChange={(e) => setField('name_fr', e.target.value)}
            />
          </div>
        )}

        {tab === 'posts' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label={t('references.colNameAr')}
              value={form.name_ar ?? ''}
              onChange={(e) => setField('name_ar', e.target.value)}
            />
            <TextField
              label={t('references.colNameFr')}
              value={form.name_fr ?? ''}
              onChange={(e) => setField('name_fr', e.target.value)}
            />
            <TextField
              label={t('references.colCategory')}
              type="number"
              min={1}
              value={form.category_no ?? ''}
              onChange={(e) => setField('category_no', e.target.value)}
            />
            <Select
              label={t('references.colFiliere')}
              value={form.filiere_code ?? 'administratif'}
              onChange={(e) => setField('filiere_code', e.target.value)}
            >
              <option value="administratif">{filiereLabel('administratif', i18n.language)}</option>
              <option value="technique">{filiereLabel('technique', i18n.language)}</option>
              <option value="contractuel">{filiereLabel('contractuel', i18n.language)}</option>
            </Select>
          </div>
        )}

        {tab === 'ps' && (
          <div className="space-y-3">
            <TextField
              label={t('references.colNameAr')}
              value={form.name_ar ?? ''}
              onChange={(e) => setField('name_ar', e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label={t('references.colPoints')}
                type="number"
                min={0}
                value={form.points ?? ''}
                onChange={(e) => setField('points', e.target.value)}
              />
              <Select
                label={t('references.colScale')}
                value={form.scale_code ?? 'current'}
                onChange={(e) => setField('scale_code', e.target.value)}
              >
                <option value="current">{t('references.scaleCurrent')}</option>
                <option value="ancienne">{t('references.scaleAncienne')}</option>
              </Select>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        title={t('common.delete')}
        message={t('references.deleteConfirm', { name: deleteTarget?.label ?? '' })}
        danger
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </PageFrame>
  );
}
