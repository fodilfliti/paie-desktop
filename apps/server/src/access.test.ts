import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { blockMatches, normalizeIp } from './access.ts';

describe('access block matching', () => {
  it('normalizes IPv4-mapped IPv6', () => {
    assert.equal(normalizeIp('::ffff:192.168.1.10'), '192.168.1.10');
  });

  it('matches IP-only blocks', () => {
    assert.equal(
      blockMatches({
        blockIp: '10.0.0.5',
        blockDeviceId: null,
        clientIp: '10.0.0.5',
        deviceId: 'dev-a',
      }),
      true,
    );
    assert.equal(
      blockMatches({
        blockIp: '10.0.0.5',
        blockDeviceId: null,
        clientIp: '10.0.0.6',
        deviceId: 'dev-a',
      }),
      false,
    );
  });

  it('matches device-only blocks', () => {
    assert.equal(
      blockMatches({
        blockIp: null,
        blockDeviceId: 'dev-a',
        clientIp: '1.2.3.4',
        deviceId: 'dev-a',
      }),
      true,
    );
    assert.equal(
      blockMatches({
        blockIp: null,
        blockDeviceId: 'dev-a',
        clientIp: '1.2.3.4',
        deviceId: 'dev-b',
      }),
      false,
    );
  });

  it('requires both when IP and device are set', () => {
    assert.equal(
      blockMatches({
        blockIp: '10.0.0.5',
        blockDeviceId: 'dev-a',
        clientIp: '10.0.0.5',
        deviceId: 'dev-a',
      }),
      true,
    );
    assert.equal(
      blockMatches({
        blockIp: '10.0.0.5',
        blockDeviceId: 'dev-a',
        clientIp: '10.0.0.5',
        deviceId: 'dev-b',
      }),
      false,
    );
  });
});
