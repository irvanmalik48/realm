import "server-only";

import { env } from "@/env";
import { visitorIp } from "@/lib/security/request";

/** The request headers of the visitor a realm-api call is made for. */
export type Visitor = Pick<Headers, "get">;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether the site's client secret may be sent to this address. */
export function isPrivateChannel(url: URL): boolean {
  return url.protocol === "https:" || LOCAL_HOSTS.has(url.hostname);
}

/**
 * Tells realm-api which visitor a call is for, so its limits count visitors and not this
 * server. realm-api only believes the address together with the site's client login. Use it
 * for calls made for one visitor, never for cached ones, and never log the result.
 */
export function visitorHeaders(visitor: Visitor): Record<string, string> {
  const ip = visitorIp(visitor);
  if (!ip || !env.SITE_CLIENT_SECRET) return {};
  const login = Buffer.from(
    `${env.SITE_CLIENT_ID}:${env.SITE_CLIENT_SECRET}`,
  ).toString("base64");
  return {
    "x-realm-client-ip": ip,
    "x-realm-client-auth": `Basic ${login}`,
  };
}
