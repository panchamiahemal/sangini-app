import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = process.cwd();

describe("Offline PWA readiness — manifest, service worker & offline fallback", () => {
  it("provides a valid web app manifest with standalone display and icons", () => {
    const manifestPath = path.join(ROOT, "public", "manifest.json");
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/home");
    expect(manifest.scope).toBe("/");
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    for (const icon of manifest.icons) {
      const iconFile = path.join(ROOT, "public", icon.src.replace(/^\//, ""));
      expect(fs.existsSync(iconFile)).toBe(true);
    }
  });

  it("ships a versioned service worker that protects /api/* and non-GET requests", () => {
    const swPath = path.join(ROOT, "public", "sw.js");
    expect(fs.existsSync(swPath)).toBe(true);
    const sw = fs.readFileSync(swPath, "utf8");

    // Versioned cache + cleanup of obsolete caches
    expect(sw).toContain('CACHE_PREFIX = "sangini-pwa-"');
    expect(sw).toContain("caches.delete(k)");

    // Never caches non-GET or /api/* (VIP/auth/AI)
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain('url.pathname.startsWith("/api/")');

    // Only caches HTTP 200 basic responses
    expect(sw).toContain("response.status === 200");
    expect(sw).toContain('response.type === "basic"');

    // Stage 3.4.3 security: NEVER pre-caches or falls back to household HTML (/home)
    expect(sw).not.toContain('cache.match("/home")');
    expect(sw).not.toContain('"/home",');
    expect(sw).toContain('cache.match("/offline")');
    expect(sw).toContain('PURGE_HTML_CACHE');
    expect(sw).toContain('cache: "no-store"');
  });

  it("includes the dedicated /offline fallback page", () => {
    const offlinePage = path.join(ROOT, "src", "app", "offline", "page.tsx");
    expect(fs.existsSync(offlinePage)).toBe(true);
  });
});
