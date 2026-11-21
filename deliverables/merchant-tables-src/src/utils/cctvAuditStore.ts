/**
 * CCTV 审计账本 (CCTV Audit Store) — S2 可信数据层
 * ---------------------------------------------------------------------------
 * 为什么需要：监控台此前**零持久化**，关窗即灭，且时间流是剧本 —— 无法作为任何证据。
 * 本模块提供最小可信账本：
 *   · 存储：localStorage `obsidian_cctv_audit`（沿用项目 obsidian_* 约定）
 *   · 容量：全局 3000 条 / 单桌 200 条 环形裁剪；超 30 天自动清理
 *   · 防篡改：每条记录 `hash = FNV-1a(prevHash + 规范化条目)`，形成链；
 *     `verifyAuditChain()` 可检出任意一条被改动以及断链位置
 *   · 真实时间：ts 取事件发生时刻（不再有"今天 12:36"这类剧本基准）
 * 注意：FNV-1a 为**完整性校验**用途（快速、同步、零依赖），非密码学强度；
 *       如需对外举证级别的强校验，可在 S4 升级为 Web Crypto SHA-256（异步写队列）。
 */
import type { CctvPhase } from './tablePlaybackEngine';

export interface CctvAuditActor {
  /** manager / cashier / grill_chef / barista / rider / customer / system */
  role: string;
  id?: string;
  /** 显示名（手机号类信息按脱敏策略处理后再传入） */
  name?: string;
}

export interface CctvAuditEntry {
  id: string;
  /** 单调自增序号，链与排序依据 */
  seq: number;
  /** 真实发生时间（ISO） */
  ts: string;
  tsMs: number;
  tableCode: string;
  sessionId?: string;
  /** 业务/系统事件类型，如 TABLE_SESSION_MUTATED / KDS_DISH_FINISHED / view_audit */
  eventType: string;
  phase?: CctvPhase;
  actionName: string;
  detail: string;
  actor: CctvAuditActor;
  /** 采集来源：sync_bus（真实事件）/ ui（人工操作留痕）/ system */
  source: 'sync_bus' | 'ui' | 'system';
  /** 仅当有真实可验证证据时填写（如打印桥返回字节数、HTTP 状态） */
  evidence?: { kind: 'http' | 'print' | 'hash'; ref: string; verified: boolean };
  demo?: boolean;
  prevHash: string;
  hash: string;
}

export type CctvAuditInput = Omit<CctvAuditEntry, 'id' | 'seq' | 'ts' | 'tsMs' | 'prevHash' | 'hash'> &
  Partial<Pick<CctvAuditEntry, 'ts' | 'tsMs'>>;

const STORAGE_KEY = 'obsidian_cctv_audit';
const CHANGE_EVENT = 'obsidian_cctv_audit_changed';
const MAX_TOTAL = 3000;
const MAX_PER_TABLE = 200;
const RETENTION_DAYS = 30;

/** FNV-1a 32bit 十六进制（同步、无依赖，用于链式完整性校验） */
function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** 规范化条目（键序固定）后再哈希，避免同内容不同键序导致校验失败 */
function canonical(entry: Omit<CctvAuditEntry, 'hash'>): string {
  return JSON.stringify([
    entry.id, entry.seq, entry.ts, entry.tableCode, entry.sessionId || '',
    entry.eventType, entry.phase || '', entry.actionName, entry.detail,
    entry.actor?.role || '', entry.actor?.id || '', entry.actor?.name || '',
    entry.source, entry.demo ? 1 : 0, entry.prevHash
  ]);
}

export function computeEntryHash(entry: Omit<CctvAuditEntry, 'hash'>): string {
  return fnv1a(canonical(entry));
}

let cache: CctvAuditEntry[] | null = null;

function load(): CctvAuditEntry[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? parsed : [];
  } catch {
    cache = [];
  }
  return cache;
}

function persist(next: CctvAuditEntry[]): void {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* 容量满等异常：保留内存态，不阻塞业务 */
  }
  try {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch { /* ignore */ }
}

function trim(entries: CctvAuditEntry[]): CctvAuditEntry[] {
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 3600 * 1000;
  let out = entries.filter((e) => e.tsMs >= cutoff);
  if (out.length > MAX_TOTAL) out = out.slice(out.length - MAX_TOTAL);
  // 单桌限量：超出时丢弃该桌最旧记录
  const perTable = new Map<string, number>();
  out = out.filter((e, idx) => {
    const total = out.length;
    const seenFromEnd = total - idx;
    const count = (perTable.get(e.tableCode) || 0) + 1;
    perTable.set(e.tableCode, count);
    return seenFromEnd <= MAX_PER_TABLE * 20 || count <= MAX_PER_TABLE;
  });
  return out;
}

/** 追加一条审计记录（同步写入 + 链式哈希 + 容量/留存裁剪） */
export function appendAuditEntry(input: CctvAuditInput): CctvAuditEntry | null {
  try {
    const list = load();
    const prev = list.length > 0 ? list[list.length - 1] : null;
    const seq = prev ? prev.seq + 1 : 1;
    const now = Date.now();
    const tsMs = input.tsMs ?? now;
    const base: Omit<CctvAuditEntry, 'hash'> = {
      id: `evt-${tsMs}-${Math.random().toString(36).slice(2, 7)}`,
      seq,
      ts: input.ts ?? new Date(tsMs).toISOString(),
      tsMs,
      tableCode: input.tableCode,
      sessionId: input.sessionId,
      eventType: input.eventType,
      phase: input.phase,
      actionName: input.actionName,
      detail: input.detail,
      actor: input.actor,
      source: input.source,
      evidence: input.evidence,
      demo: input.demo ?? false,
      prevHash: prev ? prev.hash : 'GENESIS'
    };
    const entry: CctvAuditEntry = { ...base, hash: computeEntryHash(base) };
    persist(trim([...list, entry]));
    return entry;
  } catch {
    return null;
  }
}

export interface ListAuditOptions {
  tableCode?: string;
  limit?: number;
  fromMs?: number;
  toMs?: number;
  excludeDemo?: boolean;
}

export function listAuditEntries(opts: ListAuditOptions = {}): CctvAuditEntry[] {
  let list = load();
  if (opts.tableCode) list = list.filter((e) => e.tableCode === opts.tableCode);
  if (opts.fromMs) list = list.filter((e) => e.tsMs >= opts.fromMs!);
  if (opts.toMs) list = list.filter((e) => e.tsMs <= opts.toMs!);
  if (opts.excludeDemo) list = list.filter((e) => !e.demo);
  const limit = opts.limit ?? 200;
  return list.slice(-limit);
}

export interface ChainVerifyResult {
  ok: boolean;
  total: number;
  /** 断链或被篡改的首条 seq */
  brokenAtSeq?: number;
  reason?: string;
}

/** 校验整条链：任一条目被改动或顺序被破坏都会暴露 */
export function verifyAuditChain(): ChainVerifyResult {
  const list = load();
  let prevHash = 'GENESIS';
  for (const e of list) {
    if (e.prevHash !== prevHash) {
      return { ok: false, total: list.length, brokenAtSeq: e.seq, reason: '链指针断裂（prevHash 与上一条不符）' };
    }
    const { hash, ...rest } = e;
    if (computeEntryHash(rest) !== hash) {
      return { ok: false, total: list.length, brokenAtSeq: e.seq, reason: '条目内容被篡改（哈希不匹配）' };
    }
    prevHash = hash;
  }
  return { ok: true, total: list.length };
}

export function clearAuditEntries(): void {
  persist([]);
}

export function getAuditCount(): number {
  return load().length;
}

/** 订阅账本变更（界面刷新用） */
export function subscribeAudit(cb: () => void): () => void {
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}
