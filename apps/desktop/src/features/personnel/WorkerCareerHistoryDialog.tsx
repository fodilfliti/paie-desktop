import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contractPctFromIep, contractYearsFromIep, isContractEchelon } from '@paie/shared';
import { Button, Dialog, Icons } from '../../components/ui';
import { queryAll } from '../../db/client';
import { pickArFr } from '../../lib/labels';
import { CAREER_POSTE_NAME_SQL } from './posteSuperieur';
import type { AttendanceDialogWorker } from './WorkerAttendanceDialog';

interface CareerHistoryRow {
  id: string;
  grade_name_ar: string | null;
  grade_name_fr: string | null;
  poste_name_ar: string | null;
  section: string | null;
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  effective_from: string;
  effective_to: string | null;
}

function v(val: string | number | null | undefined): string {
  if (val == null || val === '') return '—';
  return String(val);
}

function fmtDate(val: string | null | undefined): string {
  return val ? val.slice(0, 10) : '—';
}

export function WorkerCareerHistoryDialog({
  open,
  worker,
  canEdit,
  onClose,
  onUpgrade,
}: {
  open: boolean;
  worker: AttendanceDialogWorker | null;
  canEdit?: boolean;
  onClose: () => void;
  onUpgrade?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [rows, setRows] = useState<CareerHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !worker?.id) return;
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const list = await queryAll<CareerHistoryRow>(
          `SELECT c.id, g.name_ar AS grade_name_ar, g.name_fr AS grade_name_fr,
                  ${CAREER_POSTE_NAME_SQL} AS poste_name_ar,
                  c.section, c.category_no, c.echelon, c.base_index, c.echelon_index,
                  c.poste_superieur_index, c.effective_from, c.effective_to
           FROM employee_career c
           LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
           WHERE c.employee_id=? AND c.is_deleted=0
           ORDER BY c.effective_from DESC, c.created_at DESC`,
          [worker.id],
        );
        if (!cancelled) setRows(list);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, worker?.id]);

  const workerName = worker
    ? `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''} (${worker.matricule ?? ''})`.trim()
    : '';

  return (
    <Dialog
      open={open}
      title={`${t('personnel.tabCareer')} — ${workerName}`}
      onClose={onClose}
      width="max-w-4xl"
      footer={
        <>
          {canEdit && onUpgrade && (
            <Button
              icon={Icons.add}
              variant="primary"
              onClick={() => {
                onClose();
                onUpgrade();
              }}
            >
              {t('personnel.upgradePost')}
            </Button>
          )}
          <Button onClick={onClose}>{t('common.close')}</Button>
        </>
      }
    >
      {loading ? (
        <p className="py-6 text-center text-xs text-admin-400">{t('common.loading')}</p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-admin-400">{t('personnel.noCareer')}</p>
      ) : (
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-desk bg-desk-chrome text-start text-admin-500">
                <th className="px-2 py-1.5 text-start">{t('personnel.careerGrade')}</th>
                <th className="px-2 py-1.5 text-start">{t('personnel.careerPoste')}</th>
                <th className="px-2 py-1.5 text-start">{t('personnel.careerCategory')}</th>
                <th className="px-2 py-1.5 text-start">{t('personnel.careerEchelon')}</th>
                <th className="px-2 py-1.5 text-start">{t('personnel.careerSection')}</th>
                <th className="px-2 py-1.5 text-start">{t('personnel.careerTotalIndex')}</th>
                <th className="px-2 py-1.5 text-start">{t('personnel.careerFrom')}</th>
                <th className="px-2 py-1.5 text-start">{t('personnel.careerTo')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c, idx) => {
                const ps = c.poste_superieur_index ?? 0;
                const isContract = isContractEchelon(c.echelon);
                const total = isContract
                  ? '—'
                  : (c.base_index ?? 0) + (c.echelon_index ?? 0) + ps;
                const echDisplay = isContract
                  ? `${contractYearsFromIep(c.echelon_index)} (${contractPctFromIep(
                      c.echelon_index,
                    ).toLocaleString(lang, { maximumFractionDigits: 2 })}%)`
                  : v(c.echelon);
                return (
                  <tr
                    key={c.id}
                    className={`border-b border-desk/60 ${idx === 0 ? 'bg-navy/5' : ''}`}
                  >
                    <td className="px-2 py-1.5 font-medium">
                      {pickArFr(lang, c.grade_name_ar, c.grade_name_fr)}
                    </td>
                    <td className="px-2 py-1.5">{ps > 0 ? c.poste_name_ar || ps : '—'}</td>
                    <td className="px-2 py-1.5 tabular-nums">{v(c.category_no)}</td>
                    <td className="px-2 py-1.5 tabular-nums">
                      <span dir="ltr">{echDisplay}</span>
                    </td>
                    <td className="px-2 py-1.5">{v(c.section)}</td>
                    <td className="px-2 py-1.5 font-semibold tabular-nums text-navy">{total}</td>
                    <td className="px-2 py-1.5 tabular-nums">{fmtDate(c.effective_from)}</td>
                    <td className="px-2 py-1.5 tabular-nums">{fmtDate(c.effective_to)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}
