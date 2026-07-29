/**
 * CCP / Trésor / Banques exports:
 * - `.txt` — fixed-width ASCII virement wire (banks / CCP / Trésor ingest this).
 * - `.xls` — SpreadsheetML workbook for human review (Excel); not a wire format.
 * No PDF for these channels.
 *
 * Ground truth for TXT: Paie_old etat10_pas.pas (Button9/14/16 paie; Button10/26/28 PRI)
 * + W13_*_TXT samples (Filetype=Fixed, Char,62). Same 62-byte layout for monthly
 * paie and PRI (net source differs). paie_new u_cd.pas also writes `.txt` but its
 * headers diverge from W13 — this module follows Paie_old, not paie_new.
 */

import { paymentChannelOf, type PaymentChannel } from './paymentChannel';

export type BankAsciiChannel = PaymentChannel;

/** TXT = payment wire; Excel = review workbook (.xls SpreadsheetML). */
export type BankExportFormat = 'txt' | 'excel';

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
  /** 20 = monthly + PRI BANQUE/TRESOR; 12 = legacy PRI CCP (Button10). */
  accountWidth?: 12 | 20;
  /** Optional filename tag e.g. "PRI". */
  filenameSuffix?: string;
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

/**
 * Legacy PRI CCP detail pads to 12 only (Button10); if already ≥12, left as-is.
 */
export function padAccount12(account: string): string {
  const cleaned = stripAccountSpaces(account);
  if (cleaned.length >= 12) return cleaned;
  return cleaned.padStart(12, '0');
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

/** Calendar month used in PRI ASCII header (end of trimestre). */
export function priQuarterEndMonth(quarter: number): number {
  const q = Math.min(4, Math.max(1, Math.trunc(quarter)));
  return q * 3;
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

export function buildDetailLine(
  row: BankAsciiRow,
  opts?: { accountWidth?: 12 | 20 },
): string {
  const width = opts?.accountWidth ?? 20;
  const account = width === 12 ? padAccount12(row.account) : padAccount20(row.account);
  const amount = formatAmountCents13(row.net);
  const name = padName27(row.fullName);
  return `*${account}${amount}${name}1`;
}

export function bankAsciiFilename(
  ordonnateurCode: string,
  bordereau: string,
  year: number,
  suffix = '',
): string {
  return bankExportFilename(ordonnateurCode, bordereau, year, suffix, 'txt');
}

export function bankExportFilename(
  ordonnateurCode: string,
  bordereau: string,
  year: number,
  suffix = '',
  format: BankExportFormat = 'txt',
): string {
  const org = normalizeOrdonnateur(ordonnateurCode);
  const bordInt = parseInt(padBordereau6(bordereau), 10) || 0;
  const mid = suffix ? `_${suffix}` : '';
  const ext = format === 'excel' ? 'xls' : 'txt';
  return `${org}_${bordInt}_${Math.trunc(year)}${mid}.${ext}`;
}

function resolveExportConfig(
  partial?: Partial<BankAsciiExportConfig>,
): BankAsciiExportConfig {
  return {
    ...DEFAULT_BANK_ASCII_CONFIG,
    ...partial,
    ccpDebit: padAccount20(partial?.ccpDebit ?? DEFAULT_CCP_DEBIT),
    tresorDebit: padAccount20(partial?.tresorDebit ?? DEFAULT_TRESOR_DEBIT),
    ordonnateurCode: normalizeOrdonnateur(
      partial?.ordonnateurCode ?? DEFAULT_ORDONNATEUR_CODE,
    ),
  };
}

function debitForChannel(
  channel: BankAsciiChannel,
  cfg: BankAsciiExportConfig,
): string {
  if (channel === 'CCP') return cfg.ccpDebit;
  if (channel === 'TRESOR') return cfg.tresorDebit;
  return padAccount20(cfg.tresorDebit || DEFAULT_BANKS_DEBIT);
}

function selectIncludedRows(rows: BankAsciiRow[]): {
  includedRows: BankAsciiRow[];
  skipped: number;
  totalNet: number;
} {
  const includedRows: BankAsciiRow[] = [];
  let skipped = 0;
  for (const row of rows) {
    const account = stripAccountSpaces(row.account);
    const net = Number(row.net);
    if (!account || !Number.isFinite(net) || net <= 0) {
      skipped += 1;
      continue;
    }
    includedRows.push({ account, net, fullName: row.fullName });
  }
  const totalNet = includedRows.reduce((s, r) => s + r.net, 0);
  return { includedRows, skipped, totalNet };
}

function xmlEscape(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function excelStringCell(value: string): string {
  return `<Cell><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`;
}

function excelNumberCell(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return `<Cell><Data ss:Type="Number">${n}</Data></Cell>`;
}

/**
 * Build CCP / Trésor / Banques ASCII file. Skips net≤0 or empty account;
 * header totals match included rows only.
 */
export function buildBankAsciiFile(input: BuildBankAsciiInput): BuildBankAsciiResult {
  const cfg = resolveExportConfig(input.config);
  const debit = debitForChannel(input.channel, cfg);
  const bordereau = padBordereau6(input.bordereau);
  const accountWidth = input.accountWidth ?? 20;
  const { includedRows, skipped, totalNet } = selectIncludedRows(input.rows);

  const header = buildHeaderLine({
    debitAccount: debit,
    totalNet,
    count: includedRows.length,
    year: input.year,
    month: input.month,
    ordonnateurCode: cfg.ordonnateurCode,
    bordereau,
  });
  const details = includedRows.map((r) => buildDetailLine(r, { accountWidth }));
  const lines = [header, ...details];
  const text = `${lines.join('\r\n')}\r\n`;

  return {
    text,
    filename: bankExportFilename(
      cfg.ordonnateurCode,
      bordereau,
      input.year,
      input.filenameSuffix ?? '',
      'txt',
    ),
    included: includedRows.length,
    skipped,
    totalNet,
    lines,
  };
}

/**
 * Human-readable Excel workbook (SpreadsheetML `.xls`) — same row filter as TXT.
 * Not accepted by payment systems; use TXT for virement upload.
 */
export function buildBankExcelFile(input: BuildBankAsciiInput): BuildBankAsciiResult {
  const cfg = resolveExportConfig(input.config);
  const debit = debitForChannel(input.channel, cfg);
  const bordereau = padBordereau6(input.bordereau);
  const accountWidth = input.accountWidth ?? 20;
  const { includedRows, skipped, totalNet } = selectIncludedRows(input.rows);
  const period = moisAnnee(input.year, input.month);

  const metaRows: string[] = [
    `<Row>${excelStringCell('Canal')}${excelStringCell(input.channel)}</Row>`,
    `<Row>${excelStringCell('Compte debit')}${excelStringCell(debit)}</Row>`,
    `<Row>${excelStringCell('Periode MMYYYY')}${excelStringCell(period)}</Row>`,
    `<Row>${excelStringCell('Ordonnateur')}${excelStringCell(cfg.ordonnateurCode)}</Row>`,
    `<Row>${excelStringCell('Bordereau')}${excelStringCell(bordereau)}</Row>`,
    `<Row>${excelStringCell('Total')}${excelNumberCell(totalNet)}</Row>`,
    `<Row>${excelStringCell('Lignes')}${excelNumberCell(includedRows.length)}</Row>`,
    `<Row></Row>`,
    `<Row>${excelStringCell('Compte')}${excelStringCell('Nom')}${excelStringCell('Montant')}</Row>`,
  ];

  const detailRows = includedRows.map((r) => {
    const account =
      accountWidth === 12 ? padAccount12(r.account) : padAccount20(r.account);
    return `<Row>${excelStringCell(account)}${excelStringCell(r.fullName.trim())}${excelNumberCell(r.net)}</Row>`;
  });

  const sheetName = xmlEscape(
    input.filenameSuffix ? `${input.channel}_${input.filenameSuffix}` : input.channel,
  );
  const text = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${sheetName}">
  <Table>
${[...metaRows, ...detailRows].map((r) => `   ${r}`).join('\n')}
  </Table>
 </Worksheet>
</Workbook>
`;

  return {
    text,
    filename: bankExportFilename(
      cfg.ordonnateurCode,
      bordereau,
      input.year,
      input.filenameSuffix ?? '',
      'excel',
    ),
    included: includedRows.length,
    skipped,
    totalNet,
    lines: [],
  };
}

/** Build monthly export as TXT (wire) or Excel (review). */
export function buildBankExportFile(
  input: BuildBankAsciiInput & { format: BankExportFormat },
): BuildBankAsciiResult {
  return input.format === 'excel' ? buildBankExcelFile(input) : buildBankAsciiFile(input);
}

/**
 * PRI / rendement ASCII — same W13 wire as monthly; amounts are net_pri (rendement net).
 * Header period = end month of trimestre (Q1→03 … Q4→12).
 * CCP detail uses legacy 12-pad (Button10); TRESOR/BANKS use 20 (Button28/26).
 */
export function buildPriAsciiFile(input: {
  channel: BankAsciiChannel;
  rows: BankAsciiRow[];
  year: number;
  quarter: number;
  bordereau: string;
  config?: Partial<BankAsciiExportConfig>;
}): BuildBankAsciiResult {
  return buildBankAsciiFile({
    channel: input.channel,
    rows: input.rows,
    year: input.year,
    month: priQuarterEndMonth(input.quarter),
    bordereau: input.bordereau,
    config: input.config,
    accountWidth: input.channel === 'CCP' ? 12 : 20,
    filenameSuffix: 'PRI',
  });
}

export function buildPriExcelFile(input: {
  channel: BankAsciiChannel;
  rows: BankAsciiRow[];
  year: number;
  quarter: number;
  bordereau: string;
  config?: Partial<BankAsciiExportConfig>;
}): BuildBankAsciiResult {
  return buildBankExcelFile({
    channel: input.channel,
    rows: input.rows,
    year: input.year,
    month: priQuarterEndMonth(input.quarter),
    bordereau: input.bordereau,
    config: input.config,
    accountWidth: input.channel === 'CCP' ? 12 : 20,
    filenameSuffix: 'PRI',
  });
}

/** Build PRI export as TXT (wire) or Excel (review). */
export function buildPriExportFile(
  input: {
    channel: BankAsciiChannel;
    rows: BankAsciiRow[];
    year: number;
    quarter: number;
    bordereau: string;
    config?: Partial<BankAsciiExportConfig>;
    format: BankExportFormat;
  },
): BuildBankAsciiResult {
  return input.format === 'excel'
    ? buildPriExcelFile(input)
    : buildPriAsciiFile(input);
}

/**
 * Settlement Décomptes ASCII — same W13 as monthly; amounts = stored decompte net.
 * CCP pad-12 (Button11); TRESOR/BANKS pad-20 (Button29/27). Filename tag DEC.
 */
export function buildSettlementDecompteAsciiFile(input: {
  channel: BankAsciiChannel;
  rows: BankAsciiRow[];
  year: number;
  month: number;
  bordereau: string;
  config?: Partial<BankAsciiExportConfig>;
}): BuildBankAsciiResult {
  return buildBankAsciiFile({
    channel: input.channel,
    rows: input.rows,
    year: input.year,
    month: input.month,
    bordereau: input.bordereau,
    config: input.config,
    accountWidth: input.channel === 'CCP' ? 12 : 20,
    filenameSuffix: 'DEC',
  });
}

export function buildSettlementDecompteExcelFile(input: {
  channel: BankAsciiChannel;
  rows: BankAsciiRow[];
  year: number;
  month: number;
  bordereau: string;
  config?: Partial<BankAsciiExportConfig>;
}): BuildBankAsciiResult {
  return buildBankExcelFile({
    channel: input.channel,
    rows: input.rows,
    year: input.year,
    month: input.month,
    bordereau: input.bordereau,
    config: input.config,
    accountWidth: input.channel === 'CCP' ? 12 : 20,
    filenameSuffix: 'DEC',
  });
}

export function buildSettlementDecompteExportFile(
  input: {
    channel: BankAsciiChannel;
    rows: BankAsciiRow[];
    year: number;
    month: number;
    bordereau: string;
    config?: Partial<BankAsciiExportConfig>;
    format: BankExportFormat;
  },
): BuildBankAsciiResult {
  return input.format === 'excel'
    ? buildSettlementDecompteExcelFile(input)
    : buildSettlementDecompteAsciiFile(input);
}
