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

/** Pages that only make sense signed in; everything else stays public. */
const signedInOnly = (pathname: string) => pathname.startsWith("/settings");

function toSignIn(request: NextRequest) {
  const response = NextResponse.redirect(
    new URL(
      `/auth/sign-in?returnTo=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`,
      request.url,
    ),
  );
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(ACCESS_COOKIE);
  return response;
}

// The blog is public. When a reader is signed in through Realm Accounts, the proxy keeps
// their access token fresh and mirrors it into "realm_auth_token", the cookie the API
// routes already forward to realm-api.
export async function proxy(request: NextRequest) {
  const session = await unseal<Session>(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!session) {
    return signedInOnly(request.nextUrl.pathname)
      ? toSignIn(request)
      : NextResponse.next();
  }

  let current = session;
  let sealed: string | null = null;
  if (session.accessTokenExpiresAt - Date.now() <= REFRESH_MARGIN_MS) {
    const refreshed = await refreshSession(session);
    if (!refreshed) {
      if (signedInOnly(request.nextUrl.pathname)) return toSignIn(request);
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
