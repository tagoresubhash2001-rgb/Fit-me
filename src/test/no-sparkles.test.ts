import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Owner rule: never sparkle or star icons or characters anywhere (app, website, admin, functions, translations,
 * public files). Scans the source trees for forbidden lucide icon names and sparkle/star characters.
 */
const ROOT = join(__dirname, '..', '..');
const DIRS = ['src', 'public', 'functions/src', 'docs/store'];
const SKIP = /node_modules|\.test\.|\.(png|jpe?g|webp|avif|ico|woff2?|ttf|apk|webm|gz)$/;
const ICONS = /\b(Sparkles|Sparkle|WandSparkles|Wand2|StarHalf|StarOff|Stars|BadgeStar|MessageSquareStar)\b|\bStar\b(?=[\s,}])/;
// ✨ ★ ☆ ⭐ 🌟 🌠 ✩ ✪ ✫ ✬ ✭ ✮ ✯ ✰ ✴ ✵ ✶ ✷ ✸ ✹ ✺ ❇ ❈ ❉ ❊ ⋆
const CHARS = /[✨★☆⭐✩-✰✴-✺❇-❊⋆]|\u{1F31F}|\u{1F320}/u;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (SKIP.test(p)) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

describe('no sparkle or star icons', () => {
  it('none in source, translations, public files or store docs', () => {
    const bad: string[] = [];
    for (const d of DIRS) {
      for (const f of walk(join(ROOT, d))) {
        const text = readFileSync(f, 'utf8');
        text.split('\n').forEach((line, i) => {
          const isCode = /\.(tsx?|jsx?|mjs|cjs)$/.test(f);
          if ((isCode && /lucide-react|icon/i.test(text) && ICONS.test(line) && /lucide|icon|<|import/.test(line)) || CHARS.test(line)) bad.push(`${relative(ROOT, f)}:${i + 1}`);
        });
      }
    }
    expect(bad).toEqual([]);
  });
});
