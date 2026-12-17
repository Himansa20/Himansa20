import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const outDir = path.join(__dirname, 'data');
const outPath = path.join(outDir, 'github.json');

const QUERY = `
query ProfileStats($login: String!) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            contributionLevel
            date
          }
        }
      }
    }
    repositories(
      first: 100
      ownerAffiliations: OWNER
      isFork: false
      orderBy: { field: STARGAZERS, direction: DESC }
    ) {
      totalCount
      nodes {
        name
        stargazerCount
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

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN provided. Skipping GitHub GraphQL fetch (render.mjs will use sample data if no cached data exists).');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const username = config.username;

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({
      query: QUERY,
      variables: { login: username },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub GraphQL API error (${response.status}): ${text}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL returned errors: ${JSON.stringify(payload.errors)}`);
  }

  const user = payload.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const contrib = user.contributionsCollection;
  const repoNodes = user.repositories?.nodes ?? [];

  let stars = 0;
  const langTotals = new Map();

  for (const repo of repoNodes) {
    stars += repo.stargazerCount || 0;
    for (const edge of repo.languages?.edges ?? []) {
      const langName = edge.node?.name;
      if (!langName) continue;
      const existing = langTotals.get(langName) || {
        name: langName,
        color: edge.node.color || '#E1141A',
        size: 0,
      };
      existing.size += edge.size || 0;
      langTotals.set(langName, existing);
    }
  }

  const totalLangSize = Array.from(langTotals.values()).reduce((sum, l) => sum + l.size, 0);
  const languages = Array.from(langTotals.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      color: l.color,
      size: l.size,
      percent: totalLangSize > 0 ? (l.size / totalLangSize) * 100 : 0,
    }));

  const data = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits: (contrib.totalCommitContributions || 0) + (contrib.restrictedContributionsCount || 0),
      prs: user.pullRequests?.totalCount ?? contrib.totalPullRequestContributions ?? 0,
      issues: user.issues?.totalCount ?? contrib.totalIssueContributions ?? 0,
      stars,
      repos: user.repositories?.totalCount ?? repoNodes.length,
      followers: user.followers?.totalCount ?? 0,
    },
    languages,
    calendar: contrib.contributionCalendar,
  };

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for @${username} to ${path.relative(rootDir, outPath)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
