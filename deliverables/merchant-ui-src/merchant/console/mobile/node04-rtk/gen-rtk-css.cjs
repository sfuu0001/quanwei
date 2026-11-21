/**
 * gen-rtk-css.cjs —— NODE-04·RTK 手机端中枢（新版源码包）作用域样式生成器
 * ============================================================================
 * 项目铁律：新组件样式与现有主题严格隔离、不修改项目主题文件。
 *
 * 转换规则：
 *   ① @theme { --color-* } → 降级为 .rtk-scope { ... }（仅中枢内生效）
 *   ② @layer base 内：`:root` → 并入 .rtk-scope；`[data-theme="dark"], .dark`
 *      → .rtk-scope[data-theme="dark"], .rtk-scope.dark；html/body → 丢弃；
 *      .pb-safe/.pt-safe 保留（前缀化）
 *   ③ 类/元素/伪元素选择器 → 统一加 `.rtk-scope ` 前缀
 *      （@ 指令、keyframes 步骤 from/to/NN% 不前缀）
 *   ④ 全局 `html/body/#root` / `html{scroll-behavior}` → 丢弃
 *   ⑤ 附带产出 `rtk-tokens.register.css`：与主工程 src/index.css 差分后
 *      「缺失令牌」的注册片段（供主工程 @theme 合并，使 Tailwind 能生成
 *       bg-status-* / text-channel-* 等工具类）
 *
 * 自检：花括号配平 + 泄漏扫描（未前缀且非 @/关键帧的选择器行）
 * 重新生成：node gen-rtk-css.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, 'index.css');
const OUT = path.join(__dirname, 'rtkConsole.css');
const REG = path.join(__dirname, 'rtk-tokens.register.css');
const POS_INDEX = path.join(__dirname, '../../../../../index.css');

const css = fs.readFileSync(SRC, 'utf8');
const lines = css.split(/\r?\n/);

/* 从 start 行开始找完整块（自带跨行选择器支持） */
function blockEnd(start) {
  let i = start;
  while (i < lines.length && !lines[i].includes('{')) i++;
  let depth = 0;
  for (; i < lines.length; i++) {
    depth += (lines[i].match(/\{/g) || []).length - (lines[i].match(/\}/g) || []).length;
    if (depth === 0) return i;
  }
  return lines.length - 1;
}

/* ---------- ① @theme ---------- */
const themeStart = lines.findIndex((l) => l.trim().startsWith('@theme'));
const themeEnd = themeStart >= 0 ? blockEnd(themeStart) : -1;
const themeVars = [];
if (themeStart >= 0) {
  for (let i = themeStart + 1; i < themeEnd; i++) {
    const t = lines[i].trim();
    if (/^--[\w-]+\s*:/.test(t)) themeVars.push('  ' + t.replace(/;?$/, ';'));
  }
}

/* ---------- ② @layer base ---------- */
const baseStart = lines.findIndex((l) => l.trim().startsWith('@layer base'));
const baseEnd = baseStart >= 0 ? blockEnd(baseStart) : -1;

const rootInner = [];
const darkInner = [];
const dropRanges = [];
if (baseStart >= 0) {
  let i = baseStart + 1;
  while (i < baseEnd) {
    const t = lines[i].trim();
    if (t.startsWith(':root')) {
      const end = blockEnd(i);
      let openLine = i;
      while (!lines[openLine].includes('{')) openLine++;
      for (let j = openLine + 1; j < end; j++) rootInner.push(lines[j]);
      dropRanges.push([i, end]);
      i = end + 1;
      continue;
    }
    if (t.startsWith('[data-theme=') || t.startsWith('.dark')) {
      const end = blockEnd(i);
      let openLine = i;
      while (!lines[openLine].includes('{')) openLine++;
      for (let j = openLine + 1; j < end; j++) darkInner.push(lines[j]);
      dropRanges.push([i, end]);
      i = end + 1;
      continue;
    }
    if (/^\s*(html|body)\b/.test(lines[i])) {
      const end = blockEnd(i);
      dropRanges.push([i, end]);
      i = end + 1;
      continue;
    }
    i++;
  }
}

/* ---------- ③ 输出正文 ---------- */
const HEADER = [
  '/* ============================================================================',
  ' * rtkConsole.css —— 手机端全渠道中枢 NODE-04·RTK 专属样式（自动生成，勿手改）',
  ' * 生成器：gen-rtk-css.cjs（源：本目录 index.css）',
  ' * 隔离策略：令牌降级为 .rtk-scope 作用域变量；类/元素选择器统一 .rtk-scope 前缀；',
  ' * 不修改项目现有主题文件、不与全局 deck-* / svg / material-symbols 规则互相污染。',
  ' * 宿主内嵌修正见：rtkConsole.embed.css',
  ' * ============================================================================*/',
  ''
];
const out = [...HEADER];

out.push('.rtk-scope {');
out.push('  /* 基础变量（源 :root，降级为作用域） */');
out.push(...rootInner.filter((l) => l.trim() !== ''));
out.push('  /* @theme 语义令牌 */');
out.push(...themeVars);
out.push('  /* 局部排版基线（替代被丢弃的全局 html/body 规则） */');
out.push("  font-family: var(--font-body, 'Hanken Grotesk');");
out.push('  color: var(--app-text, #1e293b);');
out.push('  background-color: var(--app-bg, #f4f6f8);');
out.push('}');
out.push('');

if (darkInner.length) {
  out.push('.rtk-scope[data-theme="dark"],');
  out.push('.rtk-scope.dark {');
  out.push(...darkInner.filter((l) => l.trim() !== ''));
  out.push('}');
  out.push('');
}

const isDrop = (idx) => dropRanges.some(([a, b]) => idx >= a && idx <= b);
const skipSel = /^(from|to|\d+(\.\d+)?%)\s*\{?$/;
const declLike = /^[-a-zA-Z]+\s*:/;

for (let i = 0; i < lines.length; i++) {
  if (i >= themeStart && i <= themeEnd) continue;
  if (i === baseStart || i === baseEnd) continue;
  if (isDrop(i)) continue;
  const raw = lines[i];
  const t = raw.trim();
  if (!t) { out.push(raw); continue; }
  if (t.startsWith('@import') || t.startsWith('@theme') || t.startsWith('@layer')) continue;

  const selLike =
    (t.endsWith('{') || t.endsWith(',')) &&
    !declLike.test(t) &&
    !skipSel.test(t) &&
    !t.startsWith('@') &&
    !t.startsWith('}');
  if (selLike) {
    out.push(raw.replace(/^(\s*)(.+)$/, (m, ind, sel) => `${ind}.rtk-scope ${sel}`));
    continue;
  }
  out.push(raw);
}

fs.writeFileSync(OUT, out.join('\n'), 'utf8');

/* ---------- ④ 令牌注册片段（与主工程差分） ---------- */
let posTokens = new Set();
try {
  const posCss = fs.readFileSync(POS_INDEX, 'utf8');
  posTokens = new Set((posCss.match(/--[\w-]+\s*:/g) || []).map((s) => s.replace(/\s*:$/, '')));
} catch (e) {
  console.log('⚠ 无法读取主工程 index.css，跳过差分：', e.message);
}

const resolveVar = (v) => {
  let val = v.trim();
  const seen = new Set();
  while (/^var\(--[\w-]+\)$/.test(val) && !seen.has(val)) {
    seen.add(val);
    const name = val.match(/^var\((--[\w-]+)\)$/)[1];
    const line = rootInner.find((l) => l.trim().startsWith(name + ':'));
    if (!line) break;
    val = line.split(':').slice(1).join(':').trim().replace(/;$/, '');
  }
  return val;
};

const regLines = [];
for (const line of themeVars) {
  const m = line.trim().match(/^(--[\w-]+)\s*:\s*(.+);$/);
  if (!m) continue;
  const [, name, value] = m;
  if (posTokens.has(name)) continue;
  regLines.push(`  ${name}: ${resolveVar(value)};`);
}
fs.writeFileSync(
  REG,
  `/* NODE-04·RTK 缺失令牌注册片段（自动生成：与主工程 src/index.css 差分）\n` +
    ` * 用途：合并进主工程 @theme，使 bg-status-* / text-channel-* 等工具类可被生成。\n` +
    ` * 共 ${regLines.length} 条。 */\n${regLines.join('\n')}\n`,
  'utf8'
);

/* ---------- ⑤ 自检 ---------- */
const text = out.join('\n');
const open = (text.match(/\{/g) || []).length;
const close = (text.match(/\}/g) || []).length;

const leaks = out.filter((raw) => {
  const t = raw.trim();
  if (!(t.endsWith('{') || t.endsWith(','))) return false;
  if (t.startsWith('@') || t.startsWith('.rtk-scope')) return false;
  if (skipSel.test(t)) return false;
  if (declLike.test(t)) return false;
  if (t.startsWith('}') || t.startsWith('/*') || t.startsWith('*')) return false;
  return true;
});

console.log('生成:', OUT);
console.log('变量数:', themeVars.length, '| :root 降级:', rootInner.length, '行 | dark 降级:', darkInner.length, '行');
console.log('花括号平衡:', open, 'vs', close, open === close ? '✓' : '✗');
console.log('泄漏扫描:', leaks.length === 0 ? '✓ 0 条' : `✗ ${leaks.length} 条`);
leaks.slice(0, 20).forEach((l) => console.log('  LEAK>', l.trim()));
console.log('令牌注册片段:', regLines.length, '条 →', REG);
