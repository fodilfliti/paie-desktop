/**
 * Fetch devices seen in sync (HMAC) — not live presence.
 */
import { isLiveSyncMode } from '@paie/shared';
import { createApiClient } from '../../services/apiClient';
import { resolveRuntimeSyncConfig } from '../sync/runtimeConfig';

export interface SyncDeviceRow {
  deviceId: string;
  lastSeen: string;
  pushes: number;
  lastIp?: string | null;
}

export async function fetchSyncDevices(): Promise<{
  ok: boolean;
  devices: SyncDeviceRow[];
  message: string;
  live: boolean;
}> {
  try {
    const cfg = await resolveRuntimeSyncConfig();
    if (!isLiveSyncMode(cfg.deployMode) || !cfg.syncBaseUrl) {
      return { ok: true, devices: [], message: 'standalone', live: false };
    }
    if (!cfg.hmacAppSecret) {
      return { ok: false, devices: [], message: 'missing-hmac-secret', live: true };
    }
    const client = createApiClient({
      getBaseUrl: () => cfg.syncBaseUrl,
      getAppSecret: () => cfg.hmacAppSecret,
    });
    const res = (await client.devices(cfg.institutionId)) as {
      devices?: SyncDeviceRow[];
    };
    return {
      ok: true,
      devices: res.devices ?? [],
      message: 'ok',
      live: true,
    };
  } catch (e) {
    return {
      ok: false,
      devices: [],
      message: e instanceof Error ? e.message : String(e),
      live: true,
    };
  }
}
