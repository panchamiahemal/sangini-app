import {
  readNamespacedItem,
  removeNamespacedItem,
  writeNamespacedItem,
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

export function getDailyOrganizerUsage(): DailyOrganizerUsage {
  const today = getTodayDateKey();
  try {
    const raw = readNamespacedItem("organizerDailyUsage");
    if (!raw) return { date: today, count: 0 };
    const parsed = JSON.parse(raw) as Partial<DailyOrganizerUsage>;
    if (
      parsed.date !== today ||
      typeof parsed.count !== "number" ||
      parsed.count < 0
    ) {
      const fresh: DailyOrganizerUsage = { date: today, count: 0 };
      writeNamespacedItem("organizerDailyUsage", JSON.stringify(fresh));
      removeNamespacedItem("organizerTodayScans");
      return fresh;
    }
    return { date: today, count: Math.floor(parsed.count) };
  } catch {
    return { date: today, count: 0 };
  }
}

export function incrementDailyOrganizerUsage(): DailyOrganizerUsage {
  const current = getDailyOrganizerUsage();
  const next: DailyOrganizerUsage = {
    date: current.date,
    count: current.count + 1,
  };
  writeNamespacedItem("organizerDailyUsage", JSON.stringify(next));
  return next;
}

export function markDailyLimitReached(): DailyOrganizerUsage {
  const next: DailyOrganizerUsage = {
    date: getTodayDateKey(),
    count: MAX_DAILY_REAL_SCANS,
  };
  writeNamespacedItem("organizerDailyUsage", JSON.stringify(next));
  return next;
}

export function getSavedTodayScans(): SavedOrganizerScan[] {
  const today = getTodayDateKey();
  try {
    const usage = getDailyOrganizerUsage();
    if (usage.date !== today) return [];
    const raw = readNamespacedItem("organizerTodayScans");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTodayOrganizerScan(
  scan: SavedOrganizerScan
): SavedOrganizerScan[] {
  const existing = getSavedTodayScans();
  const next = [scan, ...existing].slice(0, MAX_DAILY_REAL_SCANS);
  writeNamespacedItem("organizerTodayScans", JSON.stringify(next));
  return next;
}

export function resetRealScanLimit(): void {
  const fresh: DailyOrganizerUsage = { date: getTodayDateKey(), count: 0 };
  writeNamespacedItem("organizerDailyUsage", JSON.stringify(fresh));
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

export function getOrganizerHistory(): OrganizerHistoryItem[] {
  try {
    const raw = readNamespacedItem("organizerHistory");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOrganizerHistoryItem(
  item: OrganizerHistoryItem
): OrganizerHistoryItem[] {
  const existing = getOrganizerHistory().filter((h) => h.id !== item.id);
  const next = [item, ...existing].slice(0, MAX_ORGANIZER_HISTORY);
  writeNamespacedItem("organizerHistory", JSON.stringify(next));
  return next;
}

export function deleteOrganizerHistoryItem(id: string): OrganizerHistoryItem[] {
  const next = getOrganizerHistory().filter((h) => h.id !== id);
  writeNamespacedItem("organizerHistory", JSON.stringify(next));
  return next;
}
