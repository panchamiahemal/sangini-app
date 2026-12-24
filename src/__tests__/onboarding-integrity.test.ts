import { describe, it, expect, beforeEach } from "vitest";
import { applyOnboardingProfile } from "@/lib/onboarding";
import { createCleanInitialState, createSeedState } from "@/lib/seed";
import {
  readNamespacedItem,
  runLegacyStorageMigration,
  setActiveStorageMode,
  writeNamespacedItem,
} from "@/lib/persistence";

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

describe("Phase 2.1.2 — Onboarding integrity & zero fictional defaults", () => {
  beforeEach(() => {
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
      dispatchEvent: () => true,
    };
  });

  it("keeps blank name and blank city empty (never substitutes Meera Patel or Jetpur)", () => {
    const clean = createCleanInitialState();
    const updated = applyOnboardingProfile(clean.profile, {
      name: "   ",
      city: "",
    });
    expect(updated.name).toBe("");
    expect(updated.city).toBe("");
    expect(updated.language).toBe("gu");
    expect(updated.onboarded).toBe(true);
  });

  it("stores real supplied name and city exactly after trimming", () => {
    const clean = createCleanInitialState();
    const updated = applyOnboardingProfile(clean.profile, {
      name: "  Hemali Parmar  ",
      city: "  Bhavnagar  ",
      language: "hi",
      tone: "didi",
    });
    expect(updated.name).toBe("Hemali Parmar");
    expect(updated.city).toBe("Bhavnagar");
    expect(updated.language).toBe("hi");
    expect(updated.tone).toBe("didi");
    expect(updated.onboarded).toBe(true);
  });

  it("defaults new users to Gujarati script (gu)", () => {
    const clean = createCleanInitialState();
    expect(clean.profile.language).toBe("gu");
    const updated = applyOnboardingProfile(clean.profile, {
      name: "",
      city: "",
    });
    expect(updated.language).toBe("gu");
  });

  it("preserves an existing user profile untouched across legacy migration", () => {
    const existing = createCleanInitialState();
    existing.profile.name = "Neha Desai";
    existing.profile.city = "Surat";
    existing.profile.onboarded = true;
    setActiveStorageMode("normal");
    writeNamespacedItem("mainState", JSON.stringify(existing), "normal");

    runLegacyStorageMigration();
    const after = JSON.parse(readNamespacedItem("mainState", "normal")!);
    expect(after.profile.name).toBe("Neha Desai");
    expect(after.profile.city).toBe("Surat");
    expect(after.profile.onboarded).toBe(true);
  });

  it("keeps Demo Mode seed completely independent from clean Normal Mode", () => {
    const clean = createCleanInitialState();
    const demo = createSeedState();
    expect(clean.profile.name).toBe("");
    expect(demo.profile.name).not.toBe("");
    expect(clean.familyMembers).toEqual([]);
    expect(demo.familyMembers.length).toBeGreaterThan(0);
  });
});
