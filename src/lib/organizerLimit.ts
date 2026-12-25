import {
  assertValidStorageOperationContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  readScopedItemStrict,
  removeScopedItemStrict,
  writeScopedItemStrict,
} from "@/lib/persistence";

export const MAX_DAILY_REAL_SCANS = 2;
export const MAX_ORGANIZER_HISTORY = 10;

export interface DailyOrganizerUsage {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface SavedOrganizerScan {
  id: string;
  createdAt: string;
  photoDataUrl: string;
  detectedSpace: string;
  detectedItems: string[];
  steps: string[];
  suggestedProducts: { title: string; price: number; reason?: string }[];
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Check server-validated HttpOnly VIP session status (never trusts localStorage or JS cookies) */
export async function fetchVipStatus(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const res = await fetch("/api/vip/verify", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.vip);
  } catch {
    return false;
  }
}

export async function clearServerVipSession(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await fetch("/api/vip/verify", {
      method: "DELETE",
      credentials: "same-origin",
    });
  } catch {
    // ignore
  }
}

function assertStorageOk(res: { ok: boolean; error?: string }, fallback: string): void {
  if (!res.ok) {
    throw new Error(res.error || fallback);
  }
}

export function getDailyOrganizerUsage(
  ctx: StorageOperationContext
): DailyOrganizerUsage {
  const validCtx = assertValidStorageOperationContext(ctx);
  const today = getTodayDateKey();
  const readRes = readScopedItemStrict("organizerDailyUsage", validCtx);
  assertStorageOk(readRes, "organizer_usage_read_failed");
  const raw = readRes.value ?? null;
  if (!raw) return { date: today, count: 0 };

  let parsed: Partial<DailyOrganizerUsage>;
  try {
    parsed = JSON.parse(raw) as Partial<DailyOrganizerUsage>;
  } catch {
    return { date: today, count: 0 };
  }

  if (
    parsed.date !== today ||
    typeof parsed.count !== "number" ||
    parsed.count < 0
  ) {
    const fresh: DailyOrganizerUsage = { date: today, count: 0 };
    assertStorageOk(
      writeScopedItemStrict("organizerDailyUsage", validCtx, JSON.stringify(fresh)),
      "organizer_usage_write_failed"
    );
    assertStorageOk(
      removeScopedItemStrict("organizerTodayScans", validCtx),
      "organizer_scans_remove_failed"
    );
    return fresh;
  }
  return { date: today, count: Math.floor(parsed.count) };
}

export function incrementDailyOrganizerUsage(
  ctx: StorageOperationContext
): DailyOrganizerUsage {
  const validCtx = assertValidStorageOperationContext(ctx);
  const current = getDailyOrganizerUsage(validCtx);
  const next: DailyOrganizerUsage = {
    date: current.date,
    count: current.count + 1,
  };
  assertStorageOk(
    writeScopedItemStrict("organizerDailyUsage", validCtx, JSON.stringify(next)),
    "organizer_usage_write_failed"
  );
  return next;
}

export function markDailyLimitReached(
  ctx: StorageOperationContext
): DailyOrganizerUsage {
  const validCtx = assertValidStorageOperationContext(ctx);
  const next: DailyOrganizerUsage = {
    date: getTodayDateKey(),
    count: MAX_DAILY_REAL_SCANS,
  };
  assertStorageOk(
    writeScopedItemStrict("organizerDailyUsage", validCtx, JSON.stringify(next)),
    "organizer_usage_write_failed"
  );
  return next;
}

export function getSavedTodayScans(
  ctx: StorageOperationContext
): SavedOrganizerScan[] {
  const validCtx = assertValidStorageOperationContext(ctx);
  const today = getTodayDateKey();
  const usage = getDailyOrganizerUsage(validCtx);
  if (usage.date !== today) return [];
  const readRes = readScopedItemStrict("organizerTodayScans", validCtx);
  assertStorageOk(readRes, "organizer_scans_read_failed");
  const raw = readRes.value ?? null;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTodayOrganizerScan(
  ctx: StorageOperationContext,
  scan: SavedOrganizerScan
): SavedOrganizerScan[] {
  const validCtx = assertValidStorageOperationContext(ctx);
  const existing = getSavedTodayScans(validCtx);
  const next = [scan, ...existing].slice(0, MAX_DAILY_REAL_SCANS);
  assertStorageOk(
    writeScopedItemStrict("organizerTodayScans", validCtx, JSON.stringify(next)),
    "organizer_scans_write_failed"
  );
  return next;
}

export function resetRealScanLimit(ctx: StorageOperationContext): void {
  const validCtx = assertValidStorageOperationContext(ctx);
  const fresh: DailyOrganizerUsage = { date: getTodayDateKey(), count: 0 };
  assertStorageOk(
    writeScopedItemStrict("organizerDailyUsage", validCtx, JSON.stringify(fresh)),
    "organizer_usage_write_failed"
  );
}

export interface OrganizerHistoryItem {
  id: string;
  createdAt: string;
  beforeImage: string;
  afterImage: string;
  detectedSpace: string;
  detectedItems: string[];
  steps: string[];
  suggestedProducts: { title: string; price: number; reason?: string }[];
  isRealAi: boolean;
  imageSource?: "gemini-image" | "pollinations-flux" | "sample" | "none";
}

export function getOrganizerHistory(
  ctx: StorageOperationContext
): OrganizerHistoryItem[] {
  const validCtx = assertValidStorageOperationContext(ctx);
  const readRes = readScopedItemStrict("organizerHistory", validCtx);
  assertStorageOk(readRes, "organizer_history_read_failed");
  const raw = readRes.value ?? null;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOrganizerHistoryItem(
  ctx: StorageOperationContext,
  item: OrganizerHistoryItem
): OrganizerHistoryItem[] {
  const validCtx = assertValidStorageOperationContext(ctx);
  const existing = getOrganizerHistory(validCtx).filter((h) => h.id !== item.id);
  const next = [item, ...existing].slice(0, MAX_ORGANIZER_HISTORY);
  assertStorageOk(
    writeScopedItemStrict("organizerHistory", validCtx, JSON.stringify(next)),
    "organizer_history_write_failed"
  );
  return next;
}

export function deleteOrganizerHistoryItem(
  ctx: StorageOperationContext,
  id: string
): OrganizerHistoryItem[] {
  const validCtx = assertValidStorageOperationContext(ctx);
  const next = getOrganizerHistory(validCtx).filter((h) => h.id !== id);
  assertStorageOk(
    writeScopedItemStrict("organizerHistory", validCtx, JSON.stringify(next)),
    "organizer_history_write_failed"
  );
  return next;
}
