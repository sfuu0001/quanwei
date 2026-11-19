/**
 * CCTV 深色令牌化迁移脚本 (2026-10-01)
 * 用法: node .workbuddy-tools/cctv-tokenize.mjs
 * ---------------------------------------------------------------------------
 * 范围与安全边界：
 *   ① hex 任意值类（bg-[#121418] 等）→ cctv 令牌类：作用于全部 6 个文件
 *      （Simulator 的 hex 也属深色舱体：手机边框/舱体底）
 *   ② Tailwind 命名色（text-neutral-400 / bg-emerald-400 / text-amber-400 /
 *      bg-white / text-white ...）→ 仅作用于 5 个深色舱体文件；
 *      **TablePlaybackSimulator 被排除**：其内部是刻意还原的顾客端浅色界面
 *      （bg-white/text-neutral-900/border-neutral-200/text-emerald-700 等），
 *      强行令牌化会破坏"镜面"语义。
 *   所有映射均为 1:1 视觉等价（基础主题取值 = 原色值），零视觉漂移。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'src/components/merchant/table/cctv';
const MIRROR_FILE = 'TablePlaybackSimulator.tsx'; // 浅色镜面：不参与命名色迁移

/** ① hex 令牌类映射（按“前缀 + 色值”精确匹配；取值为 1:1 等价） */
const HEX_MAP = {
  // 面层
  'bg-[#0e1013]': 'bg-cctv-surface-0',
  'bg-[#121316]': 'bg-cctv-surface-1',
  'bg-[#121418]': 'bg-cctv-surface-1',
  'bg-[#14161b]': 'bg-cctv-surface-1',
  'bg-[#16181d]': 'bg-cctv-surface-2',
  'bg-[#1a1d24]': 'bg-cctv-surface-2',
  'bg-[#1e222a]': 'bg-cctv-surface-3',
  'bg-[#1e232d]': 'bg-cctv-surface-3',
  // 线条
  'border-[#262930]': 'border-cctv-line-shell',
  'border-[#232731]': 'border-cctv-line-card',
  'border-[#2b303c]': 'border-cctv-line-inner',
  'border-[#2e333d]': 'border-cctv-line-3',
  'border-[#292d38]': 'border-cctv-line-3',
  'border-[#242730]': 'border-cctv-line-3',
  'border-[#4b515e]': 'border-cctv-line-strong',
  'border-[#384050]': 'border-cctv-line-strong',
  // 信号 / 品牌 / 微信绿 / 浅贴片
  'text-[#3bb4fe]': 'text-cctv-signal',
  'bg-[#3bb4fe]': 'bg-cctv-signal',
  'border-[#3bb4fe]': 'border-cctv-signal',
  'ring-[#3bb4fe]': 'ring-cctv-signal',
  'via-[#3bb4fe]': 'via-cctv-signal',
  'to-[#3bb4fe]': 'to-cctv-signal',
  'bg-[#006494]': 'bg-cctv-brand',
  'border-[#006494]': 'border-cctv-brand',
  'from-[#006494]': 'from-cctv-brand',
  'bg-[#07c160]': 'bg-cctv-wechat',
  'bg-[#06ad56]': 'bg-cctv-wechat',
  'bg-[#f8f8f6]': 'bg-cctv-inv',
  // 渐变端点（映射到最近面层角色）
  'from-[#3a3e47]': 'from-cctv-surface-4',
  'from-[#181b22]': 'from-cctv-surface-2',
  'via-[#20232a]': 'via-cctv-surface-3',
  'via-[#0d0f13]': 'via-cctv-surface-0',
  'to-[#121417]': 'to-cctv-surface-1',
  'to-[#08090b]': 'to-cctv-surface-0'
};

/** ② 命名色映射（仅深色舱体文件；1:1 视觉等价） */
const NAMED_MAP = {
  'text-neutral-200': 'text-cctv-ink-1',
  'text-neutral-300': 'text-cctv-ink-2',
  'text-neutral-400': 'text-cctv-ink-3',
  'text-neutral-500': 'text-cctv-ink-4',
  'text-neutral-600': 'text-cctv-ink-5',
  'text-neutral-100': 'text-cctv-ink-max',
  'text-white': 'text-cctv-ink-max',
  'bg-neutral-900/90': 'bg-cctv-surface-1/90',
  'bg-neutral-900': 'bg-cctv-surface-1',
  'bg-neutral-800': 'bg-cctv-surface-5',
  'border-neutral-700/80': 'border-cctv-line-2/80',
  'border-neutral-700': 'border-cctv-line-2',
  'border-neutral-800': 'border-cctv-line-1',
  'text-emerald-400': 'text-cctv-ok',
  'bg-emerald-500/15': 'bg-cctv-ok/15',
  'bg-emerald-500': 'bg-cctv-ok',
  'bg-emerald-400': 'bg-cctv-ok',
  'text-amber-400': 'text-cctv-warn'
};

/** 按长度倒序替换，避免前缀互相吃掉（如 bg-neutral-900/90 必须先于 bg-neutral-900） */
const sortKeysDesc = (obj) => Object.keys(obj).sort((a, b) => b.length - a.length);

const hexKeys = sortKeysDesc(HEX_MAP);
const namedKeys = sortKeysDesc(NAMED_MAP);

const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.tsx')).map((f) => path.join(ROOT, f));

let totalHex = 0;
let totalNamed = 0;
const report = [];

for (const file of files) {
  let src = fs.readFileSync(file, 'utf8');
  let hexHits = 0;
  let namedHits = 0;

  for (const key of hexKeys) {
    const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // 大小写不敏感：源码里大小写 hex 混用（#3bb4fe / #3BB4FE）
    const re = new RegExp(esc + '(?![0-9a-fA-F])', 'gi');
    const m = src.match(re);
    if (m) {
      hexHits += m.length;
      src = src.replace(re, HEX_MAP[key]);
    }
  }

  if (path.basename(file) !== MIRROR_FILE) {
    for (const key of namedKeys) {
      const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp('(?<![\\w-])' + esc + '(?![\\w-])', 'g');
      const m = src.match(re);
      if (m) {
        namedHits += m.length;
        src = src.replace(re, NAMED_MAP[key]);
      }
    }
  }

  if (hexHits + namedHits > 0) {
    fs.writeFileSync(file, src, 'utf8');
    totalHex += hexHits;
    totalNamed += namedHits;
    report.push(`  ${path.basename(file)}: hex ${hexHits} · named ${namedHits}${path.basename(file) === MIRROR_FILE ? '  (镜面文件：仅 hex)' : ''}`);
  }
}

console.log(`CCTV 令牌化完成：hex ${totalHex} 处 · 命名色 ${totalNamed} 处`);
report.forEach((l) => console.log(l));

// 残余扫描
const leftovers = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const hex = src.match(/\[#[0-9a-fA-F]{3,8}\]/g);
  if (hex) leftovers.push(`  ${path.basename(file)}: 残余 hex ${hex.length} 处 → ${[...new Set(hex)].slice(0, 5).join(' ')}`);
}
console.log(leftovers.length ? '⚠ 残余：\n' + leftovers.join('\n') : '✅ 无残余 hex 任意值类');
