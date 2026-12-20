/**
 * Hidden-admin panel: import workers + payslips from SQL Server (old) or Paradox bddold.
 * App login accounts are separate (RBAC).
 */
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import {
  applyLegacyBundle,
  buildBankResolvers,
  dedupePaieRows,
  type CategoryScaleRow,
  type HealableCareerRow,
  type IdMapEntry,
  type ImportMode,
  type ImportStats,
  type LegacyDemissionRow,
  type LegacyEnfantRow,
  type LegacyPaieRow,
  type LegacyPersonnelRow,
  type LegacyRetraiteRow,
  type ParadoxImportStats,
  type RepairableEmployeeRow,
} from '@paie/shared';
import { Button, ConfirmDialog, Select, TextField, Icons } from '../../../components/ui';
import { desktopBootstrap } from '../../../config/env';
import { encodeFieldValue } from '../../../crypto/fieldCrypto';
import { execSql, queryAll } from '../../../db/client';

type ImportSource = 'sqlserver' | 'paradox';

interface FetchResult {
  personnel_json: string;
  enfants_json: string;
  paie_json: string;
  retraites_json?: string;
  demissions_json?: string;
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function loadIdMap(): Promise<Map<string, IdMapEntry>> {
  const map = new Map<string, IdMapEntry>();
  try {
    const rows = await queryAll<{
      entity_type: IdMapEntry['entity_type'];
      legacy_pk: string;
      new_id: string;
      content_hash: string;
    }>('SELECT entity_type, legacy_pk, new_id, content_hash FROM legacy_id_map WHERE is_deleted=0');
    for (const r of rows) {
      map.set(`${r.entity_type}:${r.legacy_pk}`, r);
    }
  } catch {
    /* not migrated yet */
  }
  return map;
}

async function buildResolvers() {
  const grades = await queryAll<{ id: string; name_ar: string; name_fr: string; code: string }>(
    'SELECT id, name_ar, name_fr, code FROM ref_grade',
  );
  const gradeByName = new Map<string, string>();
  for (const g of grades) {
    if (g.name_ar) gradeByName.set(g.name_ar.trim(), g.id);
    if (g.name_fr) gradeByName.set(g.name_fr.trim(), g.id);
    if (g.code) gradeByName.set(g.code.trim(), g.id);
  }
  const services = await queryAll<{ id: string; name_ar: string; name_fr: string }>(
    'SELECT id, name_ar, name_fr FROM ref_service',
  );
  const serviceByName = new Map<string, string>();
  for (const s of services) {
    if (s.name_ar) serviceByName.set(s.name_ar.trim().toLowerCase(), s.id);
    if (s.name_fr) serviceByName.set(s.name_fr.trim().toLowerCase(), s.id);
  }
  const banks = await queryAll<{
    id: string;
    code: string;
    abr_fr: string;
    abr_ar: string | null;
    legacy_code: string | null;
    payment_method_id: string | null;
  }>('SELECT id, code, abr_fr, abr_ar, legacy_code, payment_method_id FROM ref_bank');
  const bankResolvers = buildBankResolvers(banks);
  return {
    resolveGradeId: (l: string | null | undefined) =>
      l ? (gradeByName.get(l.trim()) ?? null) : null,
    resolveServiceId: (l: string | null | undefined) =>
      l ? (serviceByName.get(l.trim().toLowerCase()) ?? null) : null,
    resolveBankId: bankResolvers.resolveBankId,
    resolvePaymentMethodId: bankResolvers.resolvePaymentMethodId,
  };
}

export function LegacyImportPanel() {
  const { t } = useTranslation();
  const allowBddImport = desktopBootstrap.allowBddImport;
  const [source, setSource] = useState<ImportSource>('paradox');
  const [server, setServer] = useState('localhost');
  const [database, setDatabase] = useState('personnel');
  const [mode, setMode] = useState<ImportMode>('incremental');
  const [paradoxRoot, setParadoxRoot] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string>('');
  const [stats, setStats] = useState<ImportStats | ParadoxImportStats | null>(null);
  const [workerCount, setWorkerCount] = useState<number | null>(null);
  const [confirmFull, setConfirmFull] = useState(false);
  const [confirmParadox, setConfirmParadox] = useState(false);

  const refreshCount = useCallback(async () => {
    try {
      const rows = await queryAll<{ n: number }>(
        'SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0',
      );
      setWorkerCount(Number(rows[0]?.n ?? 0));
    } catch {
      setWorkerCount(null);
    }
  }, []);

  const runSqlPull = useCallback(
    async (pullMode: ImportMode) => {
      if (!isTauri()) {
        setLog(t('legacy.needTauri'));
        return;
      }
      setBusy(true);
      setLog(t('legacy.fetching'));
      setStats(null);
      try {
        const fetched = await invoke<FetchResult>('legacy_fetch_bundle', {
          args: {
            server,
            database,
            limit_employees: null,
          },
        });
        const personnel = JSON.parse(fetched.personnel_json || '[]') as LegacyPersonnelRow[];
        const enfants = JSON.parse(fetched.enfants_json || '[]') as LegacyEnfantRow[];
        const retraites = JSON.parse(fetched.retraites_json || '[]') as LegacyRetraiteRow[];
        const demissions = JSON.parse(fetched.demissions_json || '[]') as LegacyDemissionRow[];
        const paieRaw = JSON.parse(fetched.paie_json || '[]') as Array<
          LegacyPaieRow & { _source_table?: string }
        >;
        const paie = dedupePaieRows(paieRaw);
        setLog(
          t('legacy.applying', {
            p: personnel.length,
            e: enfants.length,
            pa: paie.length,
          }),
        );

        const resolvers = await buildResolvers();
        const map = await loadIdMap();
        const result = await applyLegacyBundle(
          { personnel, enfants, paie, retraites, demissions },
          {
            exec: (sql) => execSql(sql),
            loadMap: () => map,
            ctxExtras: {
              ...resolvers,
              encodeField: (plain) => encodeFieldValue(plain),
              anonymize: false,
            },
            loadEmployeesForRepair: () =>
              queryAll<RepairableEmployeeRow>(
                `SELECT id, employment_type, marital_status, filiere_code, career_state, status_code
                 FROM employees WHERE is_deleted=0`,
              ),
            loadCareersForIndexHeal: async () => {
              const careers = await queryAll<HealableCareerRow>(
                `SELECT id, category_no, echelon, base_index, echelon_index
                 FROM employee_career
                 WHERE is_deleted=0`,
              );
              const scales = await queryAll<CategoryScaleRow>(
                `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
                 FROM ref_category_scale WHERE is_deleted=0`,
              );
              return { careers, scales };
            },
          },
          pullMode,
        );
        setStats(result);
        setLog(
          result.errors.length
            ? t('legacy.doneErrors', { n: result.errors.length })
            : t('legacy.doneOk'),
        );
        await refreshCount();
      } catch (e) {
        setLog(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [server, database, refreshCount, t],
  );

  const runParadoxCliHint = useCallback(() => {
    setStats(null);
    setLog(
      [t('legacy.paradoxCliTitle'), '', t('legacy.paradoxCliHint')].join('\n'),
    );
  }, [t]);

  function onPullClick() {
    if (!allowBddImport) {
      setLog(t('legacy.bddImportDisabled'));
      return;
    }
    if (source === 'paradox') {
      setConfirmParadox(true);
      return;
    }
    if (mode === 'full') {
      setConfirmFull(true);
      return;
    }
    void runSqlPull(mode);
  }

  return (
    <section className="bg-desk-raised p-3">
      <h2 className="mb-1 text-sm font-semibold text-role-admin">{t('legacy.title')}</h2>
      <p className="mb-3 text-xs text-admin-500">{t('legacy.hint')}</p>
      {!allowBddImport && (
        <p className="mb-3 text-xs text-danger">{t('legacy.bddImportDisabled')}</p>
      )}
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        <Select
          label={t('legacy.source')}
          value={source}
          disabled={!allowBddImport}
          onChange={(e) => setSource(e.target.value as ImportSource)}
        >
          <option value="paradox">{t('legacy.sourceParadox')}</option>
          <option value="sqlserver">{t('legacy.sourceSqlOld')}</option>
        </Select>
        {source === 'sqlserver' ? (
          <>
            <TextField
              label={t('legacy.server')}
              value={server}
              onChange={(e) => setServer(e.target.value)}
            />
            <TextField
              label={t('legacy.database')}
              value={database}
              onChange={(e) => setDatabase(e.target.value)}
            />
            <Select
              label={t('legacy.mode')}
              value={mode}
              onChange={(e) => setMode(e.target.value as ImportMode)}
            >
              <option value="incremental">{t('legacy.modeIncremental')}</option>
              <option value="full">{t('legacy.modeFull')}</option>
            </Select>
          </>
        ) : (
          <TextField
            label={t('legacy.paradoxRoot')}
            className="sm:col-span-2"
            placeholder="…/bddold"
            value={paradoxRoot}
            onChange={(e) => setParadoxRoot(e.target.value)}
          />
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Button icon={Icons.legacy} variant="primary" disabled={busy || !allowBddImport} onClick={onPullClick}>
          {busy
            ? t('legacy.working')
            : source === 'paradox'
              ? t('legacy.paradoxResetImport')
              : mode === 'full'
                ? t('legacy.fullMigrate')
                : t('legacy.pullUpdates')}
        </Button>
        <Button icon={Icons.refresh} variant="secondary" onClick={() => void refreshCount()}>
          {t('legacy.refreshCount')}
        </Button>
      </div>
      {source === 'paradox' && (
        <p className="mb-2 text-xs text-admin-500 whitespace-pre-wrap">{t('legacy.paradoxHint')}</p>
      )}
      {workerCount != null && (
        <p className="mb-2 text-sm">
          {t('legacy.workersCount')}: <strong>{workerCount}</strong>
        </p>
      )}
      {log && (
        <pre className="mb-2 overflow-auto rounded bg-admin-50 p-2 text-xs whitespace-pre-wrap dark:bg-charcoal">
          {log}
        </pre>
      )}
      {stats && (
        <pre className="overflow-auto rounded bg-admin-50 p-2 text-xs dark:bg-charcoal">
          {JSON.stringify(stats, null, 2)}
        </pre>
      )}
      <ConfirmDialog
        open={confirmFull}
        title={t('legacy.fullConfirmTitle')}
        message={t('legacy.fullConfirm')}
        danger
        confirmLabel={t('legacy.fullMigrate')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmFull(false)}
        onConfirm={() => {
          setConfirmFull(false);
          void runSqlPull('full');
        }}
      />
      <ConfirmDialog
        open={confirmParadox}
        title={t('legacy.paradoxConfirmTitle')}
        message={t('legacy.paradoxConfirm')}
        danger
        confirmLabel={t('legacy.paradoxResetImport')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmParadox(false)}
        onConfirm={() => {
          setConfirmParadox(false);
          runParadoxCliHint();
        }}
      />
    </section>
  );
}

export default LegacyImportPanel;
