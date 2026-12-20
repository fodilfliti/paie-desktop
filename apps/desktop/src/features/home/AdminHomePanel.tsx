import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/types';
import {
  getSyncProgress,
  subscribeSyncProgress,
  type SyncProgress,
} from '../sync';
import { fetchSyncDevices, type SyncDeviceRow } from './fetchSyncDevices';
import type { AdminHomeStats } from './homeStats';

type Tone = 'ok' | 'warn' | 'error' | 'idle';

const DOT: Record<Tone, string> = {
  ok: 'bg-[var(--success,#15803d)]',
  warn: 'bg-[var(--warning)]',
  error: 'bg-danger',
  idle: 'bg-ink-muted',
};

function StatusTile({
  label,
  value,
  tone,
  onClick,
}: {
  label: string;
  value: string | number;
  tone: Tone;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`flex min-w-0 flex-col rounded-sm border border-desk bg-desk-raised px-2.5 py-2 text-start ${
        onClick ? 'hover:border-strong hover:bg-row-hover' : ''
      }`}
    >
      <span className="flex items-center gap-1.5 text-[12px] text-ink-muted">
        <span className={`inline-block size-2 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden />
        {label}
      </span>
      <span className="mt-1 truncate text-sm font-semibold text-ink" title={String(value)}>
        {value}
      </span>
    </Tag>
  );
}

/** "5 min" style age from a date string; null when unparsable. */
function ageMinutes(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round((Date.now() - ms) / 60000));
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
  const standalone = stats.deployMode === 'local' || stats.deployMode === 'standalone';
  const syncTone: Tone = stats.lastSyncError
    ? 'error'
    : stats.lastSyncAt
      ? 'ok'
      : 'idle';
  const openSettings = () => go({ page: 'admin-settings' });

  return (
    <section className="space-y-2 rounded-sm border border-desk bg-desk p-2.5">
      <h2 className="text-xs font-semibold text-navy">{t('home.panelAdmin')}</h2>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <StatusTile label={t('home.deployMode')} value={modeLabel} tone={standalone ? 'idle' : 'ok'} />
        <StatusTile
          label={t('home.lastSync')}
          value={stats.lastSyncAt || t('home.neverSynced')}
          tone={syncTone}
          onClick={openSettings}
        />
        <StatusTile
          label={t('home.outboxPending')}
          value={stats.pendingOutbox}
          tone={stats.pendingOutbox > 0 ? 'warn' : 'ok'}
        />
        <StatusTile
          label={t('home.conflictsUnread')}
          value={stats.unreadConflicts}
          tone={stats.unreadConflicts > 0 ? 'error' : 'ok'}
          onClick={stats.unreadConflicts > 0 ? openSettings : undefined}
        />
        <StatusTile
          label={t('home.devicesSeen')}
          value={
            !deviceLive
              ? t('home.devicesStandalone')
              : deviceMsg
                ? t('home.devicesError', { detail: deviceMsg })
                : devices.length
          }
          tone={!deviceLive ? 'idle' : deviceMsg ? 'error' : 'ok'}
        />
      </div>

      {stats.lastSyncError ? (
        <p className="rounded-sm border border-danger/40 bg-danger/10 px-2 py-1 text-[13px] text-danger">
          {t('home.lastSyncError')}: {stats.lastSyncError}
        </p>
      ) : null}

      {progress.running ? (
        <div className="rounded-sm border border-desk bg-desk-raised px-2 py-1.5">
          <div className="mb-1 flex items-center justify-between text-[13px]">
            <span className="font-medium text-navy">{t('home.syncProgress')}</span>
            <span className="text-ink-muted">{progress.phase}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-desk">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-navy" />
          </div>
          {progress.message ? (
            <p className="mt-1 truncate text-[12px] text-ink-muted">{progress.message}</p>
          ) : null}
        </div>
      ) : null}

      {deviceLive && devices.length > 0 ? (
        <div className="overflow-hidden rounded-sm border border-desk">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-grid-header text-grid-header">
              <tr>
                <th className="px-2 py-1 text-start font-semibold">{t('home.deviceId')}</th>
                <th className="px-2 py-1 text-start font-semibold">{t('home.deviceIp')}</th>
                <th className="px-2 py-1 text-start font-semibold">{t('home.deviceLastSeen')}</th>
                <th className="px-2 py-1 text-end font-semibold">{t('home.devicePushes')}</th>
              </tr>
            </thead>
            <tbody className="bg-desk-raised">
              {devices.map((d) => {
                const age = ageMinutes(d.lastSeen);
                const tone: Tone = age == null ? 'idle' : age <= 15 ? 'ok' : age <= 24 * 60 ? 'warn' : 'idle';
                return (
                  <tr key={d.deviceId} className="border-t border-desk hover:bg-row-hover">
                    <td className="px-2 py-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`inline-block size-2 rounded-full ${DOT[tone]}`} aria-hidden />
                        <span className="font-mono text-[13px]">{d.deviceId}</span>
                      </span>
                    </td>
                    <td className="px-2 py-1 font-mono text-[13px] text-ink-muted">{d.lastIp || '—'}</td>
                    <td className="px-2 py-1 text-[13px]">{d.lastSeen}</td>
                    <td className="px-2 py-1 text-end font-mono tabular-nums">{d.pushes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
