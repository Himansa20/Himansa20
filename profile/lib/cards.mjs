import crypto from 'node:crypto';
import { buildFontFaceCss } from './fonts.mjs';
import { getIconSvg } from './icons.mjs';
import { getAvatarShades } from './avatar.mjs';
import { buildNamePixelGrid } from './pixel-font.mjs';
import { computeStreaks } from './sample-data.mjs';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLines(text, maxChars, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    if (last.length > maxChars - 1) {
      lines[maxLines - 1] = last.slice(0, maxChars - 1) + '…';
    }
  }
  return lines;
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function levelToIndex(level) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

async function wrapSvg({ width, height, label, theme, fontText, extraCss = '', body }) {
  const fontCss = await buildFontFaceCss(fontText);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
  <style>
    ${fontCss}
    svg {
      font-family: 'JetBrains Mono', monospace;
    }
    .sq {
      transform-box: fill-box;
      transform-origin: center;
    }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        opacity: 1 !important;
        transform: none !important;
        stroke-dashoffset: 0 !important;
      }
    }
  </style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
  ${body}
</svg>
`;
}

/**
 * 1. Header Card (1280 x 420)
 */
export async function renderHeaderCard(config, avatarGrid, theme, mode) {
  const width = 1280;
  const height = 420;
  const shades = getAvatarShades(theme, mode);

  // Left: 40x40 avatar grid (7x7 squares, 1.5px gap -> 8.5px step, 340px)
  const avX = 44;
  const avY = 40;
  const avStep = 8.5;
  const avSize = 7;

  const avatarRects = [];
  for (let r = 0; r < 40; r++) {
    for (let c = 0; c < 40; c++) {
      const cell = avatarGrid[r][c];
      const fill = cell.isEmpty ? theme.squares[0] : shades[cell.shadeIndex];
      const x = (avX + c * avStep).toFixed(1);
      const y = (avY + r * avStep).toFixed(1);
      const delay = (((r + c) / 78) * 1.2).toFixed(2);
      const cls = cell.isEmpty ? 'av-bg' : 'av-fg';
      avatarRects.push(
        `<rect class="sq ${cls}" x="${x}" y="${y}" width="${avSize}" height="${avSize}" rx="1.6" fill="${fill}" style="animation-delay:${delay}s"/>`
      );
    }
  }

  // Right: 5x7 pixel font on a grid of squares
  const nameGrid = buildNamePixelGrid(config.headerName, 2, 2);
  const gridX = 432;
  const gridY = 44;
  const sqSize = 14;
  const sqStep = 17; // fits up to ~47 cols inside 800px
  const maxWidth = 804;
  const actualStep = Math.min(sqStep, Math.floor(maxWidth / nameGrid.cols));
  const actualSq = actualStep - 3;

  const nameRects = [];
  for (let r = 0; r < nameGrid.rows; r++) {
    for (let c = 0; c < nameGrid.cols; c++) {
      const isName = nameGrid.cells[r][c];
      const x = gridX + c * actualStep;
      const y = gridY + r * actualStep;
      // Deterministic initial contribution graph level
      const rand = ((r * 31 + c * 17 + 7) % 13);
      const bgLevel = rand < 7 ? 0 : rand < 11 ? 1 : 2;
      const bgColor = theme.squares[bgLevel];
      const litColor = theme.squares[4];

      if (isName) {
        const delay = ((c / nameGrid.cols) * 1.4).toFixed(2);
        nameRects.push(
          `<rect class="sq name-sq" x="${x}" y="${y}" width="${actualSq}" height="${actualSq}" rx="3" fill="${litColor}" style="--bg:${bgColor};--lit:${litColor};--sweep:${theme.squares[2]};animation-delay:${delay}s"/>`
        );
      } else {
        const delay = (((r + c) / (nameGrid.rows + nameGrid.cols)) * 0.8).toFixed(2);
        nameRects.push(
          `<rect class="sq graph-sq" x="${x}" y="${y}" width="${actualSq}" height="${actualSq}" rx="3" fill="${bgColor}" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  const gridBottom = gridY + nameGrid.rows * actualStep;
  const roleLines = wrapLines(config.role, 64, 2);
  const roleY = gridBottom + 36;

  const roleSvg = roleLines
    .map(
      (line, i) =>
        `<text x="${gridX}" y="${roleY + i * 28}" font-size="18" font-weight="400" fill="${theme.text}">${esc(line)}</text>`
    )
    .join('\n  ');

  const locY = roleY + roleLines.length * 28 + 18;
  const locSvg = `
    <g transform="translate(${gridX}, ${locY - 13})">
      <rect x="0" y="1" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <rect x="3.5" y="4.5" width="5" height="5" rx="1" fill="${theme.card}"/>
    </g>
    <text x="${gridX + 22}" y="${locY}" font-size="15" font-weight="400" fill="${theme.secondary}">${esc(config.location)}</text>
  `;

  const extraCss = `
    @keyframes avPop {
      0% { opacity: 0; transform: scale(0.35); }
      7% { opacity: 1; transform: scale(1.08); }
      11% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      93% { opacity: 0; transform: scale(0.4); }
      100% { opacity: 0; transform: scale(0.35); }
    }
    .av-fg { animation: avPop 12s ease-out infinite; }
    .av-bg { opacity: 0.45; animation: avPop 12s ease-out infinite; }

    @keyframes nameReveal {
      0% { fill: var(--bg); opacity: 0.85; transform: scale(0.92); }
      8% { fill: var(--lit); opacity: 1; transform: scale(1.12); }
      13% { fill: var(--sweep); opacity: 1; transform: scale(1.06); }
      18% { fill: var(--lit); opacity: 1; transform: scale(1); }
      86% { fill: var(--lit); opacity: 1; transform: scale(1); }
      93% { fill: var(--bg); opacity: 0.6; transform: scale(0.9); }
      100% { fill: var(--bg); opacity: 0.85; transform: scale(0.92); }
    }
    .name-sq { animation: nameReveal 12s ease-in-out infinite; }

    @keyframes graphPulse {
      0%, 100% { opacity: 0.85; }
      15%, 85% { opacity: 0.55; }
      92% { opacity: 0.25; }
    }
    .graph-sq { animation: graphPulse 12s ease-in-out infinite; }
  `;

  const fontText = `${config.headerName} ${config.role} ${config.location}`;
  return wrapSvg({
    width,
    height,
    label: `${config.headerName} - ${config.role}`,
    theme,
    fontText,
    extraCss,
    body: `
      ${avatarRects.join('\n      ')}
      ${nameRects.join('\n      ')}
      ${roleSvg}
      ${locSvg}
    `,
  });
}

/**
 * 2. About Card (1280 x 250) - git log --graph
 */
export async function renderAboutCard(config, theme) {
  const width = 1280;
  const height = 250;
  const commits = config.about.slice(0, 4);

  const lineX = 52;
  const topY = 74;
  const rowGap = 42;
  const bottomY = topY + (commits.length - 1) * rowGap;
  const lineLen = bottomY - topY;

  const rowsSvg = commits
    .map((c, idx) => {
      const y = topY + idx * rowGap;
      const hash = shortHash(`${c.message}|${c.date}`);
      const isHead = idx === 0;
      const delay = (idx * 0.35).toFixed(2);

      const headBadge = isHead
        ? `<text x="160" y="${y + 5}" font-size="14" font-weight="700" fill="${theme.squares[3]}">(HEAD -&gt; main)</text>`
        : '';
      const msgX = isHead ? 295 : 160;

      return `
      <g class="commit-row" style="animation-delay:${delay}s">
        <rect class="sq" x="${lineX - 7}" y="${y - 7}" width="14" height="14" rx="3" fill="${isHead ? theme.squares[4] : theme.squares[2]}" stroke="${theme.card}" stroke-width="2"/>
        <text x="80" y="${y + 5}" font-size="14" font-weight="700" fill="${theme.squares[3]}">${hash}</text>
        ${headBadge}
        <text x="${msgX}" y="${y + 5}" font-size="14" font-weight="400" fill="${theme.text}">${esc(c.message)}</text>
        <text x="1236" y="${y + 5}" font-size="13" font-weight="400" fill="${theme.secondary}" text-anchor="end">${esc(c.date)}</text>
      </g>`;
    })
    .join('\n');

  const extraCss = `
    @keyframes drawBranch {
      0% { stroke-dashoffset: ${lineLen}; }
      18% { stroke-dashoffset: 0; }
      86% { stroke-dashoffset: 0; }
      94% { stroke-dashoffset: ${lineLen}; }
      100% { stroke-dashoffset: ${lineLen}; }
    }
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: drawBranch 12s ease-out infinite;
    }
    @keyframes commitPop {
      0% { opacity: 0; transform: translateX(-10px); }
      7% { opacity: 1; transform: translateX(0); }
      86% { opacity: 1; transform: translateX(0); }
      93% { opacity: 0; transform: translateX(6px); }
      100% { opacity: 0; transform: translateX(-10px); }
    }
    .commit-row {
      animation: commitPop 12s ease-out infinite;
    }
  `;

  const fontText =
    'git log --oneline --graph --decorate (HEAD -> main) ' +
    commits.map((c) => `${shortHash(`${c.message}|${c.date}`)} ${c.message} ${c.date}`).join(' ');

  return wrapSvg({
    width,
    height,
    label: 'About - git log graph',
    theme,
    fontText,
    extraCss,
    body: `
      <rect x="32" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <rect x="50" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[2]}"/>
      <rect x="68" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[1]}"/>
      <text x="94" y="35" font-size="14" font-weight="700" fill="${theme.secondary}">git log --oneline --graph --decorate</text>
      <line x1="32" y1="50" x2="1248" y2="50" stroke="${theme.border}" stroke-width="1"/>
      <line class="branch-line" x1="${lineX}" y1="${topY}" x2="${lineX}" y2="${bottomY}" stroke="${theme.squares[2]}" stroke-width="3" stroke-linecap="round"/>
      ${rowsSvg}
    `,
  });
}

/**
 * 3. Stack Card (1280 x 270) - 8 square tiles per row
 */
export async function renderStackCard(config, theme) {
  const width = 1280;
  const height = 270;
  const items = config.stack;

  const cols = 8;
  const tileW = 136;
  const tileH = 84;
  const gap = 14;
  const startX = Math.round((width - (cols * tileW + (cols - 1) * gap)) / 2);
  const startY = 62;

  const tilesSvg = items
    .map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = startX + c * (tileW + gap);
      const y = startY + r * (tileH + gap);
      const iconSvg = getIconSvg(item.icon, theme.squares[3], 28);

      // Outer <g> holds the position (static attribute). The inner <g class="tile">
      // is the one that animates, so CSS transforms never overwrite the position.
      const delay = (idx * 0.09).toFixed(2);
      return `
      <g transform="translate(${x}, ${y})">
        <g class="tile" style="animation-delay:${delay}s">
          <rect x="0" y="0" width="${tileW}" height="${tileH}" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
          <g transform="translate(${(tileW - 28) / 2}, 14)">
            ${iconSvg}
          </g>
          <text x="${tileW / 2}" y="66" font-size="13" font-weight="700" fill="${theme.text}" text-anchor="middle">${esc(item.name)}</text>
        </g>
      </g>`;
    })
    .join('\n');

  const extraCss = `
    @keyframes tileFlip {
      0%   { opacity: 0; transform: scaleY(0); }
      6%   { opacity: 1; transform: scaleY(1.06); }
      9%   { opacity: 1; transform: scaleY(1); }
      86%  { opacity: 1; transform: scaleY(1); }
      93%  { opacity: 0; transform: scaleY(0); }
      100% { opacity: 0; transform: scaleY(0); }
    }
    .tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip 12s ease-out infinite both;
    }
  `;

  const fontText = 'TECH STACK ' + items.map((i) => i.name).join(' ');

  return wrapSvg({
    width,
    height,
    label: 'Tech Stack',
    theme,
    fontText,
    extraCss,
    body: `
      <rect x="32" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="54" y="35" font-size="15" font-weight="700" fill="${theme.text}">TECH STACK</text>
      ${tilesSvg}
    `,
  });
}

/**
 * 4. Stats Card (630 x 320, half width) - towers of stacked blocks (log scale)
 */
export async function renderStatsCard(data, theme) {
  const width = 630;
  const height = 320;
  const s = data.stats;

  const metrics = [
    { label: 'Commits', value: s.commits },
    { label: 'PRs', value: s.prs },
    { label: 'Issues', value: s.issues },
    { label: 'Stars', value: s.stars },
    { label: 'Repos', value: s.repos },
  ];

  const colW = 104;
  const startX = 56;
  const baseY = 262;
  const blockW = 46;
  const blockH = 14;
  const blockGap = 4;
  const maxBlocks = 10;

  const towersSvg = metrics
    .map((m, colIdx) => {
      const cx = startX + colIdx * colW + blockW / 2;
      const bx = startX + colIdx * colW;
      // Log scale so small numbers still show (min 1 block, max 10 blocks)
      const count =
        m.value <= 0
          ? 1
          : Math.max(1, Math.min(maxBlocks, Math.round(Math.log10(m.value + 1) * 3.2)));

      const blocks = [];
      for (let b = 0; b < count; b++) {
        const y = baseY - (b + 1) * (blockH + blockGap);
        const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
        const delay = (colIdx * 0.14 + b * 0.07).toFixed(2);
        blocks.push(
          `<rect class="sq block" x="${bx}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
        );
      }

      const topY = baseY - count * (blockH + blockGap) - 10;
      const numDelay = (colIdx * 0.14 + count * 0.07 + 0.1).toFixed(2);

      return `
        ${blocks.join('\n        ')}
        <text class="stat-num" x="${cx}" y="${topY}" font-size="16" font-weight="700" fill="${theme.text}" text-anchor="middle" style="animation-delay:${numDelay}s">${m.value}</text>
        <text x="${cx}" y="${baseY + 24}" font-size="13" font-weight="400" fill="${theme.secondary}" text-anchor="middle">${m.label}</text>
      `;
    })
    .join('\n');

  const sampleBadge = data.isSample
    ? `<rect x="498" y="20" width="104" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
       <text x="550" y="35" font-size="11" font-weight="700" fill="${theme.secondary}" text-anchor="middle">Sample data</text>`
    : '';

  const extraCss = `
    @keyframes dropBlock {
      0% { opacity: 0; transform: translateY(-22px) scale(0.85); }
      7% { opacity: 1; transform: translateY(2px) scale(1); }
      11% { opacity: 1; transform: translateY(0) scale(1); }
      86% { opacity: 1; transform: translateY(0) scale(1); }
      93% { opacity: 0; transform: translateY(8px) scale(0.85); }
      100% { opacity: 0; transform: translateY(-22px) scale(0.85); }
    }
    .block { animation: dropBlock 12s ease-out infinite; }
    @keyframes numPop {
      0% { opacity: 0; transform: translateY(-8px); }
      8% { opacity: 1; transform: translateY(0); }
      86% { opacity: 1; transform: translateY(0); }
      93% { opacity: 0; transform: translateY(4px); }
      100% { opacity: 0; transform: translateY(-8px); }
    }
    .stat-num { animation: numPop 12s ease-out infinite; }
  `;

  const fontText =
    'GITHUB STATS Sample data ' +
    metrics.map((m) => `${m.label} ${m.value}`).join(' ');

  return wrapSvg({
    width,
    height,
    label: 'GitHub Stats',
    theme,
    fontText,
    extraCss,
    body: `
      <rect x="28" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="48" y="35" font-size="15" font-weight="700" fill="${theme.text}">GITHUB STATS</text>
      ${sampleBadge}
      <line x1="36" y1="${baseY}" x2="594" y2="${baseY}" stroke="${theme.border}" stroke-width="1"/>
      ${towersSvg}
    `,
  });
}

/**
 * 5. Languages Card (630 x 320, half width) - 10x10 grid where each square is 1%, with legend
 */
export async function renderLanguagesCard(data, theme) {
  const width = 630;
  const height = 320;
  const rawLangs = data.languages?.length ? data.languages : [];

  // Take top 4 + Other so we have at most 5 distinct segments summing to 100 squares
  const top = rawLangs.slice(0, 4);
  const restPct = rawLangs.slice(4).reduce((s, l) => s + (l.percent || 0), 0);
  const segments = top.map((l) => ({ name: l.name, percent: l.percent || 0 }));
  if (restPct > 0.5) {
    segments.push({ name: 'Other', percent: restPct });
  }

  // Allocate exactly 100 integer squares using largest remainder
  const totalPct = segments.reduce((s, l) => s + l.percent, 0) || 1;
  const exact = segments.map((l) => (l.percent / totalPct) * 100);
  const counts = exact.map((v) => Math.floor(v));
  let rem = 100 - counts.reduce((s, c) => s + c, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - counts[i] }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < rem && k < order.length; k++) {
    counts[order[k].i]++;
  }

  const palette = [
    theme.squares[4],
    theme.squares[3],
    theme.squares[2],
    theme.squares[1],
    theme.secondary,
  ];

  const flatColors = [];
  segments.forEach((seg, idx) => {
    const color = palette[idx % palette.length];
    for (let k = 0; k < counts[idx]; k++) {
      flatColors.push(color);
    }
  });
  while (flatColors.length < 100) flatColors.push(theme.squares[0]);

  const gridX = 32;
  const gridY = 62;
  const sq = 19;
  const step = 23;

  const gridRects = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const idx = r * 10 + c;
      const x = gridX + c * step;
      const y = gridY + r * step;
      const delay = (idx * 0.018).toFixed(3);
      gridRects.push(
        `<rect class="sq lang-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.5" fill="${flatColors[idx]}" style="animation-delay:${delay}s"/>`
      );
    }
  }

  const legendX = 292;
  const legendY = 82;
  const legendSvg = segments
    .map((seg, idx) => {
      const y = legendY + idx * 42;
      const color = palette[idx % palette.length];
      const pctLabel = `${counts[idx]}%`;
      const delay = (0.3 + idx * 0.15).toFixed(2);
      return `
      <g class="legend-row" style="animation-delay:${delay}s">
        <rect x="${legendX}" y="${y - 12}" width="16" height="16" rx="3.5" fill="${color}"/>
        <text x="${legendX + 26}" y="${y + 1}" font-size="14" font-weight="700" fill="${theme.text}">${esc(seg.name)}</text>
        <text x="594" y="${y + 1}" font-size="14" font-weight="400" fill="${theme.secondary}" text-anchor="end">${pctLabel}</text>
      </g>`;
    })
    .join('\n');

  const sampleBadge = data.isSample
    ? `<rect x="498" y="20" width="104" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
       <text x="550" y="35" font-size="11" font-weight="700" fill="${theme.secondary}" text-anchor="middle">Sample data</text>`
    : '';

  const extraCss = `
    @keyframes langPop {
      0% { opacity: 0; transform: scale(0.25); }
      6% { opacity: 1; transform: scale(1.1); }
      10% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      93% { opacity: 0; transform: scale(0.35); }
      100% { opacity: 0; transform: scale(0.25); }
    }
    .lang-sq { animation: langPop 12s ease-out infinite; }
    @keyframes legendFade {
      0% { opacity: 0; transform: translateX(8px); }
      8% { opacity: 1; transform: translateX(0); }
      86% { opacity: 1; transform: translateX(0); }
      93% { opacity: 0; transform: translateX(8px); }
      100% { opacity: 0; transform: translateX(8px); }
    }
    .legend-row { animation: legendFade 12s ease-out infinite; }
  `;

  const fontText =
    'LANGUAGES Sample data 1% = 1 square ' +
    segments.map((s, i) => `${s.name} ${counts[i]}%`).join(' ');

  return wrapSvg({
    width,
    height,
    label: 'Languages',
    theme,
    fontText,
    extraCss,
    body: `
      <rect x="28" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="48" y="35" font-size="15" font-weight="700" fill="${theme.text}">LANGUAGES</text>
      ${sampleBadge}
      ${gridRects.join('\n      ')}
      ${legendSvg}
    `,
  });
}

/**
 * 6. Streak Card (1280 x 250) - full year graph + longest streak highlight + stats
 */
export async function renderStreakCard(data, theme) {
  const width = 1280;
  const height = 250;
  const streaks = computeStreaks(data.calendar);
  const weeks = (data.calendar?.weeks ?? []).slice(-53);

  const graphX = 32;
  const graphY = 74;
  const sq = 12;
  const step = 15; // 53 * 15 = 795

  // Order longest streak dates chronologically for sequential highlight
  const longestOrdered = Array.from(streaks.longestDates).sort();
  const longestRank = new Map(longestOrdered.map((d, i) => [d, i]));

  const graphRects = [];
  weeks.forEach((week, wIdx) => {
    (week.contributionDays ?? []).forEach((day, dIdx) => {
      const x = graphX + wIdx * step;
      const y = graphY + dIdx * step;
      const lvl = levelToIndex(day.contributionLevel);
      const fill = theme.squares[lvl];
      const rank = longestRank.get(day.date);

      if (rank !== undefined) {
        const delay = (0.8 + rank * 0.08).toFixed(2);
        graphRects.push(
          `<rect class="sq streak-day" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${theme.squares[4]}" style="--base:${fill};--hi:${theme.squares[4]};--ring:${theme.text};animation-delay:${delay}s"/>`
        );
      } else {
        const delay = ((wIdx / 53) * 0.7).toFixed(2);
        graphRects.push(
          `<rect class="sq cal-day" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }
    });
  });

  const statsX = 864;
  const totalRange =
    streaks.rangeStart && streaks.rangeEnd
      ? `${formatDateShort(streaks.rangeStart)} - ${formatDateShort(streaks.rangeEnd)}`
      : 'Past year';
  const curRange =
    streaks.currentStart && streaks.currentEnd
      ? `${formatDateShort(streaks.currentStart)} - ${formatDateShort(streaks.currentEnd)}`
      : 'No active streak';
  const longRange =
    streaks.longestStart && streaks.longestEnd
      ? `${formatDateShort(streaks.longestStart)} - ${formatDateShort(streaks.longestEnd)}`
      : 'N/A';

  const statItems = [
    { label: 'Total Contributions', value: `${streaks.total}`, sub: totalRange },
    { label: 'Current Streak', value: `${streaks.currentStreak} days`, sub: curRange },
    { label: 'Longest Streak', value: `${streaks.longestStreak} days`, sub: longRange },
  ];

  const statsSvg = statItems
    .map((item, idx) => {
      const y = 74 + idx * 54;
      return `
      <g transform="translate(${statsX}, ${y})">
        <rect x="0" y="2" width="10" height="10" rx="2" fill="${theme.squares[3]}"/>
        <text x="20" y="12" font-size="13" font-weight="400" fill="${theme.secondary}">${esc(item.label)}</text>
        <text x="384" y="12" font-size="18" font-weight="700" fill="${theme.text}" text-anchor="end">${esc(item.value)}</text>
        <text x="384" y="30" font-size="11" font-weight="400" fill="${theme.secondary}" text-anchor="end">${esc(item.sub)}</text>
      </g>`;
    })
    .join('\n');

  const sampleBadge = data.isSample
    ? `<rect x="1144" y="20" width="104" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
       <text x="1196" y="35" font-size="11" font-weight="700" fill="${theme.secondary}" text-anchor="middle">Sample data</text>`
    : '';

  const extraCss = `
    @keyframes calPop {
      0% { opacity: 0; transform: scale(0.4); }
      7% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      93% { opacity: 0; transform: scale(0.4); }
      100% { opacity: 0; transform: scale(0.4); }
    }
    .cal-day { animation: calPop 12s ease-out infinite; }
    @keyframes streakLit {
      0% { fill: var(--base); opacity: 0.4; transform: scale(0.6); }
      8% { fill: var(--hi); opacity: 1; transform: scale(1.22); }
      14% { fill: var(--hi); opacity: 1; transform: scale(1); }
      86% { fill: var(--hi); opacity: 1; transform: scale(1); }
      93% { fill: var(--base); opacity: 0.4; transform: scale(0.6); }
      100% { fill: var(--base); opacity: 0.4; transform: scale(0.6); }
    }
    .streak-day { animation: streakLit 12s ease-out infinite; }
  `;

  const fontText =
    'CONTRIBUTION STREAK Sample data ' +
    statItems.map((i) => `${i.label} ${i.value} ${i.sub}`).join(' ');

  return wrapSvg({
    width,
    height,
    label: 'Contribution Streak',
    theme,
    fontText,
    extraCss,
    body: `
      <rect x="32" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="54" y="35" font-size="15" font-weight="700" fill="${theme.text}">CONTRIBUTION STREAK</text>
      ${sampleBadge}
      ${graphRects.join('\n      ')}
      <line x1="844" y1="64" x2="844" y2="218" stroke="${theme.border}" stroke-width="1"/>
      ${statsSvg}
    `,
  });
}

/**
 * 7a. Projects Heading Card (1280 x 72)
 */
export async function renderProjectsHeadingCard(theme) {
  const width = 1280;
  const height = 72;

  const squares = [];
  for (let i = 0; i < 6; i++) {
    const shade = theme.squares[Math.min(4, (i % 4) + 1)];
    const delay = (i * 0.12).toFixed(2);
    squares.push(
      `<rect class="sq h-sq" x="${1128 + i * 20}" y="29" width="14" height="14" rx="3" fill="${shade}" style="animation-delay:${delay}s"/>`
    );
  }

  const extraCss = `
    @keyframes hPop {
      0% { opacity: 0; transform: scale(0.3); }
      8% { opacity: 1; transform: scale(1.1); }
      12% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      93% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
    .h-sq { animation: hPop 12s ease-out infinite; }
  `;

  return wrapSvg({
    width,
    height,
    label: 'Projects',
    theme,
    fontText: 'PROJECTS Selected repositories',
    extraCss,
    body: `
      <rect x="32" y="29" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
      <text x="58" y="42" font-size="16" font-weight="700" fill="${theme.text}">PROJECTS</text>
      <text x="164" y="41" font-size="13" font-weight="400" fill="${theme.secondary}">Selected repositories</text>
      ${squares.join('\n      ')}
    `,
  });
}

/**
 * 7b. Individual Project Card (630 x 195, half width)
 */
export async function renderProjectCard(project, index, theme) {
  const width = 630;
  const height = 195;
  const descLines = wrapLines(project.description, 56, 2);

  // Corner 3x3 square motif
  const motif = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const shade = theme.squares[(r + c) % 4 + 1];
      const delay = ((index * 0.15) + (r + c) * 0.08).toFixed(2);
      motif.push(
        `<rect class="sq p-sq" x="${556 + c * 15}" y="${22 + r * 15}" width="11" height="11" rx="2.5" fill="${shade}" style="animation-delay:${delay}s"/>`
      );
    }
  }

  const descSvg = descLines
    .map(
      (line, i) =>
        `<text x="28" y="${78 + i * 22}" font-size="14" font-weight="400" fill="${theme.secondary}">${esc(line)}</text>`
    )
    .join('\n  ');

  // Tags
  let tagX = 160;
  const tagsSvg = (project.tags || [])
    .slice(0, 3)
    .map((tag, i) => {
      const w = tag.length * 8 + 20;
      const x = tagX;
      tagX += w + 8;
      const delay = (0.3 + i * 0.1).toFixed(2);
      return `
      <g class="sq tag-pill" style="animation-delay:${delay}s">
        <rect x="${x}" y="142" width="${w}" height="24" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${x + w / 2}" y="158" font-size="12" font-weight="400" fill="${theme.text}" text-anchor="middle">${esc(tag)}</text>
      </g>`;
    })
    .join('\n');

  const extraCss = `
    @keyframes pPop {
      0% { opacity: 0; transform: scale(0.3); }
      8% { opacity: 1; transform: scale(1.1); }
      12% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      93% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
    .p-sq, .tag-pill { animation: pPop 12s ease-out infinite; }
  `;

  const fontText = `${project.name} ${project.description} ${project.language} ${(project.tags || []).join(' ')}`;

  return wrapSvg({
    width,
    height,
    label: `Project: ${project.name}`,
    theme,
    fontText,
    extraCss,
    body: `
      <rect x="28" y="28" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
      <text x="52" y="41" font-size="18" font-weight="700" fill="${theme.text}">${esc(project.name)}</text>
      ${motif.join('\n      ')}
      ${descSvg}
      <rect x="28" y="148" width="12" height="12" rx="2.5" fill="${theme.squares[4]}"/>
      <text x="48" y="159" font-size="13" font-weight="700" fill="${theme.text}">${esc(project.language)}</text>
      ${tagsSvg}
    `,
  });
}

/**
 * 8. Link Button Card (305 x 100, quarter width)
 */
export async function renderLinkCard(link, index, theme) {
  const width = 305;
  const height = 100;
  const iconSvg = getIconSvg(link.icon, theme.squares[3], 26);

  const squares = [];
  for (let i = 0; i < 4; i++) {
    const delay = (index * 0.12 + i * 0.08).toFixed(2);
    squares.push(
      `<rect class="sq l-sq" x="${268}" y="${22 + i * 15}" width="11" height="11" rx="2.5" fill="${theme.squares[i + 1]}" style="animation-delay:${delay}s"/>`
    );
  }

  const extraCss = `
    @keyframes lPop {
      0% { opacity: 0; transform: scale(0.3); }
      8% { opacity: 1; transform: scale(1.1); }
      12% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      93% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
    .l-sq { animation: lPop 12s ease-out infinite; }
  `;

  const fontText = `${link.label} ${link.handle}`;

  return wrapSvg({
    width,
    height,
    label: `${link.label}: ${link.handle}`,
    theme,
    fontText,
    extraCss,
    body: `
      <rect x="20" y="22" width="56" height="56" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <g transform="translate(35, 37)">
        ${iconSvg}
      </g>
      <text x="90" y="45" font-size="16" font-weight="700" fill="${theme.text}">${esc(link.label)}</text>
      <text x="90" y="67" font-size="12" font-weight="400" fill="${theme.secondary}">${esc(link.handle)}</text>
      ${squares.join('\n      ')}
    `,
  });
}

/**
 * 9. Footer Card (1280 x 88) - git push origin main + progress bar + Everything up-to-date
 */
export async function renderFooterCard(theme) {
  const width = 1280;
  const height = 88;
  const barCount = 26;
  const barStartX = 295;
  const barStep = 24;

  const barRects = [];
  for (let i = 0; i < barCount; i++) {
    const x = barStartX + i * barStep;
    const shade = theme.squares[Math.min(4, 1 + Math.floor((i / barCount) * 4))];
    const delay = (i * 0.06).toFixed(2);
    barRects.push(
      `<rect class="sq f-sq" x="${x}" y="35" width="18" height="18" rx="3.5" fill="${shade}" style="animation-delay:${delay}s"/>`
    );
  }

  const extraCss = `
    @keyframes fPop {
      0% { opacity: 0.18; transform: scale(0.7); }
      7% { opacity: 1; transform: scale(1.1); }
      11% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      93% { opacity: 0.18; transform: scale(0.7); }
      100% { opacity: 0.18; transform: scale(0.7); }
    }
    .f-sq { animation: fPop 12s ease-out infinite; }
    @keyframes donePop {
      0%, 14% { opacity: 0; transform: translateX(-6px); }
      20%, 86% { opacity: 1; transform: translateX(0); }
      93%, 100% { opacity: 0; transform: translateX(6px); }
    }
    .done-text { animation: donePop 12s ease-out infinite; }
  `;

  return wrapSvg({
    width,
    height,
    label: 'git push origin main - Everything up-to-date',
    theme,
    fontText: '$ git push origin main Everything up-to-date',
    extraCss,
    body: `
      <rect x="32" y="37" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
      <text x="58" y="49" font-size="15" font-weight="700" fill="${theme.text}">$ git push origin main</text>
      ${barRects.join('\n      ')}
      <text class="done-text" x="1248" y="49" font-size="15" font-weight="700" fill="${theme.squares[3]}" text-anchor="end">Everything up-to-date</text>
    `,
  });
}
