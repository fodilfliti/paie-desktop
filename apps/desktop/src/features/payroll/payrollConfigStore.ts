/**
 * SQLite persistence + in-memory cache + JSON export/import for payroll params.
 * Loaded once at app startup into `getPayrollConfig()` (~5 KB RAM).
 */
import {
  PAYROLL_PARAMS_SETTING_KEY,
  parsePayrollParamsBundle,
  serializePayrollParamsBundle,
  setPayrollConfig,
  type CategoryScaleRow,
  type PayrollRuntimeConfig,
} from '@paie/shared';
import { runSql, queryAll } from '../../db/client';
import { scheduleAfterMutation } from '../sync';
import { saveTextFile } from '../export/saveTextFile';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Current point value from References (ref_point_value), or null if none. */
export async function loadCurrentPointValue(): Promise<number | null> {
  const rows = await queryAll<{ value_da: number }>(
    `SELECT value_da FROM ref_point_value
     WHERE is_deleted=0 AND effective_from <= ?
     ORDER BY effective_from DESC, created_at DESC LIMIT 1`,
    [todayIso()],
  );
  const v = Number(rows[0]?.value_da);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export async function loadPayrollConfigIntoMemory(): Promise<PayrollRuntimeConfig> {
  let partial: Partial<PayrollRuntimeConfig> = {};
  try {
    const rows = await queryAll<{ value_plain: string | null }>(
      `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
      [PAYROLL_PARAMS_SETTING_KEY],
    );
    const raw = rows[0]?.value_plain;
    if (raw) partial = JSON.parse(raw) as Partial<PayrollRuntimeConfig>;
  } catch {
    partial = {};
  }
  try {
    const point = await loadCurrentPointValue();
    if (point != null) partial = { ...partial, pointValueDa: point };
  } catch {
    // keep stored / default point value
  }
  return setPayrollConfig(partial);
}

/** Same rule as References → قيمة النقطة → إضافة: close the current value, add a new one from today. */
async function addPointValueFromToday(value: number): Promise<void> {
  const now = new Date().toISOString();
  const eff = todayIso();
  const open = await queryAll<{ id: string }>(
    `SELECT id FROM ref_point_value WHERE is_deleted=0 AND effective_to IS NULL`,
  );
  for (const row of open) {
    await runSql(
      `UPDATE ref_point_value SET effective_to=?, updated_at=?, is_synced=0 WHERE id=?`,
      [eff, now, row.id],
    );
    scheduleAfterMutation('ref_point_value', row.id);
  }
  const id = crypto.randomUUID();
  await runSql(
    `INSERT INTO ref_point_value (id, value_da, effective_from, effective_to, created_at, updated_at, is_deleted, is_synced)
     VALUES (?, ?, ?, NULL, ?, ?, 0, 0)`,
    [id, value, eff, now, now],
  );
  scheduleAfterMutation('ref_point_value', id);
}

export async function savePayrollConfigToDb(
  cfg: PayrollRuntimeConfig,
): Promise<PayrollRuntimeConfig> {
  const merged = setPayrollConfig(cfg);
  const now = new Date().toISOString();
  const json = JSON.stringify(merged);
  const existing = await queryAll<{ id: string }>(
    `SELECT id FROM app_settings WHERE key=? LIMIT 1`,
    [PAYROLL_PARAMS_SETTING_KEY],
  );
  if (existing[0]?.id) {
    await runSql(
      `UPDATE app_settings SET value_plain=?, updated_at=?, is_deleted=0, is_synced=0 WHERE id=?`,
      [json, now, existing[0].id],
    );
    scheduleAfterMutation('app_settings', existing[0].id);
  } else {
    const id = crypto.randomUUID();
    await runSql(
      `INSERT INTO app_settings (id, key, value_enc, value_plain, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, NULL, ?, ?, ?, 0, 0)`,
      [id, PAYROLL_PARAMS_SETTING_KEY, json, now, now],
    );
    scheduleAfterMutation('app_settings', id);
  }
  return merged;
}

export async function loadCategoryScaleRows(): Promise<CategoryScaleRow[]> {
  const rows = await queryAll(
    `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
     FROM ref_category_scale
     WHERE is_deleted=0
     ORDER BY category_no ASC`,
  );
  return rows as unknown as CategoryScaleRow[];
}

/** Upsert category scale rows (edit or add only — never deletes). */
export async function saveCategoryScaleRows(rows: CategoryScaleRow[]): Promise<void> {
  const now = new Date().toISOString();
  for (const r of rows) {
    const cat = Math.trunc(Number(r.category_no));
    if (!Number.isFinite(cat) || cat <= 0) continue;
    const existing = await queryAll<{ id: string }>(
      `SELECT id FROM ref_category_scale WHERE category_no=? LIMIT 1`,
      [cat],
    );
    const vals = [
      Number(r.base_index) || 0,
      r.e1 == null ? null : Number(r.e1),
      r.e2 == null ? null : Number(r.e2),
      r.e3 == null ? null : Number(r.e3),
      r.e4 == null ? null : Number(r.e4),
      r.e5 == null ? null : Number(r.e5),
      r.e6 == null ? null : Number(r.e6),
      r.e7 == null ? null : Number(r.e7),
      r.e8 == null ? null : Number(r.e8),
      r.e9 == null ? null : Number(r.e9),
      r.e10 == null ? null : Number(r.e10),
      r.e11 == null ? null : Number(r.e11),
      r.e12 == null ? null : Number(r.e12),
    ];
    if (existing[0]?.id) {
      await runSql(
        `UPDATE ref_category_scale
         SET base_index=?, e1=?, e2=?, e3=?, e4=?, e5=?, e6=?, e7=?, e8=?, e9=?, e10=?, e11=?, e12=?,
             updated_at=?, is_deleted=0, is_synced=0
         WHERE id=?`,
        [...vals, now, existing[0].id],
      );
      scheduleAfterMutation('ref_category_scale', existing[0].id);
    } else {
      const id = crypto.randomUUID();
      await runSql(
        `INSERT INTO ref_category_scale
         (id, category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12,
          created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        [id, cat, ...vals, now, now],
      );
      scheduleAfterMutation('ref_category_scale', id);
    }
  }
}

export async function exportPayrollParamsJson(
  cfg: PayrollRuntimeConfig,
  scales: CategoryScaleRow[],
): Promise<boolean> {
  const text = serializePayrollParamsBundle(cfg, scales);
  return saveTextFile('ojordesk-payroll-params.json', text, {
    filters: [{ name: 'JSON', extensions: ['json'] }],
    mime: 'application/json;charset=utf-8',
  });
}

async function pickJsonText(): Promise<string | null> {
  if (isTauriRuntime()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    const picked = await open({
      multiple: false,
      directory: false,
      filters: [{ name: 'JSON', extensions: ['json'] }],
      title: 'OjorDesk — Import Payroll Params',
    });
    if (!picked || Array.isArray(picked)) return null;
    return readTextFile(picked);
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      void f.text().then(resolve).catch(() => resolve(null));
    };
    input.click();
  });
}

export async function importPayrollParamsJson(): Promise<{
  ok: boolean;
  cancelled?: boolean;
  config?: PayrollRuntimeConfig;
  categoryScale?: CategoryScaleRow[];
  error?: string;
}> {
  try {
    const raw = await pickJsonText();
    if (raw == null) return { ok: false, cancelled: true };
    const bundle = parsePayrollParamsBundle(raw);
    const currentPoint = await loadCurrentPointValue();
    const importedPoint = Number(bundle.config.pointValueDa);
    if (Number.isFinite(importedPoint) && importedPoint > 0 && importedPoint !== currentPoint) {
      await addPointValueFromToday(importedPoint);
    }
    await savePayrollConfigToDb(bundle.config);
    if (bundle.categoryScale.length > 0) {
      await saveCategoryScaleRows(bundle.categoryScale);
    }
    const [freshCfg, freshScales] = await Promise.all([
      loadPayrollConfigIntoMemory(),
      loadCategoryScaleRows(),
    ]);
    return { ok: true, config: freshCfg, categoryScale: freshScales };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
