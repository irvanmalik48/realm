import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { executeGitHubGraphQL, GitHubApiError } from "./client";
import {
  GET_USER_CONTRIBUTIONS_QUERY,
  GET_USER_PROFILE_QUERY,
  GetUserContributionsVariables,
  GetUserProfileVariables,
} from "./queries";
import {
  transformContributionsResponse,
  generateMockContributions,
} from "./transformers";
import type {
  GitHubUserContributionsResponse,
  GitHubUserProfileResponse,
  GitHubUserProfileData,
  TransformedContributionsResult,
} from "./types";
import { env } from "@/env";

// These lookups spend the site's own GitHub token, so they only serve its owner
const ALLOWED_USERNAME = "irvanmalik48";
const isAllowedUsername = (username: unknown) =>
  typeof username === "string" && username.toLowerCase() === ALLOWED_USERNAME;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}(?:T[\d:.]{5,12}Z)?$/;
const isDate = (value: unknown) =>
  value === undefined || (typeof value === "string" && DATE_REGEX.test(value));

export interface FetchContributionsResult extends TransformedContributionsResult {
  isFallback: boolean;
  error?: string | null;
}

export interface FetchUserProfileResult {
  user: GitHubUserProfileData | null;
  isFallback: boolean;
  error?: string | null;
}

async function fetchContributionsDirectly(
  username: string,
  from?: string,
  to?: string
): Promise<FetchContributionsResult> {
  const token = env.GITHUB_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) {
    const fallback = generateMockContributions(username);
    return {
      ...fallback,
      isFallback: true,
      error: "GITHUB_TOKEN is not configured on the server. Showing demo data.",
    };
  }

  try {
    const variables: GetUserContributionsVariables = {
      username,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    };

    const data = await executeGitHubGraphQL<GitHubUserContributionsResponse>(
      GET_USER_CONTRIBUTIONS_QUERY,
      variables
    );

    // Prefer viewer data if the authenticated user matches the requested username.
    // This ensures private repository contributions and restricted counts are fully included.
    const isViewer =
      data.viewer &&
      data.viewer.login.toLowerCase() === username.toLowerCase();
    const targetUser = isViewer ? data.viewer : data.user;

    if (!targetUser) {
      const fallback = generateMockContributions(username);
      return {
        ...fallback,
        isFallback: true,
        error: `GitHub user "${username}" was not found.`,
      };
    }

    const transformed = transformContributionsResponse(targetUser);
    return {
      ...transformed,
      isFallback: false,
      error: null,
    };
  } catch (err) {
    const errorMessage =
      err instanceof GitHubApiError
        ? err.message
        : "Failed to fetch GitHub contributions.";
    console.warn(`[GitHub GraphQL Warning]: ${errorMessage}`);

    const fallback = generateMockContributions(username);
    return {
      ...fallback,
      isFallback: true,
      error: errorMessage,
    };
  }
}

async function getCachedGitHubContributions(
  username: string,
  from?: string,
  to?: string
): Promise<FetchContributionsResult> {
  "use cache";
  cacheLife("hours");
  cacheTag(`github-contributions-${username}`);
  return fetchContributionsDirectly(username, from, to);
}

/**
 * Fetches user contributions from GitHub GraphQL API.
 * Uses Next.js 16 "use cache" with hourly revalidation, or direct bypass when forceRefresh is true.
 */
export async function getGitHubContributions(
  username: string,
  from?: string,
  to?: string,
  forceRefresh = false
): Promise<FetchContributionsResult> {
  // Checked before the cache, so made-up arguments cannot fill it
  if (!isAllowedUsername(username) || !isDate(from) || !isDate(to)) {
    return {
      ...generateMockContributions(ALLOWED_USERNAME),
      isFallback: true,
      error: "Invalid GitHub username or date provided.",
    };
  }
  if (forceRefresh) {
    return fetchContributionsDirectly(username, from, to);
  }
  return getCachedGitHubContributions(username, from, to);
}

/**
 * Fetches user profile from GitHub GraphQL API.
 * Uses Next.js 16 "use cache" with hourly revalidation.
 */
export async function getGitHubUserProfile(
  username: string
): Promise<FetchUserProfileResult> {
  if (!isAllowedUsername(username)) {
    return {
      user: null,
      isFallback: true,
      error: "Invalid GitHub username provided.",
    };
  }
  return getCachedGitHubUserProfile(username);
}

async function getCachedGitHubUserProfile(
  username: string
): Promise<FetchUserProfileResult> {
  "use cache";
  cacheLife("hours");
  cacheTag(`github-user-${username}`);

  const token = env.GITHUB_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) {
    return {
      user: {
        login: username,
        name: "Irvan Malik Azantha",
        bio: "Software Engineer & Builder",
        avatarUrl: `https://github.com/${username}.png`,
        url: `https://github.com/${username}`,
        followers: { totalCount: 42 },
        following: { totalCount: 24 },
        repositories: { nodes: [] },
      },
      isFallback: true,
      error: "GITHUB_TOKEN is not configured on the server. Showing demo profile.",
    };
  }

  try {
    const variables: GetUserProfileVariables = { username };
    const data = await executeGitHubGraphQL<GitHubUserProfileResponse>(
      GET_USER_PROFILE_QUERY,
      variables
    );

    if (!data.user) {
      return {
        user: null,
        isFallback: true,
        error: `GitHub user "${username}" was not found.`,
      };
    }

    return {
      user: data.user,
      isFallback: false,
      error: null,
    };
  } catch (err) {
    const errorMessage =
      err instanceof GitHubApiError
        ? err.message
        : "Failed to fetch GitHub user profile.";
    console.warn(`[GitHub GraphQL Warning]: ${errorMessage}`);

    return {
      user: null,
      isFallback: true,
      error: errorMessage,
    };
  }
}
