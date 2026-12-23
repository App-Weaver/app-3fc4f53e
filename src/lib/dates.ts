/**
 * Local-timezone YYYY-MM-DD date utilities.
 * Never uses toISOString().slice(0, 10) so daily benchmarks reset at 12:00 AM local time.
 */

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalDateKey(offsetDays = 0): string {
  const now = new Date();
  now.setHours(12, 0, 0, 0); // noon avoids DST boundary edge cases when subtracting days
  now.setDate(now.getDate() + offsetDays);
  return formatLocalDateKey(now);
}

export function getLast7LocalDateKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    keys.push(getLocalDateKey(-i));
  }
  return keys;
}

export function msUntilNextLocalMidnight(): number {
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    1,
    0,
  );
  return Math.max(1000, nextMidnight.getTime() - now.getTime());
}

export function isValidDateKeyFormat(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key);
}

/**
 * Server-side validation for a client's local YYYY-MM-DD date key.
 * Allows +/- 1 day from UTC for official "today" runs (covers UTC-12 to UTC+14)
 * and prevents future-date spoofing. Archive runs allow up to 7 days back.
 */
export function validateDailySeedOnServer(
  seed: string,
  allowArchive = true,
): { valid: boolean; isOfficialWindow: boolean } {
  if (!isValidDateKeyFormat(seed)) {
    return { valid: false, isOfficialWindow: false };
  }
  const parsed = Date.parse(`${seed}T12:00:00Z`);
  if (!Number.isFinite(parsed)) {
    return { valid: false, isOfficialWindow: false };
  }
  const nowUtc = Date.now();
  const diffDays = (parsed - nowUtc) / (24 * 60 * 60 * 1000);
  // Reject dates more than +1.5 days ahead of UTC (prevents future spoofing)
  if (diffDays > 1.5) {
    return { valid: false, isOfficialWindow: false };
  }
  // Official daily window: within +/- 1.5 days of UTC
  const isOfficialWindow = diffDays >= -1.5 && diffDays <= 1.5;
  if (isOfficialWindow) {
    return { valid: true, isOfficialWindow: true };
  }
  if (allowArchive && diffDays >= -8.5) {
    return { valid: true, isOfficialWindow: false };
  }
  return { valid: false, isOfficialWindow: false };
}
