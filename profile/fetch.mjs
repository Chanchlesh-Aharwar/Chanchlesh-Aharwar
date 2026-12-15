import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const OUTPUT_PATH = path.join(__dirname, "data", "github.json");

const USER_PROFILE_QUERY = `
  query ProfileOverview($login: String!) {
    user(login: $login) {
      login
      name
      createdAt
      followers {
        totalCount
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      repositories(privacy: PUBLIC, ownerAffiliations: OWNER, isFork: false) {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        restrictedContributionsCount
        contributionYears
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
              weekday
            }
          }
        }
      }
    }
    rateLimit {
      remaining
      resetAt
    }
  }
`;

const REPOS_QUERY = `
  query ProfileRepos($login: String!, $cursor: String) {
    user(login: $login) {
      repositories(
        first: 100
        after: $cursor
        privacy: PUBLIC
        ownerAffiliations: OWNER
        isFork: false
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          url
          description
          stargazerCount
          forkCount
          createdAt
          pushedAt
          primaryLanguage {
            name
            color
          }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function graphqlRequest(token, query, variables) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "pixel-profile-cards/1.0",
    },
    body: JSON.stringify({ query, variables }),
  });

  const rateRemaining = response.headers.get("x-ratelimit-remaining");
  const rateReset = response.headers.get("x-ratelimit-reset");

  if (response.status === 401) {
    throw Object.assign(new Error("GitHub token is invalid or expired (HTTP 401)."), {
      code: "AUTH_ERROR",
    });
  }

  if (response.status === 403 || response.status === 429) {
    const resetInfo = rateReset
      ? ` Resets at ${new Date(Number(rateReset) * 1000).toISOString()}.`
      : "";
    throw Object.assign(
      new Error(`GitHub API rate limit or permission error (HTTP ${response.status}).${resetInfo}`),
      { code: "RATE_OR_PERM" }
    );
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`GitHub GraphQL HTTP ${response.status}: ${text.slice(0, 300)}`);
  }

  const payload = await response.json();
  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    const messages = payload.errors.map((e) => e.message).join("; ");
    const isPermOrRate = payload.errors.some(
      (e) => e.type === "RATE_LIMITED" || e.type === "FORBIDDEN" || /rate limit|scope|permission/i.test(e.message)
    );
    throw Object.assign(new Error(`GitHub GraphQL error: ${messages}`), {
      code: isPermOrRate ? "RATE_OR_PERM" : "GRAPHQL_ERROR",
    });
  }

  if (rateRemaining !== null && Number(rateRemaining) < 10) {
    console.warn(`[fetch] Warning: GitHub GraphQL rate limit remaining is low (${rateRemaining}).`);
  }

  return payload.data;
}

export function computeStreaks(days) {
  if (!Array.isArray(days) || days.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      longestStreakStart: null,
      longestStreakEnd: null,
      longestStreakDates: new Set(),
    };
  }

  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));

  let longestStreak = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (const day of sorted) {
    if (day.contributionCount > 0) {
      if (run === 0) runStart = day.date;
      run += 1;
      if (run > longestStreak) {
        longestStreak = run;
        longestStart = runStart;
        longestEnd = day.date;
      }
    } else {
      run = 0;
      runStart = null;
    }
  }

  // Current streak: count backwards from latest day; allow today to be 0 if yesterday was active
  let currentStreak = 0;
  let idx = sorted.length - 1;
  if (idx >= 0 && sorted[idx].contributionCount === 0) {
    idx -= 1;
  }
  while (idx >= 0 && sorted[idx].contributionCount > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  const longestStreakDates = [];
  if (longestStart && longestEnd) {
    for (const day of sorted) {
      if (day.date >= longestStart && day.date <= longestEnd && day.contributionCount > 0) {
        longestStreakDates.push(day.date);
      }
    }
  }

  return {
    currentStreak,
    longestStreak,
    longestStreakStart: longestStart,
    longestStreakEnd: longestEnd,
    longestStreakDates,
  };
}

async function main() {
  const configRaw = await fs.readFile(CONFIG_PATH, "utf8");
  const config = JSON.parse(configRaw);
  const username = config?.profile?.username;

  if (!username) {
    console.error("[fetch] Missing profile.username in profile/config.json.");
    process.exit(0);
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log(
      "[fetch] GITHUB_TOKEN environment variable is not set. Skipping live GitHub GraphQL fetch; renderer will use fallback/sample data where needed."
    );
    process.exit(0);
  }

  try {
    console.log(`[fetch] Fetching GitHub GraphQL data for @${username}...`);
    const overview = await graphqlRequest(token, USER_PROFILE_QUERY, { login: username });
    const user = overview?.user;
    if (!user) {
      console.warn(`[fetch] GitHub user "${username}" not found.`);
      process.exit(0);
    }

    const repos = [];
    let cursor = null;
    let hasNextPage = true;
    while (hasNextPage) {
      const page = await graphqlRequest(token, REPOS_QUERY, { login: username, cursor });
      const repoConn = page?.user?.repositories;
      const nodes = repoConn?.nodes || [];
      repos.push(...nodes);
      hasNextPage = Boolean(repoConn?.pageInfo?.hasNextPage);
      cursor = repoConn?.pageInfo?.endCursor || null;
      if (repos.length >= 500) break;
    }

    const languageMap = new Map();
    let totalStars = 0;
    let latestPushAt = null;
    const repoMap = {};

    for (const repo of repos) {
      totalStars += repo.stargazerCount || 0;
      if (repo.pushedAt && (!latestPushAt || repo.pushedAt > latestPushAt)) {
        latestPushAt = repo.pushedAt;
      }

      const langEdges = repo.languages?.edges || [];
      for (const edge of langEdges) {
        const langName = edge?.node?.name;
        const size = edge?.size || 0;
        if (!langName || size <= 0) continue;
        const prev = languageMap.get(langName) || {
          name: langName,
          color: edge.node.color || "#E1141A",
          size: 0,
        };
        prev.size += size;
        languageMap.set(langName, prev);
      }

      repoMap[repo.name] = {
        name: repo.name,
        url: repo.url,
        description: repo.description,
        stars: repo.stargazerCount || 0,
        forks: repo.forkCount || 0,
        createdAt: repo.createdAt,
        pushedAt: repo.pushedAt,
        primaryLanguage: repo.primaryLanguage?.name || null,
      };
    }

    const totalLangBytes = Array.from(languageMap.values()).reduce((sum, l) => sum + l.size, 0);
    const languages = Array.from(languageMap.values())
      .sort((a, b) => b.size - a.size)
      .map((l) => ({
        name: l.name,
        color: l.color,
        size: l.size,
        percentage: totalLangBytes > 0 ? Number(((l.size / totalLangBytes) * 100).toFixed(2)) : 0,
      }));

    const cc = user.contributionsCollection;
    const weeks = cc?.contributionCalendar?.weeks || [];
    const allDays = weeks.flatMap((w) => w.contributionDays || []);
    const streakInfo = computeStreaks(allDays);

    const years = cc?.contributionYears || [];
    const createdYear = user.createdAt ? new Date(user.createdAt).getUTCFullYear() : null;
    const earliestYear = years.length > 0 ? Math.min(...years, createdYear || Infinity) : createdYear;

    const totalCommits =
      (cc?.totalCommitContributions || 0) + (cc?.restrictedContributionsCount || 0);

    const result = {
      fetchedAt: new Date().toISOString(),
      isSample: false,
      user: {
        login: user.login,
        name: user.name,
        createdAt: user.createdAt,
        earliestYear,
        followers: user.followers?.totalCount ?? 0,
        publicRepos: user.repositories?.totalCount ?? repos.length,
        latestPushAt,
      },
      stats: {
        totalCommits,
        pullRequests: user.pullRequests?.totalCount ?? cc?.totalPullRequestContributions ?? 0,
        issues: user.issues?.totalCount ?? cc?.totalIssueContributions ?? 0,
        stars: totalStars,
        publicRepos: user.repositories?.totalCount ?? repos.length,
        followers: user.followers?.totalCount ?? 0,
      },
      calendar: {
        totalContributions: cc?.contributionCalendar?.totalContributions ?? 0,
        currentStreak: streakInfo.currentStreak,
        longestStreak: streakInfo.longestStreak,
        longestStreakStart: streakInfo.longestStreakStart,
        longestStreakEnd: streakInfo.longestStreakEnd,
        longestStreakDates: streakInfo.longestStreakDates,
        weeks: weeks.map((w) =>
          (w.contributionDays || []).map((d) => ({
            date: d.date,
            count: d.contributionCount,
            level: d.contributionLevel,
            weekday: d.weekday,
          }))
        ),
      },
      languages,
      totalLanguageBytes: totalLangBytes,
      repositories: repoMap,
    };

    await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
    await fs.writeFile(OUTPUT_PATH, JSON.stringify(result, null, 2), "utf8");
    console.log(
      `[fetch] Saved GitHub data to ${path.relative(ROOT_DIR, OUTPUT_PATH)} (${repos.length} repos, ${result.calendar.totalContributions} contributions).`
    );
  } catch (err) {
    console.warn(`[fetch] Unable to complete GitHub GraphQL fetch: ${err.message}`);
    console.warn("[fetch] Exiting gracefully without throwing so build can continue.");
    process.exit(0);
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  main();
}
