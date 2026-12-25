#!/usr/bin/env node
/**
 * Safe Stage 3.2 TiDB Identity Registry migration & live-schema verifier.
 *
 * Usage:
 *   npm run db:migrate:identity   # creates tables ONLY if neither exists, then verifies schema
 *   npm run db:verify:identity    # read-only verification of live tables, columns, indexes, FKs
 *
 * Safety rules:
 *  - NEVER drops or recreates existing tables.
 *  - NEVER deletes or modifies existing rows.
 *  - Refuses partial migrations (only 1 of 2 tables present).
 *  - NEVER prints DATABASE_URL, passwords, or row contents.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import mysql from "mysql2/promise";

const VERIFY_ONLY = process.argv.includes("--verify-only");
const APPROVED_TABLES = ["accounts", "auth_sessions"];

function assertDatabaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("ERROR: DATABASE_URL environment variable is not set.");
    process.exit(1);
  }
  return url;
}

export function splitSqlStatements(sql) {
  // 1. Remove full-line `--` SQL comments BEFORE splitting on semicolons.
  const withoutFullLineComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");

  // 2. Split on `;` outside single-quoted SQL string literals (preserving `;` inside strings).
  const statements = [];
  let current = "";
  let inSingleQuote = false;

  for (let i = 0; i < withoutFullLineComments.length; i += 1) {
    const ch = withoutFullLineComments[i];
    const next = withoutFullLineComments[i + 1];

    if (inSingleQuote) {
      current += ch;
      if (ch === "\\" && next !== undefined) {
        current += next;
        i += 1;
      } else if (ch === "'" && next === "'") {
        current += next;
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      continue;
    }

    if (ch === ";") {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

async function fetchSnapshot(conn) {
  const [tableRows] = await conn.query("SHOW TABLES");
  const existingTables = tableRows.map((r) => String(Object.values(r)[0]));

  const [dbRows] = await conn.query("SELECT DATABASE() AS dbName");
  const dbName = dbRows[0]?.dbName;
  if (!dbName) {
    throw new Error("Connection has no selected database.");
  }

  const [columns] = await conn.query(
    `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?)`,
    [dbName, ...APPROVED_TABLES]
  );

  const [indexes] = await conn.query(
    `SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?)`,
    [dbName, ...APPROVED_TABLES]
  );

  const [foreignKeys] = await conn.query(
    `SELECT k.TABLE_NAME, k.CONSTRAINT_NAME, k.COLUMN_NAME,
            k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, rc.DELETE_RULE
       FROM information_schema.KEY_COLUMN_USAGE k
       JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
         ON k.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA
        AND k.CONSTRAINT_NAME = rc.CONSTRAINT_NAME
        AND k.TABLE_NAME = rc.TABLE_NAME
      WHERE k.TABLE_SCHEMA = ?
        AND k.REFERENCED_TABLE_NAME IS NOT NULL
        AND k.TABLE_NAME IN (?, ?)`,
    [dbName, ...APPROVED_TABLES]
  );

  const [checkVar] = await conn.query(
    "SHOW VARIABLES LIKE 'tidb_enable_check_constraint'"
  );
  const [fkVar] = await conn.query(
    "SHOW VARIABLES LIKE 'foreign_key_checks'"
  );

  return {
    dbName,
    existingTables,
    columns,
    indexes,
    foreignKeys,
    checkConstraintVar: checkVar[0]?.Value ?? "unknown",
    foreignKeyChecksVar: fkVar[0]?.Value ?? "unknown",
  };
}

function verifySnapshot(snapshot) {
  const expected = {
    accounts: {
      columns: {
        id: ["varchar(64)", false],
        google_sub: ["varchar(255)", false],
        google_email: ["varchar(320)", false],
        mobile_normalized: ["varchar(16)", true],
        mobile_verified_at: ["datetime(3)", true],
        registration_status: ["varchar(20)", false],
        created_at: ["datetime(3)", false],
        updated_at: ["datetime(3)", false],
        last_login_at: ["datetime(3)", true],
      },
      indexes: {
        PRIMARY: [true, ["id"]],
        uk_accounts_google_sub: [true, ["google_sub"]],
        uk_accounts_mobile_normalized: [true, ["mobile_normalized"]],
      },
    },
    auth_sessions: {
      columns: {
        id: ["varchar(64)", false],
        token_hash: ["char(64)", false],
        account_id: ["varchar(64)", false],
        created_at: ["datetime(3)", false],
        expires_at: ["datetime(3)", false],
        last_seen_at: ["datetime(3)", false],
        revoked_at: ["datetime(3)", true],
      },
      indexes: {
        PRIMARY: [true, ["id"]],
        uk_auth_sessions_token_hash: [true, ["token_hash"]],
        idx_auth_sessions_account_active: [false, ["account_id", "revoked_at", "expires_at"]],
        idx_auth_sessions_expires_at: [false, ["expires_at"]],
      },
    },
  };

  const errors = [];
  const approvedSet = new Set(APPROVED_TABLES);
  const lowerTables = new Set(snapshot.existingTables.map((t) => t.toLowerCase()));

  // Reject unexpected application tables in the dedicated `sangini_identity` database
  for (const actualTable of snapshot.existingTables) {
    if (!approvedSet.has(actualTable.toLowerCase())) {
      errors.push(`Unexpected table in sangini_identity: ${actualTable}`);
    }
  }

  for (const table of APPROVED_TABLES) {
    if (!lowerTables.has(table)) {
      errors.push(`Missing table: ${table}`);
      continue;
    }
    const spec = expected[table];
    const tCols = snapshot.columns.filter((c) => c.TABLE_NAME.toLowerCase() === table);
    const colMap = new Map(tCols.map((c) => [c.COLUMN_NAME.toLowerCase(), c]));
    for (const col of tCols) {
      if (!spec.columns[col.COLUMN_NAME.toLowerCase()]) {
        errors.push(`Unexpected column: ${table}.${col.COLUMN_NAME}`);
      }
    }
    for (const [name, [typePrefix, nullable]] of Object.entries(spec.columns)) {
      const actual = colMap.get(name);
      if (!actual) {
        errors.push(`Missing column: ${table}.${name}`);
        continue;
      }
      if (!actual.COLUMN_TYPE.toLowerCase().startsWith(typePrefix)) {
        errors.push(`Type mismatch on ${table}.${name}: expected ${typePrefix}, got ${actual.COLUMN_TYPE}`);
      }
      if ((actual.IS_NULLABLE === "YES") !== nullable) {
        errors.push(`Nullability mismatch on ${table}.${name}`);
      }
    }

    const idxMap = new Map();
    for (const row of snapshot.indexes) {
      if (row.TABLE_NAME.toLowerCase() !== table) continue;
      const cur = idxMap.get(row.INDEX_NAME) || { unique: Number(row.NON_UNIQUE) === 0, cols: [] };
      cur.cols.push({ seq: Number(row.SEQ_IN_INDEX), name: row.COLUMN_NAME.toLowerCase() });
      idxMap.set(row.INDEX_NAME, cur);
    }
    // Reject unexpected extra indexes on approved tables
    for (const actualIdxName of idxMap.keys()) {
      if (!spec.indexes[actualIdxName]) {
        errors.push(`Unexpected index: ${table}.${actualIdxName}`);
      }
    }
    for (const [idxName, [unique, cols]] of Object.entries(spec.indexes)) {
      const actual = idxMap.get(idxName);
      if (!actual) {
        errors.push(`Missing index: ${table}.${idxName}`);
        continue;
      }
      if (actual.unique !== unique) {
        errors.push(`Uniqueness mismatch on ${table}.${idxName}`);
      }
      const actualCols = actual.cols.sort((a, b) => a.seq - b.seq).map((c) => c.name);
      if (actualCols.join(",") !== cols.join(",")) {
        errors.push(`Column list mismatch on ${table}.${idxName}: got (${actualCols.join(",")})`);
      }
    }
  }

  const isExpectedFk = (fk) =>
    fk.TABLE_NAME.toLowerCase() === "auth_sessions" &&
    fk.CONSTRAINT_NAME === "fk_auth_sessions_account" &&
    fk.COLUMN_NAME.toLowerCase() === "account_id" &&
    fk.REFERENCED_TABLE_NAME.toLowerCase() === "accounts" &&
    fk.REFERENCED_COLUMN_NAME.toLowerCase() === "id" &&
    String(fk.DELETE_RULE).toUpperCase() === "CASCADE";

  for (const fk of snapshot.foreignKeys) {
    if (!isExpectedFk(fk)) {
      errors.push(
        `Unexpected FK: ${fk.TABLE_NAME}.${fk.CONSTRAINT_NAME} (${fk.COLUMN_NAME} -> ${fk.REFERENCED_TABLE_NAME}.${fk.REFERENCED_COLUMN_NAME} ON DELETE ${fk.DELETE_RULE})`
      );
    }
  }

  if (!snapshot.foreignKeys.some(isExpectedFk)) {
    errors.push("Missing FK: auth_sessions.fk_auth_sessions_account (account_id -> accounts.id ON DELETE CASCADE)");
  }

  return errors;
}

async function main() {
  const url = assertDatabaseUrl();
  const conn = await mysql.createConnection({
    uri: url,
    ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    connectTimeout: 8000,
  });

  try {
    await conn.query("SET time_zone = '+00:00'");
    const before = await fetchSnapshot(conn);
    const present = APPROVED_TABLES.filter((t) =>
      before.existingTables.map((x) => x.toLowerCase()).includes(t)
    );

    console.log(`Database: ${before.dbName}`);
    console.log(`tidb_enable_check_constraint: ${before.checkConstraintVar}`);
    console.log(`foreign_key_checks: ${before.foreignKeyChecksVar}`);

    if (present.length === 1) {
      console.error(`ERROR: Partial migration detected (found only: ${present.join(", ")}). Aborting safely.`);
      process.exit(1);
    }

    if (!VERIFY_ONLY && present.length === 0) {
      const sqlPath = path.join(
        process.cwd(),
        "db",
        "migrations",
        "001_stage_3_2_identity_registry.sql"
      );
      const ddl = fs.readFileSync(sqlPath, "utf8");
      const statements = splitSqlStatements(ddl);
      for (const stmt of statements) {
        await conn.query(stmt);
      }
      console.log(`Applied ${statements.length} DDL statement(s) from 001_stage_3_2_identity_registry.sql.`);
    } else if (!VERIFY_ONLY && present.length === APPROVED_TABLES.length) {
      console.log("Both tables already exist — skipping DDL (no drops or recreations).");
    }

    const after = await fetchSnapshot(conn);
    const errors = verifySnapshot(after);
    if (errors.length > 0) {
      console.error("Schema verification FAILED:");
      for (const err of errors) console.error(` - ${err}`);
      process.exit(1);
    }
    console.log("Schema verification PASSED (accounts + auth_sessions match approved Stage 3.2 spec).");
  } finally {
    await conn.end();
  }
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch((err) => {
    console.error("Migration script failed:", err?.code || err?.name || "UNKNOWN_ERROR");
    process.exit(1);
  });
}
