/**
 * Strict expected schema contract & live verifier for the TiDB v8.5.3 identity registry.
 * Never logs credentials, connection URLs, or row data.
 */

export interface ExpectedColumnSpec {
  name: string;
  dataTypePrefix: string; // e.g., "varchar(64)", "char(64)", "datetime(3)"
  nullable: boolean;
}

export interface ExpectedIndexSpec {
  name: string;
  unique: boolean;
  columns: string[];
}

export const APPROVED_IDENTITY_TABLES = ["accounts", "auth_sessions"] as const;

export const EXPECTED_SCHEMA: Record<
  (typeof APPROVED_IDENTITY_TABLES)[number],
  {
    columns: ExpectedColumnSpec[];
    indexes: ExpectedIndexSpec[];
  }
> = {
  accounts: {
    columns: [
      { name: "id", dataTypePrefix: "varchar(64)", nullable: false },
      { name: "google_sub", dataTypePrefix: "varchar(255)", nullable: false },
      { name: "google_email", dataTypePrefix: "varchar(320)", nullable: false },
      { name: "mobile_normalized", dataTypePrefix: "varchar(16)", nullable: true },
      { name: "mobile_verified_at", dataTypePrefix: "datetime(3)", nullable: true },
      { name: "registration_status", dataTypePrefix: "varchar(20)", nullable: false },
      { name: "created_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "updated_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "last_login_at", dataTypePrefix: "datetime(3)", nullable: true },
    ],
    indexes: [
      { name: "PRIMARY", unique: true, columns: ["id"] },
      { name: "uk_accounts_google_sub", unique: true, columns: ["google_sub"] },
      {
        name: "uk_accounts_mobile_normalized",
        unique: true,
        columns: ["mobile_normalized"],
      },
    ],
  },
  auth_sessions: {
    columns: [
      { name: "id", dataTypePrefix: "varchar(64)", nullable: false },
      { name: "token_hash", dataTypePrefix: "char(64)", nullable: false },
      { name: "account_id", dataTypePrefix: "varchar(64)", nullable: false },
      { name: "created_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "expires_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "last_seen_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "revoked_at", dataTypePrefix: "datetime(3)", nullable: true },
    ],
    indexes: [
      { name: "PRIMARY", unique: true, columns: ["id"] },
      { name: "uk_auth_sessions_token_hash", unique: true, columns: ["token_hash"] },
      {
        name: "idx_auth_sessions_account_active",
        unique: false,
        columns: ["account_id", "revoked_at", "expires_at"],
      },
      {
        name: "idx_auth_sessions_expires_at",
        unique: false,
        columns: ["expires_at"],
      },
    ],
  },
};

export interface SchemaColumnRow {
  TABLE_NAME: string;
  COLUMN_NAME: string;
  COLUMN_TYPE: string;
  IS_NULLABLE: "YES" | "NO";
}

export interface SchemaIndexRow {
  TABLE_NAME: string;
  INDEX_NAME: string;
  NON_UNIQUE: number;
  SEQ_IN_INDEX: number;
  COLUMN_NAME: string;
}

export interface SchemaForeignKeyRow {
  TABLE_NAME: string;
  CONSTRAINT_NAME: string;
  COLUMN_NAME: string;
  REFERENCED_TABLE_NAME: string;
  REFERENCED_COLUMN_NAME: string;
  DELETE_RULE: string;
}

export interface SchemaVerificationResult {
  ok: boolean;
  errors: string[];
}

/**
 * Pure verifier comparing live `information_schema` rows against the approved Stage 3.2 DDL.
 * Rejects missing tables, unexpected extra columns, mismatched types/nullability,
 * missing unique/secondary indexes, or missing `ON DELETE CASCADE` foreign key.
 */
export function verifyIdentitySchemaSnapshot(snapshot: {
  existingTables: string[];
  columns: SchemaColumnRow[];
  indexes: SchemaIndexRow[];
  foreignKeys: SchemaForeignKeyRow[];
}): SchemaVerificationResult {
  const errors: string[] = [];
  const approvedSet = new Set<string>(APPROVED_IDENTITY_TABLES);
  const tableSet = new Set(snapshot.existingTables.map((t) => t.toLowerCase()));

  // Reject unexpected application tables in the dedicated `sangini_identity` database
  for (const actualTable of snapshot.existingTables) {
    if (!approvedSet.has(actualTable.toLowerCase())) {
      errors.push(`Unexpected table in sangini_identity: ${actualTable}`);
    }
  }

  for (const table of APPROVED_IDENTITY_TABLES) {
    if (!tableSet.has(table)) {
      errors.push(`Missing required table: ${table}`);
      continue;
    }

    const spec = EXPECTED_SCHEMA[table];
    const tableCols = snapshot.columns.filter(
      (c) => c.TABLE_NAME.toLowerCase() === table
    );
    const colMap = new Map(
      tableCols.map((c) => [c.COLUMN_NAME.toLowerCase(), c])
    );

    // Reject unexpected extra columns (e.g., accidental household data columns)
    const allowedColNames = new Set(spec.columns.map((c) => c.name));
    for (const col of tableCols) {
      if (!allowedColNames.has(col.COLUMN_NAME.toLowerCase())) {
        errors.push(`Unexpected column ${table}.${col.COLUMN_NAME}`);
      }
    }

    for (const expected of spec.columns) {
      const actual = colMap.get(expected.name);
      if (!actual) {
        errors.push(`Missing column ${table}.${expected.name}`);
        continue;
      }
      const actualType = actual.COLUMN_TYPE.toLowerCase();
      if (!actualType.startsWith(expected.dataTypePrefix)) {
        errors.push(
          `Column type mismatch on ${table}.${expected.name}: expected ${expected.dataTypePrefix}, got ${actual.COLUMN_TYPE}`
        );
      }
      const actualNullable = actual.IS_NULLABLE === "YES";
      if (actualNullable !== expected.nullable) {
        errors.push(
          `Nullability mismatch on ${table}.${expected.name}: expected nullable=${expected.nullable}, got ${actualNullable}`
        );
      }
    }

    // Group indexes by name ordered by SEQ_IN_INDEX
    const indexMap = new Map<
      string,
      { unique: boolean; cols: { seq: number; name: string }[] }
    >();
    for (const row of snapshot.indexes) {
      if (row.TABLE_NAME.toLowerCase() !== table) continue;
      const existing = indexMap.get(row.INDEX_NAME) || {
        unique: Number(row.NON_UNIQUE) === 0,
        cols: [],
      };
      existing.cols.push({
        seq: Number(row.SEQ_IN_INDEX),
        name: row.COLUMN_NAME.toLowerCase(),
      });
      indexMap.set(row.INDEX_NAME, existing);
    }

    // Reject unexpected extra indexes on approved tables
    const allowedIndexNames = new Set(spec.indexes.map((i) => i.name));
    for (const actualIdxName of indexMap.keys()) {
      if (!allowedIndexNames.has(actualIdxName)) {
        errors.push(`Unexpected index ${table}.${actualIdxName}`);
      }
    }

    for (const expectedIdx of spec.indexes) {
      const actualIdx = indexMap.get(expectedIdx.name);
      if (!actualIdx) {
        errors.push(`Missing index ${table}.${expectedIdx.name}`);
        continue;
      }
      if (actualIdx.unique !== expectedIdx.unique) {
        errors.push(
          `Index uniqueness mismatch on ${table}.${expectedIdx.name}`
        );
      }
      const sortedCols = actualIdx.cols
        .sort((a, b) => a.seq - b.seq)
        .map((c) => c.name);
      if (sortedCols.join(",") !== expectedIdx.columns.join(",")) {
        errors.push(
          `Index columns mismatch on ${table}.${expectedIdx.name}: expected (${expectedIdx.columns.join(",")}), got (${sortedCols.join(",")})`
        );
      }
    }
  }

  // Verify exact foreign key list (reject unexpected extra FKs too!)
  const isExpectedFk = (fk: SchemaForeignKeyRow) =>
    fk.TABLE_NAME.toLowerCase() === "auth_sessions" &&
    fk.CONSTRAINT_NAME === "fk_auth_sessions_account" &&
    fk.COLUMN_NAME.toLowerCase() === "account_id" &&
    fk.REFERENCED_TABLE_NAME.toLowerCase() === "accounts" &&
    fk.REFERENCED_COLUMN_NAME.toLowerCase() === "id" &&
    fk.DELETE_RULE.toUpperCase() === "CASCADE";

  for (const fk of snapshot.foreignKeys) {
    if (!isExpectedFk(fk)) {
      errors.push(
        `Unexpected foreign key ${fk.TABLE_NAME}.${fk.CONSTRAINT_NAME} (${fk.COLUMN_NAME} -> ${fk.REFERENCED_TABLE_NAME}.${fk.REFERENCED_COLUMN_NAME} ON DELETE ${fk.DELETE_RULE})`
      );
    }
  }

  const hasCascadeFk = snapshot.foreignKeys.some(isExpectedFk);
  if (!hasCascadeFk) {
    errors.push(
      "Missing foreign key auth_sessions.fk_auth_sessions_account (account_id -> accounts.id ON DELETE CASCADE)"
    );
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Detect migration state from existing tables without touching or dropping data.
 * Rejects partial migrations (only 1 of 2 tables present).
 */
export function classifyMigrationState(
  existingTables: string[]
): "clean" | "already_migrated" | "partial" {
  const present = new Set(existingTables.map((t) => t.toLowerCase()));
  const found = APPROVED_IDENTITY_TABLES.filter((t) => present.has(t));
  if (found.length === 0) return "clean";
  if (found.length === APPROVED_IDENTITY_TABLES.length) return "already_migrated";
  return "partial";
}
