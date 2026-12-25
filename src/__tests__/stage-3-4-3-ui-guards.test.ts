import React from "react";
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  classifyAuthMeResponse,
  type AuthBootstrapPhase,
} from "@/lib/auth/authBootstrap";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  createAccountStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import { HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH } from "@/lib/auth/accessGate";

// Mock `useSangini` and `usePathname` so we render the REAL `PwaManager` and
// `LegacyQuarantineBanner` components via react-dom/server without adding jsdom
// or testing-library dependencies.
let mockPathname: string | null = "/home";
const mockStoreState: {
  authPhase: AuthBootstrapPhase;
  storageContext: StorageOperationContext;
} = {
  authPhase: "authenticated_ready",
  storageContext: createAccountStorageContext("acc_ui_test"),
};

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("@/lib/store", () => ({
  useSangini: () => mockStoreState,
}));

import { PwaManager } from "@/components/PwaManager";
import {
  LegacyQuarantineBanner,
  shouldShowLegacyQuarantineBanner,
} from "@/components/LegacyQuarantineBanner";

describe("Stage 3.4.3 Final Review — Actual UI Components", () => {
  const originalWindow = (globalThis as unknown as Record<string, unknown>).window;
  const originalNavigator = (globalThis as unknown as Record<string, unknown>).navigator;

  beforeEach(() => {
    mockPathname = "/home";
    mockStoreState.authPhase = "authenticated_ready";
    mockStoreState.storageContext = createAccountStorageContext("acc_ui_test");
  });

  afterEach(() => {
    (globalThis as unknown as Record<string, unknown>).window = originalWindow;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: originalNavigator,
    });
    vi.restoreAllMocks();
  });

  it("PwaManager renders Gujarati offline-session banner ONLY while offline_existing_session persists", () => {
    // 1. authenticated_ready -> NO offline-session banner
    mockStoreState.authPhase = "authenticated_ready";
    const readyHtml = renderToStaticMarkup(React.createElement(PwaManager));
    expect(readyHtml).toBe("");
    expect(readyHtml).not.toContain("ઑફલાઇન");

    // 2. offline_existing_session -> Gujarati offline-session banner IS rendered (no sync/backup claim)
    mockStoreState.authPhase = "offline_existing_session";
    const offlineHtml = renderToStaticMarkup(React.createElement(PwaManager));
    expect(offlineHtml).toContain('role="status"');
    expect(offlineHtml).toContain("ઑફલાઇન — ફક્ત આ ફોનમાં ખોલેલા ખાતાનો ડેટા ચાલુ છે");
    expect(offlineHtml).toContain("ક્લાઉડ બેકઅપ/સિંક નથી");
    expect(offlineHtml).toContain("AI અને ઓનલાઇન ફીચર્સ ઇન્ટરનેટ આવ્યા પછી જ ચાલશે");

    // 3. Even if navigator.onLine becomes true while revalidation is pending (authPhase still offline_existing_session),
    // the banner MUST stay visible!
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { onLine: true },
    });
    const pendingRevalHtml = renderToStaticMarkup(React.createElement(PwaManager));
    expect(pendingRevalHtml).toContain("ઑફલાઇન — ફક્ત આ ફોનમાં ખોલેલા ખાતાનો ડેટા ચાલુ છે");

    // 4. Successful revalidation moves authPhase -> authenticated_ready, removing the banner
    mockStoreState.authPhase = "authenticated_ready";
    expect(renderToStaticMarkup(React.createElement(PwaManager))).toBe("");

    // 5. Failed revalidation (HTTP 503) produces session_error rather than retaining offline_existing_session
    const failedReval = classifyAuthMeResponse({
      status: 503,
      body: { error: "service_unavailable" },
      hasExistingVerifiedSession: true,
      existingSession: {
        accountId: "acc_ui_test",
        storageContext: { kind: "account", accountId: "acc_ui_test" },
      },
    });
    expect(failedReval.phase).toBe("session_error");
    mockStoreState.authPhase = failedReval.phase;
    // Offline-session banner is gone because SanginiProvider transitions to the locked session-error screen
    expect(renderToStaticMarkup(React.createElement(PwaManager))).toBe("");
  });

  it("LegacyQuarantineBanner stays hidden on /auth, /offline, and every non-unauthenticated auth state", () => {
    const blockedPhases: AuthBootstrapPhase[] = [
      "checking",
      "session_error",
      "authenticated_blocked",
      "authenticated_ready",
      "offline_existing_session",
    ];

    for (const phase of blockedPhases) {
      expect(
        shouldShowLegacyQuarantineBanner({
          pathname: "/home",
          authPhase: phase,
          storageContextKind: "unauth_local",
          quarantineCount: 2,
        }),
        `Phase should hide banner: ${phase}`
      ).toBe(false);

      // Actual component render stays empty
      mockPathname = "/home";
      mockStoreState.authPhase = phase;
      mockStoreState.storageContext = UNAUTH_LOCAL_STORAGE_CONTEXT;
      expect(
        renderToStaticMarkup(React.createElement(LegacyQuarantineBanner))
      ).toBe("");
    }

    // Hidden on /auth, /auth/*, /offline, and null/empty pathname even when unauthenticated with quarantined keys
    for (const authPath of ["/auth", "/auth/callback", "/offline", "", null]) {
      expect(
        shouldShowLegacyQuarantineBanner({
          pathname: authPath,
          authPhase: "unauthenticated",
          storageContextKind: "unauth_local",
          quarantineCount: 3,
        }),
        `Path should hide banner: ${String(authPath)}`
      ).toBe(false);

      mockPathname = authPath;
      mockStoreState.authPhase = "unauthenticated";
      mockStoreState.storageContext = UNAUTH_LOCAL_STORAGE_CONTEXT;
      expect(
        renderToStaticMarkup(React.createElement(LegacyQuarantineBanner))
      ).toBe("");
    }

    // Hidden for authenticated account & Demo contexts even on /home
    expect(
      shouldShowLegacyQuarantineBanner({
        pathname: "/home",
        authPhase: "unauthenticated",
        storageContextKind: "demo",
        quarantineCount: 1,
      })
    ).toBe(false);
    expect(
      shouldShowLegacyQuarantineBanner({
        pathname: "/home",
        authPhase: "unauthenticated",
        storageContextKind: "account",
        quarantineCount: 1,
      })
    ).toBe(false);

    // Allowed ONLY for explicit unauth_local prototype on non-auth route with quarantine entries
    expect(
      shouldShowLegacyQuarantineBanner({
        pathname: "/home",
        authPhase: "unauthenticated",
        storageContextKind: "unauth_local",
        quarantineCount: 1,
      })
    ).toBe(true);

    // Demo Mode render is empty
    mockStoreState.authPhase = "unauthenticated";
    mockStoreState.storageContext = DEMO_STORAGE_CONTEXT;
    expect(
      renderToStaticMarkup(React.createElement(LegacyQuarantineBanner))
    ).toBe("");
  });

  it("LegacyQuarantineBanner wording does not imply Google account import and release gate stays false", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "LegacyQuarantineBanner.tsx"),
      "utf8"
    );
    expect(src).not.toContain("Keep in My Account");
    expect(src).toContain("Keep in Local Prototype");
    expect(src).toContain("never copied into any Google account");
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(false);
  });
});
