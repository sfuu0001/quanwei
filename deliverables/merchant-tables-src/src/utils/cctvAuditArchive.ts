/**
 * CCTV 审计云端归档 (S4.3) — 2026-10-01
 * ---------------------------------------------------------------------------
 * 把本地审计账本归档到 CloudBase 数据库（集合 cctv_audit_archive），
 * 实现**跨设备可查**：收银机 A 归档的审计，任何设备登录同一环境都可检索。
 *
 * 设计：
 *   · 归档单位 = 一个批次文档（含 tableCode / 时段 / 条目数组 / 链校验结果），
 *     小批次内嵌条目即可满足检索；超大批次自动分段（每 300 条一档）。
 *   · 复用 getCloudbaseApp() 的 app/db 与 ensureCloudbaseAuth() 匿名登录。
 *   · 失败安全：云不可达时返回 ok:false（本地账本不受影响），不丢数据。
 */
import { getCloudbaseApp, ensureCloudbaseAuth } from './cloudbase';
import { listAuditEntries, verifyAuditChain, type CctvAuditEntry } from './cctvAuditStore';
import { recordCctvOp, currentActor } from './cctvAuditCollector';
import { currentCctvPermission } from './cctvAuditPolicy';

const ARCHIVE_COLLECTION = 'cctv_audit_archive';
const CHUNK_SIZE = 300;

/** 错误序列化：TCB 错误对象可能无 message，需 stringify 才能看清真实原因 */
function errStr(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null) {
    try { return JSON.stringify(err); } catch { return String(err); }
  }
  return String(err);
}

export interface ArchiveResult {
  ok: boolean;
  archived?: number;
  batches?: number;
  error?: string;
}

export interface ArchivedBatchMeta {
  id?: string;
  tableCode: string;
  archivedAt: string;
  archivedBy: string;
  count: number;
  chainVerified: boolean;
  fromTs: string;
  toTs: string;
}

/** 归档本桌（或全部）真实审计条目到 CloudBase（演示数据不归档） */
export async function archiveCctvAuditToCloud(tableCode?: string): Promise<ArchiveResult> {
  const perm = currentCctvPermission();
  if (!perm.canExport) {
    return { ok: false, error: perm.reason || '当前角色无权归档审计记录' };
  }

  const entries = listAuditEntries({ tableCode, limit: 3000, excludeDemo: true });
  if (entries.length === 0) {
    return { ok: false, error: '该范围暂无可归档的真实审计记录' };
  }

  const chain = verifyAuditChain();
  const actor = (() => {
    try { const a = currentActor(); return a?.name || a?.role || '未知操作者'; } catch { return '未知操作者'; }
  })();
  const batches = chunk(entries, CHUNK_SIZE);
  const metas: ArchivedBatchMeta[] = [];

  try {
    const { db } = getCloudbaseApp();
    if (!db) return { ok: false, error: 'CloudBase 数据库不可用（SDK 未初始化）' };
    const authRes = await ensureCloudbaseAuth();
    if (!authRes.success) return { ok: false, error: `CloudBase 登录失败：${authRes.error || '未知原因'}` };

    const col = db.collection(ARCHIVE_COLLECTION);
    for (let i = 0; i < batches.length; i++) {
      const part = batches[i];
      const meta: ArchivedBatchMeta = {
        tableCode: tableCode || 'ALL',
        archivedAt: new Date().toISOString(),
        archivedBy: actor,
        count: part.length,
        chainVerified: chain.ok,
        fromTs: part[0].ts,
        toTs: part[part.length - 1].ts
      };
      const doc = { ...meta, seqFrom: part[0].seq, seqTo: part[part.length - 1].seq, entries: part };
      const res = await col.add(doc);
      metas.push({ ...meta, id: res?.id || res?._id });
    }

    recordCctvOp('export', tableCode || 'ALL', `已归档 ${entries.length} 条至 CloudBase（${batches.length} 批，链校验：${chain.ok ? '通过' : '异常'}）`);
    return { ok: true, archived: entries.length, batches: batches.length };
  } catch (err: any) {
    return { ok: false, error: `云端归档失败：${errStr(err) || '未知错误'}（本地账本未受影响）` };
  }
}

/** 跨设备检索：按桌号列出云端归档批次元信息 */
export async function listArchivedBatches(tableCode?: string): Promise<{ ok: boolean; batches?: ArchivedBatchMeta[]; error?: string }> {
  try {
    const { db } = getCloudbaseApp();
    if (!db) return { ok: false, error: 'CloudBase 数据库不可用' };
    const authRes = await ensureCloudbaseAuth();
    if (!authRes.success) return { ok: false, error: `CloudBase 登录失败：${authRes.error}` };

    let query = db.collection(ARCHIVE_COLLECTION).limit(20);
    if (tableCode) query = query.where({ tableCode });
    const res = await query.orderBy('archivedAt', 'desc').get();
    const batches = (res.data || []).map((d: any) => ({
      id: d._id || d.id,
      tableCode: d.tableCode,
      archivedAt: d.archivedAt,
      archivedBy: d.archivedBy,
      count: d.count,
      chainVerified: d.chainVerified,
      fromTs: d.fromTs,
      toTs: d.toTs
    }));
    return { ok: true, batches };
  } catch (err: any) {
    return { ok: false, error: `云端检索失败：${errStr(err)}` };
  }
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
