/**
 * Step 3 of the Trésor dossier page:
 * - Direct 1-click Preview and Save buttons at the top (no extra mode step).
 * - Dedicated Auto-Print section below with printer selectors, paper scope chips,
 *   live count tiles, and its own 1-click Start button.
 */
import { useTranslation } from 'react-i18next';
import { Icons, ToolbarSelect } from '../../components/ui';

export type TresorPrintScope = 'all' | 'a4' | 'special';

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

function SummaryStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-sm border border-desk bg-desk-raised px-1 py-1.5 text-center">
      <span className="text-[22px] font-bold leading-none tabular-nums text-navy">{value}</span>
      <span className="mt-1 text-[12px] leading-tight text-ink-secondary">{label}</span>
    </div>
  );
}

export interface TresorPrintActionsPanelProps {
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
  hasAnySelection: boolean;
  previewUseSavedCopies: boolean;
  onPreviewUseSavedCopiesChange: (on: boolean) => void;
  autoUseSavedCopies: boolean;
  onAutoUseSavedCopiesChange: (on: boolean) => void;
  onPreview: () => void;
  onSave: () => void;
  onAutoPrint: () => void;
}

export function TresorPrintActionsPanel(p: TresorPrintActionsPanelProps) {
  const { t } = useTranslation();
  const nothingAutoSelected = p.reportCount === 0 && p.group7Count === 0;
  const previewDisabled = p.busy || !p.hasRun || !p.hasAnySelection;
  const autoDisabled = p.busy || !p.hasRun || nothingAutoSelected || !p.printer.trim();

  return (
    <section className="rounded-sm border-2 border-[var(--accent)] bg-desk-raised p-3 shadow-sm">
      <StepHeader n={3} title={t('tresor.stepHowTitle')} />

      {/* Direct 1-click actions: Preview & Save */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={previewDisabled}
          onClick={p.onPreview}
          className="btn btn-primary inline-flex h-10 w-full items-center justify-center gap-2 !text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Icons.view size={17} aria-hidden />
          {p.busy ? t('tresor.printing') : t('tresor.modePreviewTitle')}
        </button>
        <label className="flex cursor-pointer items-start gap-2 px-0.5 text-[12.5px] leading-snug text-ink">
          <input
            type="checkbox"
            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
            checked={p.previewUseSavedCopies}
            disabled={p.busy}
            onChange={(e) => p.onPreviewUseSavedCopiesChange(e.target.checked)}
          />
          <span>
            <span className="font-semibold">{t('tresor.previewUseSavedCopies')}</span>
            <span className="mt-0.5 block text-[12px] font-normal text-ink-secondary">
              {t('tresor.previewUseSavedCopiesHint')}
            </span>
          </span>
        </label>
        <button
          type="button"
          disabled={previewDisabled}
          onClick={p.onSave}
          className="btn btn-secondary inline-flex h-9 w-full items-center justify-center gap-2 !text-[13.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Icons.folder size={16} aria-hidden />
          {p.busy ? t('tresor.exporting') : t('tresor.modeSaveTitle')}
        </button>
      </div>

      {/* Dedicated Auto-Print section */}
      <div className="mt-3 border-t border-strong pt-3">
        <div className="mb-2 flex items-center gap-1.5 text-[14px] font-bold text-navy">
          <Icons.print size={16} aria-hidden />
          <span>{t('tresor.modeAutoTitle')}</span>
        </div>

        <div className="flex flex-col gap-2 rounded-sm border border-desk bg-desk-chrome p-2.5">
          {p.printers.length === 0 && !p.printersLoading ? (
            <p className="rounded-sm border border-danger/40 bg-danger/5 px-2 py-1.5 text-[12.5px] font-medium text-danger">
              {t('tresor.autoNoPrinters')}
            </p>
          ) : null}
          <label className="flex flex-col gap-1">
            <span className="text-[12.5px] font-semibold text-ink">{t('tresor.autoPrinterA4')}</span>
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
            <span className="text-[12.5px] font-semibold text-ink">{t('tresor.autoPrinterSpecial')}</span>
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

        <div
          className={`mt-2.5 rounded-sm border px-2.5 py-2 text-[13px] ${
            nothingAutoSelected
              ? 'border-amber-500/60 bg-amber-50 text-amber-900'
              : 'border-desk bg-desk-chrome text-ink'
          }`}
        >
          <div className="mb-1.5 font-semibold">{t('tresor.summaryTitle')}</div>
          <div
            role="radiogroup"
            aria-label={t('tresor.autoScopeLabel')}
            className="mb-2 grid grid-cols-3 gap-1"
          >
            {(
              [
                ['all', t('tresor.autoScopeAllShort', { defaultValue: 'الكل' })],
                ['a4', t('tresor.autoScopeA4Short', { defaultValue: 'A4 فقط' })],
                ['special', t('tresor.autoScopeSpecialShort', { defaultValue: '15×11 / A3' })],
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
          {nothingAutoSelected ? (
            <div>{t('tresor.summaryEmpty')}</div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              <SummaryStat value={p.sliceCount} label={t('tresor.summarySlices')} />
              <SummaryStat value={p.reportCount} label={t('tresor.summaryReports')} />
              <SummaryStat value={p.group7Count} label={t('tresor.summaryGroup7')} />
            </div>
          )}
        </div>

        <div
          className={`mt-2.5 rounded-sm border-2 px-2.5 py-2 ${
            p.autoUseSavedCopies
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
              : 'border-strong bg-desk-chrome'
          }`}
        >
          <label className="flex cursor-pointer items-start gap-2 text-[13px] leading-snug text-ink">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
              checked={p.autoUseSavedCopies}
              disabled={p.busy}
              onChange={(e) => p.onAutoUseSavedCopiesChange(e.target.checked)}
            />
            <span className="min-w-0">
              <span className="block font-bold text-navy">{t('tresor.autoUseSavedCopies')}</span>
              <span className="mt-0.5 block text-[12px] font-medium text-ink">
                {p.autoUseSavedCopies
                  ? t('tresor.autoCopiesNowSaved')
                  : t('tresor.autoCopiesNowOne')}
              </span>
            </span>
          </label>
        </div>

        <button
          type="button"
          disabled={autoDisabled}
          onClick={p.onAutoPrint}
          className="btn btn-primary mt-1.5 inline-flex h-10 w-full items-center justify-center gap-2 !text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Icons.print size={17} aria-hidden />
          {p.busy ? t('tresor.autoPrinting') : t('tresor.actionAutoStart')}
        </button>
      </div>
    </section>
  );
}
