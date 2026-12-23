export const HANDLE_PREFIXES = [
  "Neon",
  "Turbo",
  "Mint",
  "Apex",
  "Volt",
  "Frost",
  "Crisp",
  "Prime",
  "Gold",
  "Swift",
  "Pixel",
  "Hyper",
] as const;

export const HANDLE_SUFFIXES = [
  "Vendor",
  "Coil",
  "Baron",
  "Kiosk",
  "Soda",
  "Snack",
  "Fleet",
  "Depot",
  "Boss",
  "Bench",
  "Spark",
  "Bot",
] as const;

export function buildHandle(prefix: string, suffix: string, tag?: number): string {
  const base = `${prefix}${suffix}`;
  if (tag && tag > 0) {
    return `${base}-${String(tag).padStart(2, "0")}`;
  }
  return base;
}

export function randomHandle(): string {
  const p = HANDLE_PREFIXES[Math.floor(Math.random() * HANDLE_PREFIXES.length)]!;
  const s = HANDLE_SUFFIXES[Math.floor(Math.random() * HANDLE_SUFFIXES.length)]!;
  const tag = Math.floor(Math.random() * 99) + 1;
  return buildHandle(p, s, tag);
}

export function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // Strip control characters and collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 1 || cleaned.length > 24) return null;
  return cleaned;
}
