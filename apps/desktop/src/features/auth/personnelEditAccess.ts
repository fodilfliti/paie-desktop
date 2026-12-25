/**
 * Personnel (workers) CRUD access — admin/personnel always; accountant only if setting on.
 */
import { useEffect, useState } from 'react';
import {
  APP_SETTING_KEYS,
  canEditPersonnel,
  parseAppSettingBool,
} from '@paie/shared';
import { queryAll } from '../../db/client';
import { useAuth } from './types';

export { canEditPersonnel, parseAppSettingBool };

export async function loadAccountantCanEditPersonnel(): Promise<boolean> {
  try {
    const rows = await queryAll<{ value_plain: string | null }>(
      `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
      [APP_SETTING_KEYS.accountantCanEditPersonnel],
    );
    const raw = rows[0]?.value_plain;
    if (raw == null || raw.trim() === '') return false;
    return parseAppSettingBool(raw);
  } catch {
    return false;
  }
}

/** Live flag for UI (reloads when user changes). */
export function useCanEditPersonnel(): boolean {
  const { user } = useAuth();
  const [flag, setFlag] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadAccountantCanEditPersonnel().then((v) => {
      if (!cancelled) setFlag(v);
    });
    const tick = window.setInterval(() => {
      void loadAccountantCanEditPersonnel().then((v) => {
        if (!cancelled) setFlag(v);
      });
    }, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(tick);
    };
  }, [user?.id]);

  return canEditPersonnel(user?.roles ?? [], flag);
}

export function useAccountantPersonnelEditFlag(): boolean {
  const [flag, setFlag] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void loadAccountantCanEditPersonnel().then((v) => {
      if (!cancelled) setFlag(v);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return flag;
}
