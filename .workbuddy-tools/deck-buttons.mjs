/**
 * 按钮规范化迁移脚本 (DECK v2 Button System)
 * 用法: node .workbuddy-tools/deck-buttons.mjs
 * ---------------------------------------------------------------------------
 * 只做两件事（刻意保守，零配色改动）：
 *   (1) 收敛尺寸：按现有高度档映射为 deck-btn-{size}，并移除冲突的
 *       h / px / py / rounded / text 尺寸类与 gap 类
 *   (2) 注入基座：deck-btn（带来 active 按下反馈 / disabled 禁用态 / focus-visible 焦点环）
 * 刻意不动：颜色类、条件分支（isSelected ? ... : ...）、结构与逻辑。
 * 跳过：下拉菜单项（text-left / justify-between / w-full）——它们是列表项不是按钮。
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'src/components/merchant/console';

/** 高度档 → 尺寸类 */
const SIZE_BY_HEIGHT = { '6': 'sm', '7': 'md', '8': 'lg', '9': 'xl' };

/** 需要移除的、与新系统冲突的尺寸类（用"前缀捕获 + 负向前瞻"以避免 ] 后 \b 失效的坑） */
const TOKEN_PATTERNS = [
  'h-(?:\\[[0-9.]+(?:px)?\\]|[0-9.]+(?:\\.[0-9]+)?)',
  'px-(?:\\[[0-9.]+(?:px)?\\]|[0-9.]+(?:\\.[0-9]+)?)',
  'py-(?:\\[[0-9.]+(?:px)?\\]|[0-9.]+(?:\\.[0-9]+)?)',
  'rounded-(?:\\[[0-9a-z]+\\]|(?:[a-z]+:)?[a-z0-9]+)',
  'text-(?:xs|sm|base|lg|\\[[0-9.]+px\\])',
  'gap-(?:\\[[0-9.]+(?:px)?\\]|[0-9.]+)',
  'font-(?:medium|semibold|normal)'
];
const STRIP = TOKEN_PATTERNS.map(
  (p) => new RegExp(`(^|[\\s"'\`{])${p}(?![\\w-])`, 'g')
);

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(p)) out.push(p);
  }
  return out;
}

/** 清除与新按钮系统冲突的尺寸类，并压缩空白 */
function applyStrip(body) {
  let next = body;
  for (const re of STRIP) next = next.replace(re, ' ');
  return next.replace(/[ \t]{2,}/g, ' ').replace(/^\s+/, '').trim();
}

let changed = 0;
const log = [];

for (const file of walk(ROOT)) {
  let src = fs.readFileSync(file, 'utf8');
  let out = '';
  let i = 0;
  let touched = 0;

  while (i < src.length) {
    const start = src.indexOf('<button', i);
    if (start < 0) { out += src.slice(i); break; }
    out += src.slice(i, start);

    // 平衡扫描到标签结束
    let j = start + 7;
    let depth = 0;
    let inStr = null;
    for (; j < src.length; j++) {
      const c = src[j];
      if (inStr) { if (c === inStr && src[j - 1] !== '\\') inStr = null; continue; }
      if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
      if (c === '{') { depth++; continue; }
      if (c === '}') { depth--; continue; }
      if (c === '>' && depth === 0) break;
    }
    let tag = src.slice(start, j + 1);

    const isMenuLike = /text-left|justify-between|w-full/.test(tag);
    const hasClass = /className=/.test(tag);

    if (hasClass && !isMenuLike) {
      const hMatch = tag.match(/\bh-(\[?[0-9.]+(?:px)?\]?|[0-9.]+)/);
      let size = null;
      if (hMatch && SIZE_BY_HEIGHT[hMatch[1]]) size = SIZE_BY_HEIGHT[hMatch[1]];

      if (!size) {
        // 无固定高度：按内距判档
        if (/\bpx-1\.5\b/.test(tag) && /\bpy-0\.5\b/.test(tag)) size = '2xs';
        else if (/\bpx-2\b/.test(tag) && /\bpy-0\.5\b/.test(tag)) size = 'xs';
        else if (/\bpx-2\.5\b/.test(tag) && /\bpy-1\b/.test(tag)) size = 'xs';
        else if (/\bw-6\b/.test(tag) && /\bh-6\b/.test(tag)) size = 'sm';
      }

      if (size) {
        // 图标按钮判定：仅含 material 图标、无文字标签
        const iconOnly = /material-symbols-outlined/.test(tag) && !/material-symbols-outlined[^>]*>[^<]*<\/span>\s*[A-Za-z\u4e00-\u9fa5]/.test(tag);
        const inject = `deck-btn deck-btn-${size}${iconOnly ? ' deck-btn-icon' : ''} `;

        const attrIdx = tag.indexOf('className=');
        if (attrIdx >= 0) {
          const vStart = attrIdx + 'className='.length;
          const open = tag[vStart];
          // 形态 A：className={`...`}（模板字符串）
          if (open === '{' && tag[vStart + 1] === '`') {
            const closeIdx = tag.indexOf('`}', vStart + 2);
            if (closeIdx > 0) {
              const body = tag.slice(vStart + 2, closeIdx);
              const next = applyStrip(body);
              tag = tag.slice(0, vStart + 2) + inject + next + tag.slice(closeIdx);
              touched++;
            }
          }
          // 形态 B：className="..." / '...'（普通字符串）
          else if (open === '"' || open === "'") {
            const closeIdx = tag.indexOf(open, vStart + 1);
            if (closeIdx > 0) {
              const body = tag.slice(vStart + 1, closeIdx);
              const next = applyStrip(body);
              tag = tag.slice(0, vStart + 1) + inject + next + tag.slice(closeIdx);
              touched++;
            }
          }
        }
      }
    }

    out += tag;
    i = j + 1;
  }

  if (touched > 0) {
    fs.writeFileSync(file, out, 'utf8');
    changed += touched;
    log.push(`${path.relative(process.cwd(), file)}: ${touched}`);
  }
}

console.log(`按钮规范化: ${changed} 个`);
log.forEach((l) => console.log('  ' + l));
