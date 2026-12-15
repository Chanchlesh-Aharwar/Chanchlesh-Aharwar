import { computeStreaks } from "../fetch.mjs";

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/**
 * Deterministic sample GitHub dataset used strictly when GITHUB_TOKEN / profile/data/github.json
 * is unavailable. Affected cards display a visible "SAMPLE DATA" label.
 */
export function buildSampleGithubData(config) {
  const rng = createSeededRandom(20230715);
  const weeks = [];
  const totalWeeks = 53;
  const endDate = new Date("2026-12-15T00:00:00Z");
  const startDate = new Date(endDate);
  startDate.setUTCDate(endDate.getUTCDate() - (totalWeeks * 7 - 1));

  let totalContributions = 0;

  for (let w = 0; w < totalWeeks; w += 1) {
    const days = [];
    for (let d = 0; d < 7; d += 1) {
      const dt = new Date(startDate);
      dt.setUTCDate(startDate.getUTCDate() + w * 7 + d);
      const iso = dt.toISOString().slice(0, 10);

      // Force a realistic sample streak window in weeks 30-32 and recent activity at the end
      let count = 0;
      const inHighlightStreak = (w === 30 && d >= 2) || w === 31 || (w === 32 && d <= 5);
      const inCurrentStreak = w === 52 && d >= 3;

      if (inHighlightStreak || inCurrentStreak) {
        count = 2 + Math.floor(rng() * 7);
      } else if (rng() > 0.42) {
        count = 1 + Math.floor(rng() * 5);
      }

      totalContributions += count;
      days.push({
        date: iso,
        count,
        weekday: d,
      });
    }
    weeks.push(days);
  }

  const flatDays = weeks.flat().map((d) => ({ date: d.date, contributionCount: d.count }));
  const streaks = computeStreaks(flatDays);

  return {
    fetchedAt: null,
    isSample: true,
    user: {
      login: config.profile.username,
      name: config.profile.fullName,
      earliestYear: config.profile.earliestVerifiedYear || 2023,
      followers: 12,
      publicRepos: 11,
      latestPushAt: null,
    },
    stats: {
      totalCommits: 420,
      pullRequests: 24,
      issues: 15,
      stars: 18,
      publicRepos: 11,
      followers: 12,
    },
    calendar: {
      totalContributions,
      currentStreak: streaks.currentStreak,
      longestStreak: streaks.longestStreak,
      longestStreakStart: streaks.longestStreakStart,
      longestStreakEnd: streaks.longestStreakEnd,
      longestStreakDates: streaks.longestStreakDates,
      weeks,
    },
    languages: [
      { name: "JavaScript", color: "#F7DF1E", size: 42000, percentage: 42.0 },
      { name: "Python", color: "#3776AB", size: 28000, percentage: 28.0 },
      { name: "Java", color: "#ED8B00", size: 15000, percentage: 15.0 },
      { name: "TypeScript", color: "#3178C6", size: 9000, percentage: 9.0 },
      { name: "CSS", color: "#663399", size: 6000, percentage: 6.0 },
    ],
    totalLanguageBytes: 100000,
    repositories: {},
  };
}
