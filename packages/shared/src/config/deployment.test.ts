import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_DEPLOY_MODE,
  isCloudSyncEnabled,
  parseDeployMode,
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
  });

  it('outbox only outside standalone', () => {
    assert.equal(shouldQueueOutbox('standalone'), false);
    assert.equal(shouldQueueOutbox('cloud_pending'), true);
    assert.equal(shouldQueueOutbox('cloud_active'), true);
    assert.equal(shouldQueueOutbox('lan_hub'), true);
  });

  it('HTTP sync only when cloud_active', () => {
    assert.equal(isCloudSyncEnabled('standalone'), false);
    assert.equal(isCloudSyncEnabled('cloud_pending'), false);
    assert.equal(isCloudSyncEnabled('cloud_active'), true);
  });
});
