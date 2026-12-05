/**
 * Triggers the download of a file produced in the browser.
 *
 * The object URL is revoked after a short delay so that the browser has finished
 * reading the blob. Returns `false` when the environment cannot create object URLs
 * (for example a test runner), so a caller can report the problem instead of failing.
 */
export function downloadBlob(fileName: string, blob: Blob): boolean {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/** Downloads a text as a file. */
export function downloadText(fileName: string, content: string, mimeType: string): boolean {
  return downloadBlob(fileName, new Blob([content], { type: mimeType }));
}

/** Reads a file selected by the operator as UTF-8 text. */
export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('The file could not be read'));
    reader.readAsText(file);
  });
}
