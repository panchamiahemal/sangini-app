"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import {
  getLegacyQuarantine,
  QUARANTINE_CHANGE_EVENT,
  resolveAllQuarantinedEntries,
  type NamespacedKey,
} from "@/lib/persistence";
import { useSangini } from "@/lib/store";
import type { AuthBootstrapPhase } from "@/lib/auth/authBootstrap";
import type { StorageOperationContext } from "@/lib/auth/storageContext";

const KEY_LABELS: Record<NamespacedKey, string> = {
  mainState: "Profile & Hisab",
  groceryList: "Grocery List",
  mealPlan: "Meal Plan",
  organizerDailyUsage: "Organizer Usage",
  organizerTodayScans: "Today Scans",
  organizerHistory: "Organizer History",
  pinLockState: "PIN Lock State",
};

/**
 * Pure visibility guard for `LegacyQuarantineBanner`.
 * - Hidden on `/auth` (and subpaths) and `/offline`.
 * - Hidden while auth is `checking`, `session_error`, `authenticated_blocked`,
 *   `authenticated_ready`, or `offline_existing_session`.
 * - Shown ONLY in the explicit `unauth_local` pre-auth prototype when quarantined records exist.
 */
export function shouldShowLegacyQuarantineBanner(params: {
  pathname: string | null;
  authPhase: AuthBootstrapPhase;
  storageContextKind: StorageOperationContext["kind"];
  quarantineCount: number;
}): boolean {
  const { pathname, authPhase, storageContextKind, quarantineCount } = params;
  if (
    !pathname ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    pathname === "/offline"
  ) {
    return false;
  }
  if (authPhase !== "unauthenticated") {
    return false;
  }
  if (storageContextKind !== "unauth_local") {
    return false;
  }
  return quarantineCount > 0;
}

/**
 * Renders ONLY for the explicit unauthenticated local prototype when ambiguous
 * pre-isolation legacy data was quarantined during migration.
 * Never imports legacy records into any Google account or Demo Mode.
 */
export function LegacyQuarantineBanner() {
  const pathname = usePathname();
  const { storageContext, authPhase } = useSangini();
  const [keys, setKeys] = useState<NamespacedKey[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const isEligible =
      authPhase === "unauthenticated" && storageContext.kind === "unauth_local";
    if (!isEligible) {
      setKeys([]);
      return;
    }
    const sync = () => {
      setKeys(Object.keys(getLegacyQuarantine()) as NamespacedKey[]);
    };
    sync();
    window.addEventListener(QUARANTINE_CHANGE_EVENT, sync);
    return () => window.removeEventListener(QUARANTINE_CHANGE_EVENT, sync);
  }, [storageContext.kind, authPhase]);

  if (
    !shouldShowLegacyQuarantineBanner({
      pathname,
      authPhase,
      storageContextKind: storageContext.kind,
      quarantineCount: keys.length,
    })
  ) {
    return null;
  }

  const handleRetain = () => {
    const { resolved, skipped } = resolveAllQuarantinedEntries("retain_normal");
    if (resolved.length > 0 && skipped.length === 0) {
      window.location.reload();
      return;
    }
    if (skipped.length > 0) {
      const reasons = skipped.map((s) => `${KEY_LABELS[s.key]} (${s.reason})`).join(", ");
      setNotice(
        `Some records could not be restored automatically: ${reasons}. No existing local prototype data or backups were deleted.`
      );
      if (resolved.length > 0) {
        setKeys(Object.keys(getLegacyQuarantine()) as NamespacedKey[]);
      }
    }
  };

  const handleDiscard = () => {
    if (
      !window.confirm(
        "Discard the older ambiguous local data backup? Current local prototype records will remain safe."
      )
    ) {
      return;
    }
    resolveAllQuarantinedEntries("discard");
    setKeys([]);
  };

  return (
    <div
      role="region"
      aria-label="Legacy data review"
      className="mx-3 mt-2 rounded-2xl border border-secondary/40 bg-saffron-soft p-3 text-xs text-on-surface shadow-sm"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-semibold text-on-surface">
            જૂનો સ્થાનિક ડેટા સુરક્ષિત રાખવામાં આવ્યો છે (Legacy Data Quarantined)
          </p>
          <p className="text-[11px] leading-snug text-on-surface-variant">
            Older browser records ({keys.map((k) => KEY_LABELS[k]).join(", ")}) could
            not be verified as personal or Demo Mode. They are safely paused and are
            never copied into any Google account.
          </p>
          {notice && (
            <p className="text-[11px] font-medium text-secondary">{notice}</p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleRetain}
              className="rounded-lg bg-primary px-3 py-1.5 text-[11px] font-semibold text-white"
            >
              Keep in Local Prototype
            </button>
            <button
              type="button"
              onClick={handleDiscard}
              className="rounded-lg border border-outline-variant bg-white px-3 py-1.5 text-[11px] font-semibold text-on-surface-variant"
            >
              Discard Old Copy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
