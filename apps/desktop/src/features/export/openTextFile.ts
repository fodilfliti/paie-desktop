/**
 * Open a text file via Tauri dialog+fs, or browser file picker fallback.
 * @returns file text, or null if cancelled.
 */
function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export type OpenTextFileOptions = {
  filters?: { name: string; extensions: string[] }[];
};

export async function openTextFile(
  opts?: OpenTextFileOptions,
): Promise<{ path?: string; text: string } | null> {
  const filters = opts?.filters ?? [{ name: 'Text', extensions: ['txt'] }];

  if (isTauriRuntime()) {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const { readTextFile } = await import('@tauri-apps/plugin-fs');
      const path = await open({
        multiple: false,
        filters,
      });
      if (path == null || Array.isArray(path)) return null;
      const text = await readTextFile(path);
      return { path, text };
    } catch {
      // Plugins missing — fall through to browser picker.
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = filters.flatMap((f) => f.extensions.map((e) => `.${e}`)).join(',');
    input.style.display = 'none';
    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) {
        resolve(null);
        return;
      }
      void file.text().then(
        (text) => resolve({ path: file.name, text }),
        () => resolve(null),
      );
    };
    input.oncancel = () => {
      input.remove();
      resolve(null);
    };
    document.body.appendChild(input);
    input.click();
  });
}
