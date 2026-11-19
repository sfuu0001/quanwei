/**
 * Extract every <button>/<motion.button> className in src/components, excluding
 * LeftVerticalDock (explicitly out of scope), so glass styling can be applied
 * deliberately rather than by blind regex.
 *
 * Usage: node extract-buttons.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || 'src/components';
const EXCLUDE = /LeftVerticalDock/;

const files = readdirSync(dir).filter((f) => f.endsWith('.tsx') && !EXCLUDE.test(f));

let total = 0;
for (const f of files) {
  const src = readFileSync(join(dir, f), 'utf8');
  const lines = src.split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    if (/<button|<motion\.button/.test(line) || /<motion\.button/.test(lines[i - 1] || '')) {
      // gather the className attribute, which may span lines
      let chunk = '';
      for (let k = i; k < Math.min(i + 14, lines.length); k++) {
        chunk += lines[k] + '\n';
        if (/className=/.test(chunk) && /(className=\{`[^`]*`\}|className="[^"]*")/s.test(chunk)) break;
      }
      const m = chunk.match(/className=\{`([\s\S]*?)`\}|className="([^"]*)"/);
      if (m) {
        const raw = (m[1] ?? m[2] ?? '').replace(/\s+/g, ' ').trim();
        hits.push({ line: i + 1, cls: raw.slice(0, 200) });
      }
    }
  });
  if (hits.length) {
    console.log(`\n===== ${f}  (${hits.length} buttons) =====`);
    hits.forEach((h) => console.log(`  L${h.line}: ${h.cls}`));
    total += hits.length;
  }
}
console.log(`\nTOTAL buttons in scope: ${total}`);
