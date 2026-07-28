/**
 * CCP / Trésor fixed-width ASCII virement files.
 * Ground truth: Paie_old etat10_pas.pas Button9/16 + W13_*_TXT samples.
 * Monthly paie only (PRI / Decomptes deferred).
 */

import { paymentChannelOf, type PaymentChannel } from './paymentChannel';

export type BankAsciiChannel = PaymentChannel;

/** Legacy Paie_old debit accounts (20 chars). */
export const DEFAULT_CCP_DEBIT = '00799999000030001239';
export const DEFAULT_TRESOR_DEBIT = '00813001681111300104';
/** Paie_old BANQUE uses same debit header as Trésor. */
export const DEFAULT_BANKS_DEBIT = DEFAULT_TRESOR_DEBIT;
export const DEFAULT_ORDONNATEUR_CODE = '107413';

export const EXPORT_SETTING_KEYS = {
  ccpDebit: 'export.ccp_debit',
  tresorDebit: 'export.tresor_debit',
  ordonnateurCode: 'export.ordonnateur_code',
} as const;

export interface BankAsciiExportConfig {
  ccpDebit: string;
  tresorDebit: string;
  /** 6-digit org code without trailing 00 (header uses code + "00"). */
  ordonnateurCode: string;
}

export const DEFAULT_BANK_ASCII_CONFIG: BankAsciiExportConfig = {
  ccpDebit: DEFAULT_CCP_DEBIT,
  tresorDebit: DEFAULT_TRESOR_DEBIT,
  ordonnateurCode: DEFAULT_ORDONNATEUR_CODE,
};

export interface BankAsciiRow {
  /** Compte CCP / Trésor (spaces stripped before pad). */
  account: string;
  net: number;
  /** Prefer Latin NOM PRENOM (legacy ASCII). */
  fullName: string;
}

export interface BuildBankAsciiInput {
  channel: BankAsciiChannel;
  rows: BankAsciiRow[];
  year: number;
  month: number;
  /** 1–6 digit bordereau; padded to 6 (legacy Edit2). */
  bordereau: string;
  config?: Partial<BankAsciiExportConfig>;
}

export interface BuildBankAsciiResult {
  text: string;
  filename: string;
  included: number;
  skipped: number;
  totalNet: number;
  lines: string[];
}

/** Match ASCII export channel via shared paymentChannelOf. */
export function matchesBankAsciiChannel(
  paymentMethodCode: string | null | undefined,
  channel: BankAsciiChannel,
): boolean {
  return paymentChannelOf(paymentMethodCode) === channel;
}

export function resolveBankAsciiConfig(
  map: Record<string, string | null | undefined> = {},
): BankAsciiExportConfig {
  const pick = (key: string, fallback: string): string => {
    const v = map[key];
    if (v == null) return fallback;
    const t = String(v).trim();
    return t || fallback;
  };
  return {
    ccpDebit: padAccount20(pick(EXPORT_SETTING_KEYS.ccpDebit, DEFAULT_CCP_DEBIT)),
    tresorDebit: padAccount20(pick(EXPORT_SETTING_KEYS.tresorDebit, DEFAULT_TRESOR_DEBIT)),
    ordonnateurCode: normalizeOrdonnateur(
      pick(EXPORT_SETTING_KEYS.ordonnateurCode, DEFAULT_ORDONNATEUR_CODE),
    ),
  };
}

function normalizeOrdonnateur(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return DEFAULT_ORDONNATEUR_CODE;
  return digits.slice(0, 6).padStart(6, '0');
}

/** Delphi: str(x:13:2) then drop '.' then zero-pad to 13. */
export function formatAmountCents13(n: number): string {
  const rounded = Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
  const fixed = rounded.toFixed(2);
  const noDot = fixed.replace('.', '');
  return noDot.padStart(13, '0');
}

export function stripAccountSpaces(account: string): string {
  return String(account ?? '').replace(/\s+/g, '').trim();
}

export function padAccount20(account: string): string {
  const cleaned = stripAccountSpaces(account);
  if (cleaned.length >= 20) return cleaned.slice(-20);
  return cleaned.padStart(20, '0');
}

/** Pad/trunc to 27 (legacy NOM PRENOM — preserve internal spacing). */
export function padName27(fullName: string): string {
  let name = String(fullName ?? '').trimEnd();
  // Trim leading only; keep internal double spaces from legacy names.
  name = name.replace(/^\s+/, '');
  if (name.length > 27) name = name.slice(0, 27);
  while (name.length < 27) name += ' ';
  return name;
}

export function padBordereau6(bordereau: string): string {
  const digits = String(bordereau ?? '').replace(/\D/g, '');
  if (!digits) return '000010';
  return digits.slice(-6).padStart(6, '0');
}

export function moisAnnee(year: number, month: number): string {
  const m = Math.min(12, Math.max(1, Math.trunc(month)));
  const y = Math.trunc(year);
  return `${String(m).padStart(2, '0')}${y}`;
}

export function buildHeaderLine(opts: {
  debitAccount: string;
  totalNet: number;
  count: number;
  year: number;
  month: number;
  ordonnateurCode: string;
  bordereau: string;
}): string {
  const debit = padAccount20(opts.debitAccount);
  const amount = formatAmountCents13(opts.totalNet);
  const count = String(Math.max(0, Math.trunc(opts.count))).padStart(7, '0');
  const period = moisAnnee(opts.year, opts.month);
  const org = `${normalizeOrdonnateur(opts.ordonnateurCode)}00`;
  const bord = padBordereau6(opts.bordereau);
  return `*${debit}${amount}${count}${period}${org}${bord}0`;
}

export function buildDetailLine(row: BankAsciiRow): string {
  const account = padAccount20(row.account);
  const amount = formatAmountCents13(row.net);
  const name = padName27(row.fullName);
  return `*${account}${amount}${name}1`;
}

export function bankAsciiFilename(
  ordonnateurCode: string,
  bordereau: string,
  year: number,
): string {
  const org = normalizeOrdonnateur(ordonnateurCode);
  const bordInt = parseInt(padBordereau6(bordereau), 10) || 0;
  return `${org}_${bordInt}_${Math.trunc(year)}.txt`;
}

/**
 * Build CCP or Trésor ASCII file. Skips net≤0 or empty account;
 * header totals match included rows only.
 */
export function buildBankAsciiFile(input: BuildBankAsciiInput): BuildBankAsciiResult {
  const cfg: BankAsciiExportConfig = {
    ...DEFAULT_BANK_ASCII_CONFIG,
    ...input.config,
    ccpDebit: padAccount20(input.config?.ccpDebit ?? DEFAULT_CCP_DEBIT),
    tresorDebit: padAccount20(input.config?.tresorDebit ?? DEFAULT_TRESOR_DEBIT),
    ordonnateurCode: normalizeOrdonnateur(
      input.config?.ordonnateurCode ?? DEFAULT_ORDONNATEUR_CODE,
    ),
  };
  const debit =
    input.channel === 'CCP'
      ? cfg.ccpDebit
      : input.channel === 'TRESOR'
        ? cfg.tresorDebit
        : padAccount20(input.config?.tresorDebit ?? DEFAULT_BANKS_DEBIT);
  const bordereau = padBordereau6(input.bordereau);

  const includedRows: BankAsciiRow[] = [];
  let skipped = 0;
  for (const row of input.rows) {
    const account = stripAccountSpaces(row.account);
    const net = Number(row.net);
    if (!account || !Number.isFinite(net) || net <= 0) {
      skipped += 1;
      continue;
    }
    includedRows.push({
      account,
      net,
      fullName: row.fullName,
    });
  }

  const totalNet = includedRows.reduce((s, r) => s + r.net, 0);
  const header = buildHeaderLine({
    debitAccount: debit,
    totalNet,
    count: includedRows.length,
    year: input.year,
    month: input.month,
    ordonnateurCode: cfg.ordonnateurCode,
    bordereau,
  });
  const details = includedRows.map(buildDetailLine);
  const lines = [header, ...details];
  const text = `${lines.join('\r\n')}\r\n`;

  return {
    text,
    filename: bankAsciiFilename(cfg.ordonnateurCode, bordereau, input.year),
    included: includedRows.length,
    skipped,
    totalNet,
    lines,
  };
}
