/**
 * 打印 console 目录内全部 <button> 的 className 原文（去重计数），用于评估按钮规范化改造手法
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

const counter = new Map();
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
    const key = out.replace(/\s+/g, ' ').trim();
    const arr = counter.get(key) || [];
    arr.push(`${path.basename(f)}:${line}`);
    counter.set(key, arr);
    i = j;
  }
}

let idx = 0;
for (const [cls, where] of [...counter.entries()].sort((a, b) => b[1].length - a[1].length)) {
  idx++;
  console.log(`\n[${idx}] x${where.length} @ ${where.join(', ')}`);
  console.log('    ' + cls.slice(0, 700));
}
console.log('\n不同类名组合数:', counter.size);
