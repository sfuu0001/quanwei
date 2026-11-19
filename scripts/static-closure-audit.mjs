/**
 * 静态闭包分析：从 src/main.tsx 出发，只跟随静态 import（跳过 import() / lazy），
 * 算出「首屏真正需要的模块集合」，再与构建产物里 shared-* chunk 的模块清单对比，
 * 找出「被打进首屏 chunk、但首屏根本不需要」的模块。
 *
 * 用法：node scripts/static-closure-audit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'C:/Users/Public/wb-p0-ws/src';
const MAP_DIR = 'C:/Users/Public/wb-p0-ws/dist-map/assets';

const norm = (p) => p.split(path.sep).join('/');

/** 解析一个文件的静态 import 目标（相对路径解析成绝对路径） */
function staticDeps(file) {
  const code = fs.readFileSync(file, 'utf8');
  const deps = new Set();
  // 只匹配语句级静态 import： import ... from 'x' / import 'x' / export ... from 'x'
  // 明确排除 import(  —— 动态导入不算静态边
  const re = /(?:^|\n)\s*(?:import|export)\s+(?:[^'"();]*?from\s+)?['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(code))) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue; // 只跟相对路径（第三方包另算）
    deps.add(spec);
  }
  return deps;
}

/** 相对说明符 → 磁盘上的真实文件 */
function resolve(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const cands = [base, base + '.ts', base + '.tsx', base + '.js', base + '.jsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
  for (const c of cands) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

// 1. BFS 静态闭包
const seen = new Set();
const queue = [path.join(SRC, 'main.tsx')];
while (queue.length) {
  const f = queue.pop();
  if (seen.has(f)) continue;
  seen.add(f);
  for (const spec of staticDeps(f)) {
    const r = resolve(f, spec);
    if (r && !seen.has(r)) queue.push(r);
  }
}
const closure = new Set([...seen].map((p) => 'src/' + norm(path.relative(SRC, p))));
console.log('静态闭包模块数 (从 main.tsx 出发):', closure.size);

// 2. 读各 shared-* chunk 的模块清单
const chunkModules = {};
for (const name of fs.readdirSync(MAP_DIR).filter((n) => n.endsWith('.js.map'))) {
  const map = JSON.parse(fs.readFileSync(path.join(MAP_DIR, name), 'utf8'));
  const mods = new Set(
    map.sources
      .map((s) => s.replace(/^.*?[\\/]src[\\/]/, 'src/').split(path.sep).join('/'))
      .filter((s) => s.startsWith('src/')),
  );
  if (mods.size) chunkModules[name.replace(/\.js\.map$/, '')] = mods;
}

// 3. 对比：在某个 shared-* chunk 里、但不在静态闭包里的模块 = 首屏多余
const chunkName = process.argv[2] || Object.keys(chunkModules).find((k) => k.startsWith('shared-utils'));
const mods = chunkModules[chunkName];
if (!mods) {
  console.log('未找到 chunk:', chunkName, Object.keys(chunkModules));
  process.exit(0);
}
const extra = [...mods].filter((m) => !closure.has(m)).sort();
console.log(`\n=== ${chunkName} ===`);
console.log('模块总数:', mods.size, '｜ 不在首屏静态闭包内:', extra.length);
const byDir = {};
for (const m of extra) {
  const d = m.split('/').slice(0, 2).join('/');
  byDir[d] = (byDir[d] || 0) + 1;
}
console.log('\n按目录分布:');
Object.entries(byDir).sort((a, b) => b[1] - a[1]).forEach(([d, n]) => console.log('  ' + String(n).padStart(3) + '  ' + d));
console.log('\n多余模块明细:');
extra.forEach((m) => {
  const sz = fs.existsSync(path.join('C:/Users/Public/wb-p0-ws', m)) ? fs.statSync(path.join('C:/Users/Public/wb-p0-ws', m)).size : 0;
  console.log('  ' + String(Math.round(sz / 1024)).padStart(4) + 'KB  ' + m);
});
