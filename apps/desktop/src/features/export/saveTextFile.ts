/**
 * Save a text/XML export via Tauri dialog+fs, or browser download fallback.
 */
function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function downloadBlob(filename: string, data: BlobPart, mime: string): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export type SaveTextFileOptions = {
  /** Dialog filter label + extensions (default: Text / txt). */
  filters?: { name: string; extensions: string[] }[];
  mime?: string;
};

/**
 * @returns true if saved/downloaded; false if user cancelled Tauri dialog.
 */
export async function saveTextFile(
  filename: string,
  text: string,
  opts?: SaveTextFileOptions,
): Promise<boolean> {
  const filters = opts?.filters ?? [{ name: 'Text', extensions: ['txt'] }];
  const mime = opts?.mime ?? 'text/plain;charset=ascii';

  if (isTauriRuntime()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeTextFile } = await import('@tauri-apps/plugin-fs');
      const path = await save({
        defaultPath: filename,
        filters,
      });
      if (path == null) return false;
      await writeTextFile(path, text);
      return true;
    } catch {
      // Plugins missing or denied — fall through to Blob.
    }
  }
  downloadBlob(filename, text, mime);
  return true;
}

/** Save binary file (e.g. G50A .xlsx). */
export async function saveBinaryFile(
  filename: string,
  buffer: Uint8Array,
  opts?: SaveTextFileOptions,
): Promise<boolean> {
  const filters = opts?.filters ?? [{ name: 'Excel', extensions: ['xlsx'] }];
  const mime =
    opts?.mime ?? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  if (isTauriRuntime()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeFile } = await import('@tauri-apps/plugin-fs');
      const path = await save({
        defaultPath: filename,
        filters,
      });
      if (path == null) return false;
      await writeFile(path, buffer);
      return true;
    } catch {
      // Plugins missing or denied — fall through to Blob.
    }
  }
  downloadBlob(filename, buffer, mime);
  return true;
}

/** Save CCP/Trésor/Banques TXT wire or SpreadsheetML .xls review file. */
export async function saveBankExportFile(
  filename: string,
  text: string,
  format: 'txt' | 'excel',
): Promise<boolean> {
  if (format === 'excel') {
    return saveTextFile(filename, text, {
      filters: [{ name: 'Excel', extensions: ['xls'] }],
      mime: 'application/vnd.ms-excel',
    });
  }
  return saveTextFile(filename, text, {
    filters: [{ name: 'Text', extensions: ['txt'] }],
    mime: 'text/plain;charset=ascii',
  });
}

/** Save binary Excel export (G50A .xlsx). */
export async function saveBankExportBinary(
  filename: string,
  buffer: Uint8Array,
): Promise<boolean> {
  return saveBinaryFile(filename, buffer, {
    filters: [{ name: 'Excel', extensions: ['xlsx'] }],
  });
}
