/**
 * PrintBridge Supervisor (2026-10-01)
 * ---------------------------------------------------------------------------
 * 为什么需要它：Node 进程启动即把 bridge.js 载入内存，之后改文件不生效。
 * 此前每次更新代码都要人工「结束进程 + 重新启动」，忘记就会一直跑旧代码
 * （前端探测不到新能力，静默降级，极难排查）。
 *
 * 职责（把逻辑放在 Node 里而不是批处理：可测试、可写日志、无编码坑）：
 *   1) 拉起 bridge.js（用当前 node 可执行文件，避免 PATH 差异）
 *   2) 退出码 42 = 「源码已更新」→ 立即重载（无退避）
 *   3) 其它非 0 退出 → 3 秒退避后重启（崩溃自愈）
 *   4) 退出码 0 → 正常停止，监督器一并退出（含单实例保护场景）
 *   5) 日志落盘 print-bridge/logs/supervisor.log
 *
 * 用法（唯一入口 start-bridge.cmd 会调用它）: node supervisor.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE = path.join(__dirname, 'bridge.js');
const LOG_DIR = path.join(__dirname, 'logs');
const LOG = path.join(LOG_DIR, 'supervisor.log');
const CODE_CHANGED = 42; // 约定：bridge.js 检测到源码更新后以此码退出
const BACKOFF_MS = 3000;

let stopping = false;
let restarts = 0;

try { fs.mkdirSync(LOG_DIR, { recursive: true }); } catch { /* ignore */ }

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  try { fs.appendFileSync(LOG, line + '\n'); } catch { /* ignore */ }
  console.log(`[supervisor] ${msg}`);
}

function startBridge() {
  const child = spawn(process.execPath, [BRIDGE], { stdio: 'inherit', cwd: __dirname });

  child.on('exit', (code, signal) => {
    if (stopping) {
      log('bridge stopped by user signal - supervisor exiting');
      process.exit(0);
    }
    log(`bridge exited (code=${code}, signal=${signal || 'none'})`);

    if (code === CODE_CHANGED) {
      log('source code changed on disk -> reloading immediately');
      restarts += 1;
      setTimeout(startBridge, 300);
      return;
    }
    if (code === 0) {
      log('bridge stopped normally (port busy or user close) - supervisor exiting');
      process.exit(0);
    }
    restarts += 1;
    log(`unexpected exit -> restart #${restarts} in ${BACKOFF_MS / 1000}s`);
    setTimeout(startBridge, BACKOFF_MS);
  });

  child.on('error', (err) => {
    log(`spawn failed: ${err.message} -> retry in ${BACKOFF_MS / 1000}s`);
    setTimeout(startBridge, BACKOFF_MS);
  });
}

process.on('SIGINT', () => { stopping = true; log('SIGINT received'); });
process.on('SIGTERM', () => { stopping = true; log('SIGTERM received'); });
process.on('SIGHUP', () => { stopping = true; log('SIGHUP received'); });

log(`supervisor started (node=${process.execPath})`);
startBridge();
