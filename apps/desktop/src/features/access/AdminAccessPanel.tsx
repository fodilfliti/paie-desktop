/**
 * Admin + ojor_super: list devices/IPs, block / unblock, optional institution lock (K1).
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isLiveSyncMode } from '@paie/shared';
import {
  Button,
  CommandBar,
  DataGrid,
  ToolbarField,
  type DataGridColumn,
  Icons,
} from '../../components/ui';
import { useAuth } from '../auth/types';
import { fetchSyncDevices, type SyncDeviceRow } from '../home/fetchSyncDevices';
import { resolveRuntimeSyncConfig } from '../sync/runtimeConfig';
import {
  checkAccess,
  clearAccessBlock,
  clearInstitutionLock,
  createAccessBlock,
  listAccessBlocks,
  setInstitutionLock,
  type AccessBlockRow,
  type InstitutionLockInfo,
} from './accessApi';

type DeviceRow = SyncDeviceRow & { id: string; lastIp?: string | null };

export function AdminAccessPanel() {
  const { t } = useTranslation();
  const { user, hasRole, isHiddenSuper } = useAuth();
  const canManage = hasRole('admin') || isHiddenSuper;

  const [live, setLive] = useState(false);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [blocks, setBlocks] = useState<AccessBlockRow[]>([]);
  const [instLock, setInstLock] = useState<InstitutionLockInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [manualIp, setManualIp] = useState('');
  const [manualDevice, setManualDevice] = useState('');
  const [reason, setReason] = useState('');
  const [lockUntil, setLockUntil] = useState('');
  const [myIp, setMyIp] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!canManage) return;
    setBusy(true);
    setErr(null);
    try {
      const cfg = await resolveRuntimeSyncConfig();
      const isLive = isLiveSyncMode(cfg.deployMode) && Boolean(cfg.syncBaseUrl);
      setLive(isLive);
      if (!isLive) {
        setDevices([]);
        setBlocks([]);
        setInstLock(null);
        return;
      }
      const [devRes, blockRes, check] = await Promise.all([
        fetchSyncDevices(),
        listAccessBlocks(false),
        checkAccess({ force: true }),
      ]);
      setDevices(
        (devRes.devices ?? []).map((d) => ({
          ...d,
          id: d.deviceId,
          lastIp: d.lastIp ?? null,
        })),
      );
      if (!blockRes.ok) setErr(blockRes.message);
      setBlocks(blockRes.blocks);
      setInstLock(blockRes.institutionLock);
      setMyIp(check.clientIp);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [canManage]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!canManage) return null;

  async function onBlock(ip?: string | null, deviceId?: string | null) {
    if (!user) return;
    setBusy(true);
    setErr(null);
    const res = await createAccessBlock({
      ip: ip || null,
      deviceId: deviceId || null,
      reason: reason.trim() || null,
      actorUsername: user.username,
    });
    if (!res.ok) setErr(res.message);
    await reload();
  }

  async function onUnblock(id: string) {
    if (!user) return;
    setBusy(true);
    const res = await clearAccessBlock(id, user.username);
    if (!res.ok) setErr(res.message);
    await reload();
  }

  async function onManualBlock() {
    const ip = manualIp.trim() || null;
    const deviceId = manualDevice.trim() || null;
    if (!ip && !deviceId) {
      setErr(t('access.needTarget'));
      return;
    }
    await onBlock(ip, deviceId);
  }

  async function onSetLock() {
    if (!user || !lockUntil.trim()) {
      setErr(t('access.needLockDate'));
      return;
    }
    setBusy(true);
    const iso = new Date(`${lockUntil.trim()}T23:59:59.000Z`).toISOString();
    const res = await setInstitutionLock({
      lockUntil: iso,
      reason: reason.trim() || null,
      actorUsername: user.username,
    });
    if (!res.ok) setErr(res.message);
    await reload();
  }

  async function onClearLock() {
    if (!user) return;
    setBusy(true);
    const res = await clearInstitutionLock(user.username);
    if (!res.ok) setErr(res.message);
    await reload();
  }

  const deviceCols: DataGridColumn<DeviceRow>[] = [
    {
      key: 'deviceId',
      header: t('access.colDevice'),
      cell: (r) => <span className="font-mono text-[13px]">{r.deviceId}</span>,
    },
    {
      key: 'lastIp',
      header: t('access.colIp'),
      cell: (r) => r.lastIp || '—',
      width: '7rem',
    },
    {
      key: 'lastSeen',
      header: t('access.colLastSeen'),
      cell: (r) => r.lastSeen.slice(0, 19).replace('T', ' '),
      width: '9.5rem',
    },
    {
      key: 'actions',
      header: t('access.colActions'),
      stopRowClick: true,
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.lastIp ? (
            <Button icon={Icons.block}
              variant="ghost"
              className="!h-6 !px-1.5 text-[12px]"
              disabled={busy}
              onClick={() => void onBlock(r.lastIp, null)}
            >
              {t('access.blockIp')}
            </Button>
          ) : null}
          <Button icon={Icons.blockDevice}
            variant="ghost"
            className="!h-6 !px-1.5 text-[12px]"
            disabled={busy}
            onClick={() => void onBlock(null, r.deviceId)}
          >
            {t('access.blockDevice')}
          </Button>
          {r.lastIp ? (
            <Button icon={Icons.block}
              variant="ghost"
              className="!h-6 !px-1.5 text-[12px]"
              disabled={busy}
              onClick={() => void onBlock(r.lastIp, r.deviceId)}
            >
              {t('access.blockBoth')}
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const blockCols: DataGridColumn<AccessBlockRow>[] = [
    {
      key: 'ip',
      header: t('access.colIp'),
      cell: (r) => r.ip || '—',
      width: '7rem',
    },
    {
      key: 'deviceId',
      header: t('access.colDevice'),
      cell: (r) =>
        r.deviceId ? <span className="font-mono text-[13px]">{r.deviceId}</span> : '—',
    },
    {
      key: 'reason',
      header: t('access.colReason'),
      cell: (r) => r.reason || '—',
    },
    {
      key: 'blockedBy',
      header: t('access.colBy'),
      cell: (r) => r.blockedBy || '—',
      width: '6rem',
    },
    {
      key: 'createdAt',
      header: t('access.colWhen'),
      cell: (r) => r.createdAt.slice(0, 19).replace('T', ' '),
      width: '9.5rem',
    },
    {
      key: 'actions',
      header: t('access.colActions'),
      stopRowClick: true,
      cell: (r) => (
        <Button icon={Icons.unlock}
          variant="secondary"
          className="!h-6 !px-1.5 text-[12px]"
          disabled={busy || !r.active}
          onClick={() => void onUnblock(r.id)}
        >
          {t('access.unblock')}
        </Button>
      ),
    },
  ];

  return (
    <div className="mt-4 space-y-3 rounded border border-strong bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-ink">{t('access.panelTitle')}</h3>
          <p className="mt-0.5 text-[13px] text-ink-secondary">{t('access.panelHint')}</p>
        </div>
        <CommandBar>
          <Button icon={Icons.refresh} variant="secondary" disabled={busy} onClick={() => void reload()}>
            {t('access.refresh')}
          </Button>
        </CommandBar>
      </div>

      {!live ? (
        <p className="text-[13px] text-ink-muted">{t('access.standaloneNa')}</p>
      ) : (
        <>
          {myIp ? (
            <p className="text-[13px] text-ink-secondary">
              {t('access.myIp', { ip: myIp })}
            </p>
          ) : null}
          {err ? <p className="text-xs font-semibold text-danger">{err}</p> : null}

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-0.5 text-[13px] text-ink-secondary">
              <span>{t('access.manualIp')}</span>
              <ToolbarField
                value={manualIp}
                onChange={(e) => setManualIp(e.target.value)}
                placeholder="192.168.x.x"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[13px] text-ink-secondary">
              <span>{t('access.manualDevice')}</span>
              <ToolbarField
                value={manualDevice}
                onChange={(e) => setManualDevice(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[13px] text-ink-secondary">
              <span>{t('access.reason')}</span>
              <ToolbarField value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <Button icon={Icons.block} variant="primary" disabled={busy} onClick={() => void onManualBlock()}>
              {t('access.block')}
            </Button>
          </div>

          <div>
            <h4 className="mb-1 text-xs font-bold text-navy">{t('access.devicesTitle')}</h4>
            <DataGrid
              columns={deviceCols}
              rows={devices}
              empty={t('access.devicesEmpty')}
              framed
            />
          </div>

          <div>
            <h4 className="mb-1 text-xs font-bold text-navy">{t('access.blocksTitle')}</h4>
            <DataGrid
              columns={blockCols}
              rows={blocks}
              empty={t('access.blocksEmpty')}
              framed
            />
          </div>

          <div className="rounded border border-desk px-2 py-2">
            <h4 className="mb-1 text-xs font-bold text-navy">{t('access.lockTitleK1')}</h4>
            <p className="mb-2 text-[13px] text-ink-secondary">{t('access.lockHintK1')}</p>
            {instLock?.active ? (
              <p className="mb-2 text-[13px] font-medium text-danger">
                {t('access.lockActive', {
                  date: instLock.lockUntil.slice(0, 10),
                  reason: instLock.reason || '—',
                })}
              </p>
            ) : (
              <p className="mb-2 text-[13px] text-ink-muted">{t('access.lockInactive')}</p>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-0.5 text-[13px] text-ink-secondary">
                <span>{t('access.lockUntilDate')}</span>
                <ToolbarField
                  type="date"
                  value={lockUntil}
                  onChange={(e) => setLockUntil(e.target.value)}
                />
              </label>
              <Button icon={Icons.lock} variant="secondary" disabled={busy} onClick={() => void onSetLock()}>
                {t('access.setLock')}
              </Button>
              <Button icon={Icons.unlock}
                variant="ghost"
                disabled={busy || !instLock}
                onClick={() => void onClearLock()}
              >
                {t('access.clearLock')}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
