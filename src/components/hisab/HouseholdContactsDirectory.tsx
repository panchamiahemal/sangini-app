"use client";

import React, { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import {
  HOUSEHOLD_CONTACT_GROUPS,
  type HouseholdCategoryEntry,
} from "@/lib/householdContacts";
import type { VendorContact } from "@/types/sangini";

/**
 * Expense-only predefined groups for Trusted Household Contacts.
 * - Preserves English label, local transliterated name, and Gujarati name as separate fields.
 * - Displaying categories NEVER auto-creates vendor records.
 * - Zero attendance or salary actions appear anywhere in this section.
 */
export function HouseholdContactsDirectory({
  vendors,
  onQuickAddContact,
}: {
  vendors: VendorContact[];
  onQuickAddContact: (prefill: {
    groupName: string;
    english: string;
    localName: string;
    gujarati: string;
  }) => void;
}) {
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(
    "daily-needs"
  );

  const countContactsInGroup = (groupEnglish: string, categories: HouseholdCategoryEntry[]) => {
    const catNames = new Set(
      [
        groupEnglish.toLowerCase(),
        ...categories.flatMap((c) => [
          c.english.toLowerCase(),
          c.localName.toLowerCase(),
          c.gujarati.toLowerCase(),
        ]),
      ]
    );
    return vendors.filter(
      (v) =>
        catNames.has((v.category || "").toLowerCase()) ||
        catNames.has((v.role || "").toLowerCase())
    ).length;
  };

  return (
    <div className="space-y-2">
      {HOUSEHOLD_CONTACT_GROUPS.map((group) => {
        const isOpen = expandedGroupId === group.id;
        const count = countContactsInGroup(group.english, group.categories);

        return (
          <div
            key={group.id}
            className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-card"
          >
            <button
              type="button"
              onClick={() => setExpandedGroupId(isOpen ? null : group.id)}
              className="flex min-h-[50px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition active:bg-surface-container-low"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-on-surface">
                    {group.english}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    — {group.localName}
                  </span>
                  {group.optional && (
                    <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">
                      Optional
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-on-surface-variant">
                  {group.categories.length} categories
                  {count > 0 ? ` • ${count} saved` : ""}
                </p>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isOpen && (
              <div className="grid grid-cols-1 gap-1.5 border-t border-outline-variant/50 bg-background/60 p-2.5">
                {group.categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant/50 bg-white px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface">
                        {cat.english}{" "}
                        <span className="font-normal text-primary">
                          ({cat.gujarati})
                        </span>
                      </p>
                      <p className="text-[10px] text-on-surface-variant">
                        Local: {cat.localName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickAddContact({
                          groupName: cat.english,
                          english: cat.english,
                          localName: cat.localName,
                          gujarati: cat.gujarati,
                        })
                      }
                      aria-label={`Add ${cat.english} contact`}
                      className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border border-primary/25 bg-mint-soft px-2.5 text-[10px] font-semibold text-primary transition active:scale-95"
                    >
                      <Plus className="h-3 w-3" />
                      Add
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onQuickAddContact({
                      groupName: group.english,
                      english: group.english,
                      localName: group.localName,
                      gujarati: "",
                    })
                  }
                  className="mt-1 flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-dashed border-primary/40 bg-white text-[11px] font-semibold text-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add custom contact under {group.english}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
