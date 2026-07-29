import { describe, expect, it } from 'vitest';
import {
  PRINT_MARGIN_MM,
  pageAtRules,
  pageGeometryCss,
  printPaperHintHtml,
  printPaperHintText,
} from './pageGeometry';

describe('pageGeometry', () => {
  it('uses 10mm FR3 margins and A3 landscape size', () => {
    const at = pageAtRules('a3-landscape');
    expect(at).toContain(`margin: ${PRINT_MARGIN_MM}mm`);
    expect(at).toContain('A3 landscape');
    const css = pageGeometryCss('a3-landscape');
    expect(css).toContain('width: 400mm');
    expect(css).toContain('min-height: 277mm');
    expect(css).toContain('.print-hint');
  });

  it('builds bilingual A3 paper hint', () => {
    expect(printPaperHintText('ar', 'a3-landscape')).toContain('A3');
    expect(printPaperHintText('fr', 'a3-landscape')).toContain('A3');
    expect(printPaperHintHtml('ar', 'a3-landscape')).toContain('class="print-hint"');
  });
});
