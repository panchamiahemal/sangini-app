"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CloudOff,
  Download,
  Eye,
  LogOut,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  exportAccountBackup,
  parseAndValidateBackup,
  restoreAccountBackup,
  shareOrDownloadBackup,
} from "@/lib/backup";
import { useSangini } from "@/lib/store";

const RESTORE_ERRORS: Record<string, string> = {
  backup_too_large: "આ ફાઈલ બહુ મોટી છે (મહત્તમ 5 MB).",
  invalid_json: "આ માન્ય બેકઅપ ફાઈલ નથી (Invalid JSON).",
  invalid_format: "આ સંગીનીની માન્ય બેકઅપ ફાઈલ નથી.",
  invalid_version: "આ બેકઅપ વર્ઝન સપોર્ટ નથી.",
  invalid_modules: "બેકઅપ ફાઈલનું માળખું અધૂરું છે.",
  unexpected_module_key: "બેકઅપ ફાઈલમાં અમાન્ય ડેટા મળ્યો છે.",
  invalid_module_value: "બેકઅપ ફાઈલમાં અમાન્ય કિંમત મળી છે.",
  invalid_main_state: "બેકઅપમાં મુખ્ય ડેટા ખરાબ છે.",
  backup_requires_account_context:
    "બેકઅપ/રીસ્ટોર ફક્ત તમારા Google ખાતામાં જ ઉપલબ્ધ છે.",
  invalid_account_scope: "ખાતાની ચકાસણી નિષ્ફળ ગઈ. કૃપા કરીને ફરી સાઇન-ઇન કરો.",
};

export function AccountBackupCard() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    authPhase,
    authEmail,
    storageContext,
    isDemoMode,
    exitDemoMode,
    logoutAndLockWorkspace,
    hydrateFromStorage,
  } = useSangini();

  const [busyAction, setBusyAction] = useState<
    "backup" | "restore" | "logout" | null
  >(null);
  const [statusMsg, setStatusMsg] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const isSignedInAccount =
    !isDemoMode &&
    storageContext.kind === "account" &&
    (authPhase === "authenticated_ready" ||
      authPhase === "offline_existing_session");

  const handleBackup = async () => {
    if (!isSignedInAccount || busyAction) return;
    setBusyAction("backup");
    setStatusMsg(null);
    try {
      const { json, filename } = await exportAccountBackup(storageContext);
      const mode = await shareOrDownloadBackup(json, filename);
      setStatusMsg({
        tone: "ok",
        text:
          mode === "shared"
            ? "બેકઅપ શેર થઈ ગયો. તેને તમારા WhatsApp અથવા Google Drive માં સુરક્ષિત રાખો."
            : "બેકઅપ ફાઈલ ડાઉનલોડ થઈ ગઈ. તેને તમારા ફોન અથવા Google Drive માં સુરક્ષિત રાખો.",
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setStatusMsg(null);
      } else {
        setStatusMsg({
          tone: "error",
          text: "બેકઅપ બનાવવામાં ભૂલ આવી. કૃપા કરીને ફરી પ્રયાસ કરો.",
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !isSignedInAccount || busyAction) return;

    setBusyAction("restore");
    setStatusMsg(null);
    try {
      const text = await file.text();
      const parsed = await parseAndValidateBackup(text, storageContext);
      if (!parsed.ok) {
        setStatusMsg({
          tone: "error",
          text: RESTORE_ERRORS[parsed.error] || "બેકઅપ ફાઈલ માન્ય નથી.",
        });
        return;
      }

      const confirmText = parsed.differentAccount
        ? "ચેતવણી: આ બેકઅપ ફાઈલ કદાચ બીજા Google ખાતાની છે. શું તમે ખરેખર વર્તમાન ખાતાનો સ્થાનિક ડેટા બદલવા માંગો છો?"
        : "આ બેકઅપ રીસ્ટોર કરવાથી આ ફોનમાં હાલનો આ ખાતાનો ડેટા બદલાઈ જશે. આગળ વધવું છે?";

      if (!window.confirm(confirmText)) {
        return;
      }

      const result = restoreAccountBackup(storageContext, parsed.backup);
      if (!result.ok) {
        setStatusMsg({
          tone: "error",
          text: "બેકઅપ રીસ્ટોર થઈ શક્યો નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
        });
        return;
      }

      await hydrateFromStorage();
      setStatusMsg({
        tone: "ok",
        text: "તમારો બેકઅપ સફળતાપૂર્વક રીસ્ટોર થઈ ગયો.",
      });
    } catch {
      setStatusMsg({
        tone: "error",
        text: "ફાઈલ વાંચવામાં ભૂલ આવી. કૃપા કરીને માન્ય JSON ફાઈલ પસંદ કરો.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogout = async () => {
    if (busyAction) return;
    setBusyAction("logout");
    setStatusMsg(null);
    try {
      const res = await logoutAndLockWorkspace();
      if (!res.ok) {
        setStatusMsg({
          tone: "error",
          text: "સર્વર પરથી લોગઆઉટ પૂર્ણ થયું નથી. તમારું વર્કસ્પેસ સુરક્ષિત રીતે લોક છે — ફરી પ્રયાસ કરો.",
        });
        return;
      }
      router.replace("/");
    } finally {
      setBusyAction(null);
    }
  };

  if (isDemoMode) {
    return (
      <section className="rounded-2xl border border-secondary/40 bg-saffron-soft/70 p-3.5 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-secondary">
              <Eye className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-on-surface">
                ડેમો મોડ (Sample Workspace)
              </h3>
              <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">
                આ ફક્ત નમૂનાનો ડેટા છે. તમારો પોતાનો ડેટા સુરક્ષિત રાખવા Google થી સાઇન-ઇન કરો.
              </p>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href="/api/auth/google/start"
            className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl bg-primary px-3 text-xs font-semibold text-white"
          >
            Google થી સાઇન-ઇન કરો
          </a>
          <button
            type="button"
            onClick={() => {
              exitDemoMode();
              router.push("/");
            }}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-outline-variant bg-white px-3 text-xs font-semibold text-on-surface"
          >
            ડેમો બંધ કરો
          </button>
        </div>
      </section>
    );
  }

  if (!isSignedInAccount) {
    return (
      <section className="rounded-2xl border border-primary/20 bg-white p-3.5 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-primary">સંગિની ખાતું</h3>
            <p className="text-[11px] text-on-surface-variant">
              તમારો ડેટા અલગ અને સુરક્ષિત રાખવા Google થી સાઇન-ઇન કરો.
            </p>
          </div>
          <a
            href="/api/auth/google/start"
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-primary px-3.5 text-xs font-semibold text-white"
          >
            સાઇન-ઇન કરો
          </a>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-primary/20 bg-white p-3.5 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint-soft text-primary">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-primary">
              ખાતું અને બેકઅપ (Account &amp; Backup)
            </h3>
            {authEmail && (
              <p className="truncate text-[11px] font-medium text-on-surface">
                {authEmail}
              </p>
            )}
            <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-on-surface-variant">
              <CloudOff className="h-3 w-3 shrink-0" />
              <span>
                ડેટા ફક્ત આ ફોનમાં છે (ક્લાઉડ બેકઅપ નથી • OTP બાકી)
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleLogout}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-outline-variant bg-surface-container-low px-2.5 text-[11px] font-semibold text-on-surface transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{busyAction === "logout" ? "..." : "લોગઆઉટ"}</span>
        </button>
      </div>

      {authPhase === "offline_existing_session" && (
        <p className="rounded-xl bg-saffron-soft px-3 py-1.5 text-[10px] font-medium text-secondary">
          ઑફલાઇન મોડ — બેકઅપ/રીસ્ટોર કામ કરે છે; લોગઆઉટ માટે ઇન્ટરનેટ જરૂરી છે.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleBackup}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-white transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:opacity-60"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>{busyAction === "backup" ? "બને છે..." : "બેકઅપ સેવ કરો"}</span>
        </button>
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-mint-soft/70 px-3 text-xs font-semibold text-primary transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:opacity-60"
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span>{busyAction === "restore" ? "લોડ થાય છે..." : "બેકઅપ પાછો લાવો"}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleRestoreFile}
        />
      </div>

      <p className="text-[10px] leading-snug text-on-surface-variant">
        બ્રાઉઝર ડેટા સાફ થાય તો પણ ડેટા બચાવવા મહિને એકવાર બેકઅપ તમારા WhatsApp અથવા Google Drive માં સેવ રાખો.
      </p>

      {statusMsg && (
        <div
          role={statusMsg.tone === "error" ? "alert" : "status"}
          className={`rounded-xl px-3 py-2 text-[11px] font-medium ${
            statusMsg.tone === "ok"
              ? "bg-mint-soft text-primary"
              : "bg-error-container/60 text-error"
          }`}
        >
          {statusMsg.text}
        </div>
      )}
    </section>
  );
}
