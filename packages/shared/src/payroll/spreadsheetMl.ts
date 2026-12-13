/**
 * Minimal SpreadsheetML (.xls) helpers for accountant review exports.
 */
export function xmlEscape(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function excelStringCell(value: string): string {
  return `<Cell><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`;
}

export function excelNumberCell(value: number, styleId?: string): string {
  const n = Number.isFinite(value) ? value : 0;
  const st = styleId ? ` ss:StyleID="${xmlEscape(styleId)}"` : '';
  return `<Cell${st}><Data ss:Type="Number">${n}</Data></Cell>`;
}

export function excelStyledStringCell(value: string, styleId: string): string {
  return `<Cell ss:StyleID="${xmlEscape(styleId)}"><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`;
}

export type ExcelCell = string | number | null | undefined;

function cellHtml(v: ExcelCell): string {
  if (typeof v === 'number') return excelNumberCell(v);
  if (v == null) return excelStringCell('');
  return excelStringCell(String(v));
}

/** Build a single-sheet SpreadsheetML workbook from row arrays. */
export function buildSpreadsheetMlWorkbook(
  sheetName: string,
  rows: ExcelCell[][],
): string {
  const name = xmlEscape(sheetName.slice(0, 31) || 'Sheet1');
  const body = rows
    .map((r) => `   <Row>${r.map(cellHtml).join('')}</Row>`)
    .join('\n');
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${name}">
  <Table>
${body}
  </Table>
 </Worksheet>
</Workbook>
`;
}
