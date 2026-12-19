import * as simpleIcons from 'simple-icons';

const bySlug = new Map();
for (const value of Object.values(simpleIcons)) {
  if (value && typeof value === 'object' && value.slug && value.path) {
    bySlug.set(value.slug.toLowerCase(), value);
  }
}

const CUSTOM_LINE_ICONS = {
  openai: `
    <g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3.2c1.9 0 3.5 1.1 4.2 2.7a4.6 4.6 0 0 1 4.1 6.4 4.6 4.6 0 0 1-2.1 6.2 4.6 4.6 0 0 1-6.2 2.3 4.6 4.6 0 0 1-6.2-2.3 4.6 4.6 0 0 1-2.1-6.2A4.6 4.6 0 0 1 7.8 5.9C8.5 4.3 10.1 3.2 12 3.2Z"/>
      <polygon points="12,8.2 15.3,10.1 15.3,13.9 12,15.8 8.7,13.9 8.7,10.1"/>
      <line x1="12" y1="3.4" x2="12" y2="8.2"/>
      <line x1="19.4" y1="7.7" x2="15.3" y2="10.1"/>
      <line x1="19.4" y1="16.3" x2="15.3" y2="13.9"/>
      <line x1="12" y1="20.6" x2="12" y2="15.8"/>
      <line x1="4.6" y1="16.3" x2="8.7" y2="13.9"/>
      <line x1="4.6" y1="7.7" x2="8.7" y2="10.1"/>
    </g>
  `,
  java: `
    <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 11h11v4a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/>
      <path d="M16 12h1.5a2.5 2.5 0 0 1 0 5H16"/>
      <path d="M8 4c-1 1.3 1 2 0 3.5M12 4c-1 1.3 1 2 0 3.5"/>
      <line x1="4" y1="21" x2="17" y2="21"/>
    </g>
  `,
  csharp: `
    <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/>
      <line x1="10" y1="8.5" x2="9" y2="15.5"/>
      <line x1="14.5" y1="8.5" x2="13.5" y2="15.5"/>
      <line x1="7.8" y1="10.8" x2="16.3" y2="10.8"/>
      <line x1="7.5" y1="13.3" x2="16" y2="13.3"/>
    </g>
  `,
  linkedin: `
    <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="4"/>
      <line x1="8" y1="10.5" x2="8" y2="16.5"/>
      <circle cx="8" cy="7.5" r="0.6" fill="currentColor"/>
      <path d="M12 16.5v-4.2a2.3 2.3 0 0 1 4.6 0v4.2"/>
      <line x1="12" y1="10.5" x2="12" y2="16.5"/>
    </g>
  `,
  fallback: `
    <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="4" y="4" width="16" height="16" rx="3"/>
      <rect x="9" y="9" width="6" height="6" rx="1"/>
    </g>
  `,
};

/**
 * Returns an SVG <g> or <path> element scaled to 24x24 viewBox for the given icon slug.
 */
export function getIconSvg(slug, color, size = 24) {
  const key = (slug || '').toLowerCase();
  const si = bySlug.get(key);
  const scale = size / 24;

  if (si) {
    return `<g transform="scale(${scale})" fill="${color}"><path d="${si.path}"/></g>`;
  }

  const custom = CUSTOM_LINE_ICONS[key] || CUSTOM_LINE_ICONS.fallback;
  return `<g transform="scale(${scale})" style="color:${color}">${custom}</g>`;
}
