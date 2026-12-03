/** Current time as an ISO-8601 UTC timestamp. */
export function nowIso(): string {
  return new Date().toISOString();
}

/** Current local calendar date as YYYY-MM-DD. */
export function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
