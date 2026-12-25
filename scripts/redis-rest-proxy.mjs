/**
 * Zero-dependency Upstash-compatible HTTP REST bridge over RESP TCP for CI testing.
 * Supports official Upstash POST / command-array syntax (EVAL, SET, GET, DEL, TTL, PING)
 * plus /get/:key (GET), /del/:key (POST), /ttl/:key (GET).
 * Connects strictly to an isolated disposable local Redis service container (127.0.0.1:6379).
 */
import fs from "fs";
import http from "http";
import https from "https";
import net from "net";

const REDIS_HOST = process.env.REDIS_HOST || "127.0.0.1";
const REDIS_PORT = Number(process.env.REDIS_PORT || "6379");
const HTTP_PORT = Number(process.env.PROXY_PORT || "8079");
const AUTH_TOKEN = process.env.PROXY_TOKEN || "ci-local-test-token";
const TLS_KEY_PATH = process.env.PROXY_TLS_KEY_PATH || "";
const TLS_CERT_PATH = process.env.PROXY_TLS_CERT_PATH || "";

function encodeResp(args) {
  let out = `*${args.length}\r\n`;
  for (const a of args) {
    const buf = Buffer.from(String(a), "utf8");
    out += `$${buf.length}\r\n${buf.toString("utf8")}\r\n`;
  }
  return out;
}

function parseResp(buf, offset = 0) {
  if (offset >= buf.length) return null;
  const prefix = String.fromCharCode(buf[offset]);
  const lineEnd = buf.indexOf("\r\n", offset);
  if (lineEnd === -1) return null;
  const line = buf.slice(offset + 1, lineEnd).toString("utf8");
  const next = lineEnd + 2;

  if (prefix === "+" || prefix === "-") {
    return { value: line, error: prefix === "-", next };
  }
  if (prefix === ":") {
    return { value: Number(line), next };
  }
  if (prefix === "$") {
    const len = Number(line);
    if (len === -1) return { value: null, next };
    const end = next + len;
    if (end + 2 > buf.length) return null;
    return { value: buf.slice(next, end).toString("utf8"), next: end + 2 };
  }
  if (prefix === "*") {
    const count = Number(line);
    if (count === -1) return { value: null, next };
    const arr = [];
    let cur = next;
    for (let i = 0; i < count; i++) {
      const parsed = parseResp(buf, cur);
      if (!parsed) return null;
      arr.push(parsed.value);
      cur = parsed.next;
    }
    return { value: arr, next: cur };
  }
  throw new Error(`Unsupported RESP prefix: ${prefix}`);
}

function sendRedisCommand(args) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: REDIS_HOST, port: REDIS_PORT });
    let buffer = Buffer.alloc(0);
    socket.on("connect", () => {
      socket.write(encodeResp(args));
    });
    socket.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      try {
        const parsed = parseResp(buffer, 0);
        if (parsed) {
          socket.end();
          if (parsed.error) reject(new Error(String(parsed.value)));
          else resolve(parsed.value);
        }
      } catch (err) {
        socket.end();
        reject(err);
      }
    });
    socket.on("error", reject);
  });
}

const requestHandler = async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  if (req.headers.authorization !== `Bearer ${AUTH_TOKEN}`) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: "unauthorized" }));
    return;
  }

  try {
    const url = req.url || "/";
    if (req.method === "POST" && url === "/") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const args = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!Array.isArray(args) || args.length === 0) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: "invalid_command_array" }));
        return;
      }
      const cmd = String(args[0]).toUpperCase();
      if (!["EVAL", "SET", "GET", "DEL", "TTL", "PING"].includes(cmd)) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: "unsupported_command" }));
        return;
      }
      const result = await sendRedisCommand([cmd, ...args.slice(1).map(String)]);
      res.end(JSON.stringify({ result }));
      return;
    }
    if (req.method === "GET" && url.startsWith("/get/")) {
      const key = decodeURIComponent(url.slice("/get/".length));
      const result = await sendRedisCommand(["GET", key]);
      res.end(JSON.stringify({ result }));
      return;
    }
    if (req.method === "GET" && url.startsWith("/ttl/")) {
      const key = decodeURIComponent(url.slice("/ttl/".length));
      const result = await sendRedisCommand(["TTL", key]);
      res.end(JSON.stringify({ result }));
      return;
    }
    if (req.method === "POST" && url.startsWith("/del/")) {
      const key = decodeURIComponent(url.slice("/del/".length));
      const result = await sendRedisCommand(["DEL", key]);
      res.end(JSON.stringify({ result }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not_found" }));
  } catch (err) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  }
};

const useTls = Boolean(TLS_KEY_PATH && TLS_CERT_PATH);
const server = useTls
  ? https.createServer(
      {
        key: fs.readFileSync(TLS_KEY_PATH),
        cert: fs.readFileSync(TLS_CERT_PATH),
      },
      requestHandler
    )
  : http.createServer(requestHandler);

server.listen(HTTP_PORT, "127.0.0.1", () => {
  const proto = useTls ? "https" : "http";
  console.log(`Redis REST test proxy listening on ${proto}://127.0.0.1:${HTTP_PORT}`);
});
