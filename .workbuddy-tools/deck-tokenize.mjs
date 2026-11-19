/**
 * DECK v2 令牌重写脚本（工业副本配色令牌化）
 * 用法: node .workbuddy-tools/deck-tokenize.mjs
 * 作用: 把 console 副本目录内的 Tailwind 任意值色值类（bg-[#xxxxxx] 等）
 *       机械替换为 DECK v2 语义令牌类（bg-deck-brand 等），支持 /透明度 后缀。
 * 零影响: 仅替换类名字符串，不改动任何结构/逻辑/尺寸。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('src/components/merchant/console');

/** 旧色值 → DECK v2 语义令牌（角色映射表） */
const MAP = {
  '1a1c1c': 'ink-1',
  '444748': 'ink-2',
  '747878': 'ink-3',
  'cccccc': 'line-1',
  'c4c7c8': 'line-1',
  'eeeeee': 'line-2',
  'f3f3f4': 'surface-2',
  'f9f9f9': 'surface-1',
  'fafafa': 'surface-1',
  'fcfcfc': 'surface-1',
  'ffffff': 'surface-0',
  '006494': 'brand',
  '004e75': 'brand-strong',
  '10b981': 'success',
  '059669': 'success-strong',
  'ecfdf5': 'success-bg',
  'f59e0b': 'warn',
  'b45309': 'warn-strong',
  'ea580c': 'warn-accent',
  '9a3412': 'warn-deep',
  'fdba74': 'warn-line',
  'fff7ed': 'warn-bg',
  'fffbeb': 'warn-bg-soft',
  'ffedd5': 'warn-bg',
  'ba1a1a': 'danger',
  'fef2f2': 'danger-bg',
  'f0f9ff': 'info-bg',
};

const PREFIXES =
  'bg|text|border|border-x|border-y|border-t|border-b|border-l|border-r|from|via|to|ring|outline|fill|stroke|divide|decoration|placeholder|caret|accent|shadow';

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.tsx') || p.endsWith('.ts')) files.push(p);
  }
})(ROOT);

let totalHits = 0;
const perFile = [];

/** inline style 色值 → CSS 变量（原生消费方与 @theme 同源） */
const INLINE_MAP = {
  '#f9f9f9': 'var(--color-deck-surface-1)',
  '#fafafa': 'var(--color-deck-surface-1)',
  '#fcfcfc': 'var(--color-deck-surface-1)',
  '#ffffff': 'var(--color-deck-surface-0)'
};

for (const file of files) {
  let src = fs.readFileSync(file, 'utf8');
  let hits = 0;
  const re = new RegExp(`\\b(${PREFIXES})-\\[#([0-9a-fA-F]{6})\\]`, 'g');
  src = src.replace(re, (whole, prefix, hexRaw) => {
    const hex = hexRaw.toLowerCase();
    const token = MAP[hex];
    if (!token) return whole;
    hits++;
    return `${prefix}-deck-${token}`;
  });
  src = src.replace(/backgroundColor: '(#[0-9a-fA-F]{6})'/g, (whole, hexRaw) => {
    const t = INLINE_MAP[hexRaw.toLowerCase()];
    if (!t) return whole;
    hits++;
    return `backgroundColor: '${t}'`;
  });
  if (hits > 0) {
    fs.writeFileSync(file, src, 'utf8');
    perFile.push(`${path.relative(process.cwd(), file)}: ${hits}`);
    totalHits += hits;
  }
}

console.log(`替换完成: ${totalHits} 处`);
perFile.forEach((l) => console.log('  ' + l));

// 残余扫描
const leftovers = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(new RegExp(`\\b(${PREFIXES})-\\[#[0-9a-fA-F]{3,8}\\]`, 'g'));
  if (m) leftovers.push(`${path.relative(process.cwd(), file)}: ${m.length} 处 → ${[...new Set(m)].slice(0, 6).join(', ')}`);
}
console.log(leftovers.length ? '⚠ 残余: \n  ' + leftovers.join('\n  ') : '✅ 无残余裸 hex 色值类');
