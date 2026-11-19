#!/usr/bin/env node
/**
 * Urban Radar 本地打印桥 (Local Print Bridge) — 零依赖 Node HTTP 服务
 * ---------------------------------------------------------------------------
 * 监听 127.0.0.1:17778，把网页端下发的 JSON 排版作业交给 Windows 打印队列
 * (GDI PrintDocument) 直出 POS-80 热敏机；并托管分票别排版样式的读写。
 *
 * 接口契约 (与 src/utils/localPrintBridge.ts 完全对应)：
 *   GET  /api/status          -> { online, printer, present, status, queue, version }
 *   GET  /api/style?type=X    -> { ok, style }
 *   POST /api/style           <- { style, ticketType }        -> { ok }
 *   POST /api/print           <- { type:'layout'|'preview'|'text'|'raw'|'image', ... }
 *                             -> layout/text/raw/image: { ok, ms }
 *                               (image: 网页端点阵化 PNG base64 → GDI 1:1 / 100% 缩放直出)
 *                             -> preview:        { ok, pngBase64, ms }
 *   POST /api/link/probe      <- { ip, port }  -> { ok, latencyMs, error? }
 *   GET  /api/printers        -> { ok, printers:[{name,valid,isDefault,printableWidthMm}], defaultPrinter }
 *   POST /api/print (type:'tcp-raw') <- { ip, port, rawBase64 } -> { ok, bytes, ms }
 *   GET  /api/jobs            -> 最近打印流水
 *   GET  /                    -> 打印桥控制面板
 *
 * 关于 RAW TCP（2026-09-27 新增，PRD-PRT-2026-002）：
 *   浏览器出于安全模型**无法发起任意 TCP 连接**，所以网页端不能直连网口打印机的
 *   9100 原始端口。桥运行在 Node 里，可以——因此把「网口/WiFi 打印机的握手与
 *   裸字节下发」交给桥代理。这补上了 printClusterCommands.ts 记录的约束缺口：
 *   **GDI 打整张排版，TCP 打控制指令**。
 *   注意：早先的 `type:'raw'` 拒绝的是 **winspool 直通**（Windows 打印后台透传），
 *   与这里的 TCP RAW 是两套不同机制，故本文件不放开旧 raw，而是新增 tcp-raw。
 *
 * 设计要点：
 *   · 零依赖：只用 Node 内置模块
 *   · 子进程 stdio 全忽略，作业结果经 result.json 回传 —— 既规避 Windows 管道编码问题，
 *     也保证在受限 stdio 环境下依旧可运行
 *   · 打印作业串行排队，避免多张票据交叉出纸
 *   · 桥未就绪 / 失败一律返回 ok:false，不抛异常、不阻塞网页端
 *
 * 启动: node bridge.js    (或双击 start-bridge.cmd)
 */

import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.BRIDGE_PORT || 17778);
const HOST = process.env.BRIDGE_HOST || '127.0.0.1';
const DEFAULT_PRINTER = process.env.BRIDGE_PRINTER || 'POS-80';
const STYLE_DIR = path.join(__dirname, 'styles');
const TMP_DIR = path.join(__dirname, 'tmp');
const SCRIPT = path.join(__dirname, 'print_raw.ps1');
const VERSION = '1.1.1';

for (const d of [STYLE_DIR, TMP_DIR]) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

const TICKET_TYPES = [
  'dine_in',
  'pickup',
  'delivery',
  'kitchen_station',
  'pass_check',
  'shift_settle',
  'selftest',
  'customer',
  'kitchen'
];

/**
 * 分票别出厂样式 —— 必须与前端 src/utils/localPrintBridge.ts 的 DEFAULT_PRINT_STYLES 逐票别对齐。
 * 早期版本用单一扁平出厂样式，会把「档口拆单联/传菜复核联」的 showPrice=false 语义抹平成 true，
 * 导致无价格联别在小票上打印出金额与结算。
 */
const FACTORY_STYLES = {
  dine_in: {
    fontFamily: 'light', fontSizePt: 9,
    marginLeftMm: 3, marginRightMm: 3, marginTopMm: 4, marginBottomMm: 3,
    paperWidthMm: 80, lineSpacing: 'normal', headerScale: 1.5, feedLines: 3,
    showPrice: true, showWifi: true, showQrCode: true
  },
  pickup: {
    fontFamily: 'light', fontSizePt: 9,
    marginLeftMm: 3, marginRightMm: 3, marginTopMm: 4, marginBottomMm: 3,
    paperWidthMm: 80, lineSpacing: 'compact', headerScale: 2.0, feedLines: 3,
    showPrice: true, showQrCode: true
  },
  delivery: {
    fontFamily: 'light', fontSizePt: 9,
    marginLeftMm: 3, marginRightMm: 3, marginTopMm: 4, marginBottomMm: 4,
    paperWidthMm: 80, lineSpacing: 'normal', headerScale: 1.5, feedLines: 4,
    showPrice: true, showFoodSafetySeal: true, showQrCode: false
  },
  kitchen_station: {
    fontFamily: 'regular', fontSizePt: 10.5,
    marginLeftMm: 2, marginRightMm: 2, marginTopMm: 3, marginBottomMm: 3,
    paperWidthMm: 80, lineSpacing: 'compact', headerScale: 1.5, feedLines: 3,
    showPrice: false, showWifi: false, showQrCode: false
  },
  pass_check: {
    fontFamily: 'regular', fontSizePt: 9.5,
    marginLeftMm: 3, marginRightMm: 3, marginTopMm: 3, marginBottomMm: 3,
    paperWidthMm: 80, lineSpacing: 'compact', headerScale: 1.5, feedLines: 3,
    showPrice: false, showWifi: false, showQrCode: false
  },
  shift_settle: {
    fontFamily: 'light', fontSizePt: 8.5,
    marginLeftMm: 3, marginRightMm: 3, marginTopMm: 4, marginBottomMm: 4,
    paperWidthMm: 80, lineSpacing: 'compact', headerScale: 1.5, feedLines: 3,
    showPrice: true, showWifi: false, showQrCode: false
  },
  selftest: {
    fontFamily: 'light', fontSizePt: 9,
    marginLeftMm: 4, marginRightMm: 4, marginTopMm: 4, marginBottomMm: 4,
    paperWidthMm: 80, lineSpacing: 'normal', headerScale: 1.0, feedLines: 3,
    showPrice: false, showWifi: false, showQrCode: true
  },
  customer: {
    fontFamily: 'light', fontSizePt: 9,
    marginLeftMm: 4, marginRightMm: 4, marginTopMm: 4, marginBottomMm: 4,
    paperWidthMm: 80, lineSpacing: 'normal', headerScale: 1.5, feedLines: 3,
    showPrice: true, showWifi: true, showQrCode: true
  },
  kitchen: {
    fontFamily: 'regular', fontSizePt: 10.5,
    marginLeftMm: 3, marginRightMm: 3, marginTopMm: 3, marginBottomMm: 3,
    paperWidthMm: 80, lineSpacing: 'compact', headerScale: 1.5, feedLines: 3,
    showPrice: false
  }
};

const ELEMENT_FLAGS = ['showPrice', 'showWifi', 'showQrCode', 'showFoodSafetySeal', 'showOptionNotes'];

const normalizeTicket = (t) => (TICKET_TYPES.includes(t) ? t : 'customer');
const factoryOf = (t) => FACTORY_STYLES[normalizeTicket(t)] || FACTORY_STYLES.customer;

// ---------------------------------------------------------------------------
// 样式持久化 (分票别每票别独立文件)
// ---------------------------------------------------------------------------
const styleFile = (t) => path.join(STYLE_DIR, `style_${t}.json`);

/**
 * 以票别出厂样式为基线做「补全式」合并：
 *   · 只接受形状合法的字段，非法值一律回落出厂值
 *   · 绝不凭空捏造 show* 开关 —— 客户端没显式给，就沿用该票别出厂语义
 */
function sanitizeStyle(raw, ticketType) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = { ...factoryOf(ticketType) };

  if (['light', 'regular', 'simsun'].includes(src.fontFamily)) out.fontFamily = src.fontFamily;

  const num = (key, lo, hi, round) => {
    const v = Number(src[key]);
    if (!Number.isFinite(v)) return;
    const c = Math.min(hi, Math.max(lo, v));
    out[key] = round ? Math.round(c) : c;
  };
  num('fontSizePt', 6, 16);
  num('marginLeftMm', 0, 15);
  num('marginRightMm', 0, 15);
  num('marginTopMm', 0, 15);
  num('marginBottomMm', 0, 15);
  num('feedLines', 0, 8, true);

  if (src.paperWidthMm !== undefined) out.paperWidthMm = Number(src.paperWidthMm) === 58 ? 58 : 80;
  if (['compact', 'normal', 'relaxed'].includes(src.lineSpacing)) out.lineSpacing = src.lineSpacing;
  if ([1, 1.5, 2].includes(Number(src.headerScale))) out.headerScale = Number(src.headerScale);
  if (['sm', 'md', 'lg'].includes(src.qrScale)) out.qrScale = src.qrScale;
  // 非打印区可调：仅接受合法数值，最终仍由 print_raw.ps1 收窄到驱动物理上限
  const pw = Number(src.printableWidthMm);
  if (Number.isFinite(pw) && pw > 10) out.printableWidthMm = Math.min(200, Math.round(pw * 100) / 100);

  for (const k of ELEMENT_FLAGS) {
    if (typeof src[k] === 'boolean') out[k] = src[k];
  }
  return out;
}

function readStyle(ticketType) {
  const t = normalizeTicket(ticketType);
  try {
    const raw = fs.readFileSync(styleFile(t), 'utf8');
    return sanitizeStyle(JSON.parse(raw), t);
  } catch {
    return { ...factoryOf(t) };
  }
}

function writeStyle(ticketType, style) {
  const t = normalizeTicket(ticketType);
  const clean = sanitizeStyle(style, t);
  fs.writeFileSync(styleFile(t), JSON.stringify(clean, null, 2), 'utf8');
  return { ticketType: t, style: clean };
}

// ---------------------------------------------------------------------------
// 打印流水
// ---------------------------------------------------------------------------
const jobs = [];
function addJob(entry) {
  jobs.unshift(entry);
  if (jobs.length > 60) jobs.length = 60;
}

// ---------------------------------------------------------------------------
// PowerShell GDI 作业执行 (串行队列)
// ---------------------------------------------------------------------------
const PS_EXE = process.env.BRIDGE_PS || 'powershell.exe';
let queueChain = Promise.resolve();
let pending = 0;

function runGdiJob(job) {
  return new Promise((resolve) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const jobDir = path.join(TMP_DIR, id);
    fs.mkdirSync(jobDir, { recursive: true });
    const jobPath = path.join(jobDir, 'job.json');
    const resultPath = path.join(jobDir, 'result.json');
    fs.writeFileSync(jobPath, JSON.stringify(job), 'utf8');

    const started = Date.now();
    const child = spawn(
      PS_EXE,
      ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-JobPath', jobPath],
      { stdio: 'ignore', windowsHide: true }
    );

    const done = (result) => {
      const ms = Date.now() - started;
      try {
        fs.rmSync(jobDir, { recursive: true, force: true });
      } catch {}
      resolve({ ...result, ms });
    };

    child.on('error', (err) => done({ ok: false, error: `无法启动 PowerShell: ${err.message}` }));

    child.on('exit', (code) => {
      let result = null;
      try {
        result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
      } catch {
        result = { ok: false, error: `GDI 渲染器未产出结果 (exit ${code})` };
      }
      if (result.ok && result.mode === 'preview' && result.pngPath) {
        try {
          result.pngBase64 = fs.readFileSync(result.pngPath).toString('base64');
        } catch (e) {
          result = { ok: false, error: `预览位图读取失败: ${e.message}` };
        }
      }
      done(result);
    });
  });
}

function enqueue(job) {
  pending++;
  const task = queueChain.then(() => runGdiJob(job));
  queueChain = task.catch(() => {});
  return task.finally(() => {
    pending--;
  });
}

// ---------------------------------------------------------------------------
// 真实可打印宽度探测 (懒加载 + 缓存)
//   热敏机标称纸宽 ≠ 可打印宽度 (80mm 卷纸实测 71.95mm)，
//   网页端据此把「实时出纸仿真」按真实纸面几何渲染，避免屏幕看不出的溢出。
// ---------------------------------------------------------------------------
let geometryCache = null;
let geometryPending = null;

async function getGeometry() {
  if (geometryCache) return geometryCache;
  if (!geometryPending) {
    geometryPending = runGdiJob({ mode: 'geometry', printerName: DEFAULT_PRINTER })
      .then((r) => {
        geometryCache = r && r.ok ? r : null;
        return geometryCache;
      })
      .catch(() => null)
      .finally(() => {
        geometryPending = null;
      });
  }
  return geometryPending;
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendJson(res, obj, status = 200) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length });
  res.end(body);
}

// ---------------------------------------------------------------------------
// RAW TCP 直通（PRD-PRT-2026-002）
// ---------------------------------------------------------------------------
/** 只允许连内网/本机地址，避免桥被当成任意端口扫描器 */
function isPrivateHost(ip) {
  const s = String(ip || '').trim();
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return false;
  const p = s.split('.').map(Number);
  if (p.some((n) => n < 0 || n > 255)) return false;
  if (p[0] === 10) return true;                                 // 10.0.0.0/8
  if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;    // 172.16.0.0/12
  if (p[0] === 192 && p[1] === 168) return true;                // 192.168.0.0/16
  if (p[0] === 127) return true;                                // 本机回环
  if (p[0] === 169 && p[1] === 254) return true;                // link-local
  return false;
}

/** 真实 TCP 连接探测：返回**实测**耗时，绝不编造 */
function probeTcp(ip, port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let settled = false;
    const done = (payload) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch {}
      resolve(payload);
    };
    const socket = net.connect({ host: ip, port });
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done({ ok: true, latencyMs: Date.now() - t0 }));
    socket.once('timeout', () =>
      done({ ok: false, latencyMs: Date.now() - t0, error: `连接超时（>${timeoutMs}ms）` })
    );
    socket.once('error', (err) => done({ ok: false, latencyMs: Date.now() - t0, error: explainNetError(err) }));
  });
}

/** 把裸字节写入 <ip>:<port>。RAW 协议无应答报文，写入完成即视为成功。 */
function sendTcpRaw(ip, port, buffer, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let settled = false;
    const done = (payload) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch {}
      resolve(payload);
    };
    const socket = net.connect({ host: ip, port });
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      socket.write(buffer, (err) => {
        if (err) return done({ ok: false, bytes: 0, ms: Date.now() - t0, error: explainNetError(err) });
        // 等 drain 完再断开，避免半包
        socket.end(() => done({ ok: true, bytes: buffer.length, ms: Date.now() - t0 }));
      });
    });
    socket.once('timeout', () =>
      done({ ok: false, bytes: 0, ms: Date.now() - t0, error: `写入超时（>${timeoutMs}ms）` })
    );
    socket.once('error', (err) => done({ ok: false, bytes: 0, ms: Date.now() - t0, error: explainNetError(err) }));
  });
}

/** 把 Node 网络错误码翻译成可执行的中文建议 */
function explainNetError(err) {
  const code = err && err.code ? err.code : '';
  switch (code) {
    case 'ECONNREFUSED':
      return '目标主机拒绝连接（ECONNREFUSED）：该端口无服务，请确认打印机已开机且监听 9100';
    case 'ETIMEDOUT':
      return '连接超时（ETIMEDOUT）：目标不在同一网段或被防火墙拦截';
    case 'EHOSTUNREACH':
      return '主机不可达（EHOSTUNREACH）：IP 可能写错，或打印机不在当前局域网';
    case 'ENETUNREACH':
      return '网络不可达（ENETUNREACH）：本机网络未连接';
    case 'ECONNRESET':
      return '连接被重置（ECONNRESET）：打印机遇忙或协议不匹配';
    default:
      return `网络错误${code ? `（${code}）` : ''}：${(err && err.message) || '未知原因'}`;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 32 * 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error(`JSON 解析失败: ${e.message}`));
      }
    });
    req.on('error', reject);
  });
}

const PANEL_HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Urban Radar 打印桥</title>
<style>
 body{margin:0;background:#f4f4f2;color:#1a1918;font:13px/1.6 "Microsoft YaHei",system-ui,sans-serif}
 .wrap{max-width:720px;margin:0 auto;padding:28px 20px}
 .card{background:#fff;border:1px solid #e2e2df;border-radius:12px;padding:16px 18px;margin-bottom:14px}
 h1{font-size:16px;margin:0 0 4px} .sub{color:#787774;font-size:12px}
 .row{display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #f1f1ef}
 .row:last-child{border-bottom:0}
 .k{color:#787774} .v{font-weight:600}
 .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#0f9d58;margin-right:6px}
 .bar{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
 button{height:32px;padding:0 14px;border-radius:8px;border:1px solid #1a1918;background:#fff;font-weight:700;cursor:pointer}
 button:active{transform:scale(.98)}
 code{background:#f4f4f2;padding:1px 5px;border-radius:4px}
</style></head><body><div class="wrap">
 <div class="card">
  <h1><span class="dot"></span>Urban Radar 本地打印桥</h1>
  <p class="sub">网页端 → 打印桥 (127.0.0.1:17778) → Windows 打印队列 (GDI) → POS-80 热敏机</p>
  <div class="row"><span class="k">版本</span><span class="v">v${VERSION}</span></div>
  <div class="row"><span class="k">目标打印机</span><span class="v">${DEFAULT_PRINTER}</span></div>
  <div class="row"><span class="k">作业队列</span><span class="v" id="q">-</span></div>
  <div class="bar"><button onclick="ping()">刷新状态</button></div>
 </div>
 <div class="card">
  <h1 style="font-size:14px">最近打印流水</h1>
  <div id="jobs" class="sub">加载中…</div>
 </div>
</div>
<script>
 async function ping(){
   const s = await (await fetch('/api/status')).json();
   document.getElementById('q').textContent = (s.queue||0) + ' 个进行中';
   const j = await (await fetch('/api/jobs')).json();
   document.getElementById('jobs').innerHTML = (j.jobs||[]).map(function(x){
     return '<div class="row"><span class="k">'+x.time+' · '+x.type+'</span><span class="v">'+(x.ok?'成功':'失败')+' '+x.ms+'ms</span></div>';
   }).join('') || '暂无流水';
 }
 ping();
</script></body></html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);

  if (req.method === 'OPTIONS') {
    setCors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // ---- 控制面板 ----
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      setCors(res);
      const body = Buffer.from(PANEL_HTML, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length });
      res.end(body);
      return;
    }

    // ---- 状态 ----
    if (req.method === 'GET' && url.pathname === '/api/status') {
      let present = false;
      try {
        present = fs.existsSync(SCRIPT);
      } catch {}
      const geo = await getGeometry();
      return sendJson(res, {
        online: true,
        printer: DEFAULT_PRINTER,
        present,
        status: 'ready',
        queue: pending,
        version: VERSION,
        // 能力清单：前端据此选择通道（旧桥无 image-raw，直接发新类型会被当空文本打印→卡纸）
        capabilities: ['layout', 'preview', 'text', 'image', 'image-raw', 'tcp-raw'],
        // 驱动真实几何：网页端用它把仿真纸面宽度对齐真实纸面
        printableWidthMm: geo ? geo.printableWmm : null,
        nominalWidthMm: geo ? geo.nominalWmm : null,
        headDpi: geo ? geo.dpiX : null
      });
    }

    // ---- 打印流水 ----
    if (req.method === 'GET' && url.pathname === '/api/jobs') {
      return sendJson(res, { ok: true, jobs });
    }

    // ---- 清空系统打印队列（2026-10-05 无限打印事故的打印机层一键修复）----
    // 桥进程以管理员运行（sfuu0），可直接停/清/启 spooler。仅本机回环可调。
    if (req.method === 'POST' && url.pathname === '/api/spooler/purge') {
      const remote = req.socket.remoteAddress || '';
      if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(remote)) {
        return sendJson(res, { ok: false, error: '仅允许本机调用' }, 403);
      }
      const { exec } = require('child_process');
      try {
        await new Promise((resolve) => {
          exec('net stop spooler', { timeout: 20000 }, () => resolve());
        });
        exec('del /Q /F C:\\Windows\\System32\\spool\\PRINTERS\\*.*', { timeout: 15000 }, () => {});
        await new Promise((r2) => setTimeout(r2, 800));
        await new Promise((resolve) => {
          exec('net start spooler', { timeout: 30000 }, (err, stdout) => resolve(err || stdout));
        });
        jobs.length = 0;
        return sendJson(res, { ok: true, message: 'spooler 已重启且队列已清空' });
      } catch (e) {
        return sendJson(res, { ok: false, error: String((e && e.message) || e) }, 500);
      }
    }

    // ---- 枚举本机已安装打印机（PRD-PRT-2026-002）----
    // USB 打印类设备一旦被 Windows 安装，spooler 即持有其端口，浏览器 WebUSB
    // 必然 claimInterface 失败。对这类设备，正解是 GDI 经本桥出纸——
    // 此端点让网页端能列出真正可用的打印机并把它登记为「已链接设备」。
    if (req.method === 'GET' && url.pathname === '/api/printers') {
      const r = await runGdiJob({ mode: 'list-printers', printerName: DEFAULT_PRINTER });
      return sendJson(res, {
        ok: !!r.ok,
        printers: r.printers || [],
        defaultPrinter: r.defaultPrinter || DEFAULT_PRINTER,
        error: r.error,
        ms: r.ms
      });
    }

    // ---- 设备链接探测（RAW TCP 真握手）PRD-PRT-2026-002 ----
    if (req.method === 'POST' && url.pathname === '/api/link/probe') {
      const body = await readBody(req);
      const ip = String(body.ip || '').trim();
      const port = Number(body.port || 9100);
      if (!isPrivateHost(ip)) {
        return sendJson(res, {
          ok: false,
          error: '仅允许探测内网或本机地址（10./172.16-31./192.168./127./169.254.）'
        });
      }
      if (!(port > 0 && port < 65536)) {
        return sendJson(res, { ok: false, error: '端口号非法' });
      }
      const r = await probeTcp(ip, port, Number(body.timeoutMs) || 3000);
      addJob({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        type: 'link-probe',
        ok: !!r.ok,
        ms: r.latencyMs,
        note: r.ok ? `TCP 握手成功 ${ip}:${port} · ${r.latencyMs}ms` : `TCP 握手失败 ${ip}:${port} · ${r.error}`
      });
      return sendJson(res, { ok: !!r.ok, latencyMs: r.latencyMs, ip, port, error: r.error });
    }

    // ---- 读取样式 ----
    if (req.method === 'GET' && url.pathname === '/api/style') {
      const t = url.searchParams.get('type') || 'customer';
      return sendJson(res, { ok: true, style: readStyle(t), ticketType: t });
    }

    // ---- 打印机几何信息（可打印宽/标称宽/DPI，预览端死区绘制与宽度校准用） ----
    if (req.method === 'GET' && url.pathname === '/api/geometry') {
      const g = await getGeometry();
      if (g) return sendJson(res, g);
      return sendJson(res, { ok: false, error: '打印机不可用或未安装: ' + DEFAULT_PRINTER }, 503);
    }

    // ---- 保存样式 ----
    if (req.method === 'POST' && url.pathname === '/api/style') {
      const body = await readBody(req);
      // 兼容 {style:{...}, ticketType} 与裸 style 两种包法
      const payload = body && body.style ? body.style : body;
      const t = body && body.ticketType ? body.ticketType : 'customer';
      const saved = writeStyle(t, payload);
      return sendJson(res, { ok: true, ticketType: saved.ticketType, style: saved.style });
    }

    // ---- 打印 / 预览 ----
    if (req.method === 'POST' && url.pathname === '/api/print') {
      const body = await readBody(req);
      const type = String(body.type || 'text');
      const printerName = body.printerName || DEFAULT_PRINTER;
      const ticketType = TICKET_TYPES.includes(body.ticketType) ? body.ticketType : 'customer';

      if (type === 'raw') {
        addJob({ time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), type: 'raw', ok: false, ms: 0, note: 'winspool RAW 未启用 (本环境不可用，请用 layout 或 tcp-raw)' });
        return sendJson(res, { ok: false, error: 'winspool RAW 通道未启用：请改用 layout（整张排版）或 tcp-raw（网口裸字节）' });
      }

      // ---- 网口 / WiFi 裸字节直通（浏览器做不到，故由桥代理）----
      if (type === 'tcp-raw') {
        const ip = String(body.ip || '').trim();
        const port = Number(body.port || 9100);
        if (!isPrivateHost(ip)) {
          return sendJson(res, { ok: false, error: '仅允许向内网或本机地址下发（10./172.16-31./192.168./127./169.254.）' });
        }
        if (!(port > 0 && port < 65536)) {
          return sendJson(res, { ok: false, error: '端口号非法' });
        }
        let buf;
        try {
          buf = Buffer.from(String(body.rawBase64 || ''), 'base64');
        } catch {
          return sendJson(res, { ok: false, error: 'rawBase64 解码失败' });
        }
        if (!buf || buf.length === 0) {
          return sendJson(res, { ok: false, error: 'rawBase64 为空，无可下发字节' });
        }
        const r = await sendTcpRaw(ip, port, buf, Number(body.timeoutMs) || 5000);
        addJob({
          time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
          type: 'tcp-raw',
          ok: !!r.ok,
          ms: r.ms,
          note: r.ok
            ? `${ip}:${port} 已写入 ${r.bytes} 字节 · ${r.ms}ms`
            : `${ip}:${port} 写入失败 · ${r.error}`
        });
        return sendJson(res, { ok: !!r.ok, bytes: r.bytes, ms: r.ms, ip, port, error: r.error });
      }

      // 未显式传 style 时按票别读取持久化样式，保证「保存即生效」
      const style = sanitizeStyle(body.style || readStyle(ticketType));

      // ---- 转图片打印 (2026-09-30)：网页端点阵化 PNG → GDI 1:1 (100% 缩放) 直出 ----
      // ---- RAW 点阵打印 (2026-10-01)：type='image-raw' 走 ESC/POS GS v 0
      //      经 winspool RAW 直发打印头（绕过驱动光栅化，1px=1dot，无缩放无裁切）----
      if (type === 'image' || type === 'image-raw') {
        const b64 = String(body.imageBase64 || '').trim();
        if (!b64) {
          addJob({ time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), type, ok: false, ms: 0, note: 'imageBase64 为空' });
          return sendJson(res, { ok: false, error: 'imageBase64 为空，无可打印位图' });
        }
        if (b64.length > 24 * 1024 * 1024) {
          return sendJson(res, { ok: false, error: '位图过大 (>24MB base64)，请检查画布尺寸' });
        }
        // PNG 健全性守卫（2026-10-01 卡纸事故加固）：解析 IHDR 拿真实宽高，
        // 拦截垃圾位图 —— 几毫米高的作业会让打印机空走即落刀，切刀位卡纸
        let pngW = 0, pngH = 0;
        try {
          const head = Buffer.from(b64, 'base64').subarray(0, 24);
          if (head.length >= 24 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4E && head[3] === 0x47) {
            pngW = head.readUInt32BE(16);
            pngH = head.readUInt32BE(20);
          }
        } catch { }
        if (pngW < 64 || pngH < 16) {
          addJob({ time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), type, ok: false, ms: 0, note: `垃圾位图已拦截 (${pngW}x${pngH})` });
          return sendJson(res, { ok: false, error: `位图尺寸异常 (${pngW}x${pngH})：宽须≥64px、高须≥16px，疑似垃圾作业已拦截` });
        }
        if (pngW > 1200 || pngH > 8000) {
          return sendJson(res, { ok: false, error: `位图尺寸超限 (${pngW}x${pngH})：宽≤1200px、高≤8000px` });
        }
        const imgJob = type === 'image-raw'
          ? { mode: 'image-raw', printerName, imageBase64: b64, feedLines: Number(body.feedLines) || 6 }
          : { mode: 'image', printerName, imageBase64: b64 };
        const imgResult = await enqueue(imgJob);
        addJob({
          time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
          type,
          printer: printerName,
          ok: !!imgResult.ok,
          ms: imgResult.ms || 0,
          note: imgResult.error || (type === 'image-raw'
            ? `RAW 点阵 ${imgResult.imageWidthPx || '?'}x${imgResult.imageHeightPx || '?'}px · ${imgResult.bytesWritten || '?'}B 已写入打印头 · 1px=1dot`
            : `位图 ${imgResult.imageWidthPx || '?'}x${imgResult.imageHeightPx || '?'}px · 1:1 @${imgResult.dpiX || '?'}dpi · ${imgResult.pages || 0} 页`)
        });
        if (!imgResult.ok) return sendJson(res, { ok: false, error: imgResult.error || '图片打印失败' });
        return sendJson(res, {
          ok: true,
          ms: imgResult.ms,
          printer: imgResult.printer,
          pages: imgResult.pages,
          imageWidthPx: imgResult.imageWidthPx,
          imageHeightPx: imgResult.imageHeightPx,
          bytesWritten: imgResult.bytesWritten,
          dpiX: imgResult.dpiX,
          channel: type
        });
      }

      const gdiMode = type === 'preview' ? 'preview' : type === 'text' ? 'text' : 'print';
      const job = {
        mode: gdiMode,
        printerName,
        title: body.title || '',
        text: body.text || '',
        lines: Array.isArray(body.lines) ? body.lines : [],
        style
      };

      const result = await enqueue(job);
      addJob({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        type,
        ticketType,
        printer: printerName,
        ok: !!result.ok,
        ms: result.ms || 0,
        note:
          result.error ||
          `${result.lines || 0} 行 · ${result.printDpiY || '?'}dpi · 可打印 ${result.printableWmm ?? '?'}mm / 内容 ${
            result.contentWmm ?? '?'
          }mm · 换行宽 ${result.wrapWpx ?? '?'}px · 裁剪 ${result.clipBox || '?'}`
      });

      if (!result.ok) return sendJson(res, { ok: false, error: result.error || '打印桥执行失败' });
      return sendJson(res, {
        ok: true,
        ms: result.ms,
        pngBase64: result.pngBase64,
        printer: result.printer,
        pages: result.pages,
        lines: result.lines,
        lineBoxes: result.lineBoxes,
        headWmm: result.headWmm,
        printableWmm: result.printableWmm,
        contentWmm: result.contentWmm
      });
    }

    setCors(res);
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: '未知接口' }));
  } catch (err) {
    sendJson(res, { ok: false, error: err?.message || '打印桥内部错误' }, 500);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[print-bridge] Urban Radar 本地打印桥 v${VERSION} 已启动`);
  console.log(`[print-bridge] 监听     : http://${HOST}:${PORT}/`);
  console.log(`[print-bridge] 目标打印机: ${DEFAULT_PRINTER}`);
  console.log(`[print-bridge] GDI 渲染器: ${SCRIPT}`);
  console.log(`[print-bridge] 样式目录  : ${STYLE_DIR}`);
});

// 单实例保护：端口被占（桥已在运行）时友好退出而非裸崩——
// 开机自启 + 手动启动按钮并存时，重复拉起是正常场景。
server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.log(`[print-bridge] 端口 ${PORT} 已被占用：打印桥已经在运行了，本窗口自动退出。`);
    console.log('[print-bridge] （无需处理，直接关闭本窗口即可。）');
    process.exit(0);
  }
  throw err;
});

process.on('SIGINT', () => {
  console.log('\n[print-bridge] 正在停止…');
  server.close(() => process.exit(0));
});

// ---------------------------------------------------------------------------
// 自更新 (2026-10-01)：源码变更后自动退出（退出码 42），由 start-bridge.cmd 的
// 监督循环拉起新代码。根治「进程跑旧代码」——此前 bridge.js 改动必须人工重启才
// 生效，导致前端探测不到新能力（如 image-raw）而静默降级。
// 约定：退出码 42 = "代码已更新，请立即重启"；监督脚本据此立即重载，无退避延迟。
// ---------------------------------------------------------------------------
const CODE_CHANGED_EXIT_CODE = 42;

const SELF_PATH = fileURLToPath(import.meta.url);
try {
  let knownMtime = fs.statSync(SELF_PATH).mtimeMs;
  let reloading = false;
  const watcher = fs.watch(SELF_PATH, { persistent: false }, () => {
    if (reloading) return;
    try {
      const now = fs.statSync(SELF_PATH).mtimeMs;
      if (now === knownMtime) return;
      knownMtime = now;
      reloading = true;
      console.log('[print-bridge] bridge.js 已在磁盘更新 → 退出(42)，由监督脚本重载新代码…');
      setTimeout(() => process.exit(CODE_CHANGED_EXIT_CODE), 300);
    } catch { /* 文件瞬时不可读，忽略 */ }
  });
  watcher.on('error', () => { /* 某些文件系统不支持 watch，静默降级为人工重启 */ });
} catch { /* 忽略：无 watch 能力时行为与旧版一致 */ }

