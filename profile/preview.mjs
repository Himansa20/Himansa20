import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');

const PORT = 4321;

function buildSectionHtml(mode, config) {
  const isDark = mode === 'dark';
  const bg = isDark ? '#0d1117' : '#ffffff';
  const border = isDark ? '#30363d' : '#d0d7de';
  const text = isDark ? '#e6edf3' : '#1f2328';
  const title = isDark ? 'Dark Mode (GitHub README width: 896px)' : 'Light Mode (GitHub README width: 896px)';

  const projectRows = [];
  for (let i = 0; i < config.projects.length; i += 2) {
    const pair = [config.projects[i], config.projects[i + 1]]
      .filter(Boolean)
      .map(
        (p, offset) =>
          `<a href="${p.url}" target="_blank" rel="noreferrer"><img src="/profile/cards/project-${i + offset + 1}-${mode}.svg" alt="${p.name}" width="49%"></a>`
      )
      .join(' ');
    projectRows.push(`<div class="row">${pair}</div>`);
  }

  const linkRow = config.links
    .map(
      (l, idx) =>
        `<a href="${l.url}" target="_blank" rel="noreferrer"><img src="/profile/cards/link-${idx + 1}-${mode}.svg" alt="${l.label}" width="23%"></a>`
    )
    .join(' ');

  return `
    <section class="gh-frame" style="background:${bg};border-color:${border};color:${text}">
      <div class="gh-label" style="border-color:${border}">${title}</div>
      <div class="gh-body">
        <div class="row"><img src="/profile/cards/header-${mode}.svg" alt="Header" width="100%"></div>
        <div class="row"><img src="/profile/cards/about-${mode}.svg" alt="About" width="100%"></div>
        <div class="row"><img src="/profile/cards/stack-${mode}.svg" alt="Stack" width="100%"></div>
        <div class="row">
          <img src="/profile/cards/stats-${mode}.svg" alt="Stats" width="49%">
          <img src="/profile/cards/languages-${mode}.svg" alt="Languages" width="49%">
        </div>
        <div class="row"><img src="/profile/cards/streak-${mode}.svg" alt="Streak" width="100%"></div>
        <div class="row"><img src="/profile/cards/projects-heading-${mode}.svg" alt="Projects" width="100%"></div>
        ${projectRows.join('\n        ')}
        <div class="row">${linkRow}</div>
        <div class="row"><img src="/profile/cards/footer-${mode}.svg" alt="Footer" width="100%"></div>
      </div>
    </section>
  `;
}

async function buildHtml() {
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${config.headerName} — GitHub Profile Cards Preview</title>
  <style>
    body {
      margin: 0;
      padding: 32px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #1c1917;
      color: #f5f5f4;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 40px;
    }
    .gh-frame {
      width: 100%;
      max-width: 896px;
      border: 1px solid;
      border-radius: 8px;
      overflow: hidden;
    }
    .gh-label {
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 600;
      border-bottom: 1px solid;
    }
    .gh-body {
      padding: 24px 32px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .row a {
      display: contents;
    }
    img {
      display: block;
      height: auto;
    }
  </style>
</head>
<body>
  ${buildSectionHtml('light', config)}
  ${buildSectionHtml('dark', config)}
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      const html = await buildHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
      const filePath = path.join(rootDir, urlPath.slice(1));
      const resolved = path.resolve(filePath);
      if (!resolved.startsWith(path.join(rootDir, 'profile', 'cards'))) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const svg = await fs.readFile(resolved, 'utf8');
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(svg);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}/`);
});
