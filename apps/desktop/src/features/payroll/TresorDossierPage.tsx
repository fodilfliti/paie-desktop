/**
 * Epic TD — Dossier Trésor wizard: month → slices → print R1→R2→R3.
 * TX4: load/persist رقم الحوالة counter from Admin settings.
 * Folder export: dated tree with PDFs per worker-type × payment channel.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  defaultTresorIdentityVisibility,
  padTresorMandatNo,
  type TresorIdentityReportKey,
  type TresorIdentityVisibilityMap,
} from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  Dialog,
  PageFrame,
  TextField,
  ToolbarSelect,
  Icons,
  useFlashMsg,
} from '../../components/ui';
import { showCnasDetailReport } from '../../config/env';
import { useAuth } from '../auth/types';
import {
  closeCurrentDetailWindow,
  isDetailWindow,
  registerDetailDirtyCheck,
} from '../windows/detailEvents';
import { loadPrintLocale, savePrintLocale } from '../print/openDecomptePrint';
import {
  loadTresorHawala,
  loadTresorMeta,
  saveTresorIdentityVisibility,
} from '../print/loadTresorMeta';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadAddedPrinters } from '../print/printPrinterPrefs';
import { getPaperForKind } from '../print/printPaperPrefs';
import {
  autoCopiesForKind,
  getCopiesForKind,
  loadAutoUseSavedCopies,
  loadPreviewUseSavedCopies,
  saveAutoUseSavedCopies,
  savePreviewUseSavedCopies,
} from '../print/printCopyPrefs';
import { PrinterPrefsPanel } from '../admin/PrinterPrefsPanel';
import {
  autoPrintTresorDossier,
  estimateAutoPrintCopies,
  listSystemPrinters,
  loadSavedDevPrinter,
  loadSavedDevSpecialPrinter,
  saveDevPrinter,
  saveDevSpecialPrinter,
} from './autoPrintTresorDossier';
import { exportTresorDossierFolder } from './exportTresorDossierFolder';
import { exportTresorTxtFolder } from './exportTresorTxtFolder';
import {
  StepHeader,
  TresorPrintActionsPanel,
  type TresorPrintScope,
} from './TresorPrintActionsPanel';
import {
  listPayrollRuns,
  pickDefaultPayrollRun,
  previewTresorSlices,
  runTresorDossier,
  type TresorDossierOptions,
  type TresorSlicePreview,
  type TresorSliceReportFlags,
} from './runTresorDossier';
import {
  anySliceReportSelected,
  DEFAULT_CHANNEL_FILTER,
  DEFAULT_KIND_FILTER,
  DEFAULT_TRESOR_GROUP7,
  DEFAULT_TRESOR_REPORTS,
  loadTresorDossierSelection,
  loadTresorPrintParams,
  saveTresorDossierSelection,
  saveTresorPrintParams,
  selectionFromFilters,
  type TresorChannelFilter,
  type TresorKindFilter,
} from './tresorDossierSelection';

function todayDdMmYyyy(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function shortSliceLabel(
  slice: TresorSlicePreview['slice'],
  locale: 'ar' | 'fr',
): string {
  if (locale === 'fr') {
    const kind = slice.workerKind === 'contractuel' ? 'Contractuels' : 'Titulaires';
    const ch =
      slice.channel === 'CCP'
        ? 'CCP'
        : slice.channel === 'TRESOR'
          ? 'Trésor'
          : 'Banque';
    return `${kind} - ${ch}`;
  }
  const kind = slice.workerKind === 'contractuel' ? 'متعاقدين' : 'مرسمين';
  const ch =
    slice.channel === 'CCP'
      ? 'CCP'
      : slice.channel === 'TRESOR'
        ? 'خزينة'
        : 'بنك';
  return `${kind} - ${ch}`;
}

const REPORT_KEYS_ALL: Array<{
  key: keyof TresorSliceReportFlags;
  labelKey: string;
  paperKind: string;
}> = [
  { key: 'includeR1', labelKey: 'tresor.reportR1', paperKind: 'paieList' },
  { key: 'includeR2', labelKey: 'tresor.reportR2', paperKind: 'tresorRecap' },
  { key: 'includeR4', labelKey: 'tresor.reportR4', paperKind: 'tresorAvis' },
  { key: 'includeR4Bank', labelKey: 'tresor.reportR4Bank', paperKind: 'tresorBankAvis' },
  { key: 'includeR5', labelKey: 'tresor.reportR5', paperKind: 'tresorIchar' },
  { key: 'includeR6', labelKey: 'tresor.reportR6', paperKind: 'tresorChahadat' },
  { key: 'includeR3Cnas', labelKey: 'tresor.reportR3Cnas', paperKind: 'cnas' },
  { key: 'includeR3CnasDetail', labelKey: 'tresor.reportR3CnasDetail', paperKind: 'cnasDetail' },
  { key: 'includeR3CosGlobal', labelKey: 'tresor.reportR3CosGlobal', paperKind: 'cos' },
  { key: 'includeR3Cos', labelKey: 'tresor.reportR3Cos', paperKind: 'cos' },
  { key: 'includeRIrg', labelKey: 'tresor.reportRIrg', paperKind: 'declG50' },
];

function specialPaperTag(paperKind: string): string | null {
  const p = getPaperForKind(paperKind);
  if (p === 'continuous-15x11') return '15×11';
  if (p === 'a3-landscape') return 'A3';
  return null;
}

function ReportCopyBadge({ count, label }: { count: number; label: string }) {
  return (
    <span
      className="pointer-events-none absolute -end-2 -top-2 z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[11px] font-bold tabular-nums text-white shadow-sm ring-2 ring-desk-raised"
      title={label}
      aria-label={label}
    >
      {count}
    </span>
  );
}

/** Auto-print paper filter. Does not change the Reports checkboxes. */
type PrintScope = TresorPrintScope;

/** Check whether a report/group-7 item matches the selected auto-print paper scope. */
function matchesPrintScope(paperKind: string, scope: PrintScope): boolean {
  if (scope === 'all') return true;
  const special = Boolean(specialPaperTag(paperKind));
  return scope === 'special' ? special : !special;
}

/** Keep only the selected reports that match the print scope (checkboxes untouched). */
function applyPrintScope(
  flags: Required<TresorSliceReportFlags>,
  scope: PrintScope,
): Required<TresorSliceReportFlags> {
  if (scope === 'all') return flags;
  const out = { ...flags };
  for (const r of REPORT_KEYS_ALL) {
    if (!matchesPrintScope(r.paperKind, scope)) out[r.key] = false;
  }
  return out;
}

const REPORT_KEYS = REPORT_KEYS_ALL.filter(
  (r) => r.key !== 'includeR3CnasDetail' || showCnasDetailReport(),
);

const CARD = 'rounded-sm border border-strong bg-desk-raised p-3 shadow-sm';
const SUB_CARD = 'rounded-sm border border-desk bg-desk p-2.5';

export function TresorDossierPage() {
  const { t, i18n } = useTranslation();
  const { go, hasRole, isHiddenSuper } = useAuth();
  const canEditIdentitySettings = hasRole('admin') || isHiddenSuper;
  const savedSel = useMemo(() => loadTresorDossierSelection(), []);
  const savedParams = useMemo(() => loadTresorPrintParams(), []);
  const [runs, setRuns] = useState<{ id: string; year: number; month: number }[]>(
    [],
  );
  const [runKey, setRunKey] = useState('');
  const [mandatNo, setMandatNo] = useState(() => savedParams?.mandatNo || '001');
  const [mandatDate, setMandatDate] = useState(
    () => savedParams?.mandatDate || todayDdMmYyyy(),
  );
  const [locale, setLocale] = useState<DocumentLocale>(() => loadPrintLocale());
  const [slices, setSlices] = useState<TresorSlicePreview[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  // Kind / channel filters are no longer shown: always all items.
  const [kindFilter, setKindFilter] = useState<TresorKindFilter>(() => ({ ...DEFAULT_KIND_FILTER }));
  const [channelFilter, setChannelFilter] = useState<TresorChannelFilter>(() => ({
    ...DEFAULT_CHANNEL_FILTER,
  }));
  const [reports, setReports] = useState<Required<TresorSliceReportFlags>>(
    () => {
      const base = savedSel?.reports ?? { ...DEFAULT_TRESOR_REPORTS };
      if (!showCnasDetailReport()) {
        return { ...base, includeR3CnasDetail: false };
      }
      return base;
    },
  );
  const [printScope, setPrintScope] = useState<PrintScope>('all');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  busyRef.current = busy;
  useEffect(() => {
    if (!isDetailWindow()) return;
    registerDetailDirtyCheck(() => busyRef.current, 'common.busyCloseConfirm');
    return () => registerDetailDirtyCheck(null);
  }, []);
  const { setMsg, setMsgTone } = useFlashMsg();
  const [includeHawalaTable, setIncludeHawalaTable] = useState(
    () => savedSel?.group7.includeHawalaTable ?? DEFAULT_TRESOR_GROUP7.includeHawalaTable,
  );
  const [includeCnas14100, setIncludeCnas14100] = useState(
    () => savedSel?.group7.includeCnas14100 ?? DEFAULT_TRESOR_GROUP7.includeCnas14100,
  );
  const [includeCnas25Sanad, setIncludeCnas25Sanad] = useState(
    () => savedSel?.group7.includeCnas25Sanad ?? DEFAULT_TRESOR_GROUP7.includeCnas25Sanad,
  );
  const [includeCnas25Bayan, setIncludeCnas25Bayan] = useState(
    () => savedSel?.group7.includeCnas25Bayan ?? DEFAULT_TRESOR_GROUP7.includeCnas25Bayan,
  );
  const [printers, setPrinters] = useState<string[]>([]);
  const [printer, setPrinter] = useState(() => loadSavedDevPrinter());
  const [printersLoading, setPrintersLoading] = useState(false);
  const [confirmAutoPrint, setConfirmAutoPrint] = useState(false);
  const [printerSettingsOpen, setPrinterSettingsOpen] = useState(false);
  const [, setPrefsTick] = useState(0);
  const [idVisOpen, setIdVisOpen] = useState(false);
  const [idVisDraft, setIdVisDraft] = useState<TresorIdentityVisibilityMap>(
    defaultTresorIdentityVisibility,
  );
  const [idVisBusy, setIdVisBusy] = useState(false);

  const IDENTITY_SLICE_ROWS: { key: TresorIdentityReportKey; labelKey: string }[] = [
    { key: 'r1', labelKey: 'tresor.reportR1' },
    { key: 'r2', labelKey: 'tresor.reportR2' },
    { key: 'r4', labelKey: 'tresor.reportR4' },
    { key: 'r4Bank', labelKey: 'tresor.reportR4Bank' },
    { key: 'r5', labelKey: 'tresor.reportR5' },
    { key: 'r6', labelKey: 'tresor.reportR6' },
    { key: 'r3Cnas', labelKey: 'tresor.reportR3Cnas' },
    { key: 'r3CnasDetail', labelKey: 'tresor.reportR3CnasDetail' },
    { key: 'r3CosGlobal', labelKey: 'tresor.reportR3CosGlobal' },
    { key: 'r3Cos', labelKey: 'tresor.reportR3Cos' },
  ];
  const IDENTITY_GROUP7_ROWS: { key: TresorIdentityReportKey; labelKey: string }[] = [
    { key: 'cnas14100', labelKey: 'tresor.cnas14100' },
    { key: 'cnas25Sanad', labelKey: 'tresor.cnas25Sanad' },
    { key: 'cnas25Bayan', labelKey: 'tresor.cnas25Bayan' },
    { key: 'hawalaTable', labelKey: 'tresor.hawalaTable' },
  ];

  async function openIdentitySettings() {
    if (!canEditIdentitySettings) return;
    const meta = await loadTresorMeta();
    setIdVisDraft({ ...meta.identity_visibility });
    setIdVisOpen(true);
  }

  async function saveIdentitySettings() {
    if (!canEditIdentitySettings) return;
    setIdVisBusy(true);
    try {
      await saveTresorIdentityVisibility(idVisDraft);
      setIdVisOpen(false);
      setMsg(t('tresor.identitySettingsSaved'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setIdVisBusy(false);
    }
  }
  const [autoPrintSummary, setAutoPrintSummary] = useState('');
  const [specialPrinter, setSpecialPrinter] = useState(() => loadSavedDevSpecialPrinter());
  const [autoPrintByPaper, setAutoPrintByPaper] = useState(false);
  const [autoUseSavedCopies, setAutoUseSavedCopies] = useState(() => loadAutoUseSavedCopies());
  const [previewUseSavedCopies, setPreviewUseSavedCopies] = useState(() =>
    loadPreviewUseSavedCopies(),
  );

  const selectedRun = useMemo(() => {
    const [ys, ms] = runKey.split('-');
    const year = Number(ys);
    const month = Number(ms);
    if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
    return { year, month };
  }, [runKey]);

  useEffect(() => {
    void (async () => {
      const list = await listPayrollRuns();
      setRuns(list);
      const def = pickDefaultPayrollRun(list);
      if (def) {
        setRunKey(`${def.year}-${def.month}`);
      }
    })();
  }, []);

  useEffect(() => {
    const added = loadAddedPrinters();
    if (added.length > 0) {
      setPrinters(added);
      setPrinter((prev) => (prev && added.includes(prev) ? prev : (added[0] ?? prev)));
      setPrintersLoading(false);
      return;
    }
    let cancelled = false;
    setPrintersLoading(true);
    void (async () => {
      try {
        const list = await listSystemPrinters();
        if (cancelled) return;
        setPrinters(list);
        setPrinter((prev) => {
          if (prev && list.includes(prev)) return prev;
          return list[0] ?? prev;
        });
      } catch {
        if (!cancelled) setPrinters([]);
      } finally {
        if (!cancelled) setPrintersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedRun) {
      setSlices([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const savedP = loadTresorPrintParams();
      if (!savedP?.mandatNo) {
        const hawala = await loadTresorHawala(selectedRun.year);
        if (cancelled) return;
        setMandatNo(padTresorMandatNo(hawala.next));
      }

      const res = await previewTresorSlices(selectedRun.year, selectedRun.month);
      if (cancelled) return;
      if (!res.ok) {
        setSlices([]);
        setSelected({});
        setMsg(t(res.messageKey ?? 'tresor.noRun'));
        setMsgTone('error');
        return;
      }
      setSlices(res.slices);
      const saved = loadTresorDossierSelection();
      // Kind / channel filters were removed from the UI: always use all items.
      void saved;
      const kinds = { ...DEFAULT_KIND_FILTER };
      const channels = { ...DEFAULT_CHANNEL_FILTER };
      setKindFilter(kinds);
      setChannelFilter(channels);
      if (saved?.sliceIds?.length) {
        const keep = new Set(saved.sliceIds);
        const next: Record<string, boolean> = {};
        for (const s of res.slices) next[s.id] = keep.has(s.id);
        setSelected(next);
      } else {
        setSelected(
          selectionFromFilters(
            res.slices.map((s) => s.id),
            kinds,
            channels,
          ),
        );
      }
      setMsg(
        res.slices.length
          ? t('tresor.slicesFound', { count: res.slices.length })
          : t('tresor.noSlices'),
      );
      setMsgTone(res.slices.length ? 'ok' : 'error');
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRun, t]);

  useEffect(() => {
    if (slices.length === 0 && Object.keys(selected).length === 0) return;
    saveTresorDossierSelection({
      sliceIds: Object.entries(selected)
        .filter(([, on]) => on)
        .map(([id]) => id),
      kinds: kindFilter,
      channels: channelFilter,
      reports,
      group7: {
        includeCnas14100,
        includeCnas25Sanad,
        includeCnas25Bayan,
        includeHawalaTable,
      },
    });
  }, [
    selected,
    kindFilter,
    channelFilter,
    reports,
    includeCnas14100,
    includeCnas25Sanad,
    includeCnas25Bayan,
    includeHawalaTable,
    slices.length,
  ]);

  function toggleSlice(id: string) {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function selectedSliceIds(): string[] {
    return slices.filter((s) => selected[s.id]).map((s) => s.id);
  }

  function dossierOptions(extra?: {
    hawalaTableOnly?: boolean;
    reports?: Required<TresorSliceReportFlags>;
    includeHawalaTable?: boolean;
    includeCnas14100?: boolean;
    includeCnas25Sanad?: boolean;
    includeCnas25Bayan?: boolean;
  }): TresorDossierOptions | null {
    if (!selectedRun) return null;
    return {
      year: selectedRun.year,
      month: selectedRun.month,
      mandatNoStart: mandatNo,
      mandatDate,
      incrementPerSlice: true,
      locale,
      sliceIds: selectedSliceIds(),
      reports,
      includeHawalaTable,
      includeCnas14100,
      includeCnas25Sanad,
      includeCnas25Bayan,
      ...extra,
    };
  }

  /**
   * Validate slice/reports/group-7 selection. Group-7 alone is allowed
   * (hawalaTableOnly) — same rules for print, save, and auto-print.
   */
  function prepareDossierOpts(scope: PrintScope = 'all'):
    | { ok: true; opts: TresorDossierOptions }
    | { ok: false; messageKey: string } {
    const scoped = applyPrintScope(reports, scope);
    const g7Hawala = includeHawalaTable && matchesPrintScope('tresorHawalaTable', scope);
    const g7Cnas14100 = includeCnas14100 && matchesPrintScope('tresorCnas14100', scope);
    const g7Cnas25Sanad = includeCnas25Sanad && matchesPrintScope('tresorCnas25Sanad', scope);
    const g7Cnas25Bayan = includeCnas25Bayan && matchesPrintScope('tresorCnas25Bayan', scope);
    const opts = dossierOptions({
      reports: scoped,
      includeHawalaTable: g7Hawala,
      includeCnas14100: g7Cnas14100,
      includeCnas25Sanad: g7Cnas25Sanad,
      includeCnas25Bayan: g7Cnas25Bayan,
    });
    if (!opts) return { ok: false, messageKey: 'tresor.noRun' };
    const hasSlice = (opts.sliceIds?.length ?? 0) > 0;
    const hasReports = anySliceReportSelected(scoped);
    const hasG7 = g7Hawala || g7Cnas14100 || g7Cnas25Sanad || g7Cnas25Bayan;
    if ((!hasSlice || !hasReports) && !hasG7) {
      return {
        ok: false,
        messageKey:
          hasSlice && !hasReports
            ? 'tresor.noneReportSelected'
            : 'tresor.noneSelected',
      };
    }
    if ((!hasSlice || !hasReports) && hasG7) {
      opts.hawalaTableOnly = true;
    }
    return { ok: true, opts };
  }

  async function printPack() {
    if (!selectedRun) return;
    const prepared = prepareDossierOpts();
    if (!prepared.ok) {
      setMsg(t(prepared.messageKey));
      setMsgTone('error');
      return;
    }
    const opts = prepared.opts;
    setBusy(true);
    setMsg('');
    try {
      savePrintLocale(locale);
      saveTresorPrintParams({ mandatNo, mandatDate });
      const res = await runTresorDossier(opts);
      setMsg(
        t(res.messageKey, res.messageParams as Record<string, string | number>),
      );
      setMsgTone(res.tone);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  function buildAutoPrintSummary(byPaper: boolean): string {
    const fr = locale === 'fr';
    const lines: string[] = [];
    if (byPaper) {
      lines.push(`${t('tresor.devPrinterA4')}: ${printer.trim()}`);
      lines.push(`${t('tresor.devPrinterSpecial')}: ${specialPrinter.trim()}`);
    } else {
      lines.push(`${t('tresor.devPrinter')}: ${printer.trim()}`);
    }

    const chosen = slices.filter((s) => selected[s.id]);
    if (chosen.length > 0) {
      const names = chosen
        .map((s) => (fr ? s.label_fr : s.label_ar) || s.id)
        .join(fr ? ', ' : '، ');
      lines.push(
        t('tresor.autoPrintConfirmSlices', { count: chosen.length, names }),
      );
    } else {
      lines.push(t('tresor.autoPrintConfirmNoSlices'));
    }

    const scopedReports = applyPrintScope(reports, printScope);
    const reportNames = REPORT_KEYS.filter((r) => scopedReports[r.key]).map((r) =>
      t(r.labelKey),
    );
    if (reportNames.length > 0) {
      lines.push(
        t('tresor.autoPrintConfirmReports', {
          names: reportNames.join(fr ? ', ' : '، '),
        }),
      );
    } else {
      lines.push(t('tresor.autoPrintConfirmNoReports'));
    }

    const g7: string[] = [];
    if (includeCnas14100 && matchesPrintScope('tresorCnas14100', printScope)) {
      g7.push(t('tresor.cnas14100'));
    }
    if (includeCnas25Sanad && matchesPrintScope('tresorCnas25Sanad', printScope)) {
      g7.push(t('tresor.cnas25Sanad'));
    }
    if (includeCnas25Bayan && matchesPrintScope('tresorCnas25Bayan', printScope)) {
      g7.push(t('tresor.cnas25Bayan'));
    }
    if (includeHawalaTable && matchesPrintScope('tresorHawalaTable', printScope)) {
      g7.push(t('tresor.hawalaTable'));
    }
    if (g7.length > 0) {
      lines.push(
        t('tresor.autoPrintConfirmGroup7', {
          names: g7.join(fr ? ', ' : '، '),
        }),
      );
    }

    lines.push(t('tresor.autoPrintConfirmAsk'));
    return lines.join('\n');
  }

  /** Validate selection + printer, then ask confirm — only selected items will print. */
  function requestAutoPrint(byPaper = false) {
    if (!selectedRun) return;
    const prepared = prepareDossierOpts(printScope);
    if (!prepared.ok) {
      setMsg(t(prepared.messageKey));
      setMsgTone('error');
      return;
    }
    if (!printer.trim() || (byPaper && !specialPrinter.trim())) {
      setMsg(t('tresor.autoPrintNeedPrinter'));
      setMsgTone('error');
      return;
    }
    setAutoPrintByPaper(byPaper);
    setAutoPrintSummary(buildAutoPrintSummary(byPaper));
    setConfirmAutoPrint(true);
  }

  async function autoPrintAll() {
    if (!selectedRun) return;
    const prepared = prepareDossierOpts(printScope);
    if (!prepared.ok) {
      setMsg(t(prepared.messageKey));
      setMsgTone('error');
      return;
    }
    const opts = prepared.opts;
    if (!printer.trim() || (autoPrintByPaper && !specialPrinter.trim())) {
      setMsg(t('tresor.autoPrintNeedPrinter'));
      setMsgTone('error');
      return;
    }
    setBusy(true);
    setMsg(t('tresor.autoPrinting'));
    setMsgTone('ok');
    try {
      savePrintLocale(locale);
      saveDevPrinter(printer);
      if (autoPrintByPaper) saveDevSpecialPrinter(specialPrinter);
      const res = await autoPrintTresorDossier(
        opts,
        printer,
        (p) => {
          if (p.phase === 'prepare') {
            setMsg(t('tresor.autoPrintPreparing'));
          } else if (p.phase === 'print') {
            setMsg(
              t('tresor.autoPrintProgress', {
                current: p.current,
                total: p.total,
                file: p.fileName ?? '',
                copies: p.copies ?? 1,
              }),
            );
          }
        },
        autoPrintByPaper ? specialPrinter : undefined,
      );
      setMsg(
        t(res.messageKey, res.messageParams as Record<string, string | number>),
      );
      setMsgTone(res.tone);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  async function saveFolder() {
    if (!selectedRun) return;
    const prepared = prepareDossierOpts();
    if (!prepared.ok) {
      setMsg(t(prepared.messageKey));
      setMsgTone('error');
      return;
    }
    const opts = prepared.opts;
    setBusy(true);
    setMsg(t('tresor.exporting'));
    setMsgTone('ok');
    try {
      savePrintLocale(locale);
      const res = await exportTresorDossierFolder(opts, {
        makePdf: true,
        onProgress: (p) => {
          if (p.phase === 'prepare') {
            setMsg(t('tresor.exportPreparing'));
          } else if (p.phase === 'write') {
            setMsg(
              t('tresor.exportProgress', {
                current: p.current,
                total: p.total,
                file: p.fileName ?? '',
              }),
            );
          }
        },
      });
      setMsg(
        t(res.messageKey, res.messageParams as Record<string, string | number>),
      );
      setMsgTone(res.tone);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  async function exportTxtFolder() {
    if (!selectedRun) return;
    if (slices.length === 0) {
      setMsg(t('tresor.txtExportEmpty'));
      setMsgTone('error');
      return;
    }
    setBusy(true);
    setMsg(t('tresor.txtExporting'));
    setMsgTone('ok');
    try {
      saveTresorPrintParams({
        mandatNo: mandatNo.trim() || '001',
        mandatDate: mandatDate.trim() || todayDdMmYyyy(),
      });
      const res = await exportTresorTxtFolder({
        year: selectedRun.year,
        month: selectedRun.month,
        mandatNoStart: mandatNo.trim() || '001',
        incrementPerSlice: true,
      });
      setMsg(
        t(res.messageKey, res.messageParams as Record<string, string | number>),
      );
      setMsgTone(res.tone);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  const uiLocale = (i18n.language?.startsWith('fr') ? 'fr' : 'ar') as 'ar' | 'fr';

  const summarySliceCount = slices.filter((s) => selected[s.id]).length;
  const scopedForSummary = applyPrintScope(reports, printScope);
  const summaryReportCount =
    summarySliceCount > 0 ? REPORT_KEYS.filter((r) => scopedForSummary[r.key]).length : 0;
  const summaryGroup7Count = (
    [
      [includeCnas14100, 'tresorCnas14100'],
      [includeCnas25Sanad, 'tresorCnas25Sanad'],
      [includeCnas25Bayan, 'tresorCnas25Bayan'],
      [includeHawalaTable, 'tresorHawalaTable'],
    ] as const
  ).filter(([on, kind]) => on && matchesPrintScope(kind, printScope)).length;

  const hasAnySelection =
    (summarySliceCount > 0 && anySliceReportSelected(reports)) ||
    includeCnas14100 ||
    includeCnas25Sanad ||
    includeCnas25Bayan ||
    includeHawalaTable;
  function startAutoPrint() {
    const special = specialPrinter.trim();
    requestAutoPrint(Boolean(special) && special !== printer.trim());
  }

  return (
    <PageFrame
      title={t('tresor.pageTitle')}
      subtitle={t('tresor.pageSubtitle')}
      command={
        <CommandBar>
          {isDetailWindow() ? (
            <Button icon={Icons.cancel} variant="ghost" onClick={() => void closeCurrentDetailWindow()}>
              {t('common.closeWindow')}
            </Button>
          ) : (
            <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'payroll' })}>
              {t('menu.openPayroll')}
            </Button>
          )}
          <CommandSep />
          <Button icon={Icons.print}
            variant="secondary"
            disabled={busy}
            onClick={() => setPrinterSettingsOpen(true)}
          >
            {uiLocale === 'fr' ? 'Imprimantes & papier' : 'إعدادات الطابعات والورق'}
          </Button>
          {canEditIdentitySettings ? (
            <Button icon={Icons.settings}
              variant="secondary"
              disabled={busy}
              onClick={() => void openIdentitySettings()}
            >
              {t('tresor.identitySettings')}
            </Button>
          ) : null}
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
        <section className={CARD}>
          <StepHeader n={1} title={t('tresor.stepMonthTitle')} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('tresor.month')}</span>
              <ToolbarSelect
                value={runKey}
                onChange={(e) => setRunKey(e.target.value)}
              >
                {runs.length === 0 ? (
                  <option value="">{t('tresor.noRun')}</option>
                ) : (
                  runs.map((r) => (
                    <option key={r.id} value={`${r.year}-${r.month}`}>
                      {String(r.month).padStart(2, '0')}/{r.year}
                    </option>
                  ))
                )}
              </ToolbarSelect>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('tresor.mandatNo')}</span>
              <TextField
                value={mandatNo}
                onChange={(e) => {
                  const v = e.target.value;
                  setMandatNo(v);
                  saveTresorPrintParams({ mandatNo: v, mandatDate });
                }}
                dir="ltr"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('tresor.mandatDate')}</span>
              <TextField
                value={mandatDate}
                onChange={(e) => setMandatDate(e.target.value)}
                dir="ltr"
                placeholder="JJ/MM/AAAA"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{t('tresor.printLocale')}</span>
              <ToolbarSelect
                value={locale}
                onChange={(e) => setLocale(e.target.value as DocumentLocale)}
              >
                <option value="ar">العربية</option>
                <option value="fr">Français</option>
              </ToolbarSelect>
            </label>
          </div>
        </section>

        <section className={CARD}>
          <StepHeader n={2} title={t('tresor.stepWhatTitle')} hint={t('tresor.stepWhatHint')} />
          <div className="flex flex-col gap-3">
        <div className={SUB_CARD}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-navy">{t('tresor.slicesTitle')}</h3>
            {slices.length > 0 && (
              <span className="inline-flex items-center rounded-sm border border-strong bg-desk-chrome px-2 py-0.5 text-[12px] font-semibold tabular-nums text-navy">
                {slices.filter((s) => selected[s.id]).length} / {slices.length}
              </span>
            )}
          </div>
          {slices.length === 0 ? (
            <p className="text-ink-muted">{t('tresor.noSlices')}</p>
          ) : (
            <>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2">
                {slices.map((s) => {
                  const isOn = !!selected[s.id];
                  return (
                    <label
                      key={s.id}
                      title={uiLocale === 'fr' ? s.label_fr : s.label_ar}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-sm border px-3 py-2 transition-colors ${
                        isOn
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-desk bg-desk-raised hover:bg-[var(--control-hover)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                          checked={isOn}
                          onChange={() => toggleSlice(s.id)}
                        />
                        <span className={`leading-snug text-[13px] ${isOn ? 'font-semibold text-navy' : 'font-medium text-ink'}`}>
                          {shortSliceLabel(s.slice, uiLocale)}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-sm border border-desk bg-desk-raised px-2 py-0.5 text-[12px] font-semibold tabular-nums text-ink-secondary">
                        {t('tresor.headcount', { count: s.headcount })}
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className={SUB_CARD}>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-navy">{t('tresor.reportsTitle')}</h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  icon={Icons.selectAll}
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    setReports({
                      ...DEFAULT_TRESOR_REPORTS,
                      includeR3CnasDetail: showCnasDetailReport()
                        ? DEFAULT_TRESOR_REPORTS.includeR3CnasDetail
                        : false,
                    })
                  }
                >
                  {t('tresor.reportsAll')}
                </Button>
                <Button
                  icon={Icons.selectNone}
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    setReports({
                      includeR1: false,
                      includeR2: false,
                      includeR4: false,
                      includeR4Bank: false,
                      includeR5: false,
                      includeR6: false,
                      includeR3Cnas: false,
                      includeR3CnasDetail: false,
                      includeR3CosGlobal: false,
                      includeR3Cos: false,
                      includeRIrg: false,
                    })
                  }
                >
                  {t('tresor.reportsNone')}
                </Button>
              </div>
            </div>
            <p className="mb-2 text-[12px] text-ink-muted">{t('tresor.reportsHint')}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
              {REPORT_KEYS.map(({ key, labelKey, paperKind }) => {
                const isOn = !!reports[key];
                const specialTag = specialPaperTag(paperKind);
                const copyCount = autoUseSavedCopies ? getCopiesForKind(paperKind) : 1;
                const copyBadge = copyCount > 1;
                return (
                  <label
                    key={key}
                    className={`relative flex cursor-pointer items-center gap-2 rounded-sm border px-2.5 py-1.5 text-[13px] transition-colors ${
                      isOn
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-navy'
                        : 'border-desk bg-desk-raised text-ink hover:bg-[var(--control-hover)]'
                    }`}
                  >
                    {copyBadge ? (
                      <ReportCopyBadge
                        count={copyCount}
                        label={t('tresor.reportCopyBadge', { count: copyCount })}
                      />
                    ) : null}
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
                      checked={isOn}
                      onChange={(e) =>
                        setReports((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                    />
                    <span className="min-w-0 flex-1 leading-snug">{t(labelKey)}</span>
                    {specialTag ? (
                      <span
                        className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-amber-500/60 bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900"
                        title={
                          i18n.language === 'fr'
                            ? `Papier spécial (${specialTag})`
                            : `ورق خاص (${specialTag})`
                        }
                      >
                        {specialTag}
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
        </div>

        <div className={SUB_CARD}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-navy">{t('tresor.group7Title')}</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                icon={Icons.selectAll}
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setIncludeCnas14100(true);
                  setIncludeCnas25Sanad(true);
                  setIncludeCnas25Bayan(true);
                  setIncludeHawalaTable(true);
                }}
              >
                {t('tresor.group7All')}
              </Button>
              <Button
                icon={Icons.selectNone}
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setIncludeCnas14100(false);
                  setIncludeCnas25Sanad(false);
                  setIncludeCnas25Bayan(false);
                  setIncludeHawalaTable(false);
                }}
              >
                {t('tresor.group7None')}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
            {(
              [
                [includeCnas14100, setIncludeCnas14100, 'tresor.cnas14100', 'tresorCnas14100'],
                [includeCnas25Sanad, setIncludeCnas25Sanad, 'tresor.cnas25Sanad', 'tresorCnas25Sanad'],
                [includeCnas25Bayan, setIncludeCnas25Bayan, 'tresor.cnas25Bayan', 'tresorCnas25Bayan'],
                [includeHawalaTable, setIncludeHawalaTable, 'tresor.hawalaTable', 'tresorHawalaTable'],
              ] as const
            ).map(([checked, setChecked, labelKey, paperKind]) => {
              const specialTag = specialPaperTag(paperKind);
              const copyCount = autoUseSavedCopies ? getCopiesForKind(paperKind) : 1;
              const copyBadge = copyCount > 1;
              return (
                <label
                  key={labelKey}
                  title={t(labelKey)}
                  className={`relative flex cursor-pointer items-center gap-2 rounded-sm border px-2.5 py-1.5 text-[13px] transition-colors ${
                    checked
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-navy'
                      : 'border-desk bg-desk-raised text-ink hover:bg-[var(--control-hover)]'
                  }`}
                >
                  {copyBadge ? (
                    <ReportCopyBadge
                      count={copyCount}
                      label={t('tresor.reportCopyBadge', { count: copyCount })}
                    />
                  ) : null}
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  <span className="min-w-0 flex-1 leading-snug">{t(labelKey)}</span>
                  {specialTag ? (
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-amber-500/60 bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900"
                      title={
                        i18n.language === 'fr'
                          ? `Papier spécial (${specialTag})`
                          : `ورق خاص (${specialTag})`
                      }
                    >
                      {specialTag}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        </div>
          </div>
        </section>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0">
          <TresorPrintActionsPanel
            busy={busy}
            hasRun={Boolean(selectedRun)}
            printers={printers}
            printersLoading={printersLoading}
            printer={printer}
            onPrinterChange={(name) => {
              setPrinter(name);
              saveDevPrinter(name);
            }}
            specialPrinter={specialPrinter}
            onSpecialPrinterChange={(name) => {
              setSpecialPrinter(name);
              saveDevSpecialPrinter(name);
            }}
            printScope={printScope}
            onPrintScopeChange={setPrintScope}
            sliceCount={summarySliceCount}
            reportCount={summaryReportCount}
            group7Count={summaryGroup7Count}
            hasAnySelection={hasAnySelection}
            previewUseSavedCopies={previewUseSavedCopies}
            onPreviewUseSavedCopiesChange={(on) => {
              setPreviewUseSavedCopies(on);
              savePreviewUseSavedCopies(on);
            }}
            autoUseSavedCopies={autoUseSavedCopies}
            onAutoUseSavedCopiesChange={(on) => {
              setAutoUseSavedCopies(on);
              saveAutoUseSavedCopies(on);
            }}
            onPreview={() => void printPack()}
            onSave={() => void saveFolder()}
            onAutoPrint={startAutoPrint}
          />
          <section className={CARD}>
            <div className="mb-1.5 flex items-center gap-1.5 text-[14px] font-bold text-navy">
              <Icons.export size={16} aria-hidden />
              <span>{t('tresor.txtExportTitle')}</span>
            </div>
            <p className="mb-2.5 text-[12.5px] leading-snug text-ink-secondary">
              {t('tresor.txtExportHint')}
            </p>
            <button
              type="button"
              disabled={busy || !selectedRun || slices.length === 0}
              onClick={() => void exportTxtFolder()}
              className="btn btn-secondary inline-flex h-9 w-full items-center justify-center gap-2 !text-[13.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Icons.folder size={16} aria-hidden />
              {busy ? t('tresor.txtExporting') : t('tresor.txtExportBtn')}
            </button>
          </section>
        </div>
        </div>
      </div>
      <Dialog
        open={idVisOpen && canEditIdentitySettings}
        title={t('tresor.identitySettingsTitle')}
        wide
        onClose={() => {
          if (!idVisBusy) setIdVisOpen(false);
        }}
        footer={
          <>
            <Button
              icon={Icons.cancel}
              variant="secondary"
              disabled={idVisBusy}
              onClick={() => setIdVisOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              icon={Icons.save}
              variant="primary"
              disabled={idVisBusy}
              onClick={() => void saveIdentitySettings()}
            >
              {idVisBusy ? t('common.loading') : t('common.save')}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-xs text-ink-muted">{t('tresor.identitySettingsHint')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { title: t('tresor.reportsTitle'), rows: IDENTITY_SLICE_ROWS },
            { title: t('tresor.group7Title'), rows: IDENTITY_GROUP7_ROWS },
          ].map((section) => (
            <div key={section.title} className="rounded-sm border border-subtle bg-desk p-2.5">
              <div className="mb-2 text-xs font-semibold text-navy">{section.title}</div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-strong text-ink-secondary">
                    <th className="py-1 text-start font-semibold">{t('tresor.identityColReport')}</th>
                    <th className="w-12 py-1 text-center font-semibold">RIT</th>
                    <th className="w-12 py-1 text-center font-semibold">NIF</th>
                  </tr>
                </thead>
                <tbody>
                  {section.rows.map(({ key, labelKey }) => {
                    const row = idVisDraft[key] ?? { show_rit: true, show_nif: true };
                    return (
                      <tr key={key} className="border-b border-subtle last:border-b-0">
                        <td className="py-1 text-ink">{t(labelKey)}</td>
                        <td className="py-1 text-center">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 accent-[var(--accent)]"
                            checked={row.show_rit}
                            onChange={(e) =>
                              setIdVisDraft((prev) => ({
                                ...prev,
                                [key]: { ...row, show_rit: e.target.checked },
                              }))
                            }
                          />
                        </td>
                        <td className="py-1 text-center">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 accent-[var(--accent)]"
                            checked={row.show_nif}
                            onChange={(e) =>
                              setIdVisDraft((prev) => ({
                                ...prev,
                                [key]: { ...row, show_nif: e.target.checked },
                              }))
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </Dialog>
      <Dialog
        open={printerSettingsOpen}
        title={uiLocale === 'fr' ? 'Imprimantes et papier — Dossier Trésor' : 'إعدادات الطابعات والورق — ملف الخزينة'}
        wide
        onClose={() => {
          setPrinterSettingsOpen(false);
          const added = loadAddedPrinters();
          if (added.length > 0) {
            setPrinters(added);
            setPrinter((prev) => (prev && added.includes(prev) ? prev : (added[0] ?? prev)));
          }
          setPrefsTick((n) => n + 1);
        }}
        footer={
          <Button
            icon={Icons.cancel}
            variant="secondary"
            onClick={() => {
              setPrinterSettingsOpen(false);
              const added = loadAddedPrinters();
              if (added.length > 0) {
                setPrinters(added);
                setPrinter((prev) => (prev && added.includes(prev) ? prev : (added[0] ?? prev)));
              }
              setPrefsTick((n) => n + 1);
            }}
          >
            {t('common.close')}
          </Button>
        }
      >
        <PrinterPrefsPanel
          embedded
          dossierOnly
          onSaved={() => {
            const added = loadAddedPrinters();
            if (added.length > 0) {
              setPrinters(added);
              setPrinter((prev) => (prev && added.includes(prev) ? prev : (added[0] ?? prev)));
            }
            setPrefsTick((n) => n + 1);
          }}
        />
      </Dialog>
      <ConfirmDialog
        open={confirmAutoPrint}
        title={t('tresor.autoPrintConfirmTitle')}
        message={(() => {
          const fr = uiLocale === 'fr';
          const chosenSlices = slices.filter((s) => selected[s.id]);
          const scopedReports = applyPrintScope(reports, printScope);
          const chosenReports = REPORT_KEYS.filter((r) => scopedReports[r.key]);
          const g7List: Array<{ name: string; kind: string }> = [];
          if (includeCnas14100 && matchesPrintScope('tresorCnas14100', printScope)) {
            g7List.push({ name: t('tresor.cnas14100'), kind: 'tresorCnas14100' });
          }
          if (includeCnas25Sanad && matchesPrintScope('tresorCnas25Sanad', printScope)) {
            g7List.push({ name: t('tresor.cnas25Sanad'), kind: 'tresorCnas25Sanad' });
          }
          if (includeCnas25Bayan && matchesPrintScope('tresorCnas25Bayan', printScope)) {
            g7List.push({ name: t('tresor.cnas25Bayan'), kind: 'tresorCnas25Bayan' });
          }
          if (includeHawalaTable && matchesPrintScope('tresorHawalaTable', printScope)) {
            g7List.push({ name: t('tresor.hawalaTable'), kind: 'tresorHawalaTable' });
          }
          const copyTotal = estimateAutoPrintCopies({
            sliceCount: chosenSlices.length,
            reports: scopedReports,
            includeCnas14100: includeCnas14100 && matchesPrintScope('tresorCnas14100', printScope),
            includeCnas25Sanad:
              includeCnas25Sanad && matchesPrintScope('tresorCnas25Sanad', printScope),
            includeCnas25Bayan:
              includeCnas25Bayan && matchesPrintScope('tresorCnas25Bayan', printScope),
            includeHawalaTable:
              includeHawalaTable && matchesPrintScope('tresorHawalaTable', printScope),
            hawalaTableOnly: chosenSlices.length === 0 || chosenReports.length === 0,
            useSaved: autoUseSavedCopies,
          });
          const cnasBoth =
            chosenReports.some((r) => r.key === 'includeR3Cnas') &&
            chosenReports.some((r) => r.key === 'includeR3CnasDetail');
          const copyMark = (kind: string) => {
            const n =
              cnasBoth && (kind === 'cnas' || kind === 'cnasDetail')
                ? Math.max(
                    autoCopiesForKind('cnas', autoUseSavedCopies),
                    autoCopiesForKind('cnasDetail', autoUseSavedCopies),
                  )
                : autoCopiesForKind(kind, autoUseSavedCopies);
            return ` × ${n}`;
          };
          return (
            <div className="space-y-3 text-[14px] leading-relaxed text-ink">
              <div className="rounded-sm border border-strong bg-desk-chrome p-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-navy">
                    {autoPrintByPaper ? t('tresor.autoPrinterA4') : t('tresor.devPrinter')}:
                  </span>
                  <span className="font-bold text-ink">{printer.trim()}</span>
                </div>
                {autoPrintByPaper ? (
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 border-t border-desk pt-1">
                    <span className="font-semibold text-navy">{t('tresor.autoPrinterSpecial')}:</span>
                    <span className="font-bold text-ink">{specialPrinter.trim()}</span>
                  </div>
                ) : null}
              </div>

              {chosenSlices.length > 0 ? (
                <div>
                  <div className="mb-1 font-bold text-navy">
                    {fr ? `Groupes (${chosenSlices.length})` : `المجموعات (${chosenSlices.length})`}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {chosenSlices.map((s) => (
                      <span
                        key={s.id}
                        className="rounded-sm border border-desk bg-desk-raised px-2 py-0.5 text-[13px] font-medium text-ink"
                      >
                        {shortSliceLabel(s.slice, uiLocale)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {chosenReports.length > 0 ? (
                <div>
                  <div className="mb-1 font-bold text-navy">
                    {fr ? `Rapports (${chosenReports.length})` : `التقارير (${chosenReports.length})`}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {chosenReports.map((r) => (
                      <span
                        key={r.key}
                        className="rounded-sm border border-desk bg-desk-raised px-2 py-0.5 text-[13px] font-medium text-ink"
                      >
                        {t(r.labelKey)}
                        {copyMark(r.paperKind)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {g7List.length > 0 ? (
                <div>
                  <div className="mb-1 font-bold text-navy">
                    {fr ? `Groupe 7 (${g7List.length})` : `المجموعة 7 (${g7List.length})`}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g7List.map((item) => (
                      <span
                        key={item.kind}
                        className="rounded-sm border border-desk bg-desk-raised px-2 py-0.5 text-[13px] font-medium text-ink"
                      >
                        {item.name}
                        {copyMark(item.kind)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <p className="text-[13px] font-semibold text-navy">
                {t('tresor.autoPrintConfirmCopiesTotal', { count: copyTotal })}
              </p>
              <p className="border-t border-strong pt-2 text-[14px] font-bold text-navy">
                {t('tresor.autoPrintConfirmAsk')}
              </p>
            </div>
          );
        })()}
        confirmLabel={t('tresor.actionAutoStart')}
        cancelLabel={t('common.cancel')}
        onCancel={() => {
          setConfirmAutoPrint(false);
          setMsg(t('tresor.autoPrintCancelled'));
          setMsgTone('ok');
        }}
        onConfirm={() => {
          setConfirmAutoPrint(false);
          void autoPrintAll();
        }}
      />
    </PageFrame>
  );
}
