import sharp from 'sharp';

/**
 * Generates a 7-shade ramp from the theme's accent palette.
 * In light mode: index 0 = lightest (highlights/skin), index 6 = darkest (hair/shadows).
 * In dark mode: flipped so index 0 = brightest/lightest accent (highlights/skin), index 6 = darkest (hair/shadows),
 * ensuring the portrait always reads naturally as a face rather than an inverted negative.
 */
function buildSevenShades(theme, mode) {
  const s = theme.squares; // [empty, l1, l2, l3, l4]
  if (mode === 'light') {
    return [
      '#FCE8E4',
      s[1], // #F7C6BF
      s[2], // #F08A80
      '#E8504A',
      s[3], // #E1141A
      s[4], // #9A0B10
      '#5C0508',
    ];
  }
  // Dark mode: brightest skin highlights -> darkest hair shadows
  return [
    '#FF9E9F',
    s[4], // #FF5A5E
    s[3], // #E1141A
    '#BA1117',
    s[2], // #9A1218
    s[1], // #5A0D12
    '#360709',
  ];
}

/**
 * Reads the avatar image, crops to the face region, downsamples to 40x40,
 * and returns a 40x40 array of { isEmpty, shadeIndex }.
 */
export async function buildAvatarGrid(avatarPath) {
  const img = sharp(avatarPath);
  const meta = await img.metadata();
  const w = meta.width || 1254;
  const h = meta.height || 1254;

  // Crop tightly to the head/face region
  const cropLeft = Math.round(w * 0.13);
  const cropTop = Math.round(h * 0.01);
  const cropSize = Math.round(Math.min(w * 0.74, h * 0.74));

  const { data } = await img
    .extract({ left: cropLeft, top: cropTop, width: cropSize, height: cropSize })
    .resize(40, 40, { kernel: 'lanczos3' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const grid = [];
  for (let y = 0; y < 40; y++) {
    const row = [];
    for (let x = 0; x < 40; x++) {
      const idx = (y * 40 + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      // Plain white or transparent background -> empty square
      const isWhiteBg = a < 40 || (r > 238 && g > 238 && b > 238);
      if (isWhiteBg) {
        row.push({ isEmpty: true, shadeIndex: 0 });
        continue;
      }

      // Perceived luminance (0 = black, 255 = white)
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Map bright (lum ~240) -> 0, dark (lum ~15) -> 6
      const norm = Math.max(0, Math.min(1, (235 - lum) / 215));
      const shadeIndex = Math.min(6, Math.floor(norm * 7));
      row.push({ isEmpty: false, shadeIndex });
    }
    grid.push(row);
  }
  return grid;
}

export function getAvatarShades(theme, mode) {
  return buildSevenShades(theme, mode);
}
