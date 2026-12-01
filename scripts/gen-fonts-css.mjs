/**
 * 生成合并后的字体样式表 public/fonts/fonts.css
 *
 * 背景：原先是 3 个独立的渲染阻塞 <link rel="stylesheet">（fonts-symbols / fonts-main / fonts-hanken）。
 * 在丢包严重的链路上，每多一个阻塞请求就多一次往返，比多几 KB 更贵。
 * 合并为一个文件后：阻塞往返 3 → 1。
 *
 * 同时做两件事：
 *   1. 剔除 Inter 的 8 条 @font-face —— 产物 CSS（index-*.css）里 'Inter' 出现 0 次，纯浪费。
 *   2. 给 Material Symbols 补 font-display: block —— 原本缺失，默认 auto 会阻塞文字渲染最多 3 秒。
 *
 * 幂等：可重复执行，每次从 5 个源文件重新生成。
 */
import fs from 'node:fs';
import path from 'node:path';

const DIR = 'C:/Users/Public/wb-p0-ws/public/fonts';
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

const FACE_RE = /(@font-face\s*\{[\s\S]*?\})/g;

/**
 * 把 CSS 解析成「带前置注释的 @font-face 条目」列表。
 * 只保留注释 + 块本身，丢弃文件级其它噪声（源文件里除这两样没有别的内容）。
 */
function parseFaces(css, sourceLabel) {
  const items = [];
  let last = 0;
  let m;
  FACE_RE.lastIndex = 0;
  while ((m = FACE_RE.exec(css))) {
    const between = css.slice(last, m.index).trim();
    // between 一般是 "/* latin */" 这类切片说明注释
    const block = m[1];
    const family = (block.match(/font-family:\s*['"]?([^'";}]+)['"]?/) || [, ''])[1].trim();
    items.push({ family, comment: between, block, source: sourceLabel });
    last = m.index + block.length;
  }
  return items;
}

function ensureFontDisplay(block, display) {
  if (/font-display\s*:/.test(block)) return block;
  return block.replace(/(@font-face\s*\{)/, `$1\n  font-display: ${display};`);
}

const DROP = new Set(['Inter']);

const groups = [
  { label: 'Space Grotesk / Manrope（正文）', items: parseFaces(read('fonts-main.css'), 'fonts-main') },
  { label: 'Reddit Sans / Source Code Pro（食客端）', items: parseFaces(read('fonts-customer.css'), 'fonts-customer') },
  { label: 'MiSans（食客端中文，unicode-range 分片）', items: parseFaces(read('fonts-misans.css'), 'fonts-misans') },
  { label: 'Hanken Grotesk（局部界面）', items: parseFaces(read('fonts-hanken.css'), 'fonts-hanken') },
  { label: 'Material Symbols（图标，font-display: block）', items: parseFaces(read('fonts-symbols.css'), 'fonts-symbols') },
];

const kept = [];
const dropped = [];
for (const g of groups) {
  for (const it of g.items) {
    if (DROP.has(it.family)) { dropped.push(it.family); continue; }
    kept.push(it);
  }
}

const familyOf = (it) => it.comment || '';
const body = [];
let prevFamily = null;
for (const it of kept) {
  const fam = familyOf(it);
  if (fam) body.push(fam);
  body.push(ensureFontDisplay(it.block, it.family === 'Material Symbols Outlined' ? 'block' : 'swap'));
  body.push('');
  if (fam) prevFamily = fam;
}
void prevFamily;

const families = [...new Set(kept.map((i) => i.family))];
const now = new Date();

const header = `/* ============================================================================
   合并字体样式表（自动生成 · 请勿手改；改源文件后重跑 node scripts/gen-fonts-css.mjs）
   生成时间：${now.toISOString()}
   ----------------------------------------------------------------------------
   合并来源：fonts-main.css + fonts-customer.css + fonts-misans.css + fonts-hanken.css + fonts-symbols.css
   目的：把 5 个渲染阻塞请求压成 1 个（丢包链路上省 4 次往返）
   本表保留 ${kept.length} 条 @font-face 规则，覆盖字族：${families.join(' / ')}
   已剔除：Inter ×${dropped.length}（产物 CSS 中 'Inter' 使用次数为 0）
   全部规则均显式声明 font-display
   ============================================================================ */

`;

const out = header + body.join('\n');

/* 2026-12-01 子路径部署修复：@font-face 的 src 写死根路径 /fonts/，
   在 /app/ 子路径部署下字体请求 404（字体文件实际随部署在 <base>/fonts/），
   font-display:swap 永久停留在系统 fallback —— 手机端金额显示系统黑体的根因。
   改相对路径 url(./)，根 / 与 /app/ 双部署通吃。 */
fs.writeFileSync(path.join(DIR, 'fonts.css'), out.replaceAll('url(/fonts/', 'url(./'));

const checks = [
  ['字节', String(Buffer.byteLength(out))],
  ['@font-face 规则数', String((out.match(/@font-face\s*\{/g) || []).length)],
  ['Inter 残留', String((out.match(/'Inter'/g) || []).length)],
  ['font-display 声明数', String((out.match(/font-display\s*:/g) || []).length)],
  ['孤立注释行', String((out.match(/^\/\* latin/gm) || []).length) + '（应等于规则数）'],
  ['字族', families.join(' / ')],
];
for (const [k, v] of checks) console.log(k.padEnd(22) + v);
