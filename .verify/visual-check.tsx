/**
 * 视觉检查验证 · 真值驱动 + 可达性审计
 *
 * 与上一版的区别：标记不再由我臆造，而是**从源码提取真值**再比对 SSR 实出 DOM。
 * 新增「可达性审计」—— 传递解析 source/ 下全部 import，证明「0 遗漏」不是感觉而是图论结论。
 */
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as fs from 'fs';
import * as path from 'path';
import SourcePrintClusterApp from '../src/components/merchant/printClusterV2/source/App';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src/components/merchant/printClusterV2/source');
const CSS_TOKENS = path.join(ROOT, 'src/components/merchant/printClusterV2/tokens/printClusterV2.css');

// ---------- 1. 可达性审计（证明零遗漏）----------
const EXTS = ['.tsx', '.ts', '.css', '/index.tsx', '/index.ts'];
const read = (p: string) => fs.readFileSync(p, 'utf8');

function resolveImport(fromFile: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null; // 第三方/别名，不属于 source 内部图
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const ext of EXTS) {
    const cand = base + ext;
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  return null;
}

const allFiles: string[] = [];
(function walk(d: string) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx?|css)$/.test(e.name)) allFiles.push(p);
  }
})(SRC);

const visited = new Set<string>();
(function traverse(file: string) {
  if (visited.has(file)) return;
  visited.add(file);
  if (!/\.(tsx?|css)$/.test(file)) return;
  const code = read(file);
  const re = /(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const r = resolveImport(file, m[1]);
    if (r) traverse(r);
  }
})(path.join(SRC, 'App.tsx'));

// main.tsx / index.css 是源工程的独立入口（我们改由 PrintClusterV2 挂载 App），其余必须全部可达
const EXPECTED_ORPHANS = ['main.tsx', 'index.css'];
const orphans = allFiles
  .filter((f) => !visited.has(f))
  .map((f) => path.relative(SRC, f).replace(/\\/g, '/'));
const unexpected = orphans.filter((o) => !EXPECTED_ORPHANS.includes(o));

console.log('=== 1. 可达性审计（source/ 零遗漏）===');
console.log(`  文件总数 ${allFiles.length} · 从 App.tsx 可达 ${allFiles.length - orphans.length} · 预期入口孤儿 ${orphans.length - unexpected.length}`);
if (unexpected.length) console.log(`  ❌ 不可达且非入口: ${unexpected.join(', ')}`);
else console.log(`  ✅ 每个文件都参与渲染（孤儿仅为源工程独立入口: ${orphans.join(', ') || '无'}）`);

// ---------- 2. 从源码提取真值标记 ----------
const toolbar = read(path.join(SRC, 'components/Toolbar.tsx'));
const viewLabels = [...toolbar.matchAll(/\{\s*id:\s*'[a-z0-9_]+',\s*label:\s*'([^']+)'/g)].map((m) => m[1]);
const toolbarBtnLabels = [...toolbar.matchAll(/label="([^"]+)"/g)].map((m) => m[1]);

console.log(`\n  源码真值 · 视图名: ${viewLabels.join(' / ')}`);
console.log(`  源码真值 · Toolbar 按钮: ${toolbarBtnLabels.join(' / ')}`);

// ---------- 3. SSR 渲染 ----------
const g: any = globalThis;
if (!g.window) {
  g.window = {
    matchMedia: (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval() {},
    innerWidth: 1600,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }
  };
}
if (!g.localStorage) g.localStorage = g.window.localStorage;
if (!g.matchMedia) g.matchMedia = g.window.matchMedia;

const html = renderToString(React.createElement(SourcePrintClusterApp));
console.log(`\n=== 2. SSR 实出 DOM === ${html.length} 字节`);

// ---------- 4. 校验 ----------
console.log('\n=== 3. 逐组校验 ===');
let fail = 0;
const check = (group: string, keys: string[], mustAll = true) => {
  const miss = keys.filter((k) => !html.includes(k));
  const ok = mustAll ? miss.length === 0 : miss.length < keys.length;
  if (!ok) fail++;
  console.log(`  ${ok ? '✅' : '❌'} ${group}: ${keys.length - miss.length}/${keys.length}${miss.length ? `  缺失: ${miss.join(', ')}` : ''}`);
  return ok;
};

check('品牌与版本', ['URBAN RADAR', 'V3.4', '档口', '集群']);
check('三视图切换（真值）', viewLabels);
check('硬件操作（真值）', toolbarBtnLabels.filter((l) => !l.includes('...')));
check('遥测甲板（展开态真值）', ['集群核心运行指标', 'TELEMETRY', '收纳指标看板']);

// ---- 真实数据贯通验证（接线后新增）----
// SSR 无 localStorage → readStations() 回落 DEFAULT_STATIONS(=INITIAL_PRINTER_STATIONS)，
// 因此渲染出的必须是**真实工程档口名**，而不是移植时的演示节点名。
check('真实档口数据已贯通', [
  '后厨炭烤档口飞单机',
  '吧台冷萃饮品打印机',
  '小吃炸炉档口打印机',
  '前台收银/外卖总单打印机',
]);
check('拆单语义已贯通（categoriesHandled）', [
  '烧烤串类 · 西式简餐',
  '冷饮特调 · 甜品',
  '小吃炸物 · 主食',
  '全部品类',
]);

/** 反向断言：这些是移植期的演示残留，接线后必须为零 */
const checkAbsent = (group: string, keys: string[]) => {
  const hit = keys.filter((k) => html.includes(k));
  if (hit.length) fail++;
  console.log(
    `  ${hit.length === 0 ? '✅' : '❌'} ${group}: ${hit.length === 0 ? '零命中' : '仍命中 ' + hit.join(', ')}`
  );
};
checkAbsent('演示期伪造节点已清除', [
  '后厨炭烤主档',
  '吧台冷萃机',
  '自提柜标签机',
  '随车巡游手持',
  'JOB #8841-A',
]);
checkAbsent('无依据的成功文案已清除', [
  'SYSTEM HEALTHY',
  '硬件控制器已重新自检上电',
  '配置已写入 EEPROM 存储',
  '全部机械切刀行程电平自检正常',
]);

// 动效类：每个 .anim-* 首条规则引用的关键帧必须真实存在（允许多类共用同一帧）
const cssText = fs.existsSync(CSS_TOKENS) ? read(CSS_TOKENS) : '';
const kf = [...cssText.matchAll(/@keyframes\s+([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
const uniqAnim = [...new Set([...cssText.matchAll(/\.(anim-[a-z0-9-]+)/g)].map((m) => m[1]))];
const targets = uniqAnim.map((c) => {
  // 取首条匹配规则（即常规态），reduced-motion 的 animation:none 覆盖在后，不参与
  const mm = cssText.match(new RegExp('\\.' + c + '\\s*\\{[^}]*?animation:\\s*([A-Za-z0-9_-]+)'));
  return { cls: c, target: mm ? mm[1] : null };
});
const dangling = targets.filter((t) => !t.target || !kf.includes(t.target));
console.log(`\n  CSS @keyframes ${kf.length} 个 · anim-* 类 ${uniqAnim.length} 个 · 被引用的不同帧 ${new Set(targets.map((t) => t.target)).size} 个`);
console.log(
  `  ${dangling.length === 0 ? '✅' : '❌'} 每个 anim-* 都指向已定义的关键帧${
    dangling.length ? '  悬空: ' + dangling.map((d) => d.cls).join(', ') : '（含共用帧，属设计）'
  }`
);
if (dangling.length) fail++;
const rm = (cssText.match(/prefers-reduced-motion/g) || []).length;
console.log(`  ${rm > 0 ? '✅' : '⚠️'} prefers-reduced-motion 无障碍降级覆盖 ${rm} 处`);
const animUsed = uniqAnim.filter((c) => html.includes(c));
console.log(`  ${animUsed.length === uniqAnim.length ? '✅' : '⚠️'} DOM 实际引用动效类 ${animUsed.length}/${uniqAnim.length}${animUsed.length < uniqAnim.length ? `  未出现: ${uniqAnim.filter((c) => !html.includes(c)).join(', ')}` : ''}`);

// ---------- 5. 禁止项：扫磁盘（非仅 DOM，覆盖条件分支）----------
const FORBIDDEN = ['font-mono', 'JetBrains', 'monospace', 'Courier', 'Consolas', '等线'];
const hits: string[] = [];
for (const f of allFiles) {
  const code = read(f);
  for (const bad of FORBIDDEN) {
    if (code.includes(bad)) {
      const ln = code.split('\n').findIndex((l) => l.includes(bad)) + 1;
      hits.push(`${path.relative(ROOT, f).replace(/\\/g, '/')}:${ln} → ${bad}`);
    }
  }
}
console.log('\n=== 4. 排版铁律（扫全部源文件，含条件分支）===');
if (hits.length) {
  hits.forEach((h) => console.log(`  ❌ ${h}`));
  fail++;
} else {
  console.log('  ✅ 零等宽痕迹（font-mono / JetBrains / monospace / Courier / Consolas / 等线）');
}

// ---------- 6. 结构统计 ----------
const count = (re: RegExp) => (html.match(re) || []).length;
console.log(`\n=== 5. 结构统计 ===
  <div> ${count(/<div/g)} · <button> ${count(/<button/g)} · <svg> ${count(/<svg/g)} · 内联 style ${count(/style="/g)}`);

console.log(`\n结论: ${fail === 0 ? 'PASS ✅' : `FAIL ❌ (${fail} 组不达标)`}`);
process.exit(fail === 0 ? 0 : 1);
