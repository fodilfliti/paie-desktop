/**
 * Resolve secrets: OS keyring (Tauri) → env bootstrap → generate.
 * E2EE key is hex (64 chars); CryptoService expects base64url raw key.
 */
import { invoke } from '@tauri-apps/api/core';
import { desktopBootstrap } from '../config/env';
import { importAesKeyFromBase64Url, type AesRawKey } from '../crypto/CryptoService';

export interface KeyringStatusDto {
  available: boolean;
  dbKeyPresent: boolean;
  e2eeKeyPresent: boolean;
  cipherVersion: string | null;
  dbPath: string | null;
  message: string;
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function hexToBase64Url(hex: string): string {
  const clean = hex.trim().replace(/^0x/i, '');
  if (clean.length !== 64 || !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error('E2EE key must be 64 hex chars (32 bytes)');
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Load keyring status (Tauri only). */
export async function loadKeyringStatus(): Promise<KeyringStatusDto | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<KeyringStatusDto>('keyring_status');
  } catch {
    return {
      available: false,
      dbKeyPresent: false,
      e2eeKeyPresent: false,
      cipherVersion: null,
      dbPath: null,
      message: 'keyring_status failed',
    };
  }
}

/**
 * Resolve AES key for field encryption.
 * Prefer OS keyring; fall back to VITE_OJOR_E2EE_MASTER_KEY_HEX in browser/dev.
 */
export async function resolveE2eeAesKey(): Promise<AesRawKey | null> {
  try {
    let hex = '';
    if (isTauri()) {
      hex = await invoke<string>('keyring_get_or_create_e2ee_key');
    } else {
      hex = desktopBootstrap.e2eeMasterKeyHex;
    }
    if (!hex?.trim()) return null;
    return importAesKeyFromBase64Url(hexToBase64Url(hex));
  } catch (e) {
    console.warn('[OjorDesk] E2EE key unavailable', e);
    return null;
  }
}
