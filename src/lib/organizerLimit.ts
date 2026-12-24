const DAILY_USAGE_KEY = "sangini_organizer_daily_usage";
const TODAY_SCANS_KEY = "sangini_organizer_today_scans";
export const MAX_DAILY_REAL_SCANS = 2;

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
  if (typeof window === "undefined") {
    return { date: today, count: 0 };
  }
  try {
    const raw = window.localStorage.getItem(DAILY_USAGE_KEY);
    if (!raw) return { date: today, count: 0 };
    const parsed = JSON.parse(raw) as Partial<DailyOrganizerUsage>;
    if (parsed.date !== today || typeof parsed.count !== "number" || parsed.count < 0) {
      const fresh: DailyOrganizerUsage = { date: today, count: 0 };
      window.localStorage.setItem(DAILY_USAGE_KEY, JSON.stringify(fresh));
      window.localStorage.removeItem(TODAY_SCANS_KEY);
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
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DAILY_USAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function markDailyLimitReached(): DailyOrganizerUsage {
  const next: DailyOrganizerUsage = {
    date: getTodayDateKey(),
    count: MAX_DAILY_REAL_SCANS,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DAILY_USAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function getSavedTodayScans(): SavedOrganizerScan[] {
  const today = getTodayDateKey();
  if (typeof window === "undefined") return [];
  try {
    const usage = getDailyOrganizerUsage();
    if (usage.date !== today) return [];
    const raw = window.localStorage.getItem(TODAY_SCANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTodayOrganizerScan(scan: SavedOrganizerScan): SavedOrganizerScan[] {
  const existing = getSavedTodayScans();
  const next = [scan, ...existing].slice(0, MAX_DAILY_REAL_SCANS);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(TODAY_SCANS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function resetRealScanLimit(): void {
  if (typeof window === "undefined") return;
  try {
    const fresh: DailyOrganizerUsage = { date: getTodayDateKey(), count: 0 };
    window.localStorage.setItem(DAILY_USAGE_KEY, JSON.stringify(fresh));
  } catch {
    // ignore storage errors
  }
}

const HISTORY_KEY = "sangini_organizer_history";
export const MAX_ORGANIZER_HISTORY = 10;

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
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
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
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // If quota tight, retry keeping only the latest 3
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 3)));
      } catch {
        // ignore
      }
    }
  }
  return next;
}

export function deleteOrganizerHistoryItem(id: string): OrganizerHistoryItem[] {
  const next = getOrganizerHistory().filter((h) => h.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}
