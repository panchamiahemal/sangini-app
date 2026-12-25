import { describe, it, expect, vi, afterEach } from "vitest";
import {
  detectImageMimeFromBytes,
  readBoundedRequestText,
  validateImagePayload,
} from "@/lib/imageValidation";
import {
  createVipSessionToken,
  verifyPasscode,
  verifyVipSessionToken,
} from "@/lib/vipAuth";
import { atomicReserveSlot } from "@/lib/redisAtomic";

describe("Stage 7, 8 & 9 — Security, image validation & atomic Redis (mocked)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("validates real JPEG, PNG, WebP, and ISO-BMFF AVIF binary signatures", () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1]);
    expect(detectImageMimeFromBytes(jpegBuf)).toBe("image/jpeg");

    const pngBuf = Buffer.alloc(32);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngBuf);
    expect(detectImageMimeFromBytes(pngBuf)).toBe("image/png");

    const webpBuf = Buffer.alloc(16);
    webpBuf.write("RIFF", 0, "ascii");
    webpBuf.write("WEBP", 8, "ascii");
    expect(detectImageMimeFromBytes(webpBuf)).toBe("image/webp");

    // Valid AVIF ISO-BMFF ftyp box
    const avifBuf = Buffer.alloc(24);
    avifBuf.writeUInt32BE(24, 0);
    avifBuf.write("ftyp", 4, "ascii");
    avifBuf.write("avif", 8, "ascii");
    expect(detectImageMimeFromBytes(avifBuf)).toBe("image/avif");

    // Non-AVIF ftyp box (e.g., MP4 isom) MUST be rejected
    const fakeFtyp = Buffer.alloc(24);
    fakeFtyp.writeUInt32BE(24, 0);
    fakeFtyp.write("ftyp", 4, "ascii");
    fakeFtyp.write("isom", 8, "ascii");
    expect(detectImageMimeFromBytes(fakeFtyp)).toBeNull();
  });

  it("rejects MIME/signature mismatches, malformed base64, and unsupported MIME types", () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1]);
    const jpegB64 = jpegBuf.toString("base64");

    expect(validateImagePayload(jpegB64, "image/jpeg").ok).toBe(true);
    expect(validateImagePayload(jpegB64, "image/png").ok).toBe(false);
    expect(validateImagePayload(jpegB64, "image/svg+xml").ok).toBe(false);
    expect(validateImagePayload("not!valid*base64", "image/jpeg").ok).toBe(false);
    expect(validateImagePayload("", "image/jpeg").ok).toBe(false);
  });

  it("enforces bounded streaming request body size limit (returns 413)", async () => {
    const bigPayload = "a".repeat(2048);
    const req = new Request("http://localhost/api/organize", {
      method: "POST",
      body: bigPayload,
      headers: { "Content-Type": "application/json" },
    });
    const res = await readBoundedRequestText(req, 1024);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(413);
    }
  });

  it("rejects hardcoded fallback VIP passcode and verifies HMAC session tokens", () => {
    delete process.env.FOUNDER_VIP_CODE;
    expect(verifyPasscode("SANGINI2026")).toBe(false);
    expect(createVipSessionToken()).toBeNull();

    process.env.FOUNDER_VIP_CODE = "TEST_SECRET_2026";
    expect(verifyPasscode("SANGINI2026")).toBe(false);
    expect(verifyPasscode("TEST_SECRET_2026")).toBe(true);

    const token = createVipSessionToken();
    expect(token).toBeTruthy();
    expect(verifyVipSessionToken(token!)).toBe(true);
    expect(verifyVipSessionToken("1")).toBe(false); // rejects legacy sangini_vip=1
    expect(verifyVipSessionToken(`${token}tampered`)).toBe(false);
  });

  it("atomicReserveSlot uses Redis EVAL Lua script (mocked fetch) and fails closed on error", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.example";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ result: 1 }), { status: 200 })
    );
    const reserved = await atomicReserveSlot("dev_key", 2, 93600);
    expect(reserved).toBe(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("https://mock-redis.example");
    const firstBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
    expect(firstBody[0]).toBe("EVAL");

    // Simulate limit exceeded (-1 from Lua script)
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ result: -1 }), { status: 200 })
    );
    expect(await atomicReserveSlot("dev_key", 2, 93600)).toBe(-1);

    // Simulate Redis unavailable -> returns null so caller fails closed in production
    fetchSpy.mockRejectedValueOnce(new Error("redis down"));
    expect(await atomicReserveSlot("dev_key", 2, 93600)).toBeNull();
  });
});
