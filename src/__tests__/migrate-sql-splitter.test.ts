import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { splitSqlStatements } from "../../scripts/migrate-identity.mjs";

function legacyBuggySplitSqlStatements(sql: string): string[] {
  return sql
    .split(";")
    .map((chunk) =>
      chunk
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim()
    )
    .filter(Boolean);
}

describe("Stage 3.2.3.1 — migrate-identity.mjs splitSqlStatements()", () => {
  it("splits the actual 001_stage_3_2_identity_registry.sql into exactly 2 complete statements", () => {
    const sqlPath = path.join(
      process.cwd(),
      "db",
      "migrations",
      "001_stage_3_2_identity_registry.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    // Confirm the previous buggy implementation fails on the real migration file
    const oldResult = legacyBuggySplitSqlStatements(sql);
    expect(oldResult.length).toBeGreaterThan(2);
    expect(oldResult[0]).not.toMatch(/ENGINE=InnoDB/);

    // Corrected production implementation returns strictly 2 complete statements
    const statements: string[] = splitSqlStatements(sql);
    expect(statements).toHaveLength(2);

    const [accountsStmt, sessionsStmt] = statements;

    // Statement 1: complete CREATE TABLE accounts
    expect(accountsStmt).toMatch(/^CREATE TABLE accounts\s*\(/);
    expect(accountsStmt).toMatch(/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin$/);
    expect(accountsStmt).toContain("UNIQUE KEY uk_accounts_google_sub (google_sub)");
    expect(accountsStmt).toContain("UNIQUE KEY uk_accounts_mobile_normalized (mobile_normalized)");
    expect(accountsStmt).toContain("CONSTRAINT chk_accounts_status");
    expect(accountsStmt).toContain("CONSTRAINT chk_accounts_active_requires_mobile");
    expect(accountsStmt).toContain("CONSTRAINT chk_accounts_mobile_e164_in");
    expect(accountsStmt).toContain("REGEXP_LIKE(mobile_normalized, '^[+]91[6-9][0-9]{9}$')");

    // Statement 2: complete CREATE TABLE auth_sessions
    expect(sessionsStmt).toMatch(/^CREATE TABLE auth_sessions\s*\(/);
    expect(sessionsStmt).toMatch(/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin$/);
    expect(sessionsStmt).toContain("UNIQUE KEY uk_auth_sessions_token_hash (token_hash)");
    expect(sessionsStmt).toContain("INDEX idx_auth_sessions_account_active (account_id, revoked_at, expires_at)");
    expect(sessionsStmt).toContain("INDEX idx_auth_sessions_expires_at (expires_at)");
    expect(sessionsStmt).toContain("CONSTRAINT fk_auth_sessions_account");
    expect(sessionsStmt).toContain("FOREIGN KEY (account_id) REFERENCES accounts(id)");
    expect(sessionsStmt).toContain("ON DELETE CASCADE");

    // Neither statement contains any full-line `--` SQL comment or empty value
    for (const stmt of statements) {
      expect(stmt.trim().length).toBeGreaterThan(0);
      for (const line of stmt.split("\n")) {
        expect(line.trimStart().startsWith("--")).toBe(false);
      }
    }
  });

  it("handles semicolons inside full-line comments without truncating SQL (fails old, passes new)", () => {
    const fixture = [
      "-- Leading comment; with semicolon",
      "CREATE TABLE t1 (",
      "  id INT PRIMARY KEY,",
      "  -- Note: defaults to OFF; enforce in app code too.",
      "  note VARCHAR(64) NULL",
      ");",
      "  -- Indented comment; another semicolon;",
      "CREATE TABLE t2 (id INT PRIMARY KEY);",
    ].join("\n");

    const oldChunks = legacyBuggySplitSqlStatements(fixture);
    expect(oldChunks).toHaveLength(4); // broken: comment semicolons split into 4 truncated fragments

    const fixedChunks: string[] = splitSqlStatements(fixture);
    expect(fixedChunks).toHaveLength(2);
    expect(fixedChunks[0]).toContain("CREATE TABLE t1");
    expect(fixedChunks[0]).toContain("note VARCHAR(64) NULL");
    expect(fixedChunks[0].endsWith(")")).toBe(true);
    expect(fixedChunks[1]).toBe("CREATE TABLE t2 (id INT PRIMARY KEY)");
  });

  it("preserves semicolons inside single-quoted SQL string literals (including escaped quotes)", () => {
    const fixture = [
      "-- Comment; ignored",
      "CREATE TABLE t_str (id INT PRIMARY KEY, label VARCHAR(64) DEFAULT 'a;b''c;d');",
      "CREATE TABLE t_next (id INT PRIMARY KEY);",
    ].join("\n");

    const chunks: string[] = splitSqlStatements(fixture);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toContain("DEFAULT 'a;b''c;d'");
    expect(chunks[1]).toBe("CREATE TABLE t_next (id INT PRIMARY KEY)");
  });
});
