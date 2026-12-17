import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAvatarGrid } from './lib/avatar.mjs';
import { buildSampleData } from './lib/sample-data.mjs';
import {
  renderHeaderCard,
  renderAboutCard,
  renderStackCard,
  renderStatsCard,
  renderLanguagesCard,
  renderStreakCard,
  renderProjectsHeadingCard,
  renderProjectCard,
  renderLinkCard,
  renderFooterCard,
} from './lib/cards.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const dataPath = path.join(__dirname, 'data', 'github.json');
const cardsDir = path.join(__dirname, 'cards');
const readmePath = path.join(rootDir, 'README.md');

async function loadGitHubData(username) {
  try {
    const raw = await fs.readFile(dataPath, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    return buildSampleData(username);
  }
}

function pictureTag(name, alt, width) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg">
  <img alt="${alt}" src="profile/cards/${name}-light.svg" width="${width}">
</picture>`;
}

function linkedPictureTag(name, alt, width, href) {
  return `<a href="${href}">
${pictureTag(name, alt, width)}
</a>`;
}

function buildReadme(config) {
  const p = config.projects;
  const l = config.links;

  const projectRows = [];
  for (let i = 0; i < p.length; i += 2) {
    const row = [p[i], p[i + 1]]
      .filter(Boolean)
      .map((proj, offset) =>
        linkedPictureTag(
          `project-${i + offset + 1}`,
          `${proj.name} — ${proj.description}`,
          '49%',
          proj.url
        )
      )
      .join('\n');
    projectRows.push(`<p align="center">\n${row}\n</p>`);
  }

  const linkRow = l
    .map((link, idx) =>
      linkedPictureTag(
        `link-${idx + 1}`,
        `${link.label}: ${link.handle}`,
        '23%',
        link.url
      )
    )
    .join('\n');

  return `<p align="center">
${pictureTag('header', `${config.headerName} — ${config.role}`, '100%')}
</p>

<p align="center">
${pictureTag('about', 'About — git log graph', '100%')}
</p>

<p align="center">
${pictureTag('stack', 'Tech Stack', '100%')}
</p>

<p align="center">
${pictureTag('stats', 'GitHub Stats', '49%')}
${pictureTag('languages', 'Languages', '49%')}
</p>

<p align="center">
${pictureTag('streak', 'Contribution Streak', '100%')}
</p>

<p align="center">
${pictureTag('projects-heading', 'Projects', '100%')}
</p>

${projectRows.join('\n\n')}

<p align="center">
${linkRow}
</p>

<p align="center">
${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const data = await loadGitHubData(config.username);
  const avatarGrid = await buildAvatarGrid(path.resolve(rootDir, config.avatar));

  await fs.mkdir(cardsDir, { recursive: true });

  const tasks = [];
  for (const mode of ['light', 'dark']) {
    const theme = config.colors[mode];

    tasks.push(
      renderHeaderCard(config, avatarGrid, theme, mode).then((svg) =>
        fs.writeFile(path.join(cardsDir, `header-${mode}.svg`), svg, 'utf8')
      ),
      renderAboutCard(config, theme).then((svg) =>
        fs.writeFile(path.join(cardsDir, `about-${mode}.svg`), svg, 'utf8')
      ),
      renderStackCard(config, theme).then((svg) =>
        fs.writeFile(path.join(cardsDir, `stack-${mode}.svg`), svg, 'utf8')
      ),
      renderStatsCard(data, theme).then((svg) =>
        fs.writeFile(path.join(cardsDir, `stats-${mode}.svg`), svg, 'utf8')
      ),
      renderLanguagesCard(data, theme).then((svg) =>
        fs.writeFile(path.join(cardsDir, `languages-${mode}.svg`), svg, 'utf8')
      ),
      renderStreakCard(data, theme).then((svg) =>
        fs.writeFile(path.join(cardsDir, `streak-${mode}.svg`), svg, 'utf8')
      ),
      renderProjectsHeadingCard(theme).then((svg) =>
        fs.writeFile(path.join(cardsDir, `projects-heading-${mode}.svg`), svg, 'utf8')
      ),
      renderFooterCard(theme).then((svg) =>
        fs.writeFile(path.join(cardsDir, `footer-${mode}.svg`), svg, 'utf8')
      )
    );

    config.projects.forEach((proj, idx) => {
      tasks.push(
        renderProjectCard(proj, idx, theme).then((svg) =>
          fs.writeFile(path.join(cardsDir, `project-${idx + 1}-${mode}.svg`), svg, 'utf8')
        )
      );
    });

    config.links.forEach((link, idx) => {
      tasks.push(
        renderLinkCard(link, idx, theme).then((svg) =>
          fs.writeFile(path.join(cardsDir, `link-${idx + 1}-${mode}.svg`), svg, 'utf8')
        )
      );
    });
  }

  await Promise.all(tasks);
  await fs.writeFile(readmePath, buildReadme(config), 'utf8');

  console.log(
    `Rendered ${tasks.length} SVG cards to profile/cards/ (${data.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
