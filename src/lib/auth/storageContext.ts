/**
 * Explicit discriminated storage context for Stage 3.4 account-scoped local persistence.
 *
 * Security rules:
 * - Satellite storage helpers MUST require an explicit context argument.
 *   Never silently read a global active account ID or fall back to unscoped storage.
 * - `PersonalStorageContext` strictly allows ONLY `{ kind: "demo" }` or a validated
 *   `{ kind: "account"; accountId }`.
 * - `StorageOperationContext` adds `{ kind: "unauth_local" }` solely for pre-Stage-3.4.4
 *   unauthenticated prototype operation while `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` is false.
 * - Account scoping prevents accidental in-app cross-account exposure; it does NOT encrypt
 *   browser localStorage or protect against someone with DevTools / OS profile access.
 */

export type PersonalStorageContext =
  | { readonly kind: "demo" }
  | { readonly kind: "account"; readonly accountId: string };

export type StorageOperationContext =
  | PersonalStorageContext
  | { readonly kind: "unauth_local" };

export const DEMO_STORAGE_CONTEXT: PersonalStorageContext = { kind: "demo" };
export const UNAUTH_LOCAL_STORAGE_CONTEXT: StorageOperationContext = {
  kind: "unauth_local",
};

const ACCOUNT_SCOPE_PATTERN = /^[a-zA-Z0-9_-]{3,64}$/;

export function isValidAccountScopeId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ACCOUNT_SCOPE_PATTERN.test(value.trim())
  );
}

/**
 * Strictly validate an explicit `PersonalStorageContext`.
 * Rejects null/undefined, `unauth_local`, unknown kinds, and blank/malformed account IDs.
 */
export function validatePersonalStorageContext(
  ctx: PersonalStorageContext | null | undefined
):
  | { ok: true; context: PersonalStorageContext }
  | { ok: false; error: "invalid_account_scope" } {
  if (!ctx || typeof ctx !== "object") {
    return { ok: false, error: "invalid_account_scope" };
  }
  if (ctx.kind === "demo") {
    return { ok: true, context: DEMO_STORAGE_CONTEXT };
  }
  if (ctx.kind === "account" && isValidAccountScopeId(ctx.accountId)) {
    return {
      ok: true,
      context: { kind: "account", accountId: ctx.accountId.trim() },
    };
  }
  return { ok: false, error: "invalid_account_scope" };
}

/**
 * Strictly validate an explicit `StorageOperationContext`.
 * Rejects null/undefined, unknown kinds, and blank/malformed account IDs.
 */
export function validateStorageOperationContext(
  ctx: StorageOperationContext | null | undefined
):
  | { ok: true; context: StorageOperationContext }
  | { ok: false; error: "invalid_account_scope" } {
  if (!ctx || typeof ctx !== "object") {
    return { ok: false, error: "invalid_account_scope" };
  }
  if (ctx.kind === "unauth_local") {
    return { ok: true, context: UNAUTH_LOCAL_STORAGE_CONTEXT };
  }
  return validatePersonalStorageContext(ctx);
}

export function isSameStorageContext(
  a: StorageOperationContext | null | undefined,
  b: StorageOperationContext | null | undefined
): boolean {
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  if (a.kind === "account" && b.kind === "account") {
    return a.accountId.trim() === b.accountId.trim();
  }
  return true;
}

export function createAccountStorageContext(
  accountId: string
): PersonalStorageContext {
  const validated = validatePersonalStorageContext({
    kind: "account",
    accountId,
  });
  if (!validated.ok) {
    throw new Error(validated.error);
  }
  return validated.context;
}

/**
 * Fail loudly when a satellite storage helper receives a missing or invalid context,
 * preventing invalid-scope failures from masquerading as empty successful reads.
 */
export function assertValidStorageOperationContext(
  ctx: StorageOperationContext | null | undefined
): StorageOperationContext {
  const validated = validateStorageOperationContext(ctx);
  if (!validated.ok) {
    throw new Error(validated.error);
  }
  return validated.context;
}
