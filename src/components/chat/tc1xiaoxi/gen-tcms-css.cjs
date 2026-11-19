/**
 * gen-tcms-css.cjs —— 「URBAN RADAR · 出餐履约流水与物联网遥测中枢」作用域样式生成器
 * ============================================================================
 * 项目铁律：新组件样式与现有主题严格隔离、不修改项目主题文件。
 *
 * 转换规则（源：本目录 index.css，新包无 @theme，令牌全在 @layer base 的 :root 内）：
 *   ① @import "tailwindcss" → 丢弃（宿主已统一 import）
 *   ② @layer base 内：`:root` → 并入 .tcms-scope；`html, body` / `body` → 丢弃；
 *      .pb-safe / .pt-safe 等其余类 → 走通用前缀化（见 ③）
 *   ③ 类/元素/伪元素选择器 → 统一加 `.tcms-scope ` 前缀（逗号列表逐段前缀，防泄漏）
 *   ④ @keyframes 名称加 `tcms-` 前缀；同步改写本文件内 `animation:` 引用
 *   ⑤ 自检：花括号配平 + 泄漏扫描（未前缀且非 @/关键帧步骤的选择器行必须 0）
 *
 * 重新生成：node gen-tcms-css.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, 'index.css');
const OUT = path.join(__dirname, 'tcms.css');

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

/* ---------- ② @layer base ---------- */
const baseStart = lines.findIndex((l) => l.trim().startsWith('@layer base'));
const baseEnd = baseStart >= 0 ? blockEnd(baseStart) : -1;

const rootInner = [];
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
    if (/^\s*(html|body)\b/.test(lines[i])) {
      const end = blockEnd(i);
      dropRanges.push([i, end]);
      i = end + 1;
      continue;
    }
    i++;
  }
}

/* ---------- ④ 关键帧重命名映射 ---------- */
const KF_RENAME = {
  fadeInLeft: 'tcms-fadeInLeft',
  shimmer: 'tcms-shimmer',
  fadeInUp: 'tcms-fadeInUp',
  cardRadarPulse: 'tcms-cardRadarPulse',
  scanlineSweep: 'tcms-scanlineSweep',
  badgePulseGlow: 'tcms-badgePulseGlow',
};
const renameKf = (name) => KF_RENAME[name] || name;

/* ---------- 输出正文 ---------- */
const HEADER = [
  '/* ============================================================================',
  ' * tcms.css —— URBAN RADAR 出餐履约中枢 专属作用域样式（自动生成，勿手改）',
  ' * 生成器：gen-tcms-css.cjs（源：本目录 index.css）',
  ' * 隔离策略：:root 令牌降级为 .tcms-scope 作用域变量；类/元素选择器统一 .tcms-scope',
  ' * 前缀；不修改项目现有主题文件、不与全局 deck-* / svg / material-symbols 规则互相污染。',
  ' * 宿主内嵌修正见：tcms.embed.css',
  ' * ============================================================================*/',
  '',
];
const out = [...HEADER];

out.push('.tcms-scope {');
out.push('  /* 基础变量（源 :root，降级为作用域；宿主已有同名令牌，域内覆盖取值、域外零影响） */');
out.push(...rootInner.filter((l) => l.trim() !== ''));
out.push('  /* 局部排版基线（替代被丢弃的全局 html/body 规则） */');
out.push("  font-family: 'Hanken Grotesk', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;");
out.push('  color: #0f172a;');
out.push('  background-color: #f4f5f7;');
out.push('}');
out.push('');

const isDrop = (idx) => dropRanges.some(([a, b]) => idx >= a && idx <= b);
const skipSel = /^(from|to|\d+(\.\d+)?%)\s*\{?$/;
const declLike = /^[-a-zA-Z]+\s*:/;

/* 把选择器行（以 { 结尾）按逗号逐段加 .tcms-scope 前缀，避免逗号列表泄漏 */
function prefixSelectorLine(raw) {
  const m = raw.match(/^(\s*)(.*?)(\s*\{)\s*$/);
  if (!m) return raw;
  const [, ind, sel, brace] = m;
  const parts = sel.split(',').map((p) => p.trim()).filter(Boolean);
  const prefixed = parts.map((p) => `.tcms-scope ${p}`).join(', ');
  return `${ind}${prefixed}${brace}`;
}

for (let i = 0; i < lines.length; i++) {
  if (i === baseStart || i === baseEnd) continue;
  if (isDrop(i)) continue;
  const raw = lines[i];
  const t = raw.trim();
  if (!t) { out.push(raw); continue; }
  if (t.startsWith('@import') || t.startsWith('@theme') || t.startsWith('@layer')) continue;

  // @keyframes 重命名
  const kfMatch = t.match(/^@keyframes\s+([A-Za-z0-9_-]+)\s*\{?$/);
  if (kfMatch) {
    out.push(raw.replace(kfMatch[1], renameKf(kfMatch[1])));
    continue;
  }
  // animation: 引用重命名
  if (/animation\s*:/.test(t)) {
    let replaced = raw;
    for (const [orig, renamed] of Object.entries(KF_RENAME)) {
      replaced = replaced.replace(new RegExp(`(animation\\s*:\\s*[^;}]*?)\\b${orig}\\b`, 'g'), `$1${renamed}`);
    }
    out.push(replaced);
    continue;
  }

  const selLike =
    (t.endsWith('{') || t.endsWith(',')) &&
    !declLike.test(t) &&
    !skipSel.test(t) &&
    !t.startsWith('@') &&
    !t.startsWith('}');
  if (selLike) {
    out.push(prefixSelectorLine(raw));
    continue;
  }
  out.push(raw);
}

fs.writeFileSync(OUT, out.join('\n'), 'utf8');

/* ---------- ⑤ 自检 ---------- */
const text = out.join('\n');
const open = (text.match(/\{/g) || []).length;
const close = (text.match(/\}/g) || []).length;

const leaks = out.filter((raw) => {
  const t = raw.trim();
  if (!(t.endsWith('{') || t.endsWith(','))) return false;
  if (t.startsWith('@') || t.startsWith('.tcms-scope')) return false;
  if (skipSel.test(t)) return false;
  if (declLike.test(t)) return false;
  if (t.startsWith('}') || t.startsWith('/*') || t.startsWith('*')) return false;
  return true;
});

// 更严：任意非 .tcms-scope 开头的裸类/元素选择器（含逗号列表段）
const strictLeaks = out.filter((raw) => {
  const t = raw.trim();
  if (!t.endsWith('{')) return false;
  if (t.startsWith('@') || t.startsWith('.tcms-scope')) return false;
  if (skipSel.test(t) || declLike.test(t)) return false;
  if (t.startsWith('}') || t.startsWith('/*') || t.startsWith('*')) return false;
  return true;
});

console.log('生成:', OUT);
console.log('变量数 :root 降级:', rootInner.length, '行');
console.log('花括号平衡:', open, 'vs', close, open === close ? '✓' : '✗');
console.log('泄漏扫描(行尾{):', leaks.length === 0 ? '✓ 0 条' : `✗ ${leaks.length} 条`);
leaks.slice(0, 20).forEach((l) => console.log('  LEAK>', l.trim()));
console.log('严格泄漏(裸选择器段):', strictLeaks.length === 0 ? '✓ 0 条' : `✗ ${strictLeaks.length} 条`);
strictLeaks.slice(0, 20).forEach((l) => console.log('  SLEAK>', l.trim()));
console.log('关键帧重命名:', Object.keys(KF_RENAME).length, '条');
