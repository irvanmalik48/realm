import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    API_URL: z.string().optional(),
    GRPC_API_URL: z.string().optional(),
    API_TOKEN: z.string().optional(),
    LASTFM_API_KEY: z.string().optional(),
    LASTFM_API_SECRET: z.string().optional(),
    GITHUB_TOKEN: z.string().optional(),
    REVALIDATION_SECRET: z.string().optional(),
    // Single sign-on through realm-api (the issuer defaults to the API base URL)
    OIDC_ISSUER: z.string().optional(),
    SITE_CLIENT_ID: z.string().default("realm-personal-site"),
    SITE_CLIENT_SECRET: z.string().optional(),
    // 64 hex characters; encrypts the session cookie that holds the OIDC tokens
    SESSION_SECRET: z
      .string()
      .regex(/^[0-9a-f]{64}$/i, "must be 64 hex characters")
      .optional(),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  },
  client: {
    NEXT_PUBLIC_ENVIRONMENT: z
      .enum(["development", "production", "test"])
      .default("development"),
    NEXT_PUBLIC_SITE_URL: z.string().optional(),
    NEXT_PUBLIC_VPS_ACTIVE: z.string().optional(),
    NEXT_PUBLIC_API_URL: z.string().optional(),
    NEXT_PUBLIC_HQ_URL: z.string().optional(),
    // Realm Accounts, where people manage their account
    NEXT_PUBLIC_ACCOUNTS_URL: z.string().optional(),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_ENVIRONMENT: process.env.NEXT_PUBLIC_ENVIRONMENT,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_VPS_ACTIVE: process.env.NEXT_PUBLIC_VPS_ACTIVE,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_HQ_URL: process.env.NEXT_PUBLIC_HQ_URL,
    NEXT_PUBLIC_ACCOUNTS_URL: process.env.NEXT_PUBLIC_ACCOUNTS_URL,
  },
});
