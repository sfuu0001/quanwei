/**
 * 首屏依赖链分析（2026-11-09）
 *
 * 目标：找出「为什么商家端/聊天端 chunk 被预载进顾客端首屏」。
 * 做法：解析 dist/assets/*.js 的 ESM import 语句，从 entry 出发做 BFS，
 *       打印 entry 的静态闭包，以及每个可疑 chunk 的 importers。
 */
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'C:/Users/Public/wb-p0-ws/dist/assets';
const HTML = 'C:/Users/Public/wb-p0-ws/dist/index.html';

const html = fs.readFileSync(HTML, 'utf8');
const entryMatch = html.match(/assets\/(index-[A-Za-z0-9_-]+\.js)/);
const entry = entryMatch ? entryMatch[1] : null;
console.log('entry:', entry);

const files = fs.readdirSync(DIST).filter((f) => f.endsWith('.js'));
const imports = new Map(); // file -> [imported files]
const size = new Map();

for (const f of files) {
  const p = path.join(DIST, f);
  const code = fs.readFileSync(p, 'utf8');
  size.set(f, fs.statSync(p).size);
  const deps = new Set();
  // 匹配 from "./xxx.js" 或 import("./xxx.js")
  // 只算静态依赖：`from "./x.js"`；动态 `import("./x.js")` 不计入首屏闭包
  // 静态依赖两种写法：`from "./x.js"` 与副作用式 `import"./x.js"`（Vite 产物常见）
  const re = /(?:from\s*|import\s*)["']\.\/([A-Za-z0-9._-]+\.js)["']/g;
  let m;
  while ((m = re.exec(code))) deps.add(m[1]);
  imports.set(f, [...deps]);
}

// 反向索引
const importers = new Map();
for (const [f, deps] of imports) {
  for (const d of deps) {
    if (!importers.has(d)) importers.set(d, []);
    importers.get(d).push(f);
  }
}

// entry 静态闭包 BFS
const seen = new Set();
const queue = entry ? [entry] : [];
while (queue.length) {
  const f = queue.shift();
  if (!f || seen.has(f)) continue;
  seen.add(f);
  for (const d of imports.get(f) || []) queue.push(d);
}

const closure = [...seen].sort((a, b) => (size.get(b) || 0) - (size.get(a) || 0));
const totalRaw = closure.reduce((s, f) => s + (size.get(f) || 0), 0);

console.log(`\n=== entry 静态闭包：${closure.length} 个文件，raw 合计 ${Math.round(totalRaw / 1024)} KB ===\n`);
console.log('文件'.padEnd(52) + 'raw KB');
for (const f of closure.slice(0, 30)) {
  console.log(f.padEnd(52) + String(Math.round((size.get(f) || 0) / 1024)).padStart(7));
}

// 可疑：闭包里出现的 merchant/chat 前缀 chunk → 追它的 importers
const suspicious = closure.filter((f) => /^(merchant|chat)-/.test(f));
console.log(`\n=== 闭包内的商家/聊天 chunk（${suspicious.length} 个）及其 importers ===\n`);
for (const f of suspicious) {
  const imps = importers.get(f) || [];
  const inClosure = imps.filter((x) => closure.includes(x));
  console.log(`  ${f}  (${Math.round((size.get(f) || 0) / 1024)}KB)`);
  console.log(`     被 ${imps.length} 个文件引用，其中在首屏闭包内的: ${inClosure.length ? inClosure.join(', ') : '（无）'}`);
}

// 最大文件里有哪些（找 shared-utils 的构成线索）
console.log('\n=== 闭包内 top5 的元信息（首 200 字符）===');
for (const f of closure.slice(0, 5)) {
  const p = path.join(DIST, f);
  const head = fs.readFileSync(p, 'utf8').slice(0, 200).replace(/\n/g, ' ');
  console.log(`\n[${f}] ${Math.round((size.get(f) || 0) / 1024)}KB`);
  console.log('  ' + head);
}
