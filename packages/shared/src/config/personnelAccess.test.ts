import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canEditPersonnel, parseAppSettingBool } from './personnelAccess.ts';

describe('personnelAccess', () => {
  it('parses setting bool like sync_auto', () => {
    assert.equal(parseAppSettingBool(undefined), false);
    assert.equal(parseAppSettingBool('false'), false);
    assert.equal(parseAppSettingBool('true'), true);
    assert.equal(parseAppSettingBool('1'), true);
    assert.equal(parseAppSettingBool('YES'), true);
    assert.equal(parseAppSettingBool('on'), true);
  });

  it('defaults accountant read-only; flag unlocks CRUD', () => {
    assert.equal(canEditPersonnel(['accountant'], false), false);
    assert.equal(canEditPersonnel(['accountant'], true), true);
    assert.equal(canEditPersonnel(['admin'], false), true);
    assert.equal(canEditPersonnel(['personnel'], false), true);
    assert.equal(canEditPersonnel(['accountant', 'personnel'], false), true);
  });
});
