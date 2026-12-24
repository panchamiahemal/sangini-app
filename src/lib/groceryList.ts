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

const GROCERY_KEY = "sangini_grocery_list_v1";
const MEAL_PLAN_KEY = "sangini_meal_plan_v1";

export function loadGroceryList(): GroceryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GROCERY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGroceryList(items: GroceryItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GROCERY_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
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
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MEAL_PLAN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMealPlan(plan: Record<string, PlannedMealEntry>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MEAL_PLAN_KEY, JSON.stringify(plan));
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
