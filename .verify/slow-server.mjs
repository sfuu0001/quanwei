/**
 * 限速静态预览服务 —— 让用户在本机直观看到「真实链路下的首屏骨架」
 *
 * 为什么需要它：
 *   本机回环速度极快（986KB 几十毫秒就下完），骨架只闪现 200ms，肉眼看不到。
 *   本服务把每个响应按 ~50KB/s 吐出去，模拟线上实测到的 47KB/s 链路，
 *   于是骨架会停留十几秒 —— 正好可以观察它长什么样、切换时是否跳动。
 *
 * 用法：node .verify/slow-server.mjs [端口] [KB/s]
 *   默认 http://127.0.0.1:4176/ ，50 KB/s
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.argv[2] || 4176);
const KBPS = Number(process.argv[3] || 50);
const ROOT = 'C:/Users/Public/wb-p0-ws/dist';
const CHUNK = 8 * 1024;
const DELAY_MS = Math.round((CHUNK / 1024 / KBPS) * 1000); // 每 8KB 停多久

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);

  // SPA 兜底 + 安全（禁止越出 ROOT）
  if (!file.startsWith(path.resolve(ROOT))) {
    res.writeHead(403).end('forbidden');
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(ROOT, 'index.html');
  }

  const ext = path.extname(file).toLowerCase();
  const stat = fs.statSync(file);
  const isHtml = ext === '.html';

  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    // HTML 不快取，方便反复刷新观察；静态资源照常长缓存
    'Cache-Control': isHtml ? 'no-store' : 'public, max-age=31536000, immutable',
  });

  const data = fs.readFileSync(file);
  const total = data.length;

  // HTML 不限速（否则 TTFB 会失真，看不出「骨架何时出现」）
  if (isHtml) {
    res.end(data);
    return;
  }

  let offset = 0;
  while (offset < total) {
    if (res.writableEnded) return;
    const chunk = data.subarray(offset, offset + CHUNK);
    const ok = res.write(chunk);
    offset += CHUNK;
    if (!ok) await new Promise((r) => res.once('drain', r));
    if (offset < total) await sleep(DELAY_MS);
  }
  res.end();
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`慢速预览: http://127.0.0.1:${PORT}/  (${KBPS} KB/s)`);
  console.log(`静态根目录: ${ROOT}`);
});
