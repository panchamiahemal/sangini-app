/**
 * Central mode-aware persistence layer.
 * Isolates all user-specific localStorage records between Normal and Demo modes.
 */

export type StorageMode = "normal" | "demo";

export const ACTIVE_MODE_KEY = "sangini_active_mode";
export const MODE_CHANGE_EVENT = "sangini-mode-changed";

export const STORAGE_KEYS = {
  mainState: {
    normal: "sangini_pwa_state_v1",
    demo: "sangini_demo_state_v1",
  },
  groceryList: {
    normal: "sangini_grocery_list_v1",
    demo: "sangini_demo_grocery_list_v1",
  },
  mealPlan: {
    normal: "sangini_meal_plan_v1",
    demo: "sangini_demo_meal_plan_v1",
  },
  organizerDailyUsage: {
    normal: "sangini_organizer_daily_usage",
    demo: "sangini_demo_organizer_daily_usage",
  },
  organizerTodayScans: {
    normal: "sangini_organizer_today_scans",
    demo: "sangini_demo_organizer_today_scans",
  },
  organizerHistory: {
    normal: "sangini_organizer_history",
    demo: "sangini_demo_organizer_history",
  },
  pinLockState: {
    normal: "sangini_pin_lock_state_v1",
    demo: "sangini_demo_pin_lock_state_v1",
  },
} as const;

export type NamespacedKey = keyof typeof STORAGE_KEYS;

// App-wide non-personal keys (kept intentionally un-namespaced)
export const APP_KEYS = {
  firstVisitTs: "sangini_first_visit_ts",
  actionCount: "sangini_action_count",
  feedbackDismissedUntil: "sangini_feedback_dismissed_until",
} as const;

export function getActiveStorageMode(): StorageMode {
  if (typeof window === "undefined") return "normal";
  try {
    return window.sessionStorage.getItem(ACTIVE_MODE_KEY) === "demo"
      ? "demo"
      : "normal";
  } catch {
    return "normal";
  }
}

export function isDemoModeActive(): boolean {
  return getActiveStorageMode() === "demo";
}

export function setActiveStorageMode(mode: StorageMode): void {
  if (typeof window === "undefined") return;
  try {
    if (mode === "demo") {
      window.sessionStorage.setItem(ACTIVE_MODE_KEY, "demo");
    } else {
      window.sessionStorage.removeItem(ACTIVE_MODE_KEY);
    }
    window.dispatchEvent(new CustomEvent(MODE_CHANGE_EVENT, { detail: mode }));
  } catch {
    // ignore storage errors
  }
}

export function resolveStorageKey(
  key: NamespacedKey,
  explicitMode?: StorageMode
): string {
  const mode = explicitMode ?? getActiveStorageMode();
  return STORAGE_KEYS[key][mode];
}

export function readNamespacedItem(
  key: NamespacedKey,
  explicitMode?: StorageMode
): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(resolveStorageKey(key, explicitMode));
  } catch {
    return null;
  }
}

export function writeNamespacedItem(
  key: NamespacedKey,
  value: string,
  explicitMode?: StorageMode
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(resolveStorageKey(key, explicitMode), value);
  } catch {
    // ignore quota errors
  }
}

export function removeNamespacedItem(
  key: NamespacedKey,
  explicitMode?: StorageMode
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(resolveStorageKey(key, explicitMode));
  } catch {
    // ignore errors
  }
}

/**
 * Safely clear ONLY Demo Mode keys. Rejects execution if not in Demo Mode.
 * Never touches normal user records or app-wide configuration keys.
 */
export function clearDemoNamespaceOnly(): boolean {
  if (!isDemoModeActive()) {
    return false;
  }
  const keys = Object.keys(STORAGE_KEYS) as NamespacedKey[];
  for (const k of keys) {
    removeNamespacedItem(k, "demo");
  }
  return true;
}
