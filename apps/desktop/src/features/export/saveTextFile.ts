/**
 * Save a text/XML export via Tauri dialog+fs, or browser download fallback.
 */
function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function downloadBlob(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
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

/** Save CCP/Trésor/Banques TXT wire or Excel SpreadsheetML review file. */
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
