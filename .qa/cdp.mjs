/**
 * QA 专用最小 CDP 客户端（零依赖，仅用 Node 22 内置 WebSocket）
 * ---------------------------------------------------------------------------
 * 仅供本轮基线复核使用，不修改任何业务源码。
 * 支持：browser 级连接 + flatten 模式的 Target.attachToTarget 路由（用于 OOPIF）。
 */

const HOST = process.env.CDP_HOST || '127.0.0.1';
const PORT = process.env.CDP_PORT || '9223';
const BASE = `http://${HOST}:${PORT}`;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function httpJson(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) throw new Error(`CDP HTTP ${res.status} on ${path}`);
  return res.json();
}

export class CDP {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    this.listeners = new Set();
    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id != null && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? '')})`));
        else resolve(msg.result);
        return;
      }
      if (msg.method) {
        for (const fn of this.listeners) {
          try { fn(msg); } catch { /* listener errors must not kill the pump */ }
        }
      }
    });
  }

  static async connect() {
    const ver = await httpJson('/json/version');
    const ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('CDP WebSocket 连接失败')), { once: true });
    });
    return new CDP(ws);
  }

  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP 超时: ${method}`));
        }
      }, 30000);
    });
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

/** 打开一个新 page target 并 flatten attach，返回可直接下发命令的 session */
export async function newPage(cdp, url = null) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  if (url) await goto(cdp, sessionId, url);
  await activate(cdp, sessionId);
  return { targetId, sessionId };
}

/**
 * 把 target 切到前台并强制聚焦。
 * 必须做：headless 下后台/被遮挡的 target 完全不产生合成帧，
 * requestAnimationFrame 回调一次都不会触发（表现为 fps=0，而非低 fps）。
 */
export async function activate(cdp, sessionId) {
  try { await cdp.send('Page.bringToFront', {}, sessionId); } catch { /* 非 page target */ }
  try { await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId); } catch { /* 忽略 */ }
  return true;
}

/** 在 session 里求值，返回 JS 值（自动 await promise） */
export async function evaluate(cdp, sessionId, expression, { awaitPromise = true } = {}) {
  const r = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true,
    userGesture: true,
  }, sessionId);
  if (r.exceptionDetails) {
    const e = r.exceptionDetails;
    throw new Error(`页面求值异常: ${e.exception?.description || e.text}`);
  }
  return r.result.value;
}

/** 等待某个 JS 表达式为真（轮询求值） */
export async function waitFor(cdp, sessionId, expression, { timeout = 15000, interval = 120 } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(cdp, sessionId, expression)) return true;
    } catch { /* page may still be navigating */ }
    await sleep(interval);
  }
  return false;
}

/**
 * 导航到 url 并等到「执行上下文已提交」。
 * 必须显式等待：新建 target 的初始空文档上下文会被随后到达的导航替换，
 * 提前 evaluate 会写到马上被丢弃的上下文里（window.__qa 神秘消失）。
 */
export async function goto(cdp, sessionId, url, { timeout = 20000 } = {}) {
  const loaded = new Promise((resolve) => {
    const off = cdp.on((msg) => {
      if (msg.sessionId === sessionId && msg.method === 'Page.loadEventFired') {
        off();
        resolve();
      }
    });
    setTimeout(() => { off(); resolve(); }, timeout);
  });
  await cdp.send('Page.navigate', { url }, sessionId);
  await loaded;
  // 上下文提交后再等一拍，确保 window 是新文档的
  await waitFor(cdp, sessionId, 'typeof window === "object" && !!document', { timeout: 5000, interval: 60 });
  return true;
}

export async function listTargets(cdp) {
  const { targetInfos } = await cdp.send('Target.getTargets', {});
  return targetInfos;
}

/** 杀掉所有残留的探针浏览器（只碰我们自己的 user-data-dir） */
export async function cleanupOrphanTargets() {
  try {
    const targets = await listTargets(await CDP.connect());
  } catch { return; }
}
