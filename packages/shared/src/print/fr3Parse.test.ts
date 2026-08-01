import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  frUnitsToMm,
  parseFrNumber,
  parseFr3PageMeta,
  parseFr3FieldBoxes,
} from './fr3Parse.ts';

describe('fr3Parse', () => {
  it('parses French decimal commas', () => {
    assert.equal(parseFrNumber('453,5436'), 453.5436);
    assert.equal(parseFrNumber('25'), 25);
  });

  it('converts FR units to mm (96 dpi)', () => {
    assert.ok(Math.abs(frUnitsToMm(96) - 25.4) < 1e-9);
    assert.ok(Math.abs(frUnitsToMm(1020.4731) - 270) < 0.02);
  });

  it('parses mandat-like page meta', () => {
    const xml = `<?xml version="1.0"?>
<TfrxReport>
  <TfrxReportPage Name="Page1" Orientation="poLandscape" PaperWidth="320" PaperHeight="320"
    LeftMargin="25" RightMargin="25" TopMargin="10" BottomMargin="10"/>
  <TfrxMemoView Name="Memo7" Left="0" Top="0" Width="400,62981386" Height="49,13389" Text="حوالة"/>
  <TfrxShapeView Name="Shape1" Left="86,92919" Top="166,29932" Width="98,26778" Height="41,57483"/>
</TfrxReport>`;
    const page = parseFr3PageMeta(xml)!;
    assert.equal(page.paperWidthMm, 320);
    assert.equal(page.leftMarginMm, 25);
    assert.equal(page.landscape, true);
    const fields = parseFr3FieldBoxes(xml);
    assert.equal(fields.length, 2);
    assert.equal(fields[0].name, 'Memo7');
    assert.equal(fields[1].kind, 'shape');
  });
});
