import { describe, it, expect, beforeEach } from "vitest";
import {
  getLegacyBackup,
  getLegacyQuarantine,
  hasLegacyQuarantine,
  MIGRATION_META_KEY,
  readNamespacedItem,
  resolveQuarantinedKey,
  runLegacyStorageMigration,
  setActiveStorageMode,
  STORAGE_KEYS,
  STORAGE_SCHEMA_VERSION,
} from "@/lib/persistence";
import { createCleanInitialState, createSeedState } from "@/lib/seed";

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
    _map: map,
  };
}

describe("Phase 2.1.2 — Legacy storage migration & quarantine", () => {
  let localStorage: ReturnType<typeof createMemoryStorage>;
  let sessionStorage: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    localStorage = createMemoryStorage();
    sessionStorage = createMemoryStorage();
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage,
      sessionStorage,
      dispatchEvent: () => true,
    };
  });

  it("preserves verified Phase 2.1.1 Normal Mode records untouched and records schema v2 marker", () => {
    const personal = createCleanInitialState();
    personal.profile.name = "Asha Shah";
    personal.profile.city = "Rajkot";
    personal.profile.onboarded = true;
    personal.expenses = [
      {
        id: "exp-1",
        title: "Milk",
        amount: 65,
        category: "Milk",
        date: "2026-12-24",
        source: "manual",
      },
    ];
    localStorage.setItem(STORAGE_KEYS.mainState.normal, JSON.stringify(personal));
    localStorage.setItem(
      STORAGE_KEYS.groceryList.normal,
      JSON.stringify([{ id: "g1", name: "Rice", quantity: "1kg", purchased: false }])
    );
    localStorage.setItem(
      STORAGE_KEYS.mealPlan.normal,
      JSON.stringify({
        "2026-12-24_lunch": {
          dateKey: "2026-12-24",
          mealTime: "lunch",
          dishId: "d1",
          dishName: "Dal Bhat",
        },
      })
    );
    localStorage.setItem(
      STORAGE_KEYS.organizerHistory.normal,
      JSON.stringify([{ id: "h1", detectedSpace: "Kitchen" }])
    );

    const report = runLegacyStorageMigration();
    expect(report.ran).toBe(true);
    expect(report.meta.version).toBe(STORAGE_SCHEMA_VERSION);
    expect(report.meta.status).toBe("completed");
    expect(hasLegacyQuarantine()).toBe(false);

    const savedMain = JSON.parse(readNamespacedItem("mainState", "normal")!);
    expect(savedMain.profile.name).toBe("Asha Shah");
    expect(savedMain.expenses).toHaveLength(1);
    expect(JSON.parse(readNamespacedItem("groceryList", "normal")!)).toHaveLength(1);
    expect(JSON.parse(readNamespacedItem("mealPlan", "normal")!)["2026-12-24_lunch"].dishName).toBe("Dal Bhat");
    expect(JSON.parse(readNamespacedItem("organizerHistory", "normal")!)).toHaveLength(1);

    // Re-running is strictly idempotent (no duplicate work)
    const secondRun = runLegacyStorageMigration();
    expect(secondRun.ran).toBe(false);
    expect(JSON.parse(readNamespacedItem("mainState", "normal")!).expenses).toHaveLength(1);
  });

  it("moves reliably identified Demo Mode records to Demo namespace and clears Normal key", () => {
    const demoState = { ...createSeedState(), isDemoMode: true };
    localStorage.setItem(STORAGE_KEYS.mainState.normal, JSON.stringify(demoState));
    localStorage.setItem(
      STORAGE_KEYS.groceryList.normal,
      JSON.stringify([{ id: "dg1", name: "Demo Sugar", quantity: "1kg", purchased: false }])
    );

    const report = runLegacyStorageMigration();
    expect(report.ran).toBe(true);
    expect(report.meta.migratedToDemo).toContain("mainState");
    expect(report.meta.migratedToDemo).toContain("groceryList");

    // Removed from Normal keys, preserved in Demo keys and backed up
    expect(readNamespacedItem("mainState", "normal")).toBeNull();
    expect(readNamespacedItem("groceryList", "normal")).toBeNull();
    expect(JSON.parse(readNamespacedItem("mainState", "demo")!).isDemoMode).toBe(true);
    expect(JSON.parse(readNamespacedItem("groceryList", "demo")!)[0].name).toBe("Demo Sugar");
    expect(getLegacyBackup("mainState")).not.toBeNull();
  });

  it("never overwrites existing valid Demo namespace data when migrating legacy Demo records", () => {
    const existingDemo = { ...createSeedState(), isDemoMode: true };
    existingDemo.profile.name = "Existing Demo User";
    localStorage.setItem(STORAGE_KEYS.mainState.demo, JSON.stringify(existingDemo));

    const olderDemo = { ...createSeedState(), isDemoMode: true };
    olderDemo.profile.name = "Older Legacy Demo";
    localStorage.setItem(STORAGE_KEYS.mainState.normal, JSON.stringify(olderDemo));

    runLegacyStorageMigration();
    const demoAfter = JSON.parse(readNamespacedItem("mainState", "demo")!);
    expect(demoAfter.profile.name).toBe("Existing Demo User");
    expect(readNamespacedItem("mainState", "normal")).toBeNull();
  });

  it("quarantines ambiguous pre-isolation records (missing isDemoMode) instead of exposing them as personal data", () => {
    const legacyAmbiguous = {
      profile: { name: "Unknown Legacy", city: "Surat", language: "gu" },
      expenses: [{ id: "e1", title: "Tea", amount: 20 }],
      // intentionally missing isDemoMode flag
    };
    localStorage.setItem(STORAGE_KEYS.mainState.normal, JSON.stringify(legacyAmbiguous));
    localStorage.setItem(
      STORAGE_KEYS.organizerHistory.normal,
      JSON.stringify([{ id: "old-org", detectedSpace: "Shelf" }])
    );

    const report = runLegacyStorageMigration();
    expect(report.meta.quarantinedKeys).toContain("mainState");
    expect(report.meta.quarantinedKeys).toContain("organizerHistory");

    // Not exposed in Normal Mode by default
    expect(readNamespacedItem("mainState", "normal")).toBeNull();
    expect(readNamespacedItem("organizerHistory", "normal")).toBeNull();

    // Preserved in quarantine AND backup
    const q = getLegacyQuarantine();
    expect(q.mainState?.reason).toBe("ambiguous_legacy_origin");
    expect(q.organizerHistory?.reason).toBe("ambiguous_legacy_origin");
    expect(getLegacyBackup("mainState")).not.toBeNull();
    expect(getLegacyBackup("organizerHistory")).not.toBeNull();

    // Explicit retain restores to Normal Mode and cleans up quarantine/backup
    const retained = resolveQuarantinedKey("mainState", "retain_normal");
    expect(retained.ok).toBe(true);
    expect(JSON.parse(readNamespacedItem("mainState", "normal")!).profile.name).toBe("Unknown Legacy");
    expect(getLegacyBackup("mainState")).toBeNull();

    // Explicit discard removes the other entry cleanly
    const discarded = resolveQuarantinedKey("organizerHistory", "discard");
    expect(discarded.ok).toBe(true);
    expect(hasLegacyQuarantine()).toBe(false);
    expect(readNamespacedItem("organizerHistory", "normal")).toBeNull();
  });

  it("refuses to overwrite existing valid Normal Mode data when resolving quarantined records", () => {
    const personal = createCleanInitialState();
    personal.profile.name = "Real User";
    localStorage.setItem(
      STORAGE_KEYS.groceryList.normal,
      JSON.stringify([{ id: "real", name: "Wheat", quantity: "5kg", purchased: false }])
    );
    // Simulate a quarantined grocery record alongside missing mainState
    const report = runLegacyStorageMigration();
    expect(report.meta.quarantinedKeys).toContain("groceryList");

    // User subsequently creates new valid personal grocery data
    setActiveStorageMode("normal");
    localStorage.setItem(
      STORAGE_KEYS.groceryList.normal,
      JSON.stringify([{ id: "new-real", name: "Oil", quantity: "1L", purchased: false }])
    );
    localStorage.setItem(STORAGE_KEYS.mainState.normal, JSON.stringify(personal));

    // Trying to retain old quarantined copy must NOT overwrite existing valid Normal data
    const blocked = resolveQuarantinedKey("groceryList", "retain_normal");
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe("existing_normal_data");
    const preserved = JSON.parse(readNamespacedItem("groceryList", "normal")!);
    expect(preserved[0].name).toBe("Oil");
  });

  it("quarantines corrupted JSON safely without crashing", () => {
    localStorage.setItem(STORAGE_KEYS.mainState.normal, "{not-valid-json");
    localStorage.setItem(STORAGE_KEYS.mealPlan.normal, "[]"); // invalid type (must be object)

    const report = runLegacyStorageMigration();
    expect(report.meta.status).toBe("completed");
    expect(getLegacyQuarantine().mainState?.reason).toBe("corrupted_legacy_data");
    expect(getLegacyQuarantine().mealPlan?.reason).toBe("corrupted_legacy_data");
    expect(readNamespacedItem("mainState", "normal")).toBeNull();
    expect(resolveQuarantinedKey("mainState", "retain_normal").ok).toBe(false);
  });

  it("recovers safely from an interrupted partial (in_progress) migration", () => {
    const demoState = { ...createSeedState(), isDemoMode: true };
    localStorage.setItem(
      MIGRATION_META_KEY,
      JSON.stringify({
        version: STORAGE_SCHEMA_VERSION,
        status: "in_progress",
        startedAt: "2026-12-24T00:00:00.000Z",
        migratedToNormal: [],
        migratedToDemo: ["mainState"],
        quarantinedKeys: [],
        backedUpKeys: ["mainState"],
      })
    );
    localStorage.setItem(
      "sangini_legacy_backup_v2_mainState",
      JSON.stringify(demoState)
    );
    // Satellite key still left behind from interrupted run
    localStorage.setItem(
      STORAGE_KEYS.groceryList.normal,
      JSON.stringify([{ id: "dg2", name: "Demo Salt", quantity: "1kg", purchased: false }])
    );

    const report = runLegacyStorageMigration();
    expect(report.ran).toBe(true);
    expect(report.recoveredFromPartial).toBe(true);
    expect(report.meta.status).toBe("completed");
    expect(readNamespacedItem("groceryList", "normal")).toBeNull();
    expect(JSON.parse(readNamespacedItem("groceryList", "demo")!)[0].name).toBe("Demo Salt");
    expect(JSON.parse(readNamespacedItem("mainState", "demo")!).isDemoMode).toBe(true);
  });
});
