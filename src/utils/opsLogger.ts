/**
 * Urban Radar · 统一操作日志（远程协助诊断用）
 * ----------------------------------------------------------------------------
 * 目的：把「用户操作 / 商家端(CCTV) / 客户端(真实端) / 镜像实例」的关键行为
 *      统一记录，便于排查「远程协助不同步」这类跨端问题。
 *
 * 每条日志：{ t, side, type, detail?, ok? }
 *   side: host(CCTV 商家端) | client(真实客户端) | mirror(CCTV 内嵌镜像) | relay(中继)
 *   type: click | wheel | move | inject | viewport | cart | route | auth | sync ...
 *
 * 落点：
 *   ① 内存环形缓冲（最近 300 条）   → window.__opsLog（CDP/自动化可直接读取）
 *   ② localStorage（最近 200 条持久化，键 ops_log_<side>）→ 刷新后仍可追溯
 *   ③ console.debug（前缀 [OPS]）
 */
export type OpsSide = 'host' | 'client' | 'mirror' | 'relay';
export interface OpsEntry {
  t: number;
  side: OpsSide;
  type: string;
  detail?: string;
  ok?: boolean;
}

const MAX_MEM = 300;
const MAX_STORE = 200;
const buffer: OpsEntry[] = [];
const STORAGE_PREFIX = 'ur_ops_log_';

/**
 * ⚡ 持久化改为「批量延迟落盘」（2026-10-02 性能修复）
 * ----------------------------------------------------------------------------
 * 原实现：每来一条日志就 JSON.parse 200 条 + JSON.stringify 200 条 + 同步写盘。
 * 而 host 侧 `relayAssist` 会在**每一次 mousemove** 都写一条日志 →
 * 鼠标移动 60Hz = 每秒 60 次「解析 200 条 + 序列化 200 条 + 同步 IO」，
 * 这是 CCTV 操作卡顿的头号元凶（主线程被存储风暴占满）。
 * 现改为：入队 + 最多每 600ms 合并落盘一次；高频瞬态类型（move）不落盘。
 */
const PERSIST_FLUSH_MS = 600;
/** 高频瞬态日志类型：只进内存环，不落盘（可追溯性由 click/wheel/route 提供） */
const TRANSIENT_TYPES = new Set(['move', 'cursor-move', 'hover', 'inject-move']);
const pendingPersist = new Map<OpsSide, OpsEntry[]>();
let persistTimer: number | null = null;

function flushPersist(): void {
  persistTimer = null;
  if (typeof window === 'undefined') return;
  if (pendingPersist.size === 0) return;
  pendingPersist.forEach((entries, side) => {
    if (entries.length === 0) return;
    try {
      const key = STORAGE_PREFIX + side;
      const raw = window.localStorage.getItem(key);
      const arr: OpsEntry[] = raw ? (JSON.parse(raw) as OpsEntry[]) : [];
      arr.push(...entries);
      while (arr.length > MAX_STORE) arr.shift();
      window.localStorage.setItem(key, JSON.stringify(arr));
    } catch {
      /* 存储不可用时静默 */
    }
  });
  pendingPersist.clear();
}

function persist(side: OpsSide, entry: OpsEntry): void {
  if (typeof window === 'undefined') return;
  if (TRANSIENT_TYPES.has(entry.type)) return;
  const q = pendingPersist.get(side) || [];
  q.push(entry);
  // 队列过长（如持续高频）直接丢弃最旧，避免内存堆积
  while (q.length > MAX_STORE) q.shift();
  pendingPersist.set(side, q);
  if (persistTimer === null) persistTimer = window.setTimeout(flushPersist, PERSIST_FLUSH_MS);
}

/** 页面隐藏/卸载前强制落盘（避免丢最后一批） */
if (typeof window !== 'undefined') {
  try {
    window.addEventListener('pagehide', flushPersist);
    window.addEventListener('beforeunload', flushPersist);
  } catch {
    /* ignore */
  }
}

/** 端标识覆盖（CCTV 宿主页无 ?role=merchant 时会被误判为 client，由 App 显式声明） */
let sideOverride: OpsSide | null = null;
export function setOpsSide(side: OpsSide | null): void {
  sideOverride = side;
}

/** 记录一条操作日志 */
export function logOp(side: OpsSide, type: string, detail?: string, ok?: boolean): void {
  const entry: OpsEntry = { t: Date.now(), side, type, ...(detail ? { detail } : {}), ...(typeof ok === 'boolean' ? { ok } : {}) };
  buffer.push(entry);
  while (buffer.length > MAX_MEM) buffer.shift();
  try {
    (window as unknown as { __opsLog?: OpsEntry[] }).__opsLog = buffer;
  } catch {
    /* ignore */
  }
  persist(side, entry);
}

/** 当前端标识（按 URL/角色推断；可被 setOpsSide 覆盖） */
export function currentSide(): OpsSide {
  if (sideOverride) return sideOverride;
  if (typeof window === 'undefined') return 'client';
  const q = new URLSearchParams(window.location.search);
  const embed = q.get('embed');
  if (embed === 'cctv') return 'mirror';
  if (embed === 'customer') return 'client';
  if (q.get('role') === 'merchant') return 'host';
  return 'client';
}

/** 便捷：以本端身份记录 */
export function logHere(type: string, detail?: string, ok?: boolean): void {
  logOp(currentSide(), type, detail, ok);
}

/** 读取内存日志（可按端/类型过滤） */
export function getOpsLog(opts?: { side?: OpsSide; type?: string; since?: number }): OpsEntry[] {
  return buffer.filter((e) => {
    if (opts?.side && e.side !== opts.side) return false;
    if (opts?.type && e.type !== opts.type) return false;
    if (opts?.since && e.t < opts.since) return false;
    return true;
  });
}

/** 读取本端持久化日志 */
export function getStoredOps(side?: OpsSide): OpsEntry[] {
  try {
    const key = STORAGE_PREFIX + (side || currentSide());
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as OpsEntry[]) : [];
  } catch {
    return [];
  }
}

export function clearOpsLog(): void {
  buffer.length = 0;
  try {
    window.localStorage.removeItem(STORAGE_PREFIX + currentSide());
  } catch {
    /* ignore */
  }
}
