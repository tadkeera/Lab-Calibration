/**
 * Computes the SHA-256 digest of a buffer as a lowercase hex string.
 *
 * The Web Crypto API is only available in secure contexts (HTTPS or localhost).
 * When it is unavailable the function returns `null` so callers can record that the
 * integrity hash could not be produced instead of storing a misleading value.
 */
export async function sha256Hex(buffer: ArrayBuffer): Promise<string | null> {
  if (typeof crypto === 'undefined' || typeof crypto.subtle === 'undefined') {
    return null;
  }
  // A view created in this realm keeps the call valid when the buffer originates
  // from another realm (for example a jsdom FileReader in tests).
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(buffer));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 digest of the UTF-8 bytes of a string, or `null` when unavailable. */
export async function sha256HexOfText(text: string): Promise<string | null> {
  const bytes = new TextEncoder().encode(text);
  return sha256Hex(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}
