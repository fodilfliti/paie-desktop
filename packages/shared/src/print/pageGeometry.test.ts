import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PRINT_MARGIN_MM,
  MANDAT_320_PRINTABLE,
  fitScaleFor,
  pageAtRules,
  pageGeometryCss,
  printPaperHintHtml,
  printPaperHintText,
  retargetPageGeometry,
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

  it('keeps print .page min-height so page numbers stay at sheet bottom', () => {
    const css = pageGeometryCss('a4-landscape');
    assert.ok(css.includes('@media print'));
    assert.ok(css.includes('min-height: 189mm !important'));
    assert.ok(!/@media print[\s\S]*min-height:\s*auto\s*!important/.test(css));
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

  it('continuous US Std Fanfold: 377.8×279.4 sheet, 337.8×259.4 printable (LQ-2080 345.3 mm hardware width)', () => {
    const at = pageAtRules('continuous-15x11');
    assert.ok(at.includes('size: 377.8mm 279.4mm'));
    // margins T R B L — right 32 mm keeps content inside the driver's printable area
    assert.ok(at.includes('margin: 10mm 32mm 10mm 8mm'));
    const css = pageGeometryCss('continuous-15x11');
    assert.ok(css.includes('width: 337.8mm'));
    assert.ok(css.includes('min-height: 259.4mm'));
    assert.ok(printPaperHintText('fr', 'continuous-15x11').includes('US Std Fanfold'));
  });

  it('retargetPageGeometry swaps paper form of a built report', () => {
    const html = `<html><head><style>${pageGeometryCss('a3-landscape')}</style></head><body><section class="page">x</section></body></html>`;
    const out = retargetPageGeometry(html, 'continuous-15x11');
    assert.ok(out.includes('size: 377.8mm 279.4mm'));
    assert.ok(!out.includes('size: A3 landscape'));
    assert.equal(retargetPageGeometry('<p>no geo</p>', 'a4-portrait'), '<p>no geo</p>');
  });

  it('scales the A3 design box down on smaller sheets (no cut-off columns/header)', () => {
    assert.equal(fitScaleFor('a3-landscape'), 1);
    const a4 = fitScaleFor('a4-landscape');
    const cont = fitScaleFor('continuous-15x11');
    assert.ok(a4 > 0.65 && a4 < 0.7, `a4 ${a4}`);
    assert.ok(cont > 0.82 && cont < 0.86, `cont ${cont}`);
    const html = `<html><head><style>${pageGeometryCss('a3-landscape')}</style></head><body><section class="page">x</section></body></html>`;
    assert.ok(!retargetPageGeometry(html, 'a3-landscape').includes('zoom:'));
    const out = retargetPageGeometry(html, 'a4-landscape');
    assert.ok(/width: 40\d(\.\d+)?mm !important/.test(out));
    assert.ok(out.includes(`zoom: ${a4}`));
    // retarget twice must not stack scales
    assert.equal(
      (retargetPageGeometry(out, 'a4-landscape').match(/fit design box/g) ?? []).length,
      1,
    );
  });

  it('custom design box (large print 400×300) keeps its box on every paper form', () => {
    const design = { widthMm: 400, heightMm: 300 };
    // fixed-geometry call without a design box is never zoomed
    assert.ok(!pageGeometryCss('a4-portrait').includes('zoom:'));
    // A3 is only 277 tall → the taller design box is zoomed even on A3
    const a3 = pageGeometryCss('a3-landscape', design);
    assert.ok(a3.includes('OJOR-DESIGN:400x300'));
    assert.ok(a3.includes('zoom: 0.9233'));
    // retarget keeps the declared design box
    const cont = retargetPageGeometry(`<style>${a3}</style>`, 'continuous-15x11');
    assert.ok(cont.includes('OJOR-DESIGN:400x300'));
    assert.equal(fitScaleFor('continuous-15x11', design), 0.8445);
    assert.ok(cont.includes('zoom: 0.8445'));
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
