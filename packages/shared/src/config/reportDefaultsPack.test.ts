import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  REPORT_DEFAULTS_KIND,
  buildReportDefaultsPack,
  parseReportDefaultsPack,
  splitReportDefaultsApplied,
  stringifyReportDefaultsPack,
} from './reportDefaultsPack';
import { ORG_SETTING_KEYS } from './orgHeader';
import { TRESOR_SETTING_KEYS } from './tresorSettings';
import { EXPORT_SETTING_KEYS } from '../payroll/bankAsciiExport';

describe('reportDefaultsPack', () => {
  it('round-trips org + tresor keys and drops unknown keys', () => {
    const pack = buildReportDefaultsPack({
      [ORG_SETTING_KEYS.directionAr]: 'مديرية الاختبار',
      [TRESOR_SETTING_KEYS.rit]: '00813001913100002192',
      [EXPORT_SETTING_KEYS.ordonnateurCode]: '107413',
      [EXPORT_SETTING_KEYS.ccpDebit]: '00799999000030001239',
      'sync.base_url': 'http://evil',
    });
    assert.equal(pack.kind, REPORT_DEFAULTS_KIND);
    assert.equal(pack.settings[ORG_SETTING_KEYS.directionAr], 'مديرية الاختبار');
    assert.equal(pack.settings[TRESOR_SETTING_KEYS.rit], '00813001913100002192');
    assert.equal(pack.settings[EXPORT_SETTING_KEYS.ordonnateurCode], '107413');
    assert.equal(pack.settings[EXPORT_SETTING_KEYS.ccpDebit], '00799999000030001239');
    assert.equal(pack.settings['sync.base_url'], undefined);

    const parsed = parseReportDefaultsPack(stringifyReportDefaultsPack(pack));
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.applied[ORG_SETTING_KEYS.directionAr], 'مديرية الاختبار');
    const split = splitReportDefaultsApplied(parsed.applied);
    assert.equal(split.org[ORG_SETTING_KEYS.directionAr], 'مديرية الاختبار');
    assert.equal(split.tresor[TRESOR_SETTING_KEYS.rit], '00813001913100002192');
  });

  it('rejects invalid JSON / wrong kind / empty settings', () => {
    assert.equal(parseReportDefaultsPack('{').ok, false);
    assert.equal(
      parseReportDefaultsPack(JSON.stringify({ kind: 'other', settings: { a: '1' } })).ok,
      false,
    );
    assert.equal(
      parseReportDefaultsPack(
        JSON.stringify({ kind: REPORT_DEFAULTS_KIND, settings: { 'sync.x': '1' } }),
      ).ok,
      false,
    );
  });
});
