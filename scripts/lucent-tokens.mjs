// Builds src/lucent/tokens.css from the Lucent design system's tokens.json.
// The Lucent artifact generates tokens.css in its own page and doesn't publish it, so we do it here.
// Fails when bundle.css uses a custom property that nothing defines.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tokens = JSON.parse(readFileSync(root + 'vendor/lucent/tokens.json', 'utf8'));
const bundle = readFileSync(root + 'src/lucent/bundle.css', 'utf8');

const themes = tokens.color.themes.map((t) => t.id);
const first = themes[0];
const isDark = (id) => id.startsWith('dark');

// "{other-token}" aliases become var() references.
const value = (v) => (typeof v === 'string' ? v.replace(/^\{([A-Za-z0-9_.-]+)\}$/, 'var(--$1)') : String(v));
const themed = (v, theme) => (v && typeof v === 'object' ? v[theme] ?? v[first] : theme === first ? v : v);

const themedFamilies = ['color', 'shadow'];
const plainFamilies = Object.keys(tokens).filter(
  (k) => !themedFamilies.includes(k) && k !== 'type' && tokens[k] && Array.isArray(tokens[k].tokens),
);

const defined = new Set();
const lines = [`/* Lucent — generated from vendor/lucent/tokens.json by scripts/lucent-tokens.mjs. Do not edit. */`];

for (const theme of themes) {
  const sel = theme === first ? `:root, [data-theme="${theme}"]` : `[data-theme="${theme}"]`;
  lines.push(`${sel} {`, `  color-scheme: ${isDark(theme) ? 'dark' : 'light'};`);
  for (const fam of themedFamilies) {
    for (const t of tokens[fam]?.tokens ?? []) {
      lines.push(`  --${t.name}: ${value(themed(t.value, theme))};`);
      defined.add(t.name);
    }
  }
  lines.push('}');
}

lines.push(':root {');
for (const fam of plainFamilies) {
  for (const t of tokens[fam].tokens) {
    lines.push(`  --${t.name}: ${value(t.value)};`);
    defined.add(t.name);
  }
}
for (const [key, stack] of Object.entries(tokens.type.families)) {
  lines.push(`  --font-${key}: ${stack};`);
  defined.add(`font-${key}`);
}
lines.push('}');

// Text styles as utility classes: .t-mac-body, .t-figure-hero, …
for (const group of tokens.type.groups) {
  for (const s of group.styles) {
    const fam = s.family ?? group.family;
    const parts = [
      `font-family: var(--font-${fam})`,
      `font-size: ${s.fontSize}`,
      `line-height: ${s.lineHeight}`,
      `font-weight: ${s.fontWeight}`,
    ];
    if (s.letterSpacing) parts.push(`letter-spacing: ${s.letterSpacing}`);
    if (s.fontVariantNumeric) parts.push(`font-variant-numeric: ${s.fontVariantNumeric}`);
    lines.push(`.t-${s.name} { ${parts.join('; ')}; }`);
  }
}

// Every var() in bundle.css must resolve: a token, a property bundle.css defines itself,
// a fallback, or one of the runtime/inline properties Lucent documents.
const runtime = new Set(['c', 'lc-px', 'lc-py', 'lc-refract-filter', 'lc-edge-h', 'lc-hero-h', 'lc-table-h', 'lc-fill']);
const ownProps = new Set([...bundle.matchAll(/(--[A-Za-z0-9-]+)\s*:/g)].map((m) => m[1].slice(2)));
const missing = [];
for (const m of bundle.matchAll(/var\(--([A-Za-z0-9-]+)\s*(,)?/g)) {
  const [, name, hasFallback] = m;
  if (defined.has(name) || ownProps.has(name) || runtime.has(name) || hasFallback) continue;
  missing.push(name);
}

writeFileSync(root + 'src/lucent/tokens.css', lines.join('\n') + '\n');
if (missing.length) {
  console.error(`lucent-tokens: bundle.css uses undefined properties: ${[...new Set(missing)].join(', ')}`);
  process.exit(1);
}
console.log(`lucent-tokens: wrote src/lucent/tokens.css (${defined.size} tokens, ${themes.length} themes)`);
