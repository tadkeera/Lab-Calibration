/**
 * Base64 conversion of binary content.
 *
 * Used wherever binary data must be written as text: backup files, images embedded
 * in a document. Decoding rejects anything that is not valid base64 instead of
 * silently producing damaged bytes.
 */

const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** Encodes bytes as base64 without blowing the call stack on large buffers. */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/** Decodes base64 into bytes; throws when the text is not valid base64. */
export function base64ToBytes(text: string): Uint8Array {
  if (!BASE64_PATTERN.test(text)) {
    throw new TypeError('Invalid base64 content');
  }
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** UTF-8 bytes of a string. */
export function textToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** Whether a text is valid base64. */
export function isBase64(text: string): boolean {
  return BASE64_PATTERN.test(text);
}
