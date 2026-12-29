"use server";

import { headers } from "next/headers";
import { rateLimit } from "@/lib/security/request";
import {
  getGitHubContributions,
  getGitHubUserProfile,
  type FetchContributionsResult,
  type FetchUserProfileResult,
} from "@/lib/github/fetcher";

/**
 * Server Action to fetch GitHub contributions calendar and statistics.
 * Safe to call from client components.
 */
export async function getGitHubContributionsAction(
  username: string,
  from?: string,
  to?: string,
  forceRefresh: boolean = false
): Promise<FetchContributionsResult> {
  // A forced refresh skips the cache; past the limit it gets the cached copy
  const mayRefresh =
    forceRefresh === true &&
    rateLimit("github-refresh", await headers(), 5) === 0;
  return getGitHubContributions(username, from, to, mayRefresh);
}

/**
 * Server Action to fetch GitHub user profile and repositories.
 * Safe to call from client components.
 */
export async function getGitHubUserAction(
  username: string
): Promise<FetchUserProfileResult> {
  return getGitHubUserProfile(username);
}
