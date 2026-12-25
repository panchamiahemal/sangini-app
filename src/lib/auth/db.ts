import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";
import { getDatabaseUrl } from "@/lib/auth/env";

/**
 * Server-only TiDB Cloud Starter (MySQL Compatible v8.5.3) TLS connection pool.
 * NEVER import into client components. NEVER log credentials or SQL parameter values.
 */

export type SqlParam = string | number | boolean | null | Date | Buffer;

export interface IdentityDbClient {
  queryRows<T = Record<string, unknown>>(
    sql: string,
    params?: readonly SqlParam[]
  ): Promise<T[]>;
  execute(
    sql: string,
    params?: readonly SqlParam[]
  ): Promise<{ affectedRows: number }>;
}

let cachedPool: Pool | null = null;
let cachedUrl: string | null = null;

export function getIdentityPool(): Pool {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("identity_db_not_configured");
  }
  if (cachedPool && cachedUrl === url) {
    return cachedPool;
  }

  const parsed = new URL(url);
  const database = parsed.pathname.replace(/^\//, "");
  if (!database) {
    throw new Error("identity_db_missing_database");
  }

  cachedPool = mysql.createPool({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 4000,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    ssl: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
    },
    timezone: "Z",
    connectionLimit: 5,
    queueLimit: 20,
    connectTimeout: 8000,
    waitForConnections: true,
    enableKeepAlive: true,
  });

  // Ensure every pooled connection runs in explicit UTC mode
  cachedPool.on("connection", (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });

  cachedUrl = url;
  return cachedPool;
}

export function getIdentityDb(): IdentityDbClient {
  const pool = getIdentityPool();
  return {
    async queryRows<T = Record<string, unknown>>(
      sql: string,
      params: readonly SqlParam[] = []
    ): Promise<T[]> {
      const [rows] = await pool.execute<RowDataPacket[]>(sql, [...params]);
      return rows as unknown as T[];
    },
    async execute(
      sql: string,
      params: readonly SqlParam[] = []
    ): Promise<{ affectedRows: number }> {
      const [res] = await pool.execute<ResultSetHeader>(sql, [...params]);
      return { affectedRows: res.affectedRows ?? 0 };
    },
  };
}

/** Detect MySQL/TiDB duplicate-key error (1062 / ER_DUP_ENTRY) and extract conflicting key name safely. */
export function parseDuplicateKeyError(
  err: unknown
): { isDuplicate: boolean; keyName: string | null } {
  if (!err || typeof err !== "object") {
    return { isDuplicate: false, keyName: null };
  }
  const e = err as { errno?: number; code?: string; sqlMessage?: string; message?: string };
  if (e.errno !== 1062 && e.code !== "ER_DUP_ENTRY") {
    return { isDuplicate: false, keyName: null };
  }
  const msg = String(e.sqlMessage || e.message || "");
  const match = msg.match(/for key '([^']+)'/i);
  const fullKey = match ? match[1] : null;
  const shortKey = fullKey ? fullKey.split(".").pop() || fullKey : null;
  return { isDuplicate: true, keyName: shortKey };
}
