import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CommandBar,
  DataGrid,
  Dialog,
  PageFrame,
  StatusMsg,
  TabStrip,
  TextField,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { filiereLabel } from '../../lib/labels';
import { useAuth } from '../auth/types';

type RefTab = 'categories' | 'grades' | 'banks' | 'services' | 'ps' | 'posts' | 'point';

const COL_HEADER_KEYS: Record<string, string> = {
  category_no: 'references.colCategory',
  base_index: 'references.colBaseIndex',
  code: 'references.colCode',
  name_ar: 'references.colNameAr',
  name_fr: 'references.colNameFr',
  abr_ar: 'references.colAbrAr',
  abr_fr: 'references.colAbrFr',
  legacy_code: 'references.colLegacy',
  points: 'references.colPoints',
  scale_code: 'references.colScale',
  filiere_code: 'references.colFiliere',
  value_da: 'references.colValueDa',
  effective_from: 'references.colEffectiveFrom',
};

export function ReferencesPage() {
  const { t, i18n } = useTranslation();
  const { hasRole } = useAuth();
  const canEdit = hasRole('admin');
  const [tab, setTab] = useState<RefTab>('categories');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [pointOpen, setPointOpen] = useState(false);
  const [point, setPoint] = useState('');
  const [serviceOpen, setServiceOpen] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  async function reload() {
    if (tab === 'categories') {
      setRows(
        await queryAll(
          `SELECT id, category_no, base_index, e1, e2, e3 FROM ref_category_scale WHERE is_deleted=0 ORDER BY category_no`,
        ),
      );
    } else if (tab === 'grades') {
      setRows(
        await queryAll(
          `SELECT id, code, name_ar, name_fr FROM ref_grade WHERE is_deleted=0 ORDER BY code`,
        ),
      );
    } else if (tab === 'banks') {
      setRows(
        await queryAll(
          `SELECT id, code, abr_ar, abr_fr, legacy_code FROM ref_bank WHERE is_deleted=0 ORDER BY code`,
        ),
      );
    } else if (tab === 'services') {
      const orderCol = i18n.language === 'ar' ? 'name_ar' : 'name_fr';
      setRows(
        await queryAll(
          `SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0 ORDER BY ${orderCol}`,
        ),
      );
    } else if (tab === 'ps') {
      setRows(
        await queryAll(
          `SELECT id, name_ar, points, scale_code FROM ref_poste_superieur WHERE is_deleted=0 ORDER BY scale_code, points DESC`,
        ),
      );
    } else if (tab === 'posts') {
      setRows(
        await queryAll(
          `SELECT id, name_ar, name_fr, category_no, filiere_code FROM ref_post WHERE is_deleted=0 ORDER BY category_no`,
        ),
      );
    } else {
      const p = await queryAll<{ id: string; value_da: number; effective_from: string }>(
        `SELECT id, value_da, effective_from FROM ref_point_value WHERE is_deleted=0 ORDER BY effective_from DESC`,
      );
      setRows(p);
      if (p[0]) setPoint(String(p[0].value_da));
    }
  }

  useEffect(() => {
    void reload();
  }, [tab, i18n.language]);

  async function savePoint() {
    if (!canEdit) return;
    const n = Number(point);
    if (!Number.isFinite(n) || n <= 0) {
      flash(t('references.invalidPoint'), 'error');
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await runSql(
      `UPDATE ref_point_value SET effective_to=date('now'), updated_at=?
       WHERE is_deleted=0 AND effective_to IS NULL`,
      [now],
    );
    await runSql(
      `INSERT INTO ref_point_value (id, value_da, effective_from, effective_to, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, date('now'), NULL, ?, ?, 0, 0)`,
      [id, n, now, now],
    );
    setPointOpen(false);
    flash(t('references.pointAdded'));
    await reload();
  }

  async function addService() {
    if (!canEdit) return;
    if (!serviceName.trim()) {
      flash(t('references.invalidService'), 'error');
      return;
    }
    const now = new Date().toISOString();
    const name = serviceName.trim();
    await runSql(
      `INSERT INTO ref_service (id, name_ar, name_fr, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, ?, ?, 0, 0)`,
      [crypto.randomUUID(), name, name, now, now],
    );
    setServiceOpen(false);
    setServiceName('');
    flash(t('personnel.saved'));
    await reload();
  }

  const cols =
    rows[0] != null
      ? Object.keys(rows[0])
          .filter((k) => k !== 'id')
          .map((k) => ({
            key: k,
            header: COL_HEADER_KEYS[k] ? t(COL_HEADER_KEYS[k]) : k,
            cell: (r: Record<string, unknown> & { id: string }) => {
              if (k === 'filiere_code') {
                return filiereLabel(String(r[k] ?? ''), i18n.language);
              }
              return String(r[k] ?? '');
            },
          }))
      : [{ key: '_', header: '—', cell: () => '' }];

  const gridRows = rows.map((r, i) => ({
    ...(r as Record<string, unknown>),
    id: String((r as { id?: string }).id ?? i),
  }));

  return (
    <PageFrame
      title={t('references.title')}
      subtitle={canEdit ? t('references.subtitleEdit') : t('references.subtitleRead')}
      command={
        <CommandBar>
          {tab === 'point' && canEdit && (
            <Button variant="primary" onClick={() => setPointOpen(true)}>
              {t('references.newPoint')}
            </Button>
          )}
          {tab === 'services' && canEdit && (
            <Button variant="secondary" onClick={() => setServiceOpen(true)}>
              {t('references.newService')}
            </Button>
          )}
          {msg && <StatusMsg tone={msgTone}>{msg}</StatusMsg>}
        </CommandBar>
      }
    >
      <TabStrip
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'categories', label: t('references.tabCategories') },
          { id: 'grades', label: t('references.tabGrades') },
          { id: 'banks', label: t('references.tabBanks') },
          { id: 'services', label: t('references.tabServices') },
          { id: 'posts', label: t('references.tabPosts') },
          { id: 'ps', label: t('references.tabPs') },
          { id: 'point', label: t('references.tabPoint') },
        ]}
      />
      <DataGrid rows={gridRows} columns={cols} empty={t('references.empty')} />
      <Dialog
        open={pointOpen}
        title={t('references.newPoint')}
        onClose={() => setPointOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPointOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void savePoint()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <TextField
          label={t('references.pointUnit')}
          type="number"
          min={0}
          step="0.01"
          value={point}
          onChange={(e) => setPoint(e.target.value)}
        />
      </Dialog>
      <Dialog
        open={serviceOpen}
        title={t('references.newService')}
        onClose={() => setServiceOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setServiceOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void addService()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <TextField
          label={t('personnel.colName')}
          value={serviceName}
          onChange={(e) => setServiceName(e.target.value)}
        />
      </Dialog>
    </PageFrame>
  );
}
