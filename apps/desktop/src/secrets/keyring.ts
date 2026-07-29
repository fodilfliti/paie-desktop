/**
 * Resolve secrets: OS keyring (Tauri) → env bootstrap.
 * E2EE key is 64 hex chars (32 bytes).
 */
import { invoke } from '@tauri-apps/api/core';
import { importAesKeyFromHex, type AesRawKey } from '@paie/shared';
import { desktopBootstrap } from '../config/env';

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

function normalizeHex(hex: string | null | undefined): string {
  return (hex ?? '').trim().replace(/^0x/i, '');
}

/** Env bootstrap hex when valid (64 hex chars). */
export function envE2eeMasterKeyHex(): string | null {
  const clean = normalizeHex(desktopBootstrap.e2eeMasterKeyHex);
  if (clean.length === 64 && /^[0-9a-fA-F]+$/.test(clean)) return clean.toLowerCase();
  return null;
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
 * Primary AES key for field encryption.
 * Tauri: OS keyring (first create seeded from VITE_OJOR_E2EE_MASTER_KEY_HEX when set).
 * Browser: env hex only.
 */
export async function resolveE2eeAesKey(): Promise<AesRawKey | null> {
  try {
    let hex = '';
    if (isTauri()) {
      const preferred = envE2eeMasterKeyHex();
      hex = await invoke<string>('keyring_get_or_create_e2ee_key', {
        preferredHex: preferred,
      });
    } else {
      hex = envE2eeMasterKeyHex() ?? '';
    }
    const clean = normalizeHex(hex);
    if (!clean) return null;
    return importAesKeyFromHex(clean);
  } catch (e) {
    console.warn('[OjorDesk] E2EE key unavailable', e);
    return null;
  }
}

/**
 * Ordered decrypt candidates: keyring/primary first, then env hex if different.
 * Used when ciphertext may have been written under either source.
 */
export async function resolveE2eeAesKeyCandidates(): Promise<AesRawKey[]> {
  const out: AesRawKey[] = [];
  const seen = new Set<string>();

  const pushHex = async (hex: string | null) => {
    if (!hex || seen.has(hex)) return;
    seen.add(hex);
    try {
      out.push(await importAesKeyFromHex(hex));
    } catch (e) {
      console.warn('[OjorDesk] skip invalid E2EE hex', e);
    }
  };

  try {
    if (isTauri()) {
      const preferred = envE2eeMasterKeyHex();
      const hex = normalizeHex(
        await invoke<string>('keyring_get_or_create_e2ee_key', {
          preferredHex: preferred,
        }),
      );
      await pushHex(hex || null);
    }
  } catch (e) {
    console.warn('[OjorDesk] keyring E2EE unavailable', e);
  }

  await pushHex(envE2eeMasterKeyHex());
  return out;
}
