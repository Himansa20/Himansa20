/**
 * Deterministic sample GitHub data used only when profile/data/github.json is absent.
 * Cards rendered with this data display a "Sample data" label.
 */
export function buildSampleData(username) {
  const weeks = [];
  const today = new Date('2026-12-17T00:00:00Z');
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());

  let totalContributions = 0;
  let dayIdx = 0;

  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start);
      cur.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (cur > today) break;

      const dateStr = cur.toISOString().slice(0, 10);
      // Create a realistic pattern with a clear 14-day longest streak in the middle
      const inLongestStreak = w >= 28 && w <= 29;
      const inCurrentStreak = w === 52 && d >= 1;
      const hash = ((w * 37 + d * 17 + 13) % 11);

      let count = 0;
      if (inLongestStreak) {
        count = 3 + (dayIdx % 6);
      } else if (inCurrentStreak) {
        count = 2 + (dayIdx % 4);
      } else if (hash >= 4) {
        count = (hash - 3) * ((w + d) % 3 + 1);
      }

      totalContributions += count;
      let level = 'NONE';
      if (count >= 10) level = 'FOURTH_QUARTILE';
      else if (count >= 6) level = 'THIRD_QUARTILE';
      else if (count >= 3) level = 'SECOND_QUARTILE';
      else if (count >= 1) level = 'FIRST_QUARTILE';

      contributionDays.push({
        contributionCount: count,
        contributionLevel: level,
        date: dateStr,
      });
      dayIdx++;
    }
    if (contributionDays.length > 0) {
      weeks.push({ contributionDays });
    }
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 412,
      prs: 28,
      issues: 19,
      stars: 14,
      repos: 16,
      followers: 24,
    },
    languages: [
      { name: 'Python', percent: 44, size: 440000 },
      { name: 'TypeScript', percent: 26, size: 260000 },
      { name: 'Java', percent: 15, size: 150000 },
      { name: 'JavaScript', percent: 10, size: 100000 },
      { name: 'SQL', percent: 5, size: 50000 },
    ],
    calendar: {
      totalContributions,
      weeks,
    },
  };
}

/**
 * Computes total contributions, current streak, and longest streak (with date ranges)
 * from a GitHub contributionCalendar object.
 */
export function computeStreaks(calendar) {
  const days = [];
  for (const w of calendar?.weeks ?? []) {
    for (const d of w.contributionDays ?? []) {
      days.push(d);
    }
  }

  if (days.length === 0) {
    return {
      total: 0,
      rangeStart: '',
      rangeEnd: '',
      currentStreak: 0,
      currentStart: '',
      currentEnd: '',
      longestStreak: 0,
      longestStart: '',
      longestEnd: '',
      longestDates: new Set(),
    };
  }

  let longestStreak = 0;
  let longestStart = '';
  let longestEnd = '';
  let longestDates = new Set();

  let runLen = 0;
  let runStart = '';
  let runDates = [];

  for (const day of days) {
    if ((day.contributionCount || 0) > 0) {
      if (runLen === 0) runStart = day.date;
      runLen++;
      runDates.push(day.date);
      if (runLen >= longestStreak) {
        longestStreak = runLen;
        longestStart = runStart;
        longestEnd = day.date;
        longestDates = new Set(runDates);
      }
    } else {
      runLen = 0;
      runStart = '';
      runDates = [];
    }
  }

  // Current streak: count backwards from the last day (allow today to be 0 if yesterday > 0)
  let currentStreak = 0;
  let currentStart = '';
  let currentEnd = '';
  let idx = days.length - 1;
  if (idx >= 0 && (days[idx].contributionCount || 0) === 0) {
    idx--;
  }
  if (idx >= 0 && (days[idx].contributionCount || 0) > 0) {
    currentEnd = days[idx].date;
    while (idx >= 0 && (days[idx].contributionCount || 0) > 0) {
      currentStart = days[idx].date;
      currentStreak++;
      idx--;
    }
  }

  return {
    total: calendar.totalContributions ?? days.reduce((s, d) => s + (d.contributionCount || 0), 0),
    rangeStart: days[0].date,
    rangeEnd: days[days.length - 1].date,
    currentStreak,
    currentStart,
    currentEnd,
    longestStreak,
    longestStart,
    longestEnd,
    longestDates,
  };
}
