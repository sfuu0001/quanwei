/**
 * Apply frosted-glass classes to real <button> / <motion.button> opening tags only.
 *
 * Why a parser instead of a regex: className values here are often conditional
 * (`${ ... }` inside a template literal), and the same classes appear on non-button
 * elements. A naive text replace would also hit those. This scanner walks the JSX,
 * finds actual button opening tags (balanced braces, quotes, template literals),
 * and rewrites only that element's className attribute.
 *
 * Excluded: LeftVerticalDock.tsx (explicitly out of scope per user).
 * Skipped automatically: buttons with no className; reports them for manual review.
 *
 * Usage: node apply-glass.mjs <componentsDir> [--dry]
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const dry = process.argv.includes('--dry');
const EXCLUDE = /LeftVerticalDock/;

/**
 * Classes that create the frosted-glass look.
 * `!` (important) is required: existing buttons carry solid bg-* and border-*
 * utilities that come LATER in the CSS rule order, so a plain bg-white/70 would
 * be overridden and the glass would be invisible. Important only forces the
 * background, border and blur — text colours are deliberately left alone so
 * labels on dark buttons stay readable.
 */
const GLASS = ['bg-white/70!', 'backdrop-blur-xl!', 'border!', 'border-white/60!'];

function findClassNameInTag(tag) {
  // returns {start, end, quote, value} of the className VALUE inside an opening tag
  const idx = tag.search(/\bclassName\s*=\s*/);
  if (idx < 0) return null;
  let i = idx + tag.slice(idx).match(/\bclassName\s*=\s*/)[0].length;
  const q = tag[i];
  if (q === '"' || q === "'") {
    const end = tag.indexOf(q, i + 1);
    if (end < 0) return null;
    return { start: i + 1, end, quote: q, tmpl: false, value: tag.slice(i + 1, end) };
  }
  if (q === '{') {
    // find matching close brace
    let depth = 0;
    let j = i;
    for (; j < tag.length; j++) {
      const c = tag[j];
      if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    const inner = tag.slice(i + 1, j).trim();
    const m = inner.match(/^`([\s\S]*)`$/);
    if (m) return { start: i + 2, end: j - 1, quote: '`', tmpl: true, value: m[1] };
    const m2 = inner.match(/^"([\s\S]*)"$/);
    if (m2) return { start: i + 2, end: j - 1, quote: '"', tmpl: false, value: m2[1] };
    return null; // complex expression, skip
  }
  return null;
}

function processFile(path, name) {
  const src = readFileSync(path, 'utf8');
  const edits = [];
  const skipped = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt < 0) break;

    // is this a button opening tag?
    const isBtn = /^<button\b/.test(src.slice(lt)) || /^<motion\.button\b/.test(src.slice(lt));
    if (!isBtn) {
      i = lt + 1;
      continue;
    }

    // scan to the end of the opening tag, respecting quotes/braces/templates
    let j = lt;
    let brace = 0;
    let quote = null;
    let tmpl = false;
    for (; j < n; j++) {
      const c = src[j];
      if (tmpl) {
        if (c === '\\') { j++; continue; }
        if (c === '`') tmpl = false;
        continue;
      }
      if (quote) {
        if (c === '\\') { j++; continue; }
        if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'") { quote = c; continue; }
      if (c === '`') { tmpl = true; continue; }
      if (c === '{') { brace++; continue; }
      if (c === '}') { brace--; continue; }
      if (c === '>' && brace === 0) break;
    }
    const tag = src.slice(lt, j + 1);

    // self-closing / void check not needed for <button ...>
    const cn = findClassNameInTag(tag);
    if (!cn) {
      skipped.push({ line: src.slice(0, lt).split('\n').length, reason: 'no simple className' });
      i = j + 1;
      continue;
    }

    // already glass?
    if (GLASS[0] && cn.value.includes(GLASS[0])) {
      i = j + 1;
      continue;
    }

    // Compose the new value: keep author classes, ensure glass utilities present.
    let value = cn.value;
    const additions = GLASS.filter((g) => !new RegExp(`(^|\\s)${g.replace(/[/.]/g, '\\$&')}(\\s|$)`).test(value));
    if (!additions.length) {
      i = j + 1;
      continue;
    }

    // insert at the very start of the class list so per-state bg-* still win
    const newValue = additions.join(' ') + ' ' + value;
    edits.push({
      absStart: lt + cn.start,
      absEnd: lt + cn.end,
      before: value,
      after: newValue,
      line: src.slice(0, lt).split('\n').length,
    });
    i = j + 1;
  }

  if (!edits.length) return { name, edits: [], skipped, changed: false };

  // apply right-to-left so offsets stay valid
  let out = src;
  for (const e of [...edits].sort((a, b) => b.absStart - a.absStart)) {
    out = out.slice(0, e.absStart) + e.after + out.slice(e.absEnd);
  }
  if (!dry) writeFileSync(path, out, 'utf8');
  return { name, edits, skipped, changed: true };
}

const files = readdirSync(dir).filter((f) => f.endsWith('.tsx') && !EXCLUDE.test(f));
let totalEdits = 0;
for (const f of files) {
  const r = processFile(join(dir, f), f);
  if (r.edits.length) {
    console.log(`\n=== ${f}: ${r.edits.length} button(s) glassed ===`);
    r.edits.forEach((e) => console.log(`  L${e.line}`));
    totalEdits += r.edits.length;
  }
  if (r.skipped.length) {
    console.log(`--- ${f}: ${r.skipped.length} skipped (manual review) ---`);
    r.skipped.forEach((s) => console.log(`  L${s.line}: ${s.reason}`));
  }
}
console.log(`\nTOTAL buttons glassed: ${totalEdits}${dry ? '  (DRY RUN, nothing written)' : ''}`);
