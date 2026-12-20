/**
 * G50A (2001) layout rows — shared by HTML print and Excel template.
 * Gap rows separate tables 1, 3, 4 for print clarity.
 */
export const G50A_EXCEL_SHEET = 'G50A' as const;

export const G50A_TEMPLATE_ROWS = {
  table1Label: 12,
  table1Header: 13,
  table1Start: 14,
  table1Total: 18,
  gapAfterTable1: 19,
  table3Label: 20,
  table3Header: 21,
  table3Start: 22,
  table3Total: 24,
  gapAfterTable3: 25,
  table4Label: 26,
  table4Header: 27,
  table4Start: 28,
  table4Total: 33,
  gapAfterTable4: 34,
  recapStart: 35,
  recapTotal: 41,
  certRow: 42,
} as const;

/** A1-style data cells (aligned with template rows above). */
export const G50A_EXCEL_CELLS = {
  wilaya: 'B2',
  inspection: 'B4',
  recette: 'B6',
  commune: 'B8',
  monthYear: 'D3',
  /** رقم الحوالة / N° mandat (dossier) */
  mandatNo: 'F3',
  nif: 'G7',
  /** Contribuable */
  taxpayer: 'C7',
  activity: 'C8',
  address: 'C9',
  e1l20Base: 'H28',
  e1l20Amount: 'J28',
  table4TotalBase: 'H33',
  table4TotalAmount: 'J33',
  recap4_1: 'D38',
  montantTotal: 'D41',
  certDate: 'F42',
} as const;

export type G50AExcelCellKey = keyof typeof G50A_EXCEL_CELLS;
