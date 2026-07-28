/**
 * Save a text file via Tauri dialog+fs, or browser download fallback.
 */
function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function downloadBlob(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/plain;charset=ascii' });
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

/**
 * @returns true if saved/downloaded; false if user cancelled Tauri dialog.
 */
export async function saveTextFile(filename: string, text: string): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeTextFile } = await import('@tauri-apps/plugin-fs');
      const path = await save({
        defaultPath: filename,
        filters: [{ name: 'Text', extensions: ['txt'] }],
      });
      if (path == null) return false;
      await writeTextFile(path, text);
      return true;
    } catch {
      // Plugins missing or denied — fall through to Blob.
    }
  }
  downloadBlob(filename, text);
  return true;
}
