#!/usr/bin/env node
/**
 * 来源粉碎台 · 本地宿主（serve purge-origin.html on http://localhost:3000）
 *
 * 为什么必须占用 3000 端口：
 *   Service Worker 与站点数据都按「来源（origin）」隔离。烧烤系统的 sw.js 注册在
 *   http://localhost:3000 这个来源上，因此只有让页面也从这个来源发出，才能卸载它、
 *   并清掉它名下的 CacheStorage / IndexedDB / localStorage。
 *
 * 用法：
 *   1) 先停掉占用 3000 的服务（通常是本工作区 Urban Radar 的 npm run dev）
 *   2) node purge-origin-server.mjs
 *   3) 浏览器打开 http://localhost:3000/
 *
 * 提示：若页面被旧 Service Worker 抢先接管而打不开，先按 F12 → Application →
 *       Service Workers → 勾选 "Bypass for network"，再刷新即可加载本页。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 3000;
const HOST = '127.0.0.1';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE = path.join(HERE, 'purge-origin.html');

if (!fs.existsSync(PAGE)) {
  console.error(`[错误] 找不到页面文件：${PAGE}`);
  process.exit(1);
}
const html = fs.readFileSync(PAGE);

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('仅支持 GET');
    return;
  }
  // 关键：绝不声明 Service-Worker-Allowed，且显式禁止本页自身被缓存
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
    'X-Robots-Tag': 'noindex',
  });
  res.end(req.method === 'HEAD' ? undefined : html);
});

server.on('error', (err) => {
  const busy = err.code === 'EADDRINUSE' || err.code === 'EACCES';
  if (busy) {
    console.error(`[错误] 无法绑定 ${HOST}:${PORT} —— 端口已被占用（Windows 下常报 EACCES）。`);
    console.error('       极可能是本工作区 Urban Radar 的 `npm run dev` 正在跑。');
    console.error('       必须腾出 3000 端口，本页才能落在正确的来源上。请先停掉它再重试。');
  } else {
    console.error(`[错误] 服务启动失败：${err.message}`);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  来源粉碎台已就绪');
  console.log('  ─────────────────────────────────────────');
  console.log(`  请在浏览器打开：  http://localhost:${PORT}/`);
  console.log('');
  console.log('  页面会先列出该来源下的 Service Worker / 缓存 / IndexedDB / 存储，');
  console.log('  再由你点击「一键全部清除」。');
  console.log('');
  console.log('  清除完成后：关闭该来源所有标签页 → 重新打开 → Ctrl+Shift+R。');
  console.log('  按 Ctrl+C 关闭本服务。');
  console.log('');
});
