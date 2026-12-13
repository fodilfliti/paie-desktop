import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isBddImportAllowed, parseAllowBddImport } from './bddImport.ts';

describe('bddImport gate', () => {
  it('defaults to allowed', () => {
    assert.equal(parseAllowBddImport(undefined), true);
    assert.equal(parseAllowBddImport(''), true);
    assert.equal(isBddImportAllowed({}), true);
  });

  it('parses off/on', () => {
    assert.equal(parseAllowBddImport('0'), false);
    assert.equal(parseAllowBddImport('off'), false);
    assert.equal(parseAllowBddImport('1'), true);
    assert.equal(isBddImportAllowed({ OJOR_ALLOW_BDD_IMPORT: '0' }), false);
    assert.equal(isBddImportAllowed({ VITE_OJOR_ALLOW_BDD_IMPORT: 'on' }), true);
  });
});
