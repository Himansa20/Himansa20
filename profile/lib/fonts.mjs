import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const FONT_400_PATH = path.join(
  rootDir,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_700_PATH = path.join(
  rootDir,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

let font400Buffer = null;
let font700Buffer = null;

async function loadFonts() {
  if (!font400Buffer) {
    font400Buffer = await fs.readFile(FONT_400_PATH);
  }
  if (!font700Buffer) {
    font700Buffer = await fs.readFile(FONT_700_PATH);
  }
}

/**
 * Generates @font-face CSS rules with JetBrains Mono (400 & 700)
 * subsetted to only the characters present in `text`.
 */
export async function buildFontFaceCss(text) {
  await loadFonts();
  const uniqueChars = Array.from(new Set(text + ' 0123456789.-')).join('');

  const [sub400, sub700] = await Promise.all([
    subsetFont(font400Buffer, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(font700Buffer, uniqueChars, { targetFormat: 'woff2' }),
  ]);

  const b64_400 = Buffer.from(sub400).toString('base64');
  const b64_700 = Buffer.from(sub700).toString('base64');

  return `
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 400;
      src: url(data:font/woff2;base64,${b64_400}) format('woff2');
    }
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 700;
      src: url(data:font/woff2;base64,${b64_700}) format('woff2');
    }
  `;
}
