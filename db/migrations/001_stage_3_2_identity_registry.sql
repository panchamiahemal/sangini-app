-- Sangini Stage 3.2 — Identity Registry Schema (TiDB Cloud Starter v8.5.3, MySQL Compatible)
-- Target EXISTING database: sangini_identity (do NOT create a new database).
-- Exactly TWO approved tables: `accounts` and `auth_sessions`.
-- ZERO household data (expenses, vendors, staff, family, preferences, Hunar, chat, PIN) may ever be stored here.

CREATE TABLE accounts (
  id                  VARCHAR(64)  NOT NULL,
  google_sub          VARCHAR(255) NOT NULL,
  google_email        VARCHAR(320) NOT NULL,
  mobile_normalized   VARCHAR(16)  NULL,
  mobile_verified_at  DATETIME(3)  NULL,
  registration_status VARCHAR(20)  NOT NULL DEFAULT 'pending_mobile',
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  last_login_at       DATETIME(3)  NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uk_accounts_google_sub (google_sub),
  UNIQUE KEY uk_accounts_mobile_normalized (mobile_normalized),

  -- Defence-in-depth CHECK constraints (NOTE: TiDB v8.5 defaults tidb_enable_check_constraint = OFF;
  -- server-side application code MUST enforce all three rules independently.)
  -- Using `[+]` (zero backslash escapes) + CHAR_LENGTH = 13 works identically in TiDB RE2 engine
  -- and MySQL 8.0 regardless of NO_BACKSLASH_ESCAPES mode.
  CONSTRAINT chk_accounts_status
    CHECK (registration_status IN ('pending_mobile', 'active', 'disabled')),
  CONSTRAINT chk_accounts_active_requires_mobile
    CHECK (registration_status <> 'active' OR mobile_normalized IS NOT NULL),
  CONSTRAINT chk_accounts_mobile_e164_in
    CHECK (
      mobile_normalized IS NULL
      OR (CHAR_LENGTH(mobile_normalized) = 13 AND REGEXP_LIKE(mobile_normalized, '^[+]91[6-9][0-9]{9}$'))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE auth_sessions (
  id           VARCHAR(64) NOT NULL,
  token_hash   CHAR(64)    NOT NULL,
  account_id   VARCHAR(64) NOT NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at   DATETIME(3) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_at   DATETIME(3) NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uk_auth_sessions_token_hash (token_hash),
  INDEX idx_auth_sessions_account_active (account_id, revoked_at, expires_at),
  INDEX idx_auth_sessions_expires_at (expires_at),

  CONSTRAINT fk_auth_sessions_account
    FOREIGN KEY (account_id) REFERENCES accounts(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
