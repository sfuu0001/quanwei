// 一次性体积度量脚本（2026-11-10 lazy-split 自验）：读取 dist/index.html，
// 统计 modulepreload 数量，并按 index.html 实际引用的资源累加 raw/gzip 合计（JS 与 CSS 分开），
// 同时单独列出 shared-widgets / shared-table chunk 大小。gzip 用 zlib gzip level 9。
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import zlib from 'node:zlib';

const dist = 'c:/Users/Public/wb-p0-ws/dist';
const assetsDir = join(dist, 'assets');
const html = readFileSync(join(dist, 'index.html'), 'utf8');

// 1) modulepreload 数量
const modulepreloadCount = (html.match(/rel="modulepreload"/g) || []).length;

// 2) 收集 index.html 引用的资源（/assets/... 的 .js 与 .css）
const refRe = /(?:\/assets\/[\w.\-]+\.js|\/assets\/[\w.\-]+\.css)/g;
const refs = [...new Set([...html.matchAll(refRe)].map((m) => m[0]))];

let jsRaw = 0, jsGzip = 0, cssRaw = 0, cssGzip = 0;
const byFile = [];
for (const r of refs) {
  const p = join(dist, r.replace(/^\//, ''));
  if (!existsSync(p)) { byFile.push([r, 'MISSING']); continue; }
  const buf = readFileSync(p);
  const gz = zlib.gzipSync(buf, { level: 9 });
  const isCss = r.endsWith('.css');
  if (isCss) { cssRaw += buf.length; cssGzip += gz.length; }
  else { jsRaw += buf.length; jsGzip += gz.length; }
  byFile.push([r, buf.length, gz.length, isCss ? 'css' : 'js']);
}

// 3) shared-widgets / shared-table chunk
function findChunk(prefix) {
  const files = readdirSync(assetsDir).filter((f) => f.startsWith(prefix) && f.endsWith('.js'));
  return files.map((f) => {
    const buf = readFileSync(join(assetsDir, f));
    return { f, raw: buf.length, gzip: zlib.gzipSync(buf, { level: 9 }).length };
  });
}
const widgets = findChunk('shared-widgets');
const table = findChunk('shared-table');
const utils = findChunk('shared-utils');

const out = [];
out.push('modulepreload 数量: ' + modulepreloadCount);
out.push('');
out.push('index.html 引用资源合计:');
out.push('  JS  raw = ' + (jsRaw / 1024).toFixed(1) + ' KB, gzip = ' + (jsGzip / 1024).toFixed(1) + ' KB');
out.push('  CSS raw = ' + (cssRaw / 1024).toFixed(1) + ' KB, gzip = ' + (cssGzip / 1024).toFixed(1) + ' KB');
out.push('');
out.push('引用资源明细:');
for (const [r, raw, gz, kind] of byFile) {
  if (raw === 'MISSING') out.push('  ' + r + '  -> MISSING');
  else out.push('  ' + r + '  ' + kind + '  raw=' + (raw / 1024).toFixed(1) + 'KB gzip=' + (gz / 1024).toFixed(1) + 'KB');
}
out.push('');
out.push('shared-widgets chunk:');
if (widgets.length === 0) out.push('  (无)');
for (const c of widgets) out.push('  ' + c.f + '  raw=' + (c.raw / 1024).toFixed(1) + 'KB gzip=' + (c.gzip / 1024).toFixed(1) + 'KB');
out.push('shared-table chunk:');
if (table.length === 0) out.push('  (无)');
for (const c of table) out.push('  ' + c.f + '  raw=' + (c.raw / 1024).toFixed(1) + 'KB gzip=' + (c.gzip / 1024).toFixed(1) + 'KB');
out.push('shared-utils chunk:');
if (utils.length === 0) out.push('  (无)');
for (const c of utils) out.push('  ' + c.f + '  raw=' + (c.raw / 1024).toFixed(1) + 'KB gzip=' + (c.gzip / 1024).toFixed(1) + 'KB');

const report = out.join('\n');

// 同时打印到 stdout 以便常规查看
console.log(report);

import('node:fs').then(({ writeFileSync }) => {
  writeFileSync('c:/Users/Public/wb-p0-ws/_lazy_measure_report.txt', report);
});
