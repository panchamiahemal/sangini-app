import { describe, it, expect, beforeEach } from "vitest";
import {
  addIngredientsToGroceryList,
  countPendingGroceryItems,
  loadGroceryList,
  saveGroceryList,
} from "@/lib/groceryList";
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
    expect(loadGroceryList()).toEqual([]);
    expect(countPendingGroceryItems(loadGroceryList())).toBe(0);

    saveGroceryList([
      { id: "1", name: "Oil", quantity: "1L", purchased: false },
      { id: "2", name: "Salt", quantity: "1kg", purchased: true },
      { id: "3", name: "Toor Dal", quantity: "2kg", purchased: false },
    ]);

    const fromStore = loadGroceryList();
    expect(fromStore).toHaveLength(3);
    expect(countPendingGroceryItems(fromStore)).toBe(2);
  });

  it("recipe ingredient additions and manual additions stay deduplicated and mode-isolated", () => {
    const initial = loadGroceryList();
    const res = addIngredientsToGroceryList(initial, ["Milk", "milk", "Bread"], "Breakfast");
    expect(res.addedCount).toBe(2);
    expect(loadGroceryList()).toHaveLength(2);

    // Demo Mode remains completely isolated
    setActiveStorageMode("demo");
    expect(loadGroceryList()).toEqual([]);
    setActiveStorageMode("normal");
    expect(loadGroceryList()).toHaveLength(2);
  });
});
