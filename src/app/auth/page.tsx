"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogOut, ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";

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

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: AuthMeResponse) => {
        if (!cancelled) {
          setMe(data);
          setLoading(false);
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
  }, []);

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
    <main className="flex min-h-screen flex-col justify-center bg-[#EFEAE2] px-5 py-10">
      <div className="space-y-4 rounded-[24px] border border-[#075E54]/15 bg-white p-6 shadow-card">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D9FDD3] text-[#075E54]">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <h1 className="font-heading text-xl text-[#075E54]">
              સંગિની ખાતું
            </h1>
            <p className="text-xs text-on-surface-variant">
              Sangini Account (Stage 3.2 Infrastructure)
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
            તમારા ખાતાનો વ્યક્તિગત ડેટા અલગ રાખવાની સુરક્ષા (Stage 3.4) પૂર્ણ થાય ત્યાં સુધી ઘરના ફીચર્સ બંધ રાખવામાં આવ્યા છે.
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-on-surface-variant">
            <Loader2 className="h-5 w-5 animate-spin text-[#075E54]" />
            <span>ચકાસી રહ્યા છીએ...</span>
          </div>
        ) : me?.authenticated ? (
          <div className="space-y-4">
            <div className="space-y-1.5 rounded-2xl bg-[#ECF2EE] p-4 text-xs text-on-surface">
              <p className="font-semibold text-[#075E54]">
                Google સાઇન-ઇન સફળ થયું
              </p>
              {me.email && (
                <p className="break-all text-on-surface-variant">
                  Email: <span className="font-medium text-on-surface">{me.email}</span>
                </p>
              )}
              <p className="text-on-surface-variant">
                Status:{" "}
                <span className="font-semibold text-[#663500]">
                  {me.registrationStatus === "pending_mobile"
                    ? "મોબાઈલ નંબર નોંધણી બાકી (Pending Mobile)"
                    : "સક્રિય — Stage 3.4 સુરક્ષા ગેટ બાકી"}
                </span>
              </p>
            </div>

            <p className="text-xs leading-relaxed text-on-surface-variant">
              {me.registrationStatus === "pending_mobile"
                ? "મોબાઈલ નંબર નોંધણી Stage 3.3 માં ઉમેરવામાં આવશે. OTP ચકાસણી ભવિષ્યના તબક્કામાં આવશે. હાલમાં કોઈ ઘરગથ્થુ ડેટા ખોલવામાં કે જોડવામાં આવ્યો નથી."
                : "તમારું ખાતું સક્રિય છે, પરંતુ Stage 3.4 (લોકલ એકાઉન્ટ આઇસોલેશન) મંજૂર ન થાય ત્યાં સુધી ઘરના ફીચર્સ બંધ રહેશે."}
            </p>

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
                className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#075E54] px-4 text-sm font-semibold text-white transition active:scale-95"
              >
                Google થી સાઇન-ઇન કરો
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
