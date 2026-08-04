import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui';
import { useAuth } from '../auth/types';
import {
  getSyncProgress,
  subscribeSyncProgress,
  type SyncProgress,
} from '../sync';
import { fetchSyncDevices, type SyncDeviceRow } from './fetchSyncDevices';
import type { AdminHomeStats } from './homeStats';

function KpiRow({ label, value }: { label: string; value: string | number }) {
  return (
    <tr className="border-b border-desk">
      <td className="px-2 py-1 text-admin-500">{label}</td>
      <td className="px-2 py-1 font-medium">{value}</td>
    </tr>
  );
}

export function AdminHomePanel({ stats }: { stats: AdminHomeStats }) {
  const { t } = useTranslation();
  const { go } = useAuth();
  const [progress, setProgress] = useState<SyncProgress>(() => getSyncProgress());
  const [devices, setDevices] = useState<SyncDeviceRow[]>([]);
  const [deviceMsg, setDeviceMsg] = useState('');
  const [deviceLive, setDeviceLive] = useState(false);

  useEffect(() => {
    const unsub = subscribeSyncProgress(setProgress);
    const tick = window.setInterval(() => setProgress(getSyncProgress()), 500);
    return () => {
      unsub();
      window.clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchSyncDevices().then((r) => {
      if (cancelled) return;
      setDeviceLive(r.live);
      setDevices(r.devices);
      setDeviceMsg(r.ok ? '' : r.message);
    });
    return () => {
      cancelled = true;
    };
  }, [stats.lastSyncAt]);

  const modeLabel = t(`admin.deployModeLabel_${stats.deployMode}` as const, {
    defaultValue: stats.deployMode,
  });

  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold text-navy">{t('home.panelAdmin')}</h2>
      <table className="w-full border-collapse border border-desk bg-desk-raised text-xs">
        <tbody>
          <KpiRow label={t('home.deployMode')} value={modeLabel} />
          <KpiRow
            label={t('home.lastSync')}
            value={stats.lastSyncAt || t('home.neverSynced')}
          />
          {stats.lastSyncError ? (
            <KpiRow label={t('home.lastSyncError')} value={stats.lastSyncError} />
          ) : null}
          <KpiRow label={t('home.outboxPending')} value={stats.pendingOutbox} />
          <KpiRow label={t('home.conflictsUnread')} value={stats.unreadConflicts} />
          {progress.running ? (
            <KpiRow
              label={t('home.syncProgress')}
              value={`${progress.phase} · ${progress.message || '…'}`}
            />
          ) : null}
          <KpiRow
            label={t('home.devicesSeen')}
            value={
              !deviceLive
                ? t('home.devicesStandalone')
                : deviceMsg
                  ? t('home.devicesError', { detail: deviceMsg })
                  : String(devices.length)
            }
          />
        </tbody>
      </table>
      {deviceLive && devices.length > 0 ? (
        <table className="w-full border-collapse border border-desk bg-desk-raised text-xs">
          <thead>
            <tr className="border-b border-desk bg-desk-panel text-left">
              <th className="px-2 py-1 font-medium">{t('home.deviceId')}</th>
              <th className="px-2 py-1 font-medium">{t('home.deviceIp')}</th>
              <th className="px-2 py-1 font-medium">{t('home.deviceLastSeen')}</th>
              <th className="px-2 py-1 font-medium">{t('home.devicePushes')}</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr key={d.deviceId} className="border-b border-desk">
                <td className="px-2 py-1 font-mono text-[11px]">{d.deviceId}</td>
                <td className="px-2 py-1 font-mono text-[11px]">{d.lastIp || '—'}</td>
                <td className="px-2 py-1">{d.lastSeen}</td>
                <td className="px-2 py-1">{d.pushes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        <Button variant="secondary" onClick={() => go({ page: 'admin' })}>
          {t('home.admin')}
        </Button>
        <Button variant="ghost" onClick={() => go({ page: 'admin-settings' })}>
          {t('home.syncSettings')}
        </Button>
        <Button variant="ghost" onClick={() => go({ page: 'admin-backup' })}>
          {t('admin.backupNav')}
        </Button>
        <Button variant="ghost" onClick={() => go({ page: 'admin-org' })}>
          {t('admin.orgNav')}
        </Button>
      </div>
    </section>
  );
}
