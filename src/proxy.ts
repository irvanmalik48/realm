import { type NextRequest, NextResponse } from "next/server";
import { refreshSession } from "@/lib/auth/oidc";
import {
  ACCESS_COOKIE,
  accessCookieMaxAge,
  cookieOptions,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  type Session,
  seal,
  unseal,
} from "@/lib/auth/session";

const REFRESH_MARGIN_MS = 60_000;

// The blog is public. When a reader is signed in through Realm Accounts, the proxy keeps
// their access token fresh and mirrors it into "realm_auth_token", the cookie the API
// routes already forward to realm-api.
export async function proxy(request: NextRequest) {
  const session = await unseal<Session>(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!session) return NextResponse.next();

  let current = session;
  let sealed: string | null = null;
  if (session.accessTokenExpiresAt - Date.now() <= REFRESH_MARGIN_MS) {
    const refreshed = await refreshSession(session, request.headers);
    if (!refreshed) {
      request.cookies.delete(SESSION_COOKIE);
      request.cookies.delete(ACCESS_COOKIE);
      const signedOut = NextResponse.next({
        request: { headers: request.headers },
      });
      signedOut.cookies.delete(SESSION_COOKIE);
      signedOut.cookies.delete(ACCESS_COOKIE);
      return signedOut;
    }
    current = refreshed;
    sealed = await seal(refreshed, SESSION_MAX_AGE);
    request.cookies.set(SESSION_COOKIE, sealed);
  }

  const mirrored = request.cookies.get(ACCESS_COOKIE)?.value;
  if (mirrored !== current.accessToken) {
    request.cookies.set(ACCESS_COOKIE, current.accessToken);
  }

  const response = NextResponse.next({ request: { headers: request.headers } });
  if (sealed) {
    response.cookies.set(
      SESSION_COOKIE,
      sealed,
      cookieOptions(SESSION_MAX_AGE),
    );
  }
  if (sealed || mirrored !== current.accessToken) {
    response.cookies.set(
      ACCESS_COOKIE,
      current.accessToken,
      cookieOptions(accessCookieMaxAge(current)),
    );
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!auth/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|xml|txt)$).*)",
  ],
};
