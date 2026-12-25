import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BACKUP_FORMAT,
  BACKUP_MODULE_KEYS,
  BACKUP_VERSION,
  MAX_BACKUP_BYTES,
  exportAccountBackup,
  parseAndValidateBackup,
  restoreAccountBackup,
} from "@/lib/backup";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  createAccountStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  STORAGE_KEYS,
  readScopedItemStrict,
  writeScopedItemStrict,
} from "@/lib/persistence";
import { createCleanInitialState } from "@/lib/seed";
import type { AuthBootstrapPhase } from "@/lib/auth/authBootstrap";

const mockStore: {
  authPhase: AuthBootstrapPhase;
  authEmail: string | null;
  storageContext: StorageOperationContext;
  isDemoMode: boolean;
  hydrated: boolean;
  state: ReturnType<typeof createCleanInitialState>;
} = {
  authPhase: "unauthenticated",
  authEmail: null,
  storageContext: UNAUTH_LOCAL_STORAGE_CONTEXT,
  isDemoMode: false,
  hydrated: true,
  state: createCleanInitialState(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}));

vi.mock("@/lib/store", () => ({
  useSangini: () => ({
    ...mockStore,
    completeOnboarding: vi.fn(),
    updateProfile: vi.fn(),
    updateGuidance: vi.fn(),
    enterDemoMode: vi.fn(),
    exitDemoMode: vi.fn(),
    logoutAndLockWorkspace: vi.fn(async () => ({ ok: true, revoked: true })),
    hydrateFromStorage: vi.fn(async () => undefined),
  }),
}));

import WelcomeOnboardingPage from "@/app/page";
import { AccountBackupCard } from "@/components/profile/AccountBackupCard";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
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

describe("Local Account-Scoped Backup & Restore (src/lib/backup.ts)", () => {
  let ls: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    ls = createMemoryStorage();
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: ls,
      sessionStorage: createMemoryStorage(),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exports all 7 modules strictly for authenticated account context without exposing raw accountId", async () => {
    const accA = createAccountStorageContext("acc_backup_secret_A");
    const accB = createAccountStorageContext("acc_backup_secret_B");
    const stateA = createCleanInitialState();
    stateA.profile.name = "Asha Backup";

    writeScopedItemStrict("mainState", accA, JSON.stringify(stateA));
    writeScopedItemStrict("groceryList", accA, JSON.stringify([{ id: "g1", name: "Dal", quantity: "1", purchased: false }]));
    writeScopedItemStrict("mainState", accB, JSON.stringify({ ...createCleanInitialState(), marker: "B" }));
    ls.map.set(STORAGE_KEYS.mainState.normal, "LEGACY_UNSCOPED");

    const { backup, json, filename } = await exportAccountBackup(accA);
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(filename).toMatch(/^sangini-backup-\d{4}-\d{2}-\d{2}\.json$/);
    // Raw accountId must NEVER appear inside exported JSON
    expect(json).not.toContain("acc_backup_secret_A");
    expect(backup.accountFingerprint).toMatch(/^[0-9a-f]{16}$/);
    expect(Object.keys(backup.modules).sort()).toEqual([...BACKUP_MODULE_KEYS].sort());
    expect(backup.modules.mainState).toContain("Asha Backup");
    expect(backup.modules.groceryList).toContain("Dal");

    // Rejects Demo Mode, unauth_local, and invalid contexts
    await expect(exportAccountBackup(DEMO_STORAGE_CONTEXT)).rejects.toThrow(
      "backup_requires_account_context"
    );
    await expect(exportAccountBackup(UNAUTH_LOCAL_STORAGE_CONTEXT)).rejects.toThrow(
      "backup_requires_account_context"
    );
    await expect(
      exportAccountBackup({ kind: "account", accountId: "../bad" })
    ).rejects.toThrow("invalid_account_scope");
  });

  it("validates backup payloads strictly, flags cross-account backups, and restores without touching other accounts or legacy", async () => {
    const accA = createAccountStorageContext("acc_export_01");
    const accB = createAccountStorageContext("acc_restore_02");
    const stateA = createCleanInitialState();
    stateA.profile.name = "Asha Restored";

    writeScopedItemStrict("mainState", accA, JSON.stringify(stateA));
    writeScopedItemStrict("groceryList", accA, JSON.stringify([{ id: "1", name: "Ghee", quantity: "500g", purchased: false }]));
    ls.map.set(STORAGE_KEYS.mainState.normal, "KEEP_LEGACY_UNSCOPED");

    const { json } = await exportAccountBackup(accA);

    // Same-account restore flags differentAccount: false
    const sameParsed = await parseAndValidateBackup(json, accA);
    expect(sameParsed.ok).toBe(true);
    if (sameParsed.ok) {
      expect(sameParsed.differentAccount).toBe(false);
    }

    // Cross-account parse flags differentAccount: true so UI warns clearly
    const crossParsed = await parseAndValidateBackup(json, accB);
    expect(crossParsed.ok).toBe(true);
    if (!crossParsed.ok) return;
    expect(crossParsed.differentAccount).toBe(true);

    // Restore writes strictly into accB, leaving accA and legacy untouched
    const restored = restoreAccountBackup(accB, crossParsed.backup);
    expect(restored.ok).toBe(true);
    expect(readScopedItemStrict("mainState", accB).value).toContain("Asha Restored");
    expect(readScopedItemStrict("groceryList", accB).value).toContain("Ghee");
    expect(readScopedItemStrict("mainState", accA).value).toContain("Asha Restored");
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBe("KEEP_LEGACY_UNSCOPED");

    // Reject invalid payloads
    expect((await parseAndValidateBackup("not json", accA)).ok).toBe(false);
    expect(
      await parseAndValidateBackup(JSON.stringify({ format: "wrong", version: 1, modules: {} }), accA)
    ).toEqual({ ok: false, error: "invalid_format" });
    expect(
      await parseAndValidateBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 99, modules: {} }), accA)
    ).toEqual({ ok: false, error: "invalid_version" });
    expect(
      await parseAndValidateBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 1, modules: { evilKey: "x" } }),
        accA
      )
    ).toEqual({ ok: false, error: "unexpected_module_key" });
    expect(
      await parseAndValidateBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 1, modules: { mainState: '{"bad":true}' } }),
        accA
      )
    ).toEqual({ ok: false, error: "invalid_main_state" });
    expect(
      await parseAndValidateBackup("a".repeat(MAX_BACKUP_BYTES + 10), accA)
    ).toEqual({ ok: false, error: "backup_too_large" });
  });
});

describe("Welcome Entry (Option 1) & AccountBackupCard UI", () => {
  it("Welcome screen shows Google Sign-In primary CTA and Demo secondary CTA when unauthenticated", () => {
    mockStore.authPhase = "unauthenticated";
    mockStore.isDemoMode = false;
    mockStore.storageContext = UNAUTH_LOCAL_STORAGE_CONTEXT;

    const html = renderToStaticMarkup(React.createElement(WelcomeOnboardingPage));
    expect(html).toContain('href="/api/auth/google/start"');
    expect(html).toContain("Google થી સાઇન-ઇન કરો");
    expect(html).toContain("ઝડપી ડેમો લોગિન");
  });

  it("AccountBackupCard renders Backup/Restore/Logout for signed-in accounts, Demo controls in Demo Mode, and Sign-In when unauthenticated", () => {
    // Signed-in Google account
    mockStore.authPhase = "authenticated_ready";
    mockStore.authEmail = "member@example.com";
    mockStore.isDemoMode = false;
    mockStore.storageContext = createAccountStorageContext("acc_ui_card");
    const authHtml = renderToStaticMarkup(React.createElement(AccountBackupCard));
    expect(authHtml).toContain("member@example.com");
    expect(authHtml).toContain("બેકઅપ સેવ કરો");
    expect(authHtml).toContain("બેકઅપ પાછો લાવો");
    expect(authHtml).toContain("લોગઆઉટ");
    expect(authHtml).toContain("ક્લાઉડ બેકઅપ નથી");

    // Demo Mode: hides Backup/Restore, shows Demo badge + Google Sign-In + Exit Demo
    mockStore.authPhase = "unauthenticated";
    mockStore.authEmail = null;
    mockStore.isDemoMode = true;
    mockStore.storageContext = DEMO_STORAGE_CONTEXT;
    const demoHtml = renderToStaticMarkup(React.createElement(AccountBackupCard));
    expect(demoHtml).toContain("ડેમો મોડ");
    expect(demoHtml).toContain('href="/api/auth/google/start"');
    expect(demoHtml).not.toContain("બેકઅપ સેવ કરો");

    // Unauthenticated
    mockStore.isDemoMode = false;
    mockStore.storageContext = UNAUTH_LOCAL_STORAGE_CONTEXT;
    const anonHtml = renderToStaticMarkup(React.createElement(AccountBackupCard));
    expect(anonHtml).toContain('href="/api/auth/google/start"');
    expect(anonHtml).not.toContain("બેકઅપ સેવ કરો");
  });
});
