import { describe, it, expect } from "vitest";
import {
  HOUSEHOLD_CONTACT_GROUPS,
  TOTAL_PREDEFINED_CONTACT_CATEGORIES,
} from "@/lib/householdContacts";
import { createCleanInitialState } from "@/lib/seed";

describe("Trusted Household Contacts — predefined groups & separation from Home Staff", () => {
  it("contains all 6 predefined groups with exact English, local name, and optional marker", () => {
    expect(HOUSEHOLD_CONTACT_GROUPS.length).toBe(6);
    expect(HOUSEHOLD_CONTACT_GROUPS.map((g) => `${g.english} — ${g.localName}`)).toEqual([
      "Daily Needs — Rojinda",
      "Repairs — Ripering",
      "Domestic Services — Ghar Kaam",
      "Medical — Dava / Doctor",
      "Education — Bhantar",
      "Society — Optional",
    ]);
    expect(HOUSEHOLD_CONTACT_GROUPS[5].optional).toBe(true);
  });

  it("includes all 34 predefined category entries with separate English, localName, and Gujarati fields", () => {
    expect(HOUSEHOLD_CONTACT_GROUPS.map((g) => g.categories.length)).toEqual([
      7, 8, 4, 7, 5, 3,
    ]);
    expect(TOTAL_PREDEFINED_CONTACT_CATEGORIES).toBe(34);

    for (const group of HOUSEHOLD_CONTACT_GROUPS) {
      for (const cat of group.categories) {
        expect(cat.english.trim().length).toBeGreaterThan(0);
        expect(cat.localName.trim().length).toBeGreaterThan(0);
        expect(cat.gujarati.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("does not auto-create vendor records merely because categories exist", () => {
    const clean = createCleanInitialState();
    expect(clean.vendors).toEqual([]);
    expect(clean.homeStaff).toEqual([]);
  });
});
