"use client";

import React, { useEffect, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";
import { useSangini } from "@/lib/store";
import { resolveOfflineBannerMode } from "@/lib/auth/authBootstrap";

/**
 * Registers the versioned offline service worker (`/sw.js`) and renders an honest
 * Offline / Reconnected indicator.
 * - While `authPhase === "offline_existing_session"`, keeps the offline banner visible
 *   until online session revalidation succeeds (never implies cloud sync or backup).
 * - Does not queue or fake server-side AI writes.
 */
export function PwaManager() {
  const { authPhase } = useSangini();
  const [browserOffline, setBrowserOffline] = useState(false);
  const [reconnected, setReconnected] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register service worker (safe in HTTPS & localhost)
    if (
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    setBrowserOffline(!navigator.onLine);

    const handleOffline = () => {
      setBrowserOffline(true);
      setReconnected(false);
    };
    const handleOnline = () => {
      setBrowserOffline(false);
      setReconnected(true);
      setTimeout(() => setReconnected(false), 3200);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  const bannerMode = resolveOfflineBannerMode({
    browserOffline,
    authPhase,
  });

  if (bannerMode === "offline_session") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 bg-[#663500] px-3 py-1.5 text-[11px] font-medium text-white"
      >
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span className="leading-tight">
          ઑફલાઇન — ફક્ત આ ફોનમાં ખોલેલા ખાતાનો ડેટા ચાલુ છે (ક્લાઉડ બેકઅપ/સિંક નથી). AI અને ઓનલાઇન ફીચર્સ ઇન્ટરનેટ આવ્યા પછી જ ચાલશે.
        </span>
      </div>
    );
  }

  if (bannerMode === "offline") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 bg-[#663500] px-3 py-1.5 text-[11px] font-medium text-white"
      >
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span className="leading-tight">
          ઑફલાઇન — હિસાબ, રસોઈ અને કરિયાણાની યાદી ચાલુ છે. AI / ઓર્ગેનાઇઝર માટે ઇન્ટરનેટ જરૂરી છે.
        </span>
      </div>
    );
  }

  if (reconnected) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 bg-[#075E54] px-3 py-1.5 text-[11px] font-medium text-white"
      >
        <Wifi className="h-3.5 w-3.5 shrink-0" />
        <span>ફરી ઇન્ટરનેટ જોડાઈ ગયું (Online)</span>
      </div>
    );
  }

  return null;
}
