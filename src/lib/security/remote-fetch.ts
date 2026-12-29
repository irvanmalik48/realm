import "server-only";

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

const MAX_REDIRECTS = 3;

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
// Only 2000::/3 is public unicast; these are the parts of it that lead elsewhere
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [net, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) {
    return publicV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
  }
  return false;
}

export class ForbiddenAddressError extends Error {}

// The socket connects to the address checked here, so a second DNS answer cannot
// swap in a private one.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (
      addresses.length === 0 ||
      addresses.some((entry) => !isPublicAddress(entry.address))
    ) {
      return callback(new ForbiddenAddressError("Address is not public"), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function requestOnce(
  url: URL,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<http.IncomingMessage> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // Literal addresses never reach the lookup function
  if (isIP(host) && !isPublicAddress(host)) {
    return Promise.reject(new ForbiddenAddressError("Address is not public"));
  }
  const send = url.protocol === "https:" ? https.get : http.get;
  return new Promise((resolve, reject) => {
    send(url, { headers, signal, lookup: publicLookup }, resolve).on(
      "error",
      reject,
    );
  });
}

/** Downloads a public http(s) URL, checking every redirect and capping the size. */
export async function fetchPublic(
  target: URL,
  options: {
    headers: Record<string, string>;
    maxBytes: number;
    timeoutMs: number;
  },
): Promise<Buffer> {
  const signal = AbortSignal.timeout(options.timeoutMs);
  let url = target;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new ForbiddenAddressError("Only http and https are supported");
    }
    const response = await requestOnce(url, options.headers, signal);
    const status = response.statusCode ?? 0;

    if (status >= 300 && status < 400 && response.headers.location) {
      response.destroy();
      url = new URL(response.headers.location, url);
      continue;
    }
    if (status !== 200) {
      response.destroy();
      throw new Error(`Remote server answered ${status}`);
    }

    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > options.maxBytes) {
        response.destroy();
        throw new Error("Remote file is too large");
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  throw new Error("Too many redirects");
}
