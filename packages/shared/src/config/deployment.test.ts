import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_DEPLOY_MODE,
  DEFAULT_LOCAL_FIELD_CRYPTO,
  isCloudSyncEnabled,
  isLiveSyncMode,
  localFieldCryptoSettingValue,
  parseDeployMode,
  parseLocalFieldCrypto,
  shouldQueueOutbox,
} from './deployment.ts';

describe('deployment', () => {
  it('defaults to standalone', () => {
    assert.equal(DEFAULT_DEPLOY_MODE, 'standalone');
    assert.equal(parseDeployMode(undefined), 'standalone');
    assert.equal(parseDeployMode(''), 'standalone');
    assert.equal(parseDeployMode('nope'), 'standalone');
  });

  it('parses known modes', () => {
    assert.equal(parseDeployMode('standalone'), 'standalone');
    assert.equal(parseDeployMode('CLOUD_PENDING'), 'cloud_pending');
    assert.equal(parseDeployMode('cloud_active'), 'cloud_active');
    assert.equal(parseDeployMode('lan_hub'), 'lan_hub');
  });

  it('outbox only outside standalone', () => {
    assert.equal(shouldQueueOutbox('standalone'), false);
    assert.equal(shouldQueueOutbox('cloud_pending'), true);
    assert.equal(shouldQueueOutbox('cloud_active'), true);
    assert.equal(shouldQueueOutbox('lan_hub'), true);
  });

  it('HTTP sync when cloud_active or lan_hub', () => {
    assert.equal(isLiveSyncMode('standalone'), false);
    assert.equal(isLiveSyncMode('cloud_pending'), false);
    assert.equal(isLiveSyncMode('cloud_active'), true);
    assert.equal(isLiveSyncMode('lan_hub'), true);
    assert.equal(isCloudSyncEnabled('standalone'), false);
    assert.equal(isCloudSyncEnabled('cloud_pending'), false);
    assert.equal(isCloudSyncEnabled('cloud_active'), true);
    assert.equal(isCloudSyncEnabled('lan_hub'), true);
  });

  it('local field crypto defaults off', () => {
    assert.equal(DEFAULT_LOCAL_FIELD_CRYPTO, false);
    assert.equal(parseLocalFieldCrypto(undefined), false);
    assert.equal(parseLocalFieldCrypto(''), false);
    assert.equal(parseLocalFieldCrypto('0'), false);
    assert.equal(parseLocalFieldCrypto('1'), true);
    assert.equal(parseLocalFieldCrypto('true'), true);
    assert.equal(parseLocalFieldCrypto('off'), false);
    assert.equal(localFieldCryptoSettingValue(true), '1');
    assert.equal(localFieldCryptoSettingValue(false), '0');
  });
});