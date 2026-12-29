import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import * as client from "openid-client";
import { appUrl, oidcConfig, signedOutUri } from "@/lib/auth/oidc";
import {
  ACCESS_COOKIE,
  SESSION_COOKIE,
  type Session,
  unseal,
} from "@/lib/auth/session";
import { crossOriginResponse, isCrossOrigin } from "@/lib/security/request";

// POST only, so a cross-site link cannot sign someone out. Ends the SSO session at
// realm-api too, which revokes every token issued in it, in every Realm app.
export async function POST(request: Request) {
  if (isCrossOrigin(request)) return crossOriginResponse();

  const store = await cookies();
  const session = await unseal<Session>(store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  store.delete(ACCESS_COOKIE);

  if (!session) {
    return NextResponse.redirect(new URL("/", appUrl()), 303);
  }
  try {
    const endSession = client.buildEndSessionUrl(await oidcConfig(), {
      id_token_hint: session.idToken,
      post_logout_redirect_uri: signedOutUri(),
    });
    return NextResponse.redirect(endSession, 303);
  } catch (error) {
    // This app's own session is gone either way
    console.error("Could not end the Realm session:", error);
    return NextResponse.redirect(new URL("/", appUrl()), 303);
  }
}
