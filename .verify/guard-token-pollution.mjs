#!/usr/bin/env node
/**
 * 令牌污染静态闸门 (Token-Pollution Guard)
 * 编号: MTH-FE-2026-001 配套闸门 · 关联 DM-UR-2026-013
 *
 * 无需浏览器，静态扫描宿主 CSS，防止「全局通配规则夺走声明字体令牌」这类事故复发。
 * 直接运行:  node .verify/guard-token-pollution.mjs
 * 退出码:    0 = PASS, 1 = FAIL
 *
 * 检查项:
 *   G1  后代通配 / 属性通配选择器设置 font-family  → 高危模式，必须登记
 *   G2  图标字体保护网存在且带 !important         → 缺失即 FAIL
 *   G3  保护网未被更高优先级规则反制               → 通配规则若带 !important 则 FAIL
 *   G4  新版界面子树豁免条款齐全（按源工程实际用量）
 *   G5  源工程零等宽痕迹（项目铁律 §4）
 *   G6  令牌一致性核对（工控蓝 / 亮蓝）
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const PCV2_SRC = path.join(SRC, 'components/merchant/printClusterV2/source');
const INDEX_CSS = path.join(SRC, 'index.css');

const ICON_FONT = 'Material Symbols Outlined';
const FORBIDDEN_FONTS = ['font-mono', 'JetBrains', 'monospace', 'Courier', 'Consolas', '等线'];

let failed = 0;
const ok = (m) => console.log(`  ✅ ${m}`);
const bad = (m) => {
  console.log(`  ❌ ${m}`);
  failed++;
};
const warn = (m) => console.log(`  ⚠️  ${m}`);

// ---------- 收集 CSS 规则 ----------
function collectCss(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collectCss(p, acc);
    else if (e.name.endsWith('.css')) acc.push(p);
  }
  return acc;
}

// 解析 `selector { body }`；@media 等 at-rule 包裹层会被正则自然跳过（body 不容许含花括号）
// 必须先剥离 CSS 注释：否则 `/* ... */ .sel { }` 会把整段注释吃进 selector（本闸门首版即踩此坑）
function parseRules(cssTextRaw, file) {
  const rules = [];
  const cssText = cssTextRaw.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(cssText))) {
    const selector = m[1].trim().replace(/\s+/g, ' ');
    const body = m[2];
    if (!selector || selector.startsWith('@')) continue;
    // 行号：按注释剥离前的原文近似定位（剥离后长度变化，仅用于人工定位，不参与判定）
    rules.push({ file, selector, body });
  }
  return rules;
}

const cssFiles = collectCss(SRC);
const rules = cssFiles.flatMap((f) => parseRules(fs.readFileSync(f, 'utf8'), f));
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

console.log(`=== 令牌污染闸门 · 扫描 ${cssFiles.length} 个 CSS 文件 / ${rules.length} 条规则 ===\n`);

// ---------- G1: 通配选择器设置 font-family ----------
console.log('[G1] 后代通配 / 属性通配选择器是否设置 font-family');
const wildcardFont = rules.filter(
  (r) => /(^|[\s,(])\*(\s|$|[,:.)])/.test(r.selector) && /font-family\s*:/.test(r.body)
);
if (wildcardFont.length === 0) {
  ok('零处通配选择器设置 font-family（理想状态）');
} else {
  for (const r of wildcardFont) {
    const important = /font-family\s*:[^;]*!important/.test(r.body);
    warn(`${r.selector}  @ ${rel(r.file)}${important ? '  ← 带 !important，无法被非 important 规则反制' : ''}`);
  }
  console.log(`     ↳ 共 ${wildcardFont.length} 处。这些规则会无差别命中后代（含图标 span），须由 G2 保护网兜底。`);
}

// ---------- G2 / G3: 图标字体保护网 ----------
console.log('\n[G2] 图标字体保护网');
const guards = rules.filter(
  (r) => r.selector.includes('material-symbols') && /font-family\s*:/.test(r.body)
);
const strongGuards = guards.filter(
  (r) => new RegExp(`font-family\\s*:[^;]*${ICON_FONT.replace(/ /g, '\\s*')}[^;]*!important`).test(r.body)
);
if (strongGuards.length === 0) {
  bad(`未找到带 !important 的 '${ICON_FONT}' 保护规则 —— 图标将退化为纯文本字面量`);
} else {
  ok(`${strongGuards.length} 条保护规则带 !important：${strongGuards.map((r) => r.selector).join(' | ')}`);
  const liga = strongGuards.some((r) => /font-feature-settings\s*:\s*'liga'/.test(r.body));
  liga ? ok("自带 font-feature-settings: 'liga' 连字开关（不再依赖 CDN 层叠顺序）") : warn("保护网缺 font-feature-settings: 'liga'");

  console.log('\n[G3] 保护网是否被反制');
  const rivals = wildcardFont.filter((r) => /font-family\s*:[^;]*!important/.test(r.body));
  if (rivals.length === 0) {
    ok('无通配规则以 !important 竞争字体（!important 恒胜非 important，保护网安全）');
  } else {
    for (const r of rivals) {
      // 通配规则特异性(0,1,0) vs 保护网(0,1,0) → 同级，靠源码顺序；保护网在文件末尾才安全
      const guardLine = fs.readFileSync(r.file, 'utf8').indexOf(r.selector);
      bad(`通配规则 ${r.selector} 以 !important 竞争字体，且与保护网同特异性 —— 须确保保护网位于其后`);
      void guardLine;
    }
  }
}

// ---------- G4: 新版界面子树豁免 ----------
console.log('\n[G4] 新版界面子树豁免（按源工程实际用量界定）');
const usedSizes = new Set();
if (fs.existsSync(PCV2_SRC)) {
  for (const f of fs.readdirSync(PCV2_SRC, { recursive: true })) {
    const p = path.join(PCV2_SRC, f.toString());
    if (!/\.tsx?$/.test(p)) continue;
    for (const m of fs.readFileSync(p, 'utf8').matchAll(/text-\[(\d+)px\]/g)) usedSizes.add(Number(m[1]));
  }
}
const cssAll = cssFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
// 旧规则放大的档位
const legacyBlocked = [8, 9, 10, 11].filter((n) => usedSizes.has(n));
if (legacyBlocked.length === 0) {
  ok('源工程未使用落于旧规则放大区的字号，无需豁免');
} else {
  const missing = legacyBlocked.filter(
    (n) => !new RegExp(`\\.pcv2-root \\.text-\\\\\\[${n}px\\\\\\][^{]*\\{[^}]*font-size:\\s*${n}px\\s*!important`).test(cssAll)
  );
  missing.length === 0
    ? ok(`已豁免 ${legacyBlocked.join('/')}px 四档，对齐未污染基线`)
    : bad(`缺少豁免：${missing.join('/')}px —— 会被旧版可读性规则放大`);
}
const baseFix = /\.pcv2-root\s*\{[^}]*font-size:\s*16px/.test(cssAll.replace(/\s+/g, ' '));
baseFix ? ok('继承基准字号已还原为 16px') : warn('继承基准字号未还原（旧规则会压成 14px）');

// ---------- G5: 零等宽 ----------
console.log('\n[G5] 源工程零等宽痕迹（项目铁律 §4）');
const fontHits = [];
if (fs.existsSync(PCV2_SRC)) {
  for (const f of fs.readdirSync(PCV2_SRC, { recursive: true })) {
    const p = path.join(PCV2_SRC, f.toString());
    if (!/\.(tsx?|css)$/.test(p)) continue;
    const text = fs.readFileSync(p, 'utf8');
    for (const badWord of FORBIDDEN_FONTS) {
      if (text.includes(badWord)) {
        const ln = text.split('\n').findIndex((l) => l.includes(badWord)) + 1;
        fontHits.push(`${rel(p)}:${ln} → ${badWord}`);
      }
    }
  }
}
fontHits.length === 0
  ? ok(`零命中（${FORBIDDEN_FONTS.join(' / ')}）`)
  : fontHits.forEach((h) => bad(h));

// ---------- G6: 令牌一致性 ----------
console.log('\n[G6] 工控令牌一致性（CSS + 源工程实际用量）');
const sourceText = [];
if (fs.existsSync(PCV2_SRC)) {
  for (const f of fs.readdirSync(PCV2_SRC, { recursive: true })) {
    const p = path.join(PCV2_SRC, f.toString());
    if (/\.tsx?$/.test(p)) sourceText.push(fs.readFileSync(p, 'utf8'));
  }
}
const haystack = cssAll + '\n' + sourceText.join('\n');
const count = (hex) => (haystack.match(new RegExp(hex.replace('#', '#'), 'gi')) || []).length;

// 与 AGENTS.md §9 工控令牌一致的（必须存在）
for (const t of [
  { hex: '#006494', name: '工控蓝' },
  { hex: '#3BB4FE', name: '亮蓝' },
]) {
  const n = count(t.hex);
  n > 0 ? ok(`${t.hex} (${t.name}) 已使用 × ${n}`) : bad(`${t.hex} (${t.name}) 缺失`);
}

// 源工程自有调色板：1:1 移植下与 §9 令牌存在**有意偏离**，仅作登记不判失败
console.log('     ↳ 源工程自有调色板（1:1 移植保留，与 §9 工控令牌有意偏离，仅登记）：');
const sourcePalette = new Map();
for (const txt of sourceText) {
  for (const m of txt.matchAll(/#[0-9A-Fa-f]{6}/g)) {
    const k = m[0].toUpperCase();
    sourcePalette.set(k, (sourcePalette.get(k) || 0) + 1);
  }
}
const divergences = { '#F9F9F9': '§9 画布 #F4F4F2', '#C4C7C8': '§9 边框 #E2E2DF/#CCCCCC', '#D97706': '§9 限流橙 #C26D00', '#BA1A1A': '§9 报警红 #D32F2F' };
const top = [...sourcePalette.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
for (const [hex, n] of top) {
  console.log(`       ${hex} × ${n}${divergences[hex] ? `   ← 偏离 ${divergences[hex]}` : ''}`);
}

// ---------- 结论 ----------
console.log(`\n结论: ${failed === 0 ? 'PASS ✅' : `FAIL ❌ (${failed} 项不达标)`}`);
console.log('依据: FRONTEND-PORT-VERIFICATION-METHODOLOGY.md (MTH-FE-2026-001) §6 铁律清单');
process.exit(failed === 0 ? 0 : 1);
