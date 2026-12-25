import { generateAccountId } from "@/lib/auth/crypto";
import { parseDuplicateKeyError, type IdentityDbClient } from "@/lib/auth/db";
import { isValidIndianE164Mobile } from "@/lib/auth/mobile";

export type RegistrationStatus = "pending_mobile" | "active" | "disabled";

export interface AccountRecord {
  id: string;
  googleSub: string;
  googleEmail: string;
  mobileNormalized: string | null;
  mobileVerifiedAt: string | null;
  registrationStatus: RegistrationStatus;
}

interface RawAccountRow {
  id: string;
  google_sub: string;
  google_email: string;
  mobile_normalized: string | null;
  mobile_verified_at: string | Date | null;
  registration_status: string;
}

function isValidRegistrationStatus(value: string): value is RegistrationStatus {
  return value === "pending_mobile" || value === "active" || value === "disabled";
}

function mapRow(row: RawAccountRow): AccountRecord {
  if (!isValidRegistrationStatus(row.registration_status)) {
    throw new Error("invalid_registration_status");
  }
  // Defence-in-depth invariant (TiDB v8.5 defaults tidb_enable_check_constraint = OFF)
  if (row.registration_status === "active" && !row.mobile_normalized) {
    throw new Error("corrupt_active_account_missing_mobile");
  }
  return {
    id: row.id,
    googleSub: row.google_sub,
    googleEmail: row.google_email,
    mobileNormalized: row.mobile_normalized,
    mobileVerifiedAt:
      row.mobile_verified_at instanceof Date
        ? row.mobile_verified_at.toISOString()
        : row.mobile_verified_at ?? null,
    registrationStatus: row.registration_status,
  };
}

async function selectAccountByGoogleSub(
  db: IdentityDbClient,
  googleSub: string
): Promise<AccountRecord | null> {
  const rows = await db.queryRows<RawAccountRow>(
    `SELECT id, google_sub, google_email, mobile_normalized, mobile_verified_at, registration_status
       FROM accounts
      WHERE google_sub = ?
      LIMIT 1`,
    [googleSub]
  );
  if (rows.length === 0) return null;
  return mapRow(rows[0]);
}

export async function getAccountById(
  db: IdentityDbClient,
  accountId: string
): Promise<AccountRecord | null> {
  const rows = await db.queryRows<RawAccountRow>(
    `SELECT id, google_sub, google_email, mobile_normalized, mobile_verified_at, registration_status
       FROM accounts
      WHERE id = ?
      LIMIT 1`,
    [accountId]
  );
  if (rows.length === 0) return null;
  return mapRow(rows[0]);
}

/**
 * Approved Stage 3.1.1 / 3.2 Google account resolution:
 *  1. Lookup by immutable `google_sub` (NEVER by email).
 *  2. If found: explicit UPDATE to refresh email & `last_login_at` (never auto-activates or reactivates).
 *  3. If not found: normal INSERT with CSPRNG ID, `pending_mobile`, `mobile_normalized = NULL`, `mobile_verified_at = NULL`.
 *  4. Explicitly handle TiDB error 1062 (`ER_DUP_ENTRY`):
 *     - On `uk_accounts_google_sub` race -> re-SELECT winning row.
 *     - On any other key or unexpected error -> fail closed.
 *  - ZERO `INSERT IGNORE` or blanket `ON DUPLICATE KEY UPDATE`.
 */
export async function resolveOrCreateGoogleAccount(
  db: IdentityDbClient,
  identity: { sub: string; email: string }
): Promise<{ account: AccountRecord; created: boolean }> {
  const googleSub = identity.sub.trim();
  const googleEmail = identity.email.trim().toLowerCase();
  if (!googleSub || !googleEmail) {
    throw new Error("invalid_google_identity");
  }

  const existing = await selectAccountByGoogleSub(db, googleSub);
  if (existing) {
    if (existing.registrationStatus !== "disabled") {
      await db.execute(
        `UPDATE accounts
            SET google_email = ?,
                last_login_at = UTC_TIMESTAMP(3),
                updated_at = UTC_TIMESTAMP(3)
          WHERE id = ?`,
        [googleEmail, existing.id]
      );
      return {
        account: { ...existing, googleEmail },
        created: false,
      };
    }
    return { account: existing, created: false };
  }

  const newId = generateAccountId();
  try {
    await db.execute(
      `INSERT INTO accounts (
         id,
         google_sub,
         google_email,
         mobile_normalized,
         mobile_verified_at,
         registration_status,
         created_at,
         updated_at,
         last_login_at
       ) VALUES (?, ?, ?, NULL, NULL, 'pending_mobile', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
      [newId, googleSub, googleEmail]
    );
    return {
      account: {
        id: newId,
        googleSub,
        googleEmail,
        mobileNormalized: null,
        mobileVerifiedAt: null,
        registrationStatus: "pending_mobile",
      },
      created: true,
    };
  } catch (err) {
    const dup = parseDuplicateKeyError(err);
    if (dup.isDuplicate && dup.keyName === "uk_accounts_google_sub") {
      const winner = await selectAccountByGoogleSub(db, googleSub);
      if (winner) {
        if (winner.registrationStatus !== "disabled") {
          await db.execute(
            `UPDATE accounts
                SET google_email = ?,
                    last_login_at = UTC_TIMESTAMP(3),
                    updated_at = UTC_TIMESTAMP(3)
              WHERE id = ?`,
            [googleEmail, winner.id]
          );
          return {
            account: { ...winner, googleEmail },
            created: false,
          };
        }
        return { account: winner, created: false };
      }
    }
    // Fail closed on unexpected duplicate keys (e.g., mobile/PK) or DB errors
    throw err;
  }
}

export type RegisterMobileResult =
  | {
      ok: true;
      registrationStatus: "active";
      alreadyRegistered: boolean;
      mobileVerified: false;
    }
  | {
      ok: false;
      reason:
        | "invalid_mobile"
        | "account_not_found"
        | "account_disabled"
        | "mobile_unavailable"
        | "mobile_change_not_allowed"
        | "corrupt_state";
    };

/**
 * Stage 3.3 state-aware mandatory mobile registration & account activation.
 * - Uses authenticated server-side `accountId` only.
 * - Enforces global uniqueness via TiDB `uk_accounts_mobile_normalized` (error 1062).
 * - Leaves `mobile_verified_at` strictly NULL (no OTP verification in Phase 3).
 * - Never overwrites another account, never changes an existing registered number,
 *   and never reactivates a `disabled` account.
 */
export async function registerAccountMobile(
  db: IdentityDbClient,
  accountId: string,
  normalizedMobile: string
): Promise<RegisterMobileResult> {
  if (!isValidIndianE164Mobile(normalizedMobile)) {
    return { ok: false, reason: "invalid_mobile" };
  }

  const current = await getAccountById(db, accountId);
  if (!current) {
    return { ok: false, reason: "account_not_found" };
  }
  if (current.registrationStatus === "disabled") {
    return { ok: false, reason: "account_disabled" };
  }
  if (current.registrationStatus === "active") {
    if (current.mobileNormalized === normalizedMobile) {
      return {
        ok: true,
        registrationStatus: "active",
        alreadyRegistered: true,
        mobileVerified: false,
      };
    }
    return { ok: false, reason: "mobile_change_not_allowed" };
  }
  // pending_mobile with an unexpected pre-populated mobile number -> fail closed
  if (current.mobileNormalized !== null) {
    return { ok: false, reason: "corrupt_state" };
  }

  try {
    const res = await db.execute(
      `UPDATE accounts
          SET mobile_normalized = ?,
              registration_status = 'active',
              updated_at = UTC_TIMESTAMP(3)
        WHERE id = ?
          AND registration_status = 'pending_mobile'
          AND mobile_normalized IS NULL`,
      [normalizedMobile, accountId]
    );

    if (res.affectedRows === 1) {
      return {
        ok: true,
        registrationStatus: "active",
        alreadyRegistered: false,
        mobileVerified: false,
      };
    }

    // Concurrent update occurred for this same account — re-read cleanly
    const refreshed = await getAccountById(db, accountId);
    if (!refreshed) {
      return { ok: false, reason: "account_not_found" };
    }
    if (refreshed.registrationStatus === "disabled") {
      return { ok: false, reason: "account_disabled" };
    }
    if (
      refreshed.registrationStatus === "active" &&
      refreshed.mobileNormalized === normalizedMobile
    ) {
      return {
        ok: true,
        registrationStatus: "active",
        alreadyRegistered: true,
        mobileVerified: false,
      };
    }
    if (refreshed.registrationStatus === "active") {
      return { ok: false, reason: "mobile_change_not_allowed" };
    }
    return { ok: false, reason: "corrupt_state" };
  } catch (err) {
    const dup = parseDuplicateKeyError(err);
    if (dup.isDuplicate && dup.keyName === "uk_accounts_mobile_normalized") {
      // Never disclose the conflicting account's email, ID, or details
      return { ok: false, reason: "mobile_unavailable" };
    }
    // Fail closed on unexpected duplicate keys or DB failures
    throw err;
  }
}
