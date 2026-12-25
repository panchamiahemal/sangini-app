import { describe, it, expect, beforeEach } from "vitest";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
} from "@/lib/auth/storageContext";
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
import {
  readPinLockState,
  writePinLockState,
} from "@/lib/pinLock";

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
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage,
      sessionStorage,
      dispatchEvent: () => true,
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

  it("Test A & B: isolates profile, expenses, grocery list, meal plan, organizer history/usage, and PIN state across modes", () => {
    // Test A — Normal to Demo isolation
    setActiveStorageMode("normal");
    const personal = createCleanInitialState();
    personal.profile.name = "Kavita Joshi";
    personal.profile.city = "Vadodara";
    personal.expenses = [
      {
        id: "pe-1",
        title: "Sabzi",
        amount: 240,
        category: "Veggies",
        date: "2026-12-24",
        source: "manual",
      },
    ];
    writeNamespacedItem("mainState", JSON.stringify(personal));
    saveGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT, [
      { id: "g1", name: "Milk", quantity: "1L", purchased: false },
    ]);
    saveMealPlan(UNAUTH_LOCAL_STORAGE_CONTEXT, {
      "2026-12-24_lunch": {
        dateKey: "2026-12-24",
        mealTime: "lunch",
        dishId: "d1",
        dishName: "Personal Khichdi",
      },
    });
    incrementDailyOrganizerUsage(UNAUTH_LOCAL_STORAGE_CONTEXT);
    saveOrganizerHistoryItem(UNAUTH_LOCAL_STORAGE_CONTEXT, {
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
    writePinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, {
      failedAttempts: 2,
      cooldownUntil: 0,
    });

    // Switch to Demo Mode => zero personal records visible
    setActiveStorageMode("demo");
    expect(readNamespacedItem("mainState")).toBeNull();
    expect(loadGroceryList(DEMO_STORAGE_CONTEXT)).toEqual([]);
    expect(loadMealPlan(DEMO_STORAGE_CONTEXT)).toEqual({});
    expect(getDailyOrganizerUsage(DEMO_STORAGE_CONTEXT).count).toBe(0);
    expect(getOrganizerHistory(DEMO_STORAGE_CONTEXT)).toEqual([]);
    expect(readPinLockState(DEMO_STORAGE_CONTEXT).failedAttempts).toBe(0);

    // Test B — Demo to Normal isolation
    writeNamespacedItem("mainState", JSON.stringify({ demo: true }));
    saveGroceryList(DEMO_STORAGE_CONTEXT, [
      { id: "dg1", name: "Demo Sugar", quantity: "2kg", purchased: false },
    ]);
    saveMealPlan(DEMO_STORAGE_CONTEXT, {
      "2026-12-24_dinner": {
        dateKey: "2026-12-24",
        mealTime: "dinner",
        dishId: "dd1",
        dishName: "Demo Dal",
      },
    });
    incrementDailyOrganizerUsage(DEMO_STORAGE_CONTEXT);
    saveOrganizerHistoryItem(DEMO_STORAGE_CONTEXT, {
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
    writePinLockState(DEMO_STORAGE_CONTEXT, {
      failedAttempts: 4,
      cooldownUntil: 0,
    });

    // Switch back to Normal Mode => zero demo records visible, personal untouched
    setActiveStorageMode("normal");
    const restored = JSON.parse(readNamespacedItem("mainState")!);
    expect(restored.profile.name).toBe("Kavita Joshi");
    expect(restored.expenses[0].amount).toBe(240);
    expect(loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT).map((i) => i.name)).toEqual([
      "Milk",
    ]);
    expect(
      loadMealPlan(UNAUTH_LOCAL_STORAGE_CONTEXT)["2026-12-24_lunch"]?.dishName
    ).toBe("Personal Khichdi");
    expect(getDailyOrganizerUsage(UNAUTH_LOCAL_STORAGE_CONTEXT).count).toBe(1);
    expect(
      getOrganizerHistory(UNAUTH_LOCAL_STORAGE_CONTEXT).map((h) => h.detectedSpace)
    ).toEqual(["Personal Shelf"]);
    expect(readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT).failedAttempts).toBe(2);

    // Re-enter Demo Mode => demo records persist independently
    setActiveStorageMode("demo");
    expect(loadGroceryList(DEMO_STORAGE_CONTEXT).map((i) => i.name)).toEqual([
      "Demo Sugar",
    ]);
    expect(
      getOrganizerHistory(DEMO_STORAGE_CONTEXT).map((h) => h.detectedSpace)
    ).toEqual(["Demo Shelf"]);
    expect(readPinLockState(DEMO_STORAGE_CONTEXT).failedAttempts).toBe(4);
  });

  it("Test D: clearDemoNamespaceOnly clears all demo keys, preserves all personal keys, and rejects execution outside Demo Mode", () => {
    setActiveStorageMode("normal");
    writeNamespacedItem("mainState", "PERSONAL_STATE");
    writeNamespacedItem("groceryList", "PERSONAL_GROCERY");
    writeNamespacedItem("mealPlan", "PERSONAL_MEAL");
    writeNamespacedItem("organizerHistory", "PERSONAL_HISTORY");
    writeNamespacedItem("organizerDailyUsage", "PERSONAL_USAGE");
    writeNamespacedItem("pinLockState", "PERSONAL_PIN");

    const blockedResult = clearDemoNamespaceOnly();
    expect(blockedResult).toBe(false);
    expect(readNamespacedItem("mainState")).toBe("PERSONAL_STATE");
    expect(readNamespacedItem("groceryList")).toBe("PERSONAL_GROCERY");
    expect(readNamespacedItem("mealPlan")).toBe("PERSONAL_MEAL");
    expect(readNamespacedItem("organizerHistory")).toBe("PERSONAL_HISTORY");
    expect(readNamespacedItem("organizerDailyUsage")).toBe("PERSONAL_USAGE");
    expect(readNamespacedItem("pinLockState")).toBe("PERSONAL_PIN");

    // In Demo Mode, only demo keys are cleared
    setActiveStorageMode("demo");
    writeNamespacedItem("mainState", "DEMO_STATE");
    writeNamespacedItem("groceryList", "DEMO_GROCERY");
    writeNamespacedItem("mealPlan", "DEMO_MEAL");
    writeNamespacedItem("organizerHistory", "DEMO_HISTORY");
    writeNamespacedItem("organizerDailyUsage", "DEMO_USAGE");
    writeNamespacedItem("pinLockState", "DEMO_PIN");

    const allowedResult = clearDemoNamespaceOnly();
    expect(allowedResult).toBe(true);
    for (const k of Object.keys(STORAGE_KEYS) as (keyof typeof STORAGE_KEYS)[]) {
      expect(readNamespacedItem(k, "demo")).toBeNull();
    }

    // Personal keys remain completely untouched
    setActiveStorageMode("normal");
    expect(readNamespacedItem("mainState")).toBe("PERSONAL_STATE");
    expect(readNamespacedItem("groceryList")).toBe("PERSONAL_GROCERY");
    expect(readNamespacedItem("mealPlan")).toBe("PERSONAL_MEAL");
    expect(readNamespacedItem("organizerHistory")).toBe("PERSONAL_HISTORY");
    expect(readNamespacedItem("organizerDailyUsage")).toBe("PERSONAL_USAGE");
    expect(readNamespacedItem("pinLockState")).toBe("PERSONAL_PIN");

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
      UNAUTH_LOCAL_STORAGE_CONTEXT,
      original,
      ["tomato", "Onion"],
      "Sabzi"
    );
    expect(addedCount).toBe(1);
    expect(original[0].purchased).toBe(true);
    expect(items.find((i) => i.name.toLowerCase() === "tomato")?.purchased).toBe(false);
    expect(items.length).toBe(2);
  });
});
