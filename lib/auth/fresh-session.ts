import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { SESSION_FRESH_AGE_SECONDS } from "@/lib/auth/session-policy";

/** Returns an error response when the session is too old, otherwise null. */
export async function requireFreshSession(headers: Headers) {
  const current = await auth.api.getSession({ headers });
  const ageMs = current ? Date.now() - new Date(current.session.createdAt).getTime() : Infinity;

  if (ageMs <= SESSION_FRESH_AGE_SECONDS * 1000) {
    return null;
  }

  return NextResponse.json(
    {
      error: "For security, sign out and sign in again before doing this.",
      code: "SESSION_NOT_FRESH",
    },
    { status: 403 }
  );
}
