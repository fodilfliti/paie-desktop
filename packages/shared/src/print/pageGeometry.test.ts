import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PRINT_MARGIN_MM,
  MANDAT_320_PRINTABLE,
  pageAtRules,
  pageGeometryCss,
  printPaperHintHtml,
  printPaperHintText,
  stampPrintPageNumbers,
  type PrintPageKind,
} from './pageGeometry.ts';

const KINDS: PrintPageKind[] = [
  'a3-landscape',
  'a4-portrait',
  'a4-landscape',
  'mandat-320',
];

describe('pageGeometry', () => {
  it('keeps equal 10mm top/bottom so pagination does not steal a content row', () => {
    for (const kind of KINDS) {
      const at = pageAtRules(kind);
      if (kind === 'mandat-320') {
        assert.ok(at.includes('10mm 25mm 10mm 25mm'), kind);
      } else {
        assert.ok(at.includes(`margin: ${PRINT_MARGIN_MM}mm`), kind);
        assert.ok(!at.includes('12mm'), `${kind} must not use 12mm bottom`);
      }
      assert.ok(at.includes('@bottom-left'), kind);
      assert.ok(!at.includes('counter(page)'), `${kind}: numbers stamped on .page, not @page`);
      assert.ok(pageGeometryCss(kind).includes('ojor-pn'), kind);
    }
  });

  it('uses A3 landscape printable box + hint', () => {
    const at = pageAtRules('a3-landscape');
    assert.ok(at.includes('A3 landscape'));
    const css = pageGeometryCss('a3-landscape');
    assert.ok(css.includes('width: 400mm'));
    assert.ok(css.includes('min-height: 277mm'));
    assert.ok(css.includes('.print-hint'));
  });

  it('uses mandat 320×320 sheet with 25mm side margins', () => {
    const at = pageAtRules('mandat-320');
    assert.ok(at.includes('320mm 320mm'));
    const css = pageGeometryCss('mandat-320');
    assert.ok(css.includes(`width: ${MANDAT_320_PRINTABLE.widthMm}mm`));
    assert.ok(printPaperHintText('ar', 'mandat-320').includes('320'));
    assert.ok(printPaperHintHtml('fr', 'mandat-320').includes('print-hint'));
  });

  it('builds bilingual A3 paper hint', () => {
    assert.ok(printPaperHintText('ar', 'a3-landscape').includes('A3'));
    assert.ok(printPaperHintText('fr', 'a3-landscape').includes('A3'));
    assert.ok(printPaperHintHtml('ar', 'a3-landscape').includes('class="print-hint"'));
  });

  it('stamps n / total on each .page once', () => {
    const html =
      '<html><head></head><body>' +
      '<section class="page">a</section>' +
      '<div class="page break">b</div>' +
      '</body></html>';
    const once = stampPrintPageNumbers(html);
    assert.ok(once.includes('data-ojor-pn-stamped'));
    assert.ok(once.includes('1 / 2'));
    assert.ok(once.includes('2 / 2'));
    const twice = stampPrintPageNumbers(once);
    assert.equal(twice, once);
  });
});
