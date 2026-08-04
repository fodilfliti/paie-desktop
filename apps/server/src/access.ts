/**
 * Epic K — IP/device blocks + institution lock-until helpers.
 */
import type { Request } from 'express';
import type pg from 'pg';

export function clientIp(req: Request): string {
  const raw = (req.ip || req.socket.remoteAddress || '').trim();
  if (!raw) return 'unknown';
  // Express trust proxy may yield IPv4-mapped IPv6
  return raw.replace(/^::ffff:/i, '');
}

export function normalizeIp(ip: string | null | undefined): string {
  return (ip ?? '').trim().replace(/^::ffff:/i, '');
}

/** Match rule: IP-only → IP; device-only → device; both → both must match. */
export function blockMatches(opts: {
  blockIp: string | null;
  blockDeviceId: string | null;
  clientIp: string;
  deviceId: string;
}): boolean {
  const bip = normalizeIp(opts.blockIp);
  const bdev = (opts.blockDeviceId ?? '').trim();
  const cip = normalizeIp(opts.clientIp);
  const dev = (opts.deviceId ?? '').trim();
  const hasIp = Boolean(bip);
  const hasDev = Boolean(bdev);
  if (!hasIp && !hasDev) return false;
  if (hasIp && hasDev) return bip === cip && bdev === dev;
  if (hasIp) return bip === cip;
  return bdev === dev;
}

export interface AccessEval {
  blocked: boolean;
  institutionLocked: boolean;
  reason: string | null;
  lockUntil: string | null;
  matchedBlockId: string | null;
  clientIp: string;
}

export async function recordSighting(
  pool: pg.Pool,
  institutionId: string,
  deviceId: string,
  ip: string,
): Promise<void> {
  const dev = deviceId.trim();
  if (!dev || !institutionId.trim()) return;
  await pool.query(
    `INSERT INTO access_sightings (institution_id, device_id, client_ip, last_seen)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (institution_id, device_id) DO UPDATE SET
       client_ip = EXCLUDED.client_ip,
       last_seen = EXCLUDED.last_seen`,
    [institutionId, dev, normalizeIp(ip) || 'unknown'],
  );
}

export async function evaluateAccess(
  pool: pg.Pool,
  opts: { institutionId: string; deviceId: string; clientIp: string },
): Promise<AccessEval> {
  const institutionId = opts.institutionId.trim();
  const deviceId = (opts.deviceId ?? '').trim();
  const cip = normalizeIp(opts.clientIp) || 'unknown';

  const lockQ = await pool.query<{
    lock_until: Date;
    reason: string | null;
  }>(
    `SELECT lock_until, reason FROM institution_locks
     WHERE institution_id=$1 AND lock_until > NOW()
     LIMIT 1`,
    [institutionId],
  );
  const lock = lockQ.rows[0];
  if (lock) {
    return {
      blocked: true,
      institutionLocked: true,
      reason: lock.reason || 'institution-locked',
      lockUntil: lock.lock_until.toISOString(),
      matchedBlockId: null,
      clientIp: cip,
    };
  }

  const blocksQ = await pool.query<{
    id: string;
    ip: string | null;
    device_id: string | null;
    reason: string | null;
  }>(
    `SELECT id, ip, device_id, reason FROM access_blocks
     WHERE institution_id=$1 AND cleared_at IS NULL`,
    [institutionId],
  );

  for (const b of blocksQ.rows) {
    if (
      blockMatches({
        blockIp: b.ip,
        blockDeviceId: b.device_id,
        clientIp: cip,
        deviceId,
      })
    ) {
      return {
        blocked: true,
        institutionLocked: false,
        reason: b.reason || 'blocked',
        lockUntil: null,
        matchedBlockId: b.id,
        clientIp: cip,
      };
    }
  }

  return {
    blocked: false,
    institutionLocked: false,
    reason: null,
    lockUntil: null,
    matchedBlockId: null,
    clientIp: cip,
  };
}
