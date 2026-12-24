import { describe, it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/organize/route";
import { MAX_ORGANIZE_REQUEST_BYTES } from "@/lib/imageValidation";

const VALID_JPEG_B64 = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1,
]).toString("base64");

const VALID_PNG_BUF = Buffer.alloc(32);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(VALID_PNG_BUF);
const VALID_PNG_B64 = VALID_PNG_BUF.toString("base64");

function makeOrganizeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost/api/organize", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": `10.1.0.${Math.floor(Math.random() * 200) + 1}`,
      "user-agent": "vitest-agent",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("Phase 2.1.3 — /api/organize route security boundaries", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejects oversized streaming body with 413 even when Content-Length lies", async () => {
    const huge = JSON.stringify({
      imageBase64: "A".repeat(MAX_ORGANIZE_REQUEST_BYTES + 1024),
      mimeType: "image/jpeg",
    });
    const req = new NextRequest("http://localhost/api/organize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "content-length": "100", // spoofed tiny header
      },
      body: huge,
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
  });

  it("rejects malformed JSON and non-object JSON safely with 400", async () => {
    expect((await POST(makeOrganizeRequest("{not-json"))).status).toBe(400);
    expect((await POST(makeOrganizeRequest("null"))).status).toBe(400);
    expect((await POST(makeOrganizeRequest("[]"))).status).toBe(400);
    expect((await POST(makeOrganizeRequest('"hello"'))).status).toBe(400);
  });

  it("rejects unsupported MIME, invalid signatures, malformed base64, and MIME/signature mismatches", async () => {
    // Unsupported MIME
    const svgRes = await POST(
      makeOrganizeRequest({ imageBase64: VALID_JPEG_B64, mimeType: "image/svg+xml" })
    );
    expect(svgRes.status).toBe(400);

    // JPEG bytes declared as PNG
    const mismatchRes = await POST(
      makeOrganizeRequest({ imageBase64: VALID_JPEG_B64, mimeType: "image/png" })
    );
    expect(mismatchRes.status).toBe(400);

    // Malformed base64
    const badB64Res = await POST(
      makeOrganizeRequest({ imageBase64: "!!!bad!!!", mimeType: "image/jpeg" })
    );
    expect(badB64Res.status).toBe(400);

    // Random garbage bytes with valid base64
    const fakeBytes = Buffer.from("not-an-image-at-all-12345").toString("base64");
    const fakeRes = await POST(
      makeOrganizeRequest({ imageBase64: fakeBytes, mimeType: "image/png" })
    );
    expect(fakeRes.status).toBe(400);

    // Valid PNG base64 but empty
    const emptyRes = await POST(
      makeOrganizeRequest({ imageBase64: "", mimeType: "image/png" })
    );
    expect(emptyRes.status).toBe(400);
  });

  it("fails closed with 503 in production when Redis is missing or errors (no in-memory fallback)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.GEMINI_API_KEY;

    const noRedis = await POST(
      makeOrganizeRequest({ imageBase64: VALID_JPEG_B64, mimeType: "image/jpeg" })
    );
    expect(noRedis.status).toBe(503);

    process.env.UPSTASH_REDIS_REST_URL = "https://unreachable.invalid";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("redis down"));

    const redisErr = await POST(
      makeOrganizeRequest({ imageBase64: VALID_PNG_B64, mimeType: "image/png" })
    );
    expect(redisErr.status).toBe(503);
  });

  it("rolls back reserved Redis slots when both AI vision and image generation fail", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.example";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";
    delete process.env.GEMINI_API_KEY;

    const calledUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.startsWith("https://mock-redis.example/eval")) {
        return new Response(JSON.stringify({ result: 1 }), { status: 200 });
      }
      // Simulate Pollinations image fallback offline
      throw new Error("offline");
    });

    const res = await POST(
      makeOrganizeRequest({ imageBase64: VALID_JPEG_B64, mimeType: "image/jpeg" })
    );
    expect(res.status).toBe(200);
    const evalCalls = calledUrls.filter((u) =>
      u.startsWith("https://mock-redis.example/eval")
    );
    // 2 reserve calls (device + global) + 2 decrement rollback calls (device + global)
    expect(evalCalls.length).toBe(4);
  });
});
