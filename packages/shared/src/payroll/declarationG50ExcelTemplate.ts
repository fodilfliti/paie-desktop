/**
 * Build empty G50A (2001) print template workbook — single sheet, landscape A4.
 */
import ExcelJS from 'exceljs';
import {
  G50A_RECAP,
  G50A_TABLE1_TAP,
  G50A_TABLE3_VF,
  G50A_TABLE4_IRG,
} from './declarationG50';
import { G50A_EXCEL_SHEET, G50A_TEMPLATE_ROWS as R } from './declarationG50ExcelMap';

const THIN: Partial<ExcelJS.Border> = { style: 'thin' };
const BORDER_ALL: Partial<ExcelJS.Borders> = {
  top: THIN,
  left: THIN,
  bottom: THIN,
  right: THIN,
};

function setRow(
  ws: ExcelJS.Worksheet,
  row: number,
  values: (string | number | null)[],
  opts?: { bold?: boolean; height?: number },
) {
  const r = ws.getRow(row);
  if (opts?.height) r.height = opts.height;
  values.forEach((v, i) => {
    const cell = r.getCell(i + 1);
    if (v != null && v !== '') cell.value = v;
    cell.border = BORDER_ALL;
    if (opts?.bold) cell.font = { ...(cell.font ?? {}), bold: true };
  });
}

function borderRange(ws: ExcelJS.Worksheet, r1: number, c1: number, r2: number, c2: number) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      ws.getCell(r, c).border = BORDER_ALL;
    }
  }
}

function gapRow(ws: ExcelJS.Worksheet, row: number) {
  ws.getRow(row).height = 4;
}

/** Returns a new workbook with the G50A form layout (no payroll data). */
export function buildG50aTemplateWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(G50A_EXCEL_SHEET, {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 },
    },
    views: [{ showGridLines: false }],
  });

  ws.columns = [
    { width: 3 },
    { width: 16 },
    { width: 10 },
    { width: 38 },
    { width: 12 },
    { width: 12 },
    { width: 4 },
    { width: 14 },
    { width: 8 },
    { width: 14 },
  ];

  // Header — admin | centered title | attention
  ws.mergeCells('B1:E1');
  ws.mergeCells('F1:J1');
  ws.mergeCells('B2:E2');
  ws.mergeCells('F2:J5');
  setRow(ws, 1, [null, 'DIRECTION GENERALE DES IMPOTS', null, null, null, 'A RAPPELER OBLIGATOIREMENT'], {
    bold: true,
    height: 14,
  });
  setRow(ws, 2, [null, 'Direction des impôts wilaya de', null, null, null, null], { height: 14 });
  setRow(ws, 3, [null, 'Inspection des impôts de', null, 'Mois', null, null], { height: 14 });
  setRow(ws, 4, [null, null, null, null, null, null], { height: 8 });
  setRow(ws, 5, [null, 'Recette des impôts de', null, null, null, null], { height: 14 });
  ws.mergeCells('B3:E3');
  ws.mergeCells('B5:E5');
  ws.mergeCells('B6:E6');
  ws.mergeCells('B7:D7');
  ws.mergeCells('G7:J7');
  ws.mergeCells('C8:E8');
  ws.mergeCells('G8:J8');
  ws.mergeCells('C9:J9');
  setRow(ws, 6, [null, 'Commune de', null, null, null, null], { height: 14 });
  ws.getCell('F2').value = [
    'IMPOTS ET TAXES PERCUS AU COMPTANT OU',
    'PAR VOIE DE RETENUE A LA SOURCE',
    '',
    'DECLARATION TENANT LIEU DE BORDEREAU-AVIS DE VERSEMENT',
    '',
    'Série G. N° 50 A (2001)',
    '',
    'ATTENTION — 20 premiers jours du mois',
  ].join('\n');
  ws.getCell('F2').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  setRow(ws, 7, [null, 'M.', null, null, null, 'Identifiant fiscal', null, null, null, null], { height: 16 });
  setRow(ws, 8, [null, 'Activité / Profession', null, null, null, "ARTICLE D'IMPOSITION", null, null, null, null], {
    height: 16,
  });
  setRow(ws, 9, [null, 'Adresse', null, null, null, null, null, null, null, null], { height: 16 });
  gapRow(ws, 10);
  borderRange(ws, 1, 2, 9, 10);

  // Table 1
  ws.getCell(R.table1Label, 1).value = '1';
  ws.getCell(R.table1Label, 1).font = { bold: true, size: 14 };
  ws.mergeCells(R.table1Label, 2, R.table1Label, 10);
  ws.getCell(R.table1Label, 2).value = 'TABLE 1 — TAP (TND / TANC)';
  ws.getCell(R.table1Label, 2).alignment = { horizontal: 'center' };
  ws.getCell(R.table1Label, 2).font = { bold: true };
  setRow(
    ws,
    R.table1Header,
    [
      null,
      'Nature',
      'Code',
      'Opérations imposables',
      null,
      null,
      'CA brut',
      'CA imposable',
      'Taux',
      'Montant (D.A)',
    ],
    { bold: true, height: 16 },
  );
  let r = R.table1Start;
  for (const row of G50A_TABLE1_TAP) {
    setRow(ws, r, [null, 'TAP', row.code, row.nature, null, null, null, null, row.taux, null], { height: 15 });
    r++;
  }
  setRow(ws, R.table1Total, [null, null, null, 'TOTAL', null, null, null, null, null, null], { bold: true, height: 15 });
  borderRange(ws, R.table1Label, 1, R.table1Total, 10);

  gapRow(ws, R.gapAfterTable1);

  // Table 3
  ws.getCell(R.table3Label, 1).value = '3';
  ws.getCell(R.table3Label, 1).font = { bold: true, size: 14 };
  ws.mergeCells(R.table3Label, 2, R.table3Label, 10);
  ws.getCell(R.table3Label, 2).value = 'TABLE 3 — Versement forfaitaire (VF)';
  ws.getCell(R.table3Label, 2).alignment = { horizontal: 'center' };
  ws.getCell(R.table3Label, 2).font = { bold: true };
  setRow(
    ws,
    R.table3Header,
    [null, null, null, 'Catégories — versement forfaitaire', null, null, null, 'Revenu imposable', 'Taux', 'Montant'],
    { bold: true, height: 16 },
  );
  r = R.table3Start;
  for (const row of G50A_TABLE3_VF) {
    setRow(ws, r, [null, 'VF', row.code, row.nature, null, null, null, null, row.taux, null], { height: 15 });
    r++;
  }
  setRow(ws, R.table3Total, [null, null, null, 'TOTAL', null, null, null, null, null, null], { bold: true, height: 15 });
  borderRange(ws, R.table3Label, 1, R.table3Total, 10);

  gapRow(ws, R.gapAfterTable3);

  // Table 4
  ws.getCell(R.table4Label, 1).value = '4';
  ws.getCell(R.table4Label, 1).font = { bold: true, size: 14 };
  ws.mergeCells(R.table4Label, 2, R.table4Label, 10);
  ws.getCell(R.table4Label, 2).value = 'TABLE 4 — Retenues à la source IRG / IBS';
  ws.getCell(R.table4Label, 2).alignment = { horizontal: 'center' };
  ws.getCell(R.table4Label, 2).font = { bold: true };
  setRow(
    ws,
    R.table4Header,
    [null, null, null, 'Catégories — retenue IRG / IBS', null, null, null, 'Revenu imposable', 'Taux', 'Montant'],
    { bold: true, height: 16 },
  );
  r = R.table4Start;
  for (const row of G50A_TABLE4_IRG) {
    const natureLabel = row.code === 'E 1 L 20' ? 'IRG/Salaires' : row.code.startsWith('E 1 L') ? 'Autres IRG' : 'IBS';
    setRow(ws, r, [null, natureLabel, row.code, row.nature, null, null, null, null, row.taux, null], { height: 15 });
    r++;
  }
  setRow(ws, R.table4Total, [null, null, null, 'TOTAL', null, null, null, null, null, null], { bold: true, height: 15 });
  borderRange(ws, R.table4Label, 1, R.table4Total, 10);

  gapRow(ws, R.gapAfterTable4);

  // Recap
  ws.mergeCells(R.recapStart, 2, R.recapStart, 4);
  ws.mergeCells(R.recapStart, 5, R.recapStart, 10);
  setRow(
    ws,
    R.recapStart,
    [null, 'RECAPITULATION (EN D.A)', null, null, 'Cadres réservés (contribuable / recette / inspection)'],
    { bold: true, height: 16 },
  );
  let rr = R.recapStart + 1;
  for (const line of G50A_RECAP) {
    setRow(ws, rr, [null, `${line.code} - ${line.nature}`, line.compte, null, null, null, null, null, null, null], {
      height: 14,
    });
    rr++;
  }
  setRow(ws, R.recapTotal, [null, 'MONTANT TOTAL A PAYER', null, null, null, null, null, null, null, null], {
    bold: true,
    height: 16,
  });
  setRow(
    ws,
    R.certRow,
    [null, null, null, null, 'Certifié sincère et véritable… A :', null, 'Reçu ce jour…', null, 'Enregistrée le :'],
    { height: 14 },
  );
  borderRange(ws, R.recapStart, 1, R.certRow, 10);

  ws.pageSetup.printArea = `A1:J${R.certRow}`;
  return wb;
}
