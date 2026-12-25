import {
  HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH,
} from "@/lib/auth/accessGate";
import {
  validatePersonalStorageContext,
  type PersonalStorageContext,
} from "@/lib/auth/storageContext";

/**
 * Pure, React-free authentication & workspace bootstrap state machine (Stage 3.4.3).
 *
 * Security rules:
 * - Server-validated `GET /api/auth/me` is the ONLY permitted source of account identity.
 * - Never trusts client-supplied IDs, localStorage, sessionStorage, URL params, or cached profiles.
 * - HTTP 503, network failures, malformed JSON, unexpected shapes, and missing/invalid accountId
 *   ALWAYS fail closed to `session_error` (never silently downgraded to `unauthenticated`).
 * - Respects `workspaceAccessEnabled` AND `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH`.
 * - Allows a continuously open, previously verified tab to stay in `offline_existing_session`
 *   only for its own already-validated in-memory account; fresh loads/reloads/bfcache/account
 *   changes ALWAYS require online validation.
 */

export type AuthBootstrapPhase =
  | "checking"
  | "unauthenticated"
  | "authenticated_blocked"
  | "authenticated_ready"
  | "offline_existing_session"
  | "session_error";

export type AuthBootstrapSnapshot =
  | { phase: "checking" }
  | { phase: "unauthenticated" }
  | {
      phase: "authenticated_blocked";
      accountId: string;
      email?: string;
      registrationStatus: "pending_mobile" | "active" | "disabled" | "unknown";
      reason: "pending_mobile" | "release_gate_closed" | "account_disabled";
    }
  | {
      phase: "authenticated_ready";
      accountId: string;
      email?: string;
      registrationStatus: "active";
      storageContext: Extract<PersonalStorageContext, { kind: "account" }>;
    }
  | {
      phase: "offline_existing_session";
      accountId: string;
      email?: string;
      registrationStatus: "active";
      storageContext: Extract<PersonalStorageContext, { kind: "account" }>;
      error: string;
    }
  | {
      phase: "session_error";
      error: string;
      status?: number;
    };

export interface ClassifyAuthMeParams {
  status: number;
  body: unknown;
  networkError?: boolean;
  errorMessage?: string;
  /** True ONLY when this continuously-open tab already validated an active session online. */
  hasExistingVerifiedSession?: boolean;
  existingSession?: {
    accountId: string;
    email?: string;
    storageContext: Extract<PersonalStorageContext, { kind: "account" }>;
  } | null;
  releaseGateEnabled?: boolean;
}

/**
 * Pure classification of `GET /api/auth/me` into a strict `AuthBootstrapSnapshot`.
 */
export function classifyAuthMeResponse(
  params: ClassifyAuthMeParams
): AuthBootstrapSnapshot {
  const gateEnabled =
    params.releaseGateEnabled ?? HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH;

  const maybeKeepOfflineSession = (error: string): AuthBootstrapSnapshot => {
    if (
      params.hasExistingVerifiedSession &&
      params.existingSession &&
      validatePersonalStorageContext(params.existingSession.storageContext).ok &&
      params.existingSession.accountId.trim() ===
        params.existingSession.storageContext.accountId.trim()
    ) {
      return {
        phase: "offline_existing_session",
        accountId: params.existingSession.accountId,
        email: params.existingSession.email,
        registrationStatus: "active",
        storageContext: params.existingSession.storageContext,
        error,
      };
    }
    return { phase: "session_error", error };
  };

  // ONLY a genuine network failure may retain a previously verified in-memory session
  if (params.networkError) {
    return maybeKeepOfflineSession(params.errorMessage || "network_error");
  }

  // HTTP 500, 502, 503 and all other server errors MUST fail closed to session_error
  if (params.status === 503 || params.status >= 500) {
    return {
      phase: "session_error",
      error: params.errorMessage || "service_unavailable",
      status: params.status,
    };
  }

  // Disabled account returned by server
  if (params.status === 403) {
    return {
      phase: "session_error",
      error: "account_disabled",
      status: 403,
    };
  }

  // Unexpected non-200 status -> fail closed
  if (params.status !== 200) {
    return {
      phase: "session_error",
      error: `unexpected_status_${params.status}`,
      status: params.status,
    };
  }

  if (!params.body || typeof params.body !== "object" || Array.isArray(params.body)) {
    return { phase: "session_error", error: "malformed_auth_response", status: 200 };
  }

  const data = params.body as Record<string, unknown>;

  // Explicit error field in 200 response -> never silently treat as unauthenticated
  if (typeof data.error === "string" && data.error.trim().length > 0) {
    return { phase: "session_error", error: data.error.trim(), status: 200 };
  }

  if (typeof data.authenticated !== "boolean") {
    return { phase: "session_error", error: "malformed_auth_response", status: 200 };
  }

  if (data.authenticated === false) {
    return { phase: "unauthenticated" };
  }

  // Authenticated MUST include a valid accountId (never fall back to unscoped storage!)
  const validated = validatePersonalStorageContext({
    kind: "account",
    accountId: typeof data.accountId === "string" ? data.accountId : "",
  });
  if (!validated.ok || validated.context.kind !== "account") {
    return { phase: "session_error", error: "invalid_account_scope", status: 200 };
  }

  const email = typeof data.email === "string" ? data.email : undefined;
  const regStatus = data.registrationStatus;

  if (regStatus === "pending_mobile") {
    return {
      phase: "authenticated_blocked",
      accountId: validated.context.accountId,
      email,
      registrationStatus: "pending_mobile",
      reason: "pending_mobile",
    };
  }

  if (regStatus === "disabled") {
    return {
      phase: "authenticated_blocked",
      accountId: validated.context.accountId,
      email,
      registrationStatus: "disabled",
      reason: "account_disabled",
    };
  }

  if (regStatus !== "active") {
    return { phase: "session_error", error: "invalid_registration_status", status: 200 };
  }

  // Valid authenticated session does NOT authorize household access while release gate is false
  if (!gateEnabled || data.workspaceAccessEnabled !== true) {
    return {
      phase: "authenticated_blocked",
      accountId: validated.context.accountId,
      email,
      registrationStatus: "active",
      reason: "release_gate_closed",
    };
  }

  return {
    phase: "authenticated_ready",
    accountId: validated.context.accountId,
    email,
    registrationStatus: "active",
    storageContext: validated.context,
  };
}

/**
 * Online session check against `GET /api/auth/me` with `cache: "no-store"` and
 * same-origin credentials. Never trusts cached responses.
 */
export async function fetchAuthSessionState(params?: {
  fetchImpl?: typeof fetch;
  hasExistingVerifiedSession?: boolean;
  existingSession?: ClassifyAuthMeParams["existingSession"];
  releaseGateEnabled?: boolean;
}): Promise<AuthBootstrapSnapshot> {
  const fetchFn = params?.fetchImpl ?? fetch;
  try {
    const res = await fetchFn("/api/auth/me", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });

    // Reject service-worker synthetic offline JSON or non-JSON cleanly
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      return {
        phase: "session_error",
        error: "malformed_auth_response",
        status: res.status,
      };
    }

    if (
      body &&
      typeof body === "object" &&
      (body as Record<string, unknown>).offline === true
    ) {
      return classifyAuthMeResponse({
        status: 503,
        body: null,
        networkError: true,
        errorMessage: "offline",
        hasExistingVerifiedSession: params?.hasExistingVerifiedSession,
        existingSession: params?.existingSession,
        releaseGateEnabled: params?.releaseGateEnabled,
      });
    }

    return classifyAuthMeResponse({
      status: res.status,
      body,
      hasExistingVerifiedSession: params?.hasExistingVerifiedSession,
      existingSession: params?.existingSession,
      releaseGateEnabled: params?.releaseGateEnabled,
    });
  } catch (err) {
    return classifyAuthMeResponse({
      status: 0,
      body: null,
      networkError: true,
      errorMessage: err instanceof Error ? err.message : "network_error",
      hasExistingVerifiedSession: params?.hasExistingVerifiedSession,
      existingSession: params?.existingSession,
      releaseGateEnabled: params?.releaseGateEnabled,
    });
  }
}

export type LogoutFlowResult =
  | { ok: true; revoked: true }
  | { ok: false; revoked: false; error: string };

/**
 * Immediate-lock authenticated logout orchestration:
 * 1. Invokes `lockWorkspaceImmediately()` BEFORE awaiting `POST /api/auth/logout`
 *    so household data is hidden & persistence stopped even if revocation fails.
 * 2. Never deletes account-scoped localStorage data.
 * 3. On failure, returns honest error while browser session cookie remains for retry
 *    and the workspace stays locked.
 * 4. On confirmed revocation, broadcasts AUTH_LOGOUT & asks SW to purge HTML caches.
 */
export async function executeAuthenticatedLogout(params: {
  lockWorkspaceImmediately: () => void;
  fetchImpl?: typeof fetch;
  onSuccess?: () => void;
}): Promise<LogoutFlowResult> {
  params.lockWorkspaceImmediately();

  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const res = await fetchFn("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      revoked?: boolean;
      error?: string;
    } | null;

    if (!res.ok || data?.ok !== true || data?.revoked !== true) {
      return {
        ok: false,
        revoked: false,
        error: data?.error || "revocation_failed",
      };
    }

    broadcastAuthSyncEvent("AUTH_LOGOUT");
    requestServiceWorkerPurgeHtmlCache();
    params.onSuccess?.();
    return { ok: true, revoked: true };
  } catch {
    return {
      ok: false,
      revoked: false,
      error: "network_error",
    };
  }
}

export const AUTH_SYNC_CHANNEL = "sangini-auth-sync";
export const AUTH_SYNC_STORAGE_PING_KEY = "sangini_auth_sync_event";

export type AuthSyncEventKind = "AUTH_LOGOUT" | "ACCOUNT_CHANGED" | "SESSION_EXPIRED";

export interface AuthSyncMessage {
  type: AuthSyncEventKind;
  ts: number;
}

/** Broadcasts ONLY event kind + timestamp (never accountId or personal data). */
export function broadcastAuthSyncEvent(type: AuthSyncEventKind): void {
  if (typeof window === "undefined") return;
  const payload: AuthSyncMessage = { type, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel failures on restricted webviews
  }
  try {
    window.localStorage.setItem(AUTH_SYNC_STORAGE_PING_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function subscribeAuthSyncEvents(
  onEvent: (msg: AuthSyncMessage) => void
): () => void {
  if (typeof window === "undefined") return () => undefined;

  let ch: BroadcastChannel | null = null;
  const handlePayload = (raw: unknown) => {
    if (!raw || typeof raw !== "object") return;
    const obj = raw as Partial<AuthSyncMessage>;
    if (
      (obj.type === "AUTH_LOGOUT" ||
        obj.type === "ACCOUNT_CHANGED" ||
        obj.type === "SESSION_EXPIRED") &&
      typeof obj.ts === "number" &&
      Number.isFinite(obj.ts)
    ) {
      onEvent({ type: obj.type, ts: obj.ts });
    }
  };

  try {
    if (typeof BroadcastChannel !== "undefined") {
      ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      ch.onmessage = (ev) => handlePayload(ev.data);
    }
  } catch {
    ch = null;
  }

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key !== AUTH_SYNC_STORAGE_PING_KEY || !ev.newValue) return;
    try {
      handlePayload(JSON.parse(ev.newValue));
    } catch {
      // ignore malformed pings
    }
  };
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener("storage", handleStorage);
    try {
      ch?.close();
    } catch {
      // ignore
    }
  };
}

export function requestServiceWorkerPurgeHtmlCache(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    navigator.serviceWorker.controller?.postMessage({ type: "PURGE_HTML_CACHE" });
  } catch {
    // ignore
  }
}

/**
 * Shared production handler for incoming cross-tab auth sync messages.
 * - Strictly ignores any extra forged fields (e.g. accountId, email, mobile).
 * - Immediately locks & clears the local in-memory workspace BEFORE revalidating online.
 * - Never re-broadcasts on receipt (prevents infinite broadcast/revalidation loops).
 */
export function handleCrossTabAuthSyncEvent(params: {
  rawMessage: unknown;
  lockAndClear: () => void;
  revalidateOnline: () => void;
}): boolean {
  if (!params.rawMessage || typeof params.rawMessage !== "object") {
    return false;
  }
  const obj = params.rawMessage as Partial<AuthSyncMessage>;
  if (
    obj.type !== "AUTH_LOGOUT" &&
    obj.type !== "ACCOUNT_CHANGED" &&
    obj.type !== "SESSION_EXPIRED"
  ) {
    return false;
  }
  if (typeof obj.ts !== "number" || !Number.isFinite(obj.ts)) {
    return false;
  }
  params.lockAndClear();
  params.revalidateOnline();
  return true;
}

export type OfflineBannerMode = "none" | "offline" | "offline_session";

/**
 * Pure UI state resolver for the persistent offline indicator in `PwaManager`.
 * - Keeps the indicator visible throughout `offline_existing_session` until online
 *   revalidation replaces that phase.
 */
export function resolveOfflineBannerMode(params: {
  browserOffline: boolean;
  authPhase: AuthBootstrapPhase;
}): OfflineBannerMode {
  if (params.authPhase === "offline_existing_session") {
    return "offline_session";
  }
  if (params.browserOffline) {
    return "offline";
  }
  return "none";
}
