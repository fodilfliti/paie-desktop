import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PRINT_MARGIN_MM,
  MANDAT_320_PRINTABLE,
  pageAtRules,
  pageGeometryCss,
  printPaperHintHtml,
  printPaperHintText,
} from './pageGeometry.ts';

describe('pageGeometry', () => {
  it('uses 10mm FR3 margins and A3 landscape size', () => {
    const at = pageAtRules('a3-landscape');
    assert.ok(at.includes(`margin: ${PRINT_MARGIN_MM}mm`));
    assert.ok(at.includes('A3 landscape'));
    const css = pageGeometryCss('a3-landscape');
    assert.ok(css.includes('width: 400mm'));
    assert.ok(css.includes('min-height: 277mm'));
    assert.ok(css.includes('.print-hint'));
  });

  it('uses mandat 320×320 sheet with 25mm side margins', () => {
    const at = pageAtRules('mandat-320');
    assert.ok(at.includes('320mm 320mm'));
    assert.ok(at.includes('10mm 25mm 10mm 25mm'));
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
});
