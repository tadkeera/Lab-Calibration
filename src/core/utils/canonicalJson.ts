/**
 * JSON with a stable key order.
 *
 * The same data always produces the same text, so a hash computed over it does not
 * depend on the order in which the browser enumerated the properties of an object.
 * Binary content (`ArrayBuffer`, typed arrays) is rejected: it must be encoded
 * before it can be hashed.
 */
export function isArrayBuffer(value: unknown): value is ArrayBuffer {
  // `instanceof` fails for a buffer that originates from another realm (a value
  // read back from IndexedDB in a test runner); the brand check does not.
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  if (isArrayBuffer(value) || ArrayBuffer.isView(value)) {
    throw new TypeError('Binary content must be encoded before it is serialised');
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return 'null';
  return JSON.stringify(value);
}
