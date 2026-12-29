/** Realm Accounts, where people change their profile, password and sign-in methods. */
export const ACCOUNT_URL = `${(
  process.env.NEXT_PUBLIC_ACCOUNTS_URL ||
  (process.env.NODE_ENV === "development"
    ? "http://localhost:3002"
    : "https://accounts.irvanma.eu.org")
).replace(/\/+$/, "")}/account`;
