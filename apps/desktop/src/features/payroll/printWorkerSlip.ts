/**
 * Single-worker بيان الراتب / تفصيل الحساب — same documents as the payslip detail page.
 */
import {
  buildBulletinDocument,
  buildDecompteDocument,
  decompteVariantForFiliere,
} from '@paie/shared';
import type { DocumentLocale } from '../../types/printTemplate';
import { openBulletinPrint, openDecomptePrint } from '../print/openDecomptePrint';
import { loadOrgHeader } from '../print/loadOrgHeader';
import {
  calcForWorker,
  decodeFieldValue,
  loadRendementMensuel,
  loadWorkerForCalc,
  payslipPrintIdentity,
  type SlipAdj,
} from './payrollCalc';

export type WorkerSlipPrintKind = 'bulletin' | 'decompte';

export async function printWorkerSlip(opts: {
  kind: WorkerSlipPrintKind;
  employeeId: string;
  year: number;
  month: number;
  adj: SlipAdj;
  locale: DocumentLocale;
  matricule: string;
  fullName: string;
}): Promise<'ok' | 'blocked' | 'missing'> {
  const worker = await loadWorkerForCalc(opts.employeeId);
  if (!worker) return 'missing';
  const rend = await loadRendementMensuel(opts.employeeId, opts.year, opts.month);
  const calc = calcForWorker(worker, opts.adj, { rendementMensuel: rend });
  const org = await loadOrgHeader();
  const id = payslipPrintIdentity(worker, opts.locale);
  const fullName = opts.fullName.trim();
  if (opts.kind === 'decompte') {
    const doc = buildDecompteDocument({
      calc,
      year: opts.year,
      month: opts.month,
      org,
      employee: {
        matricule: opts.matricule,
        fullName,
        gradeLabel: id.gradeLabel,
        categoryNo: id.categoryNo,
        indexPoints: id.baseIndex,
        functionLabel: id.posteLabel ?? id.gradeLabel,
        maritalStatus: id.maritalStatus,
        filiere: decompteVariantForFiliere(worker.filiere_code),
      },
    });
    return (await openDecomptePrint(doc, opts.locale)) ? 'ok' : 'blocked';
  }
  const doc = buildBulletinDocument({
    calc,
    year: opts.year,
    month: opts.month,
    org,
    employee: {
      matricule: opts.matricule,
      fullName,
      maritalStatus: id.maritalStatus,
      childrenCount: id.childrenCount,
      gradeLabel: id.gradeLabel,
      posteLabel: id.posteLabel,
      postePoints: id.postePoints,
      categoryNo: id.categoryNo,
      baseIndex: id.baseIndex,
      echelon: id.echelon,
      echelonIndex: id.echelonIndex,
      paymentMethod: id.paymentMethod,
      bankAccount: await decodeFieldValue(worker.bank_account_enc ?? null),
    },
  });
  return (await openBulletinPrint(doc, opts.locale)) ? 'ok' : 'blocked';
}
