import type { NextConfig } from "next";
import { OPTIMIZED_IMAGE_HOSTS } from "./src/lib/image-hosts";

const isDev = process.env.NODE_ENV === "development";

// Signing out posts a form that redirects through realm-api, and browsers apply
// form-action to those redirects as well.
const signOutOrigins = [
  "https://api.irvanma.eu.org",
  process.env.OIDC_ISSUER,
  process.env.API_URL,
  process.env.NEXT_PUBLIC_API_URL,
  process.env.NEXT_PUBLIC_SITE_URL,
].flatMap((url) => (url && URL.canParse(url) ? [new URL(url).origin] : []));

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://cloud.umami.is`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://api.irvanma.eu.org${isDev ? " http://localhost:8080" : ""} https://cloud.umami.is`,
  `form-action 'self' ${[...new Set(signOutOrigins)].join(" ")}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  outputFileTracingIncludes: {
    "/**": ["./src/proto/**/*"],
  },
  experimental: {
    webpackMemoryOptimizations: true,
    serverSourceMaps: false,
    turbopackRustReactCompiler: true,
  },
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      ...OPTIMIZED_IMAGE_HOSTS.map((hostname) => ({
        protocol: "https" as const,
        hostname,
        port: "",
      })),
      ...(isDev ? [{ protocol: "http" as const, hostname: "localhost" }] : []),
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // Uploaded files, served from this origin through the rewrite below
        source: "/v1/storage/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Accounts are created at Realm Accounts, from its sign-in page
      { source: "/register", destination: "/login", permanent: false },
    ];
  },
  async rewrites() {
    const backendUrl =
      process.env.API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      (process.env.NODE_ENV === "development"
        ? "http://localhost:8080"
        : "https://api.irvanma.eu.org");
    return [
      {
        source: "/health",
        destination: `${backendUrl}/health`,
      },
      {
        source: "/v1/health",
        destination: `${backendUrl}/v1/health`,
      },
      {
        // Reading a file by id only; uploads and image lookups go to realm-api itself
        source: "/v1/storage/:id([0-9a-fA-F-]{36})",
        destination: `${backendUrl}/v1/storage/:id`,
      },
    ];
  },
};

export default nextConfig;
