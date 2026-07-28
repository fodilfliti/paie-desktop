/**
 * Print تفصيل الحساب via hidden iframe (Tauri-safe — no window.open).
 * Supports document locale ar | fr.
 */
import type { DecompteDocument } from '@paie/shared';
import type { DocumentLocale } from '../../types/printTemplate';

const IFRAME_ID = 'ojor-decompte-print-frame';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDa(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '—';
  return n.toLocaleString('fr-DZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function ui(locale: DocumentLocale) {
  if (locale === 'fr') {
    return {
      titleMain: 'DÉCOMPTE DE COMPTE',
      period: 'Période',
      matricule: 'Matricule',
      name: 'Nom',
      grade: 'Grade',
      category: 'Catégorie',
      colLabel: 'Libellé',
      colGross: 'Montant brut',
      colDed: 'Prélèvement',
      net: 'Net',
      director: 'Le Directeur',
      in: 'à',
      legacy: 'Réf. modèle legacy',
      print: 'Imprimer',
      da: 'DA',
    };
  }
  return {
    titleMain: 'تفصيــــل الحســـــاب',
    period: 'المدة',
    matricule: 'الرقم',
    name: 'الاسم',
    grade: 'الرتبة',
    category: 'الصنف',
    colLabel: 'البيان',
    colGross: 'المبلغ الخام',
    colDed: 'مبلغ الاقتطاع',
    net: 'الصافي',
    director: 'المدير',
    in: 'في',
    legacy: 'مرجع النموذج القديم',
    print: 'طباعة',
    da: 'دج',
  };
}

function docPageHtml(doc: DecompteDocument, locale: DocumentLocale, pageBreak: boolean): string {
  const fr = locale === 'fr';
  const L = ui(locale);
  const label = (l: { label_ar: string; label_fr: string }) => (fr ? l.label_fr : l.label_ar);
  const rows = doc.lines
    .map((l) => {
      const isNet = l.section === 'net';
      return `<tr class="${isNet ? 'net' : ''}">
        <td class="label">${esc(label(l))}</td>
        <td class="num">${fmtDa(l.amount)}</td>
        <td class="num">${fmtDa(l.deduction)}</td>
      </tr>`;
    })
    .join('');

  const orgRep = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const orgMin = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const orgDir = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const orgOff = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const title = fr ? doc.title_fr : doc.title_ar;
  const period = fr ? doc.periodLabel_fr : doc.periodLabel_ar;
  const empName = doc.employee.fullName || '—';

  return `<section class="page${pageBreak ? ' break' : ''}">
  <div class="hdr">
    <div class="rep">${esc(orgRep)}</div>
    <div class="min">${esc(orgMin)}</div>
    <div class="dir">${esc(orgDir)}</div>
    <div class="dir">${esc(orgOff)}</div>
  </div>
  <div class="title">${esc(L.titleMain)}</div>
  <div class="meta">
    <div>
      <div>${esc(title)}</div>
      <div>${esc(L.period)}: ${esc(period)}</div>
    </div>
    <div class="emp">
      <div>${esc(L.matricule)}: ${esc(doc.employee.matricule || '—')}</div>
      <div>${esc(L.name)}: ${esc(empName)}</div>
      ${doc.employee.gradeLabel ? `<div>${esc(L.grade)}: ${esc(doc.employee.gradeLabel)}</div>` : ''}
      ${doc.employee.categoryNo != null ? `<div>${esc(L.category)}: ${doc.employee.categoryNo}</div>` : ''}
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>${esc(L.colLabel)}</th>
        <th>${esc(L.colGross)}</th>
        <th>${esc(L.colDed)}</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="foot">
    <div>${esc(place)} ${esc(L.in)} ......../......../${doc.year}</div>
    <div>${esc(L.net)}: ${fmtDa(doc.net)} ${esc(L.da)}</div>
    <div>${esc(L.director)}</div>
  </div>
  <div class="legacy">${esc(L.legacy)}: ${esc(doc.legacyFr3)}</div>
</section>`;
}

export function buildDecompteHtml(
  docs: DecompteDocument | DecompteDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  const fr = locale === 'fr';
  const L = ui(locale);
  const pages = list.map((d, i) => docPageHtml(d, locale, i > 0)).join('\n');

  return `<!DOCTYPE html>
<html lang="${fr ? 'fr' : 'ar'}" dir="${fr ? 'ltr' : 'rtl'}">
<head>
  <meta charset="utf-8" />
  <title>${esc(L.titleMain)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: ${fr ? '"Segoe UI", Arial, sans-serif' : '"Tajawal", "Segoe UI", Arial, sans-serif'};
      color: #111;
      font-size: 11px;
      margin: 0;
      padding: 8px 12px;
    }
    .page.break { page-break-before: always; margin-top: 24px; }
    .hdr { text-align: center; margin-bottom: 10px; }
    .hdr .rep { font-size: 16px; font-weight: 700; }
    .hdr .min, .hdr .dir { font-size: 11px; font-weight: 600; margin-top: 2px; }
    .title {
      text-align: center;
      font-size: 22px;
      font-weight: 800;
      margin: 14px 0 8px;
      letter-spacing: 1px;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
      font-weight: 600;
    }
    .meta div { flex: 1; }
    .meta .emp { text-align: ${fr ? 'right' : 'left'}; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
    }
    th, td {
      border: 1px solid #222;
      padding: 4px 6px;
      vertical-align: middle;
    }
    th { background: #f0f0f0; font-size: 11px; }
    td.label { text-align: ${fr ? 'left' : 'right'}; }
    td.num { text-align: ${fr ? 'right' : 'left'}; font-variant-numeric: tabular-nums; width: 18%; font-family: "Segoe UI", monospace; }
    tr.net td { font-weight: 800; background: #f7f7f7; }
    .foot {
      margin-top: 18px;
      display: flex;
      justify-content: space-between;
      font-weight: 600;
    }
    .legacy { margin-top: 10px; font-size: 9px; color: #666; }
  </style>
</head>
<body>
  ${pages}
</body>
</html>`;
}

function ensurePrintFrame(): HTMLIFrameElement {
  let frame = document.getElementById(IFRAME_ID) as HTMLIFrameElement | null;
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = IFRAME_ID;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText =
      'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);
  }
  return frame;
}

/** Print one or many décomptes via hidden iframe (no popup). */
export function openDecomptePrint(
  docs: DecompteDocument | DecompteDocument[],
  locale: DocumentLocale = 'ar',
): boolean {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildDecompteHtml(list, locale);
  const frame = ensurePrintFrame();
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) return false;
  doc.open();
  doc.write(html);
  doc.close();
  // Allow layout then print
  const trigger = () => {
    try {
      win.focus();
      win.print();
    } catch {
      /* ignore */
    }
  };
  if (doc.readyState === 'complete') {
    setTimeout(trigger, 50);
  } else {
    frame.onload = () => setTimeout(trigger, 50);
  }
  return true;
}

const PRINT_LOCALE_KEY = 'ojor.printDocumentLocale';

export function loadPrintLocale(fallback: DocumentLocale = 'ar'): DocumentLocale {
  try {
    const v = localStorage.getItem(PRINT_LOCALE_KEY);
    if (v === 'ar' || v === 'fr') return v;
  } catch {
    /* ignore */
  }
  return fallback;
}

export function savePrintLocale(locale: DocumentLocale): void {
  try {
    localStorage.setItem(PRINT_LOCALE_KEY, locale);
  } catch {
    /* ignore */
  }
}
