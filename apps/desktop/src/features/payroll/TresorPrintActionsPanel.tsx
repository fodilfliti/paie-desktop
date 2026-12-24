/**
 * Step 3 of the Trésor dossier page: one big choice (auto print / preview then print / save),
 * only the settings that choice needs, and one big start button. Built for occasional users:
 * large targets, plain words, no hidden modes.
 */
import { useTranslation } from 'react-i18next';
import { Icons, ToolbarSelect, type LucideIcon } from '../../components/ui';

export type TresorActionMode = 'auto' | 'preview' | 'save';
export type TresorPrintScope = 'all' | 'a4' | 'special';

const MODE_KEY = 'ojor.tresor.actionMode';

export function loadTresorActionMode(): TresorActionMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v === 'auto' || v === 'preview' || v === 'save') return v;
  } catch {
    /* ignore */
  }
  return 'preview';
}

export function saveTresorActionMode(mode: TresorActionMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function StepBadge({ n }: { n: number }) {
  return (
    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[13px] font-bold text-white">
      {n}
    </span>
  );
}

export function StepHeader({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="mb-2.5">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-navy">
        <StepBadge n={n} />
        {title}
      </h2>
      {hint ? <p className="mt-1 text-[12.5px] leading-snug text-ink-secondary">{hint}</p> : null}
    </div>
  );
}

interface ModeTileProps {
  icon: LucideIcon;
  title: string;
  desc: string;
  on: boolean;
  disabled: boolean;
  onSelect: () => void;
}

function ModeTile({ icon: Icon, title, desc, on, disabled, onSelect }: ModeTileProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onSelect}
      className={`flex w-full items-center gap-3 rounded-md border-2 px-3 py-2.5 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        on
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-desk bg-desk-raised hover:bg-[var(--control-hover)]'
      }`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
          on ? 'bg-[var(--accent)] text-white' : 'bg-desk-chrome text-navy'
        }`}
      >
        <Icon size={20} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-bold text-navy">{title}</span>
        <span className="block text-[12.5px] leading-snug text-ink-secondary">{desc}</span>
      </span>
      <span
        aria-hidden
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          on ? 'border-[var(--accent)]' : 'border-strong'
        }`}
      >
        {on ? <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" /> : null}
      </span>
    </button>
  );
}

export interface TresorPrintActionsPanelProps {
  mode: TresorActionMode;
  onModeChange: (mode: TresorActionMode) => void;
  busy: boolean;
  hasRun: boolean;
  printers: string[];
  printersLoading: boolean;
  printer: string;
  onPrinterChange: (name: string) => void;
  specialPrinter: string;
  onSpecialPrinterChange: (name: string) => void;
  printScope: TresorPrintScope;
  onPrintScopeChange: (scope: TresorPrintScope) => void;
  sliceCount: number;
  reportCount: number;
  group7Count: number;
  onStart: () => void;
}

function SummaryStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-sm border border-desk bg-desk-raised px-1 py-1.5 text-center">
      <span className="text-[22px] font-bold leading-none tabular-nums text-navy">{value}</span>
      <span className="mt-1 text-[12px] leading-tight text-ink-secondary">{label}</span>
    </div>
  );
}

export function TresorPrintActionsPanel(p: TresorPrintActionsPanelProps) {
  const { t } = useTranslation();
  const nothingSelected = p.reportCount === 0 && p.group7Count === 0;
  const needsPrinter = p.mode === 'auto' && !p.printer.trim();
  const startDisabled = p.busy || !p.hasRun || nothingSelected || needsPrinter;

  const startLabel = p.busy
    ? p.mode === 'save'
      ? t('tresor.exporting')
      : t('tresor.printing')
    : p.mode === 'auto'
      ? t('tresor.actionAutoStart')
      : p.mode === 'preview'
        ? t('tresor.actionPreviewStart')
        : t('tresor.actionSaveStart');
  const StartIcon = p.mode === 'save' ? Icons.folder : p.mode === 'preview' ? Icons.view : Icons.print;

  return (
    <section className="rounded-sm border-2 border-[var(--accent)] bg-desk-raised p-3 shadow-sm">
      <StepHeader n={3} title={t('tresor.stepHowTitle')} hint={t('tresor.stepHowHint')} />

      <div role="radiogroup" aria-label={t('tresor.stepHowTitle')} className="flex flex-col gap-2">
        <ModeTile
          icon={Icons.print}
          title={t('tresor.modeAutoTitle')}
          desc={t('tresor.modeAutoDesc')}
          on={p.mode === 'auto'}
          disabled={p.busy}
          onSelect={() => p.onModeChange('auto')}
        />
        <ModeTile
          icon={Icons.view}
          title={t('tresor.modePreviewTitle')}
          desc={t('tresor.modePreviewDesc')}
          on={p.mode === 'preview'}
          disabled={p.busy}
          onSelect={() => p.onModeChange('preview')}
        />
        <ModeTile
          icon={Icons.folder}
          title={t('tresor.modeSaveTitle')}
          desc={t('tresor.modeSaveDesc')}
          on={p.mode === 'save'}
          disabled={p.busy}
          onSelect={() => p.onModeChange('save')}
        />
      </div>

      {p.mode === 'auto' ? (
        <div className="mt-3 flex flex-col gap-2.5 rounded-sm border border-desk bg-desk-chrome p-2.5">
          {p.printers.length === 0 && !p.printersLoading ? (
            <p className="rounded-sm border border-danger/40 bg-danger/5 px-2 py-1.5 text-[12.5px] font-medium text-danger">
              {t('tresor.autoNoPrinters')}
            </p>
          ) : null}
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-ink">{t('tresor.autoPrinterA4')}</span>
            <ToolbarSelect
              value={p.printer}
              disabled={p.busy || p.printersLoading}
              onChange={(e) => p.onPrinterChange(e.target.value)}
            >
              {p.printers.length === 0 ? (
                <option value="">
                  {p.printersLoading ? t('tresor.devPrintersLoading') : t('tresor.devPrintersEmpty')}
                </option>
              ) : (
                p.printers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))
              )}
            </ToolbarSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-ink">{t('tresor.autoPrinterSpecial')}</span>
            <ToolbarSelect
              value={p.specialPrinter}
              disabled={p.busy || p.printersLoading}
              onChange={(e) => p.onSpecialPrinterChange(e.target.value)}
            >
              <option value="">{t('tresor.autoPrinterSame')}</option>
              {p.printers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </ToolbarSelect>
          </label>
        </div>
      ) : null}

      <div
        className={`mt-3 rounded-sm border px-2.5 py-2 text-[13px] ${
          nothingSelected
            ? 'border-amber-500/60 bg-amber-50 text-amber-900'
            : 'border-desk bg-desk-chrome text-ink'
        }`}
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="font-semibold">{t('tresor.summaryTitle')}</span>
        </div>
        {p.mode === 'auto' ? (
          <div
            role="radiogroup"
            aria-label={t('tresor.autoScopeLabel')}
            className="mb-2 grid grid-cols-3 gap-1"
          >
            {(
              [
                ['all', t('tresor.autoScopeAllShort', { defaultValue: 'الكل' })],
                ['a4', t('tresor.autoScopeA4Short', { defaultValue: 'A4 فقط' })],
                ['special', t('tresor.autoScopeSpecialShort', { defaultValue: 'ورق خاص' })],
              ] as const
            ).map(([scopeKey, label]) => {
              const active = p.printScope === scopeKey;
              return (
                <button
                  key={scopeKey}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={p.busy}
                  onClick={() => p.onPrintScopeChange(scopeKey)}
                  className={`rounded-sm border px-2 py-1.5 text-center text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-strong bg-desk-raised text-ink hover:bg-[var(--control-hover)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ) : null}
        {nothingSelected ? (
          <div>{t('tresor.summaryEmpty')}</div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            <SummaryStat value={p.sliceCount} label={t('tresor.summarySlices')} />
            <SummaryStat value={p.reportCount} label={t('tresor.summaryReports')} />
            <SummaryStat value={p.group7Count} label={t('tresor.summaryGroup7')} />
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={startDisabled}
        onClick={p.onStart}
        className="btn btn-primary mt-3 inline-flex h-14 w-full items-center justify-center gap-2 !text-[19px] font-extrabold tracking-tight disabled:cursor-not-allowed disabled:opacity-60"
      >
        <StartIcon size={24} aria-hidden />
        {startLabel}
      </button>
    </section>
  );
}
