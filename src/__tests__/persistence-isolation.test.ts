import { describe, it, expect, beforeEach } from "vitest";
import {
  clearDemoNamespaceOnly,
  readNamespacedItem,
  removeNamespacedItem,
  setActiveStorageMode,
  STORAGE_KEYS,
  writeNamespacedItem,
} from "@/lib/persistence";
import { createCleanInitialState } from "@/lib/seed";
import {
  addIngredientsToGroceryList,
  loadGroceryList,
  loadMealPlan,
  saveGroceryList,
  saveMealPlan,
} from "@/lib/groceryList";
import {
  getDailyOrganizerUsage,
  getOrganizerHistory,
  incrementDailyOrganizerUsage,
  saveOrganizerHistoryItem,
} from "@/lib/organizerLimit";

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

describe("Stage 1 & 2 — Clean initial state & complete Demo Mode isolation", () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    const listeners = new Set<() => void>();
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage,
      sessionStorage,
      dispatchEvent: () => {
        listeners.forEach((fn) => fn());
        return true;
      },
    };
  });

  it("createCleanInitialState contains zero fictional personal records", () => {
    const clean = createCleanInitialState();
    expect(clean.profile.name).toBe("");
    expect(clean.profile.city).toBe("");
    expect(clean.profile.language).toBe("gu");
    expect(clean.profile.onboarded).toBe(false);
    expect(clean.profile.pinCode).toBe("");
    expect(clean.familyMembers).toEqual([]);
    expect(clean.expenses).toEqual([]);
    expect(clean.vendors).toEqual([]);
    expect(clean.maidAttendance).toEqual([]);
    expect(clean.hunarPosts).toEqual([]);
    expect(clean.hunarOrders).toEqual([]);
    expect(clean.chat).toEqual([]);
    expect(clean.rewards.coins).toBe(0);
    expect(clean.rewards.streakDays).toBe(0);
  });

  it("isolates grocery list, meal plan, organizer history, usage, and main state across modes", () => {
    // 1. Write personal records in Normal Mode
    setActiveStorageMode("normal");
    writeNamespacedItem("mainState", JSON.stringify({ personal: true }));
    saveGroceryList([{ id: "g1", name: "Milk", quantity: "1L", purchased: false }]);
    saveMealPlan({
      "2026-12-24_lunch": {
        dateKey: "2026-12-24",
        mealTime: "lunch",
        dishId: "d1",
        dishName: "Personal Khichdi",
      },
    });
    incrementDailyOrganizerUsage();
    saveOrganizerHistoryItem({
      id: "org-p1",
      createdAt: "2026-12-24T10:00:00Z",
      beforeImage: "b1",
      afterImage: "a1",
      detectedSpace: "Personal Shelf",
      detectedItems: ["Dabba"],
      steps: ["s1", "s2", "s3"],
      suggestedProducts: [],
      isRealAi: false,
    });

    // 2. Switch to Demo Mode and verify personal data is NOT visible
    setActiveStorageMode("demo");
    expect(readNamespacedItem("mainState")).toBeNull();
    expect(loadGroceryList()).toEqual([]);
    expect(loadMealPlan()).toEqual({});
    expect(getDailyOrganizerUsage().count).toBe(0);
    expect(getOrganizerHistory()).toEqual([]);

    // 3. Write Demo records
    writeNamespacedItem("mainState", JSON.stringify({ demo: true }));
    saveGroceryList([{ id: "dg1", name: "Demo Sugar", quantity: "2kg", purchased: false }]);
    saveMealPlan({
      "2026-12-24_dinner": {
        dateKey: "2026-12-24",
        mealTime: "dinner",
        dishId: "dd1",
        dishName: "Demo Dal",
      },
    });
    saveOrganizerHistoryItem({
      id: "org-d1",
      createdAt: "2026-12-24T11:00:00Z",
      beforeImage: "db1",
      afterImage: "da1",
      detectedSpace: "Demo Shelf",
      detectedItems: ["Jar"],
      steps: ["d1", "d2", "d3"],
      suggestedProducts: [],
      isRealAi: false,
    });

    // 4. Switch back to Normal Mode and confirm every personal record is untouched
    setActiveStorageMode("normal");
    expect(JSON.parse(readNamespacedItem("mainState")!)).toEqual({ personal: true });
    expect(loadGroceryList().map((i) => i.name)).toEqual(["Milk"]);
    expect(loadMealPlan()["2026-12-24_lunch"]?.dishName).toBe("Personal Khichdi");
    expect(getDailyOrganizerUsage().count).toBe(1);
    expect(getOrganizerHistory().map((h) => h.detectedSpace)).toEqual(["Personal Shelf"]);

    // 5. Re-enter Demo Mode and confirm demo records persist
    setActiveStorageMode("demo");
    expect(loadGroceryList().map((i) => i.name)).toEqual(["Demo Sugar"]);
    expect(getOrganizerHistory().map((h) => h.detectedSpace)).toEqual(["Demo Shelf"]);
  });

  it("clearDemoNamespaceOnly strictly refuses to run in Normal Mode and never deletes personal keys", () => {
    setActiveStorageMode("normal");
    writeNamespacedItem("mainState", "PERSONAL_STATE");
    writeNamespacedItem("groceryList", "PERSONAL_GROCERY");

    const blockedResult = clearDemoNamespaceOnly();
    expect(blockedResult).toBe(false);
    expect(readNamespacedItem("mainState")).toBe("PERSONAL_STATE");
    expect(readNamespacedItem("groceryList")).toBe("PERSONAL_GROCERY");

    // In Demo Mode, only demo keys are cleared
    setActiveStorageMode("demo");
    writeNamespacedItem("mainState", "DEMO_STATE");
    writeNamespacedItem("groceryList", "DEMO_GROCERY");

    const allowedResult = clearDemoNamespaceOnly();
    expect(allowedResult).toBe(true);
    expect(readNamespacedItem("mainState")).toBeNull();
    expect(readNamespacedItem("groceryList")).toBeNull();

    // Personal keys remain completely untouched
    setActiveStorageMode("normal");
    expect(readNamespacedItem("mainState")).toBe("PERSONAL_STATE");
    expect(readNamespacedItem("groceryList")).toBe("PERSONAL_GROCERY");

    // Sanity check distinct namespace names
    Object.values(STORAGE_KEYS).forEach(({ normal, demo }) => {
      expect(normal).not.toBe(demo);
    });
    removeNamespacedItem("mainState", "normal");
  });

  it("addIngredientsToGroceryList is strictly immutable and deduplicates case-insensitively", () => {
    setActiveStorageMode("normal");
    const original = [
      { id: "1", name: "Tomato", quantity: "1kg", purchased: true },
    ];
    const { items, addedCount } = addIngredientsToGroceryList(
      original,
      ["tomato", "Onion"],
      "Sabzi"
    );
    expect(addedCount).toBe(1);
    expect(original[0].purchased).toBe(true); // original object NOT mutated
    expect(items.find((i) => i.name.toLowerCase() === "tomato")?.purchased).toBe(false);
    expect(items.length).toBe(2);
  });
});
