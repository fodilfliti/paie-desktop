import { useTranslation } from 'react-i18next';
import { Button, Dialog, Icons } from '../../components/ui';
import {
  applyDevOptionsPatch,
  resetDevOptions,
  setDevOptionOverride,
  useDevOptions,
  type DevOptionKey,
} from '../../config/devOptions';
import {
  isBddImportAllowed,
  showAdvancedAdminTools,
  showCnasDetailReport,
  showRegulatoryPayrollPages,
} from '../../config/env';
import { isHelpMenuVisible, showInNav } from '../../config/navVisibility';
import { useAuth } from '../auth/types';

interface OptionRowDef {
  key: DevOptionKey;
  labelAr: string;
  labelFr: string;
  descAr: string;
  descFr: string;
  getEffective: () => boolean;
}

export function DevOptionsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { i18n } = useTranslation();
  const { user } = useAuth();
  const overrides = useDevOptions();
  const isFr = i18n.language?.startsWith('fr');

  const rows: OptionRowDef[] = [
    {
      key: 'showAdvancedTools',
      labelAr: 'أدوات المطور المتقدمة',
      labelFr: 'Outils développeur avancés',
      descAr: 'أزرار الاختبار والطباعة التلقائية للخزينة وأدوات الإدارة المتقدمة',
      descFr: 'Boutons de test, impression auto Trésor et outils admin avancés',
      getEffective: () => showAdvancedAdminTools(user?.username),
    },
    {
      key: 'showRegulatoryPages',
      labelAr: 'التصاريح التنظيمية والحالات المصفوفة',
      labelFr: 'Déclarations réglementaires & états matrices',
      descAr: 'إظهار صفحات التصاريح التنظيمية وبطاقة الالتزام في قائمة الأجور',
      descFr: 'Afficher les déclarations réglementaires et fiches d’engagement',
      getEffective: () => showRegulatoryPayrollPages(),
    },
    {
      key: 'showCnasDetailReport',
      labelAr: 'سند الإيرادات — تفصيل العمال (CNAS)',
      labelFr: 'Titre de recettes — détail CNAS par agent',
      descAr: 'إظهار تقرير تفصيل اشتراكات العمال في ملف الخزينة والتقارير',
      descFr: 'Afficher la liste détaillée CNAS par agent dans les états',
      getEffective: () => showCnasDetailReport(),
    },
    {
      key: 'allowBddImport',
      labelAr: 'السماح باستيراد قاعدة البيانات (BDD)',
      labelFr: 'Autoriser l’import BDD (Paradox / SQL)',
      descAr: 'تفعيل بوابة استيراد البيانات القديمة في لوحة الإدارة',
      descFr: 'Activer l’importation des anciennes bases dans l’administration',
      getEffective: () => isBddImportAllowed(),
    },
    {
      key: 'showRendementNav',
      labelAr: 'إظهار المردودية في القائمة',
      labelFr: 'Afficher la prime de rendement',
      descAr: 'إظهار تبويب وقائمة المردودية (Rendement)',
      descFr: 'Afficher l’onglet et le menu Rendement',
      getEffective: () => showInNav('payroll-rendement'),
    },
    {
      key: 'showDecomptesNav',
      labelAr: 'إظهار التسويات في القائمة',
      labelFr: 'Afficher les décomptes',
      descAr: 'إظهار تبويب وقائمة التسويات (Décomptes)',
      descFr: 'Afficher l’onglet et le menu Décomptes',
      getEffective: () => showInNav('payroll-decomptes'),
    },
    {
      key: 'showReportsNav',
      labelAr: 'إظهار صفحة التقارير الشاملة',
      labelFr: 'Afficher la page Rapports',
      descAr: 'إظهار قائمة التقارير المجمّعة في شريط التنقل',
      descFr: 'Afficher le menu Rapports dans la barre de navigation',
      getEffective: () => showInNav('reports'),
    },
    {
      key: 'showHelpMenu',
      labelAr: 'إظهار قائمة المساعدة',
      labelFr: 'Afficher le menu Aide',
      descAr: 'إظهار قائمة «مساعدة» (حول البرنامج والأدلة)',
      descFr: 'Afficher le menu « Aide » (À propos et guides)',
      getEffective: () => isHelpMenuVisible(),
    },
  ];

  const overrideCount = Object.keys(overrides).length;

  function applyPresentationPreset() {
    applyDevOptionsPatch({
      showAdvancedTools: false,
      showRegulatoryPages: false,
      showCnasDetailReport: false,
      allowBddImport: false,
      showRendementNav: false,
      showDecomptesNav: false,
      showReportsNav: false,
      showHelpMenu: false,
    });
  }

  function applyAllOnPreset() {
    applyDevOptionsPatch({
      showAdvancedTools: true,
      showRegulatoryPages: true,
      showCnasDetailReport: true,
      allowBddImport: true,
      showRendementNav: true,
      showDecomptesNav: true,
      showReportsNav: true,
      showHelpMenu: true,
    });
  }

  return (
    <Dialog
      open={open}
      title={isFr ? 'Options Dev & Présentation' : 'خيارات المطور والعرض'}
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button
            variant="ghost"
            icon={Icons.refresh}
            disabled={overrideCount === 0}
            onClick={() => resetDevOptions()}
          >
            {isFr ? 'Réinitialiser' : 'إعادة الافتراضي'}
          </Button>
          <Button icon={Icons.ok} variant="primary" onClick={onClose}>
            {isFr ? 'Fermer' : 'إغلاق'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-ink-secondary">
          {isFr
            ? 'Activez ou désactivez rapidement les options de test et de navigation pour vos présentations. Les changements s’appliquent immédiatement.'
            : 'فعّل أو عطّل خيارات الاختبار والتنقل بسرعة أثناء العرض التقديمي. تُطبّق التغييرات فوراً.'}
        </p>

        <div className="flex flex-wrap gap-2 border-b border-desk pb-3">
          <Button variant="secondary" icon={Icons.view} onClick={applyPresentationPreset}>
            {isFr ? 'Mode Présentation (propre)' : 'وضع العرض (نظيف)'}
          </Button>
          <Button variant="secondary" icon={Icons.test} onClick={applyAllOnPreset}>
            {isFr ? 'Tout activer (Dev)' : 'تفعيل الكل (مطور)'}
          </Button>
        </div>

        <div className="max-h-[52vh] space-y-1.5 overflow-y-auto pe-1">
          {rows.map((row) => {
            const checked = row.getEffective();
            const isOverridden = overrides[row.key] !== undefined;
            return (
              <label
                key={row.key}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-sm border border-desk bg-surface px-3 py-2 hover:border-navy/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                    <span>{isFr ? row.labelFr : row.labelAr}</span>
                    {isOverridden && (
                      <span className="rounded-sm bg-navy-softBg px-1.5 py-0.5 text-[10px] font-semibold text-navy">
                        {isFr ? 'modifié' : 'معدّل'}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    {isFr ? row.descFr : row.descAr}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setDevOptionOverride(row.key, e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-navy"
                />
              </label>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
