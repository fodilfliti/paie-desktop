import type { SyncTable } from './tables.ts';

/** Outbox / wire op for a full-row envelope. */
export type SyncOp = 'upsert' | 'delete';

/**
 * Cleartext metadata only — never personnel/payroll field plaintext.
 * The encrypted blob is `payload_enc` (`v1.` AES-GCM of full row JSON).
 */
export interface SyncEnvelopeMeta {
  institutionId: string;
  entityTable: SyncTable | string;
  entityId: string;
  op: SyncOp;
  /** ISO-8601 from source row `updated_at`. */
  updatedAt: string;
  deviceId?: string;
  /** Opaque ciphertext; server stores as-is. */
  payloadEnc: string;
}

/** Local SQLite `offline_outbox` row (record-level envelope). */
export interface OutboxRow {
  id: string;
  entityTable: string;
  entityId: string;
  op: SyncOp;
  payloadEnc: string;
  updatedAtSource: string;
  deviceId: string | null;
  createdAt: string;
  updatedAt: string;
  isDeleted: number;
  isSynced: number;
}

export interface PushItem {
  outboxId: string;
  institutionId: string;
  entityTable: string;
  entityId: string;
  op: SyncOp;
  updatedAt: string;
  deviceId?: string;
  payloadEnc: string;
}

export interface PushBatch {
  institutionId: string;
  deviceId: string;
  items: PushItem[];
}

export interface PushAckItem {
  outboxId: string;
  entityTable: string;
  entityId: string;
  /** accepted | rejected_stale | error */
  status: 'accepted' | 'rejected_stale' | 'error';
  message?: string;
}

export interface PushResponse {
  results: PushAckItem[];
  serverTime: string;
}

export interface PullRecord {
  institutionId: string;
  entityTable: string;
  entityId: string;
  op: SyncOp;
  updatedAt: string;
  deviceId?: string;
  payloadEnc: string;
  isDeleted: boolean;
}

export interface PullResponse {
  records: PullRecord[];
  serverTime: string;
  /** Cursor for next pull (`updated_at` watermark). */
  nextSince: string;
}

export interface RehydrateRequest {
  institutionId: string;
  deviceId: string;
  /** Optional: only these tables; default = all sync tables. */
  tables?: string[];
}

export interface RehydrateResponse {
  records: PullRecord[];
  serverTime: string;
  count: number;
}

export interface MediaUploadBody {
  institutionId: string;
  fileId: string;
  ownerEntity: string;
  ownerId: string;
  mime?: string;
  contentHash?: string;
  /** Base64 or ciphertext blob — client encrypts before upload. */
  payloadEnc: string;
  updatedAt: string;
  deviceId?: string;
}

/** Cleartext probe: empty vs already-synced institution store. */
export interface SyncServerStatus {
  institutionId: string;
  recordCount: number;
  syncedBefore: boolean;
  oldestUpdatedAt: string | null;
  newestUpdatedAt: string | null;
  serverTime: string;
}
