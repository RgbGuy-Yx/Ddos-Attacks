export function isStale(fetchedAt: string, staleAfterMs: number, now = Date.now()): boolean {
  const age = now - Date.parse(fetchedAt);
  return Number.isNaN(age) || age > staleAfterMs;
}
