/**
 * 按钮设计审计：平衡解析 console 目录内全部 <button> 开标签，提取尺寸规格与状态覆盖
 * 用法: node .workbuddy-tools/button-audit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'src/components/merchant/console';

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(p)) out.push(p);
  }
  return out;
}

const rows = [];
for (const f of walk(ROOT)) {
  const s = fs.readFileSync(f, 'utf8');
  let i = 0;
  while ((i = s.indexOf('<button', i)) >= 0) {
    let j = i + 7;
    let depth = 0;
    let inStr = null;
    let out = '';
    for (; j < s.length; j++) {
      const c = s[j];
      if (inStr) {
        if (c === inStr && s[j - 1] !== '\\') inStr = null;
        out += c;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') { inStr = c; out += c; continue; }
      if (c === '{') { depth++; out += c; continue; }
      if (c === '}') { depth--; out += c; continue; }
      if (c === '>' && depth === 0) break;
      out += c;
    }
    const line = s.slice(0, i).split('\n').length;
    const get = (re) => { const m = out.match(re); return m ? m[1] : null; };
    const radiusAll = [...out.matchAll(/rounded-(\[[0-9a-z]+\]|(?:[a-z]+:)?[a-z0-9]+)/g)].map((m) => m[1]);
    rows.push({
      file: path.basename(f),
      line,
      h: get(/\bh-(\[[0-9a-z.]+\]|[0-9.]+)/),
      px: get(/\bpx-(\[[0-9a-z.]+\]|[0-9.]+)/),
      py: get(/\bpy-(\[[0-9a-z.]+\]|[0-9.]+)/),
      radius: radiusAll.join(','),
      font: get(/\btext-\[([0-9.]+)px\]/) || get(/\btext-(xs|sm|base|lg)/),
      weight: get(/\bfont-(bold|semibold|medium|normal)/),
      hover: /hover:/.test(out),
      active: /active:/.test(out),
      disabled: /disabled:/.test(out),
      focus: /focus/.test(out),
      transition: /transition/.test(out),
      width: /\bw-full\b/.test(out) ? 'full' : get(/\bw-(\[[0-9a-z.]+\]|[0-9.]+)/) || '-',
      iconOnly: /(material-symbols-outlined|className="w-\d h-\d")/.test(out) ? '?' : '-',
    });
    i = j;
  }
}

const pad = (v, n) => String(v === null || v === undefined ? '-' : v).padEnd(n);
console.log(pad('file', 32) + pad('ln', 5) + pad('h', 7) + pad('px', 6) + pad('py', 6) + pad('radius', 12) + pad('font', 6) + pad('wt', 9) + pad('w', 6) + 'hover/act/dis/foc/trans');
for (const r of rows) {
  console.log(
    pad(r.file, 32) + pad(r.line, 5) + pad(r.h, 7) + pad(r.px, 6) + pad(r.py, 6) + pad(r.radius, 12) +
    pad(r.font, 6) + pad(r.weight, 9) + pad(r.width, 6) +
    [r.hover, r.active, r.disabled, r.focus, r.transition].map((x) => (x ? 'Y' : '.')).join('/')
  );
}

const tally = (key) => {
  const m = new Map();
  for (const r of rows) m.set(r[key] || '-', (m.get(r[key] || '-') || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join('  ');
};
console.log('\n按钮总数:', rows.length);
console.log('高度分布  :', tally('h'));
console.log('横向内距  :', tally('px'));
console.log('纵向内距  :', tally('py'));
console.log('圆角分布  :', tally('radius'));
console.log('字号分布  :', tally('font'));
console.log('字重分布  :', tally('weight'));
for (const k of ['hover', 'active', 'disabled', 'focus', 'transition']) {
  console.log(`${k.padEnd(10)}: 覆盖 ${rows.filter((r) => r[k]).length}/${rows.length}`);
}
