import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildG50aTemplateWorkbook } from '../src/payroll/declarationG50ExcelTemplate.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'src/payroll/assets');
mkdirSync(dir, { recursive: true });
const out = join(dir, 'g50a-template.xlsx');
await buildG50aTemplateWorkbook().xlsx.writeFile(out);
console.log('written', out);
