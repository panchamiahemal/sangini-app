import {
  readNamespacedItem,
  writeNamespacedItem,
} from "@/lib/persistence";

export interface GroceryItem {
  id: string;
  name: string;
  quantity: string;
  purchased: boolean;
  sourceDish?: string;
}

export interface PlannedMealEntry {
  dateKey: string; // Local YYYY-MM-DD
  mealTime: string;
  dishId: string;
  dishName: string;
}

export function loadGroceryList(): GroceryItem[] {
  try {
    const raw = readNamespacedItem("groceryList");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const GROCERY_CHANGE_EVENT = "sangini-grocery-changed";

export function saveGroceryList(items: GroceryItem[]): void {
  try {
    writeNamespacedItem("groceryList", JSON.stringify(items));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(GROCERY_CHANGE_EVENT));
    }
  } catch {
    // ignore quota errors
  }
}

export function countPendingGroceryItems(items: GroceryItem[]): number {
  return items.filter((item) => !item.purchased).length;
}

/** Add ingredient names with case-insensitive deduplication (strictly immutable) */
export function addIngredientsToGroceryList(
  current: GroceryItem[],
  ingredients: string[],
  sourceDish?: string
): { items: GroceryItem[]; addedCount: number } {
  let next = current.map((item) => ({ ...item }));
  let addedCount = 0;

  for (const raw of ingredients) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    const matchIdx = next.findIndex(
      (item) => item.name.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (matchIdx >= 0) {
      const existing = next[matchIdx];
      if (existing.purchased) {
        next = next.map((item, idx) =>
          idx === matchIdx ? { ...item, purchased: false } : item
        );
      }
      continue;
    }
    next = [
      {
        id: `groc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleaned,
        quantity: "1",
        purchased: false,
        sourceDish,
      },
      ...next,
    ];
    addedCount += 1;
  }

  saveGroceryList(next);
  return { items: next, addedCount };
}

export function loadMealPlan(): Record<string, PlannedMealEntry> {
  try {
    const raw = readNamespacedItem("mealPlan");
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

export function saveMealPlan(plan: Record<string, PlannedMealEntry>): void {
  try {
    writeNamespacedItem("mealPlan", JSON.stringify(plan));
  } catch {
    // ignore quota errors
  }
}

export function getLocalDateKeyForOffset(dayOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getLocalDateKeyFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
