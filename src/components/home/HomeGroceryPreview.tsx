"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, ShoppingBasket, X } from "lucide-react";
import {
  addIngredientsToGroceryList,
  countPendingGroceryItems,
  GROCERY_CHANGE_EVENT,
  loadGroceryList,
  saveGroceryList,
  type GroceryItem,
} from "@/lib/groceryList";
import { MODE_CHANGE_EVENT } from "@/lib/persistence";
import { useSangini } from "@/lib/store";

/**
 * Compact Home Dashboard preview backed by the EXACT SAME Grocery List store as Aaj Ki Rasoi.
 * Purchased items do NOT count toward the pending total.
 */
export function HomeGroceryPreview() {
  const { storageContext } = useSangini();
  const [items, setItems] = useState<GroceryItem[]>([]);
  const [adding, setAdding] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");

  useEffect(() => {
    const sync = () => {
      setItems(loadGroceryList(storageContext));
    };
    sync();
    window.addEventListener(GROCERY_CHANGE_EVENT, sync);
    window.addEventListener(MODE_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener(GROCERY_CHANGE_EVENT, sync);
      window.removeEventListener(MODE_CHANGE_EVENT, sync);
    };
  }, [storageContext]);

  const pendingItems = items.filter((i) => !i.purchased);
  const pendingCount = countPendingGroceryItems(items);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = itemName.trim();
    if (!cleaned) return;
    const { items: updated } = addIngredientsToGroceryList(storageContext, items, [cleaned]);
    // Apply custom quantity if provided
    const withQty = updated.map((it) =>
      it.name.trim().toLowerCase() === cleaned.toLowerCase()
        ? { ...it, quantity: itemQty.trim() || "1" }
        : it
    );
    // Persist via shared helper
    setItems(withQty);
    saveGroceryList(storageContext, withQty);
    setItemName("");
    setItemQty("1");
    setAdding(false);
  };

  return (
    <div className="rounded-[18px] border border-outline-variant/60 bg-white p-3.5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/rasoi#grocery-list"
          className="flex min-w-0 items-center gap-2.5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint-soft text-[#075E54]">
            <ShoppingBasket className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-on-surface">
              કરિયાણાની યાદી (Grocery List)
            </h3>
            <p className="text-[11px] text-on-surface-variant tabular-nums">
              {pendingCount > 0
                ? `${pendingCount} બાકી વસ્તુ (pending)`
                : "બધું ખરીદાઈ ગયું / કોઈ વસ્તુ બાકી નથી"}
            </p>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-mint-soft px-2.5 text-[11px] font-semibold text-[#075E54]"
          >
            {adding ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {adding ? "બંધ" : "Add"}
          </button>
          <Link
            href="/rasoi#grocery-list"
            className="inline-flex min-h-[32px] items-center rounded-full border border-outline-variant px-2.5 text-[11px] font-semibold text-primary"
          >
            બધું જુઓ
          </Link>
        </div>
      </div>

      {adding && (
        <form onSubmit={handleQuickAdd} className="mt-2.5 flex gap-1.5">
          <input
            type="text"
            required
            autoFocus
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="વસ્તુનું નામ (e.g., દૂધ, તેલ)"
            className="min-h-[36px] flex-1 rounded-xl border border-outline-variant px-2.5 text-xs outline-none focus:border-primary"
          />
          <input
            type="text"
            value={itemQty}
            onChange={(e) => setItemQty(e.target.value)}
            placeholder="Qty"
            className="min-h-[36px] w-16 rounded-xl border border-outline-variant px-2 text-xs outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="min-h-[36px] rounded-xl bg-[#075E54] px-3 text-xs font-semibold text-white"
          >
            Save
          </button>
        </form>
      )}

      {pendingItems.length > 0 ? (
        <ul className="mt-2.5 space-y-1">
          {pendingItems.slice(0, 3).map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-[#EFEAE2]/55 px-2.5 py-1.5 text-xs text-on-surface"
            >
              <span className="truncate font-medium">{item.name}</span>
              <span className="shrink-0 font-mono text-[11px] text-on-surface-variant">
                {item.quantity}
              </span>
            </li>
          ))}
          {pendingCount > 3 && (
            <li className="pt-0.5 text-right text-[11px] font-medium text-primary">
              <Link href="/rasoi#grocery-list">
                + {pendingCount - 3} વધુ જુઓ (View All)
              </Link>
            </li>
          )}
        </ul>
      ) : (
        <div className="mt-2.5 rounded-xl bg-[#EFEAE2]/45 px-3 py-2 text-center text-[11px] text-on-surface-variant">
          તમારી કરિયાણાની યાદી ખાલી છે. ઉપર &ldquo;Add&rdquo; દબાવીને વસ્તુ ઉમેરો.
        </div>
      )}
    </div>
  );
}
