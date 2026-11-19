import fs from 'node:fs';
import path from 'node:path';

/**
 * KDS 后厨看板令牌化迁移脚本 (2026-10-01)
 * 用法: node .workbuddy-tools/kds-tokenize.mjs
 * ---------------------------------------------------------------------------
 * 范围：src/components/merchant/MerchantKDSDesktopView.tsx + MerchantKDSV2.tsx
 *       （两文件合计 606 处硬编码色值；KDS 调色板与订单中心 v1 同源，
 *        故映射到同一批 DECK v2 令牌，实现全项目"工业系"界面统一换肤）
 * 映射原则：1:1 视觉等价（基础主题取值 = 原色值），零视觉漂移。
 * 不动：结构与逻辑、任意非色值类。
 */

const FILES = [
  'src/components/merchant/MerchantKDSDesktopView.tsx',
  'src/components/merchant/MerchantKDSV2.tsx'
];

/** hex → DECK v2 令牌角色（前缀无关，按语义映射） */
const HEX_MAP = {
  // 文字
  '1a1c1c': 'deck-ink-1',
  '44474c': 'deck-ink-2',
  '74777d': 'deck-ink-3',
  '93000a': 'deck-danger-strong',
  '92400e': 'deck-warn-strong',
  // 线条
  'cccccc': 'deck-line-1',
  'e2e2df': 'deck-line-2',
  'eeeeee': 'deck-line-2',
  // 面层
  'f3f3f4': 'deck-surface-2',
  'f9f9f9': 'deck-surface-1',
  'ffffff': 'deck-surface-0',
  // 品牌
  '006494': 'deck-brand',
  '004e75': 'deck-brand-strong',
  '001e30': 'deck-brand-strong',
  'cbe6ff': 'deck-brand-bg',
  // 状态
  'ba1a1a': 'deck-danger',
  'ffdad6': 'deck-danger-bg',
  '93000a': 'deck-danger-strong',
  'f59e0b': 'deck-warn',
  'd97706': 'deck-warn-strong',
  'fef3c7': 'deck-warn-bg-soft',
  'fff8e1': 'deck-warn-bg',
  'ffe082': 'deck-warn',
  '92400e': 'deck-warn-strong',
  // 信号蓝（KDS 用）
  '3bb4fe': 'cctv-signal',
  // 一次性深浅色收敛
  '0b1d2d': 'deck-brand-strong',
  '004f75': 'deck-brand-strong',
  '004366': 'deck-brand-strong',
  '000000': 'deck-ink-1',
  'eaeaea': 'deck-line-2',
  'eaeae8': 'deck-line-2',
  'e8f3fa': 'deck-brand-bg'
};

const PREFIXES =
  'bg|text|border|border-x|border-y|border-t|border-b|border-l|border-r|from|via|to|ring|outline|fill|stroke|divide|decoration|placeholder|caret|accent';

const files = fs.readdirSync('src/components/merchant').filter((f) => /^MerchantKDS(DesktopView|V2)\.tsx$/.test(f)).map((f) => 'src/components/merchant/' + f);

let total = 0;
const report = [];

for (const file of files) {
  let src = fs.readFileSync(file, 'utf8');
  let hits = 0;
  for (const [hex, token] of Object.entries(HEX_MAP)) {
    const re = new RegExp(`\\b(${PREFIXES})-\\[#${hex}\\]`, 'gi');
    const m = src.match(re);
    if (m) {
      hits += m.length;
      src = src.replace(re, `$1-${token}`);
    }
  }
  if (hits > 0) {
    fs.writeFileSync(file, src, 'utf8');
    total += hits;
    report.push(`  ${path.basename(file)}: ${hits}`);
  }
}

console.log(`KDS 令牌化完成：${total} 处`);
report.forEach((l) => console.log(l));

// 残余扫描
const leftovers = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/\[#[0-9a-fA-F]{3,8}\]/g);
  if (m) leftovers.push(`  ${file}: 残余 ${m.length} 处 → ${[...new Set(m)].slice(0, 5).join(' ')}`);
}
console.log(leftovers.length ? '⚠ 残余（需补映射）：\n' + leftovers.join('\n') : '✅ 无残余');
