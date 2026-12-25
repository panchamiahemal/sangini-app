import { NextResponse, type NextRequest } from "next/server";
import { canAccessHouseholdWorkspace } from "@/lib/auth/accessGate";
import { getIdentityDb } from "@/lib/auth/db";
import { getAuthConfigStatus } from "@/lib/auth/env";
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  validateAuthSession,
} from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const status = getAuthConfigStatus();
  const rawToken = getSessionTokenFromRequest(req);

  const noStoreHeaders = { "Cache-Control": "no-store" };

  if (!rawToken) {
    return NextResponse.json(
      {
        authenticated: false,
        authConfigured: status.oauthConfigured && status.databaseConfigured && status.redisConfigured,
        workspaceAccessEnabled: false,
      },
      { status: 200, headers: noStoreHeaders }
    );
  }

  if (!status.databaseConfigured) {
    return NextResponse.json(
      {
        authenticated: false,
        authConfigured: false,
        workspaceAccessEnabled: false,
        error: "service_unavailable",
      },
      { status: 503, headers: noStoreHeaders }
    );
  }

  try {
    const db = getIdentityDb();
    const validation = await validateAuthSession(db, rawToken);
    if (!validation.ok) {
      const res = NextResponse.json(
        {
          authenticated: false,
          authConfigured: status.oauthConfigured && status.redisConfigured,
          workspaceAccessEnabled: false,
        },
        {
          status: validation.reason === "account_disabled" ? 403 : 200,
          headers: noStoreHeaders,
        }
      );
      clearSessionCookie(res);
      return res;
    }

    const { session } = validation;
    const workspaceAccessEnabled = canAccessHouseholdWorkspace(
      session.registrationStatus
    );
    return NextResponse.json(
      {
        authenticated: true,
        accountId: session.accountId,
        email: session.googleEmail,
        registrationStatus: session.registrationStatus,
        // Controlled activation (Stage 3.5.3): true ONLY for `active` accounts when gate is enabled
        workspaceAccessEnabled,
        releaseGate: workspaceAccessEnabled ? "enabled" : "stage_3_4_required",
      },
      { status: 200, headers: noStoreHeaders }
    );
  } catch {
    return NextResponse.json(
      {
        authenticated: false,
        workspaceAccessEnabled: false,
        error: "service_unavailable",
      },
      { status: 503, headers: noStoreHeaders }
    );
  }
}
