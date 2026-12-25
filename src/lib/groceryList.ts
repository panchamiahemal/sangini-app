import {
  assertValidStorageOperationContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  readScopedItemStrict,
  writeScopedItemStrict,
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

export function loadGroceryList(ctx: StorageOperationContext): GroceryItem[] {
  const validCtx = assertValidStorageOperationContext(ctx);
  const res = readScopedItemStrict("groceryList", validCtx);
  if (!res.ok) {
    throw new Error(res.error || "grocery_read_failed");
  }
  const raw = res.value ?? null;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const GROCERY_CHANGE_EVENT = "sangini-grocery-changed";

export function saveGroceryList(
  ctx: StorageOperationContext,
  items: GroceryItem[]
): void {
  const validCtx = assertValidStorageOperationContext(ctx);
  const res = writeScopedItemStrict("groceryList", validCtx, JSON.stringify(items));
  if (!res.ok) {
    throw new Error(res.error || "grocery_write_failed");
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GROCERY_CHANGE_EVENT));
  }
}

export function countPendingGroceryItems(items: GroceryItem[]): number {
  return items.filter((item) => !item.purchased).length;
}

/** Add ingredient names with case-insensitive deduplication (strictly immutable) */
export function addIngredientsToGroceryList(
  ctx: StorageOperationContext,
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

  saveGroceryList(ctx, next);
  return { items: next, addedCount };
}

export function loadMealPlan(
  ctx: StorageOperationContext
): Record<string, PlannedMealEntry> {
  const validCtx = assertValidStorageOperationContext(ctx);
  const res = readScopedItemStrict("mealPlan", validCtx);
  if (!res.ok) {
    throw new Error(res.error || "meal_plan_read_failed");
  }
  const raw = res.value ?? null;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

export function saveMealPlan(
  ctx: StorageOperationContext,
  plan: Record<string, PlannedMealEntry>
): void {
  const validCtx = assertValidStorageOperationContext(ctx);
  const res = writeScopedItemStrict("mealPlan", validCtx, JSON.stringify(plan));
  if (!res.ok) {
    throw new Error(res.error || "meal_plan_write_failed");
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
