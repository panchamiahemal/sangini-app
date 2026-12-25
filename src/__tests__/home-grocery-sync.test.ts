import { describe, it, expect, beforeEach } from "vitest";
import {
  addIngredientsToGroceryList,
  countPendingGroceryItems,
  loadGroceryList,
  saveGroceryList,
} from "@/lib/groceryList";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
} from "@/lib/auth/storageContext";
import { setActiveStorageMode } from "@/lib/persistence";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}

describe("Home Dashboard & Rasoi shared Grocery List", () => {
  beforeEach(() => {
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
      dispatchEvent: () => true,
    };
    setActiveStorageMode("normal");
  });

  it("uses the exact same backing store and excludes purchased items from pending count", () => {
    expect(loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT)).toEqual([]);
    expect(countPendingGroceryItems(loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT))).toBe(0);

    saveGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT, [
      { id: "1", name: "Oil", quantity: "1L", purchased: false },
      { id: "2", name: "Salt", quantity: "1kg", purchased: true },
      { id: "3", name: "Toor Dal", quantity: "2kg", purchased: false },
    ]);

    const fromStore = loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT);
    expect(fromStore).toHaveLength(3);
    expect(countPendingGroceryItems(fromStore)).toBe(2);
  });

  it("recipe ingredient additions and manual additions stay deduplicated and mode-isolated", () => {
    const initial = loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT);
    const res = addIngredientsToGroceryList(
      UNAUTH_LOCAL_STORAGE_CONTEXT,
      initial,
      ["Milk", "milk", "Bread"],
      "Breakfast"
    );
    expect(res.addedCount).toBe(2);
    expect(loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT)).toHaveLength(2);

    // Demo Mode remains completely isolated
    expect(loadGroceryList(DEMO_STORAGE_CONTEXT)).toEqual([]);
    expect(loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT)).toHaveLength(2);
  });
});
