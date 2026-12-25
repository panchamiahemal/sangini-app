"use client";

import {
  broadcastAuthSyncEvent,
  requestServiceWorkerPurgeHtmlCache,
} from "@/lib/auth/authBootstrap";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  LogOut,
  Phone,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { GoogleSignInMark } from "@/components/auth/GoogleSignInMark";

interface AuthMeResponse {
  authenticated: boolean;
  authConfigured?: boolean;
  accountId?: string;
  email?: string;
  registrationStatus?: "pending_mobile" | "active";
  workspaceAccessEnabled: boolean;
  error?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  not_configured:
    "Google સાઇન-ઇન હજુ સેટઅપ થયું નથી. (Server environment variables pending.)",
  oauth_cancelled: "Google સાઇન-ઇન રદ કરવામાં આવ્યું.",
  invalid_callback: "સાઇન-ઇન લિંક માન્ય નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
  invalid_state: "સાઇન-ઇન સેશન સમાપ્ત થયું અથવા માન્ય નથી. ફરી પ્રયાસ કરો.",
  token_exchange_failed: "Google ચકાસણી પૂર્ણ ન થઈ શકી. ફરી પ્રયાસ કરો.",
  invalid_identity: "ચકાસાયેલ Google ઈમેલ મળ્યો નથી. ફરી પ્રયાસ કરો.",
  account_disabled: "આ ખાતું હાલમાં નિષ્ક્રિય છે.",
  rate_limited: "ઘણા પ્રયાસો થયા છે. થોડી વાર પછી ફરી પ્રયાસ કરો.",
  service_unavailable: "સેવા હાલમાં ઉપલબ્ધ નથી. થોડી વાર પછી ફરી પ્રયાસ કરો.",
};

function AuthPageContent() {
  const params = useSearchParams();
  const errorCode = params.get("error");
  const gateCode = params.get("gate");
  const statusParam = params.get("status");
  const broadcastedAccountChangeRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  // Stage 3.3 mobile registration state (never displayed in full after registration)
  const [mobileInput, setMobileInput] = useState("");
  const [submittingMobile, setSubmittingMobile] = useState(false);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [mobileSuccess, setMobileSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" })
      .then((res) => res.json().then((data: AuthMeResponse) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        setMe(data);
        setLoading(false);
        // Only broadcast ACCOUNT_CHANGED AFTER server confirms the newly established session.
        // Never includes accountId, email, mobile, or personal data. Guarded to prevent loops.
        if (
          ok &&
          data?.authenticated === true &&
          (statusParam === "pending_mobile" || statusParam === "active") &&
          !broadcastedAccountChangeRef.current
        ) {
          broadcastedAccountChangeRef.current = true;
          broadcastAuthSyncEvent("ACCOUNT_CHANGED");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMe({
            authenticated: false,
            workspaceAccessEnabled: false,
            error: "service_unavailable",
          });
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [statusParam]);

  const handleMobileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingMobile) return;

    const cleaned = mobileInput.trim();
    if (!cleaned) {
      setMobileError("કૃપા કરીને માન્ય 10 અંકનો ભારતીય મોબાઈલ નંબર દાખલ કરો.");
      return;
    }

    setSubmittingMobile(true);
    setMobileError(null);
    setMobileSuccess(null);

    try {
      const res = await fetch("/api/auth/mobile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: cleaned }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        registrationStatus?: "active";
        workspaceAccessEnabled?: boolean;
      } | null;

      if (!res.ok || data?.ok !== true) {
        if (data?.error === "mobile_unavailable") {
          setMobileError("આ નંબર નોંધાવી શકાતો નથી. કૃપા કરીને બીજો નંબર અજમાવો.");
        } else if (data?.error === "invalid_mobile") {
          setMobileError("કૃપા કરીને માન્ય 10 અંકનો ભારતીય મોબાઈલ નંબર દાખલ કરો.");
        } else if (data?.error === "mobile_change_not_allowed") {
          setMobileError("પહેલેથી નોંધાયેલો મોબાઈલ નંબર અહીંથી બદલી શકાતો નથી.");
        } else if (data?.error === "rate_limited") {
          setMobileError(ERROR_MESSAGES.rate_limited);
        } else if (data?.error === "account_disabled") {
          setMobileError(ERROR_MESSAGES.account_disabled);
          setMe({
            authenticated: false,
            authConfigured: me?.authConfigured,
            workspaceAccessEnabled: false,
          });
        } else if (data?.error === "unauthenticated") {
          setMobileError(ERROR_MESSAGES.invalid_state);
          setMe({
            authenticated: false,
            authConfigured: me?.authConfigured,
            workspaceAccessEnabled: false,
          });
        } else {
          setMobileError(ERROR_MESSAGES.service_unavailable);
        }
        return;
      }

      setMobileInput("");
      setMobileSuccess("તમારો મોબાઈલ નંબર સફળતાપૂર્વક નોંધાયો.");
      setMe((prev) =>
        prev
          ? {
              ...prev,
              registrationStatus: "active",
              workspaceAccessEnabled: Boolean(data?.workspaceAccessEnabled),
            }
          : prev
      );
    } catch {
      setMobileError(ERROR_MESSAGES.service_unavailable);
    } finally {
      setSubmittingMobile(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        revoked?: boolean;
      } | null;

      // Only transition to logged-out when the server confirms revocation succeeded!
      if (!res.ok || data?.ok !== true || data?.revoked !== true) {
        setLogoutError(
          "સર્વર પરથી લોગઆઉટ પૂર્ણ થયું નથી. તમારું સેશન હજુ સક્રિય હોઈ શકે છે — કૃપા કરીને ફરી પ્રયાસ કરો."
        );
        return;
      }

      broadcastAuthSyncEvent("AUTH_LOGOUT");
      requestServiceWorkerPurgeHtmlCache();
      setMobileInput("");
      setMobileError(null);
      setMobileSuccess(null);
      setMe({
        authenticated: false,
        authConfigured: me?.authConfigured,
        workspaceAccessEnabled: false,
      });
    } catch {
      setLogoutError(
        "નેટવર્ક ભૂલને કારણે લોગઆઉટ પૂર્ણ થયું નથી. કૃપા કરીને ફરી પ્રયાસ કરો."
      );
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <main className="flex min-h-svh flex-col justify-center bg-[#EFEAE2] px-5 py-8">
      <div className="space-y-4 rounded-[24px] border border-[#075E54]/15 bg-white p-6 shadow-card">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D9FDD3] text-[#075E54]">
            {me?.authenticated && me.registrationStatus === "pending_mobile" ? (
              <Phone className="h-5 w-5" />
            ) : (
              <ShieldCheck className="h-6 w-6" />
            )}
          </span>
          <div>
            <h1 className="font-heading text-xl text-[#075E54]">
              {me?.authenticated && me.registrationStatus === "pending_mobile"
                ? "મોબાઈલ નંબર નોંધાવો"
                : "સંગિની ખાતું"}
            </h1>
            <p className="text-xs text-on-surface-variant">
              Sangini Account
            </p>
          </div>
        </div>

        {(errorCode || logoutError || me?.error) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] p-3 text-xs font-medium text-[#93000A]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {logoutError ||
                (errorCode && ERROR_MESSAGES[errorCode]) ||
                ERROR_MESSAGES.service_unavailable}
            </span>
          </div>
        )}

        {gateCode === "stage_3_4" && (
          <div className="rounded-xl border border-[#FE932C]/40 bg-[#FFEDE3] p-3 text-xs leading-relaxed text-[#663500]">
            સુરક્ષા ચકાસણી પૂર્ણ થાય ત્યાં સુધી ઘરના ફીચર્સ હાલમાં બંધ રાખવામાં આવ્યા છે.
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-on-surface-variant">
            <Loader2 className="h-5 w-5 animate-spin text-[#075E54]" />
            <span>ચકાસી રહ્યા છીએ...</span>
          </div>
        ) : me?.authenticated && me.registrationStatus === "pending_mobile" ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-on-surface-variant">
              તમારા સંગિની ખાતા માટે તમારો મોબાઈલ નંબર દાખલ કરો.
            </p>

            {mobileError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] p-3 text-xs font-medium text-[#93000A]"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{mobileError}</span>
              </div>
            )}

            <form onSubmit={handleMobileSubmit} className="space-y-3" noValidate>
              <label className="block text-xs font-semibold text-on-surface">
                મોબાઈલ નંબર
                <input
                  id="sangini-mobile-input"
                  name="mobile"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  disabled={submittingMobile}
                  value={mobileInput}
                  onChange={(e) => setMobileInput(e.target.value)}
                  placeholder="98765 43210"
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-[#FAF9F6] px-3.5 text-base text-on-surface outline-none focus:border-[#075E54] disabled:opacity-60"
                />
              </label>

              <button
                type="submit"
                disabled={submittingMobile}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#075E54] px-4 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-60"
              >
                {submittingMobile && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span>{submittingMobile ? "નોંધણી થાય છે..." : "આગળ વધો"}</span>
              </button>
            </form>

            <p className="text-[11px] leading-relaxed text-on-surface-variant">
              આ તબક્કે ફક્ત મોબાઈલ નંબરની નોંધણી થાય છે (OTP ચકાસણી ભવિષ્યમાં ઉમેરવામાં આવશે).
            </p>

            <button
              type="button"
              disabled={loggingOut || submittingMobile}
              onClick={handleLogout}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#075E54]/30 bg-white text-sm font-semibold text-[#075E54] transition active:scale-95 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>
                {loggingOut
                  ? "લોગઆઉટ થાય છે..."
                  : logoutError
                  ? "ફરી પ્રયાસ કરો (Retry Logout)"
                  : "લોગઆઉટ કરો"}
              </span>
            </button>
          </div>
        ) : me?.authenticated ? (
          <div className="space-y-4">
            {mobileSuccess && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[#075E54]/25 bg-[#D9FDD3] p-3 text-xs font-semibold text-[#075E54]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{mobileSuccess}</span>
              </div>
            )}

            <div className="space-y-1.5 rounded-2xl bg-[#ECF2EE] p-4 text-xs text-on-surface">
              <p className="font-semibold text-[#075E54]">
                ખાતું સક્રિય છે (નોંધણી પૂર્ણ)
              </p>
              {me.email && (
                <p className="break-all text-on-surface-variant">
                  Email:{" "}
                  <span className="font-medium text-on-surface">{me.email}</span>
                </p>
              )}
              <p className="text-on-surface-variant">
                Status:{" "}
                <span className="font-semibold text-[#075E54]">
                  મોબાઈલ નોંધાયેલ (OTP ચકાસણી બાકી)
                </span>
              </p>
            </div>

            {me.workspaceAccessEnabled ? (
              <>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  તમારું ખાતું સક્રિય છે. તમારા ઘરનો બધો ડેટા ફક્ત આ ફોનમાં તમારા ખાતા હેઠળ અલગ અને સુરક્ષિત રહેશે (મોબાઈલ OTP ચકાસણી ભવિષ્યમાં આવશે).
                </p>

                <a
                  href="/"
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#075E54] px-4 text-sm font-semibold text-white transition active:scale-95"
                >
                  સંગીની ખોલો (Open Sangini)
                </a>
              </>
            ) : (
              <p className="text-xs leading-relaxed text-on-surface-variant">
                તમારું ખાતું સક્રિય થઈ ગયું છે, પરંતુ મોબાઈલ નંબર હજુ OTP થી ચકાસાયેલ નથી. ઘરના ફીચર્સ હાલમાં બંધ રાખવામાં આવ્યા છે.
              </p>
            )}

            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#075E54]/30 bg-white text-sm font-semibold text-[#075E54] transition active:scale-95 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>
                {loggingOut
                  ? "લોગઆઉટ થાય છે..."
                  : logoutError
                  ? "ફરી પ્રયાસ કરો (Retry Logout)"
                  : "લોગઆઉટ કરો"}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-on-surface-variant">
              તમારા Google ખાતાથી સુરક્ષિત રીતે સાઇન-ઇન કરો. તમારા ઘરનો બધો ડેટા ફક્ત તમારા ફોનમાં જ રહે છે.
            </p>

            {me?.authConfigured === false ? (
              <div className="rounded-xl border border-outline-variant bg-[#FAF9F6] p-3 text-center text-xs font-medium text-on-surface-variant">
                Google સાઇન-ઇન હજુ સર્વર પર કન્ફિગર થયું નથી. (Disabled until credentials are set.)
              </div>
            ) : (
              <a
                href="/api/auth/google/start"
                className="flex min-h-[48px] w-full select-none items-center justify-center gap-2.5 rounded-full border border-outline-variant bg-white px-4 text-sm font-semibold text-on-surface shadow-sm transition-[transform,background-color] duration-150 hover:bg-surface-container-low active:scale-[0.97]"
              >
                <GoogleSignInMark className="h-5 w-5 shrink-0" />
                <span>Google થી સાઇન-ઇન કરો</span>
              </a>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#EFEAE2]">
          <Loader2 className="h-6 w-6 animate-spin text-[#075E54]" />
        </main>
      }
    >
      <AuthPageContent />
    </Suspense>
  );
}
