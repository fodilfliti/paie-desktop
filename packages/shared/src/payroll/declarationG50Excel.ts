/**
 * G50A (2001) print-ready Excel — fill template cells from DeclarationG50Document.
 */
import ExcelJS from 'exceljs';
import type { DeclarationG50Document } from './declarationG50';
import { G50A_EXCEL_CELLS, G50A_EXCEL_SHEET } from './declarationG50ExcelMap';
import { g50FieldValue } from './declarationG50FieldValues';
import { buildG50aTemplateWorkbook } from './declarationG50ExcelTemplate';

const MONEY_FMT = '#,##0.00';

function writeText(ws: ExcelJS.Worksheet, addr: string, value: string) {
  if (!value) return;
  ws.getCell(addr).value = value;
}

function writeMoney(ws: ExcelJS.Worksheet, addr: string, value: number) {
  if (!Number.isFinite(value)) return;
  const cell = ws.getCell(addr);
  cell.value = value;
  cell.numFmt = MONEY_FMT;
}

/** Build print-ready G50A .xlsx from payroll document. */
export async function buildDeclarationG50Excel(doc: DeclarationG50Document): Promise<{
  filename: string;
  buffer: Uint8Array;
}> {
  const period = `${String(doc.month).padStart(2, '0')}-${doc.year}`;
  const wb = buildG50aTemplateWorkbook();
  const ws = wb.getWorksheet(G50A_EXCEL_SHEET);
  if (!ws) throw new Error('G50A worksheet missing');

  writeText(ws, G50A_EXCEL_CELLS.wilaya, g50FieldValue(doc, 'wilaya'));
  writeText(ws, G50A_EXCEL_CELLS.inspection, g50FieldValue(doc, 'inspection'));
  writeText(ws, G50A_EXCEL_CELLS.recette, g50FieldValue(doc, 'recette'));
  writeText(ws, G50A_EXCEL_CELLS.commune, g50FieldValue(doc, 'commune'));
  writeText(ws, G50A_EXCEL_CELLS.monthYear, g50FieldValue(doc, 'monthYear'));
  writeText(ws, G50A_EXCEL_CELLS.mandatNo, g50FieldValue(doc, 'hawalaNo'));
  writeText(ws, G50A_EXCEL_CELLS.nif, g50FieldValue(doc, 'nif'));
  // Also article d'imposition row uses same NIF digits
  writeText(ws, 'G8', g50FieldValue(doc, 'nif'));
  writeText(ws, G50A_EXCEL_CELLS.taxpayer, g50FieldValue(doc, 'taxpayer'));
  writeText(ws, G50A_EXCEL_CELLS.activity, g50FieldValue(doc, 'activity'));
  writeText(ws, G50A_EXCEL_CELLS.address, g50FieldValue(doc, 'address'));

  writeMoney(ws, G50A_EXCEL_CELLS.e1l20Base, doc.totalBase);
  writeMoney(ws, G50A_EXCEL_CELLS.e1l20Amount, doc.totalIrg);
  writeMoney(ws, G50A_EXCEL_CELLS.table4TotalBase, doc.totalBase);
  writeMoney(ws, G50A_EXCEL_CELLS.table4TotalAmount, doc.totalIrg);
  writeMoney(ws, G50A_EXCEL_CELLS.recap4_1, doc.totalIrg);
  writeMoney(ws, G50A_EXCEL_CELLS.montantTotal, doc.totalIrg);
  writeText(ws, G50A_EXCEL_CELLS.certDate, g50FieldValue(doc, 'certDate'));

  const ab = await wb.xlsx.writeBuffer();
  const buffer = ab instanceof Uint8Array ? ab : new Uint8Array(ab as ArrayBuffer);

  return {
    filename: `G50A_IRG_${period}_${doc.ordonnateurCode}.xlsx`,
    buffer,
  };
}

/** Read a cell from a generated workbook (tests). */
export async function readG50ExcelCell(
  buffer: Uint8Array,
  address: string,
): Promise<string | number | null> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(buffer));
  const ws = wb.getWorksheet(G50A_EXCEL_SHEET);
  if (!ws) return null;
  const v = ws.getCell(address).value;
  if (v == null) return null;
  if (typeof v === 'object' && v !== null && 'result' in v) {
    const r = (v as { result?: string | number }).result;
    return r ?? null;
  }
  if (typeof v === 'number' || typeof v === 'string') return v;
  return String(v);
}
