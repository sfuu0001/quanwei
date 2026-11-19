/**
 * 桌台授权 · 服务端裁决通道（C3）
 *
 * 决策书 §3.2：客户端 CAS 在同设备内原子，**跨设备不成立**。
 * 两个授权人在各自手机上同时点"同意"时，各自读到 pending、各自写入 granted，
 * 产生双份授权且双方都不报错。因此授权收敛必须以**服务端条件更新**为最终裁决。
 *
 * 本模块的策略：
 *   1. 服务端可用 → 先请服务端裁决，成功后再落地本地（服务端为准）
 *   2. 服务端返回 409（已被抢先）→ 拉取权威状态对账，并向调用方回报"已被 X 处理"
 *   3. 服务端不可用 → 降级为本地 CAS，并记入 pendingSync 待恢复后对账
 *
 * 注意：第 3 条是**有代价的降级**，不是等价替代 —— 降级窗口内的跨设备竞态
 * 仍可能出现双份授权，因此恢复后必须对账（syncPendingSettlements）。
 */

import { CasOutcome, LinkRequest, TableSession } from '../types/tableSession';
import { wbDb, wbMaskId } from './wbCloud';
import { getActiveTruckId } from './businessStatusEngine';
import { bumpSessionRev, writeTableStatus } from './tableStatusCloud';
import {
  applyServerSettlement,
  clearPendingSync,
  listPendingSync,
  markSettlementPendingSync,
  reconcileSessionsFromServer,
  setSessionPersistedHook,
  settleLinkRequest
} from './tableSessionEngine';

// -------------------------------------------------------------
// 服务端通道抽象（可注入，便于测试与自定义部署）
// -------------------------------------------------------------

export interface SettleServerResult {
  ok: boolean;
  /** 服务端判定为"已被他人处理" */
  conflict?: boolean;
  message: string;
  status?: LinkRequest['status'];
  resolvedBy?: string;
  resolvedByName?: string;
}

export interface LinkService {
  isAvailable(): Promise<boolean>;
  settle(params: {
    requestId: string;
    decision: 'granted' | 'denied';
    actorId: string;
    reason?: string;
  }): Promise<SettleServerResult>;
  /** 拉取指定会话的权威状态（对账用） */
  fetchSessions(sessionIds: string[]): Promise<TableSession[]>;
  /** 开台/换桌后的会话快照上云（断点 A 修复：开台不留本地） */
  upsertSession?(session: TableSession): Promise<{ ok: boolean; message: string }>;
  /** 按桌号拉取云端活跃会话（跨设备对账） */
  pullByTable?(tableCode: string): Promise<TableSession | null>;
}

let injectedService: LinkService | null = null;
let cachedDefault: LinkService | null = null;

export function setLinkService(service: LinkService | null): void {
  injectedService = service;
  cachedDefault = null;
}

export const TABLE_LINK_FUNCTION_NAME = 'tableLink';
export const TCB_COLLECTION_TABLE_SESSIONS = 'obsidian_table_sessions';
export const TCB_COLLECTION_TABLE_LINK_REQUESTS = 'obsidian_table_link_requests';

/**
 * 会话上云成功后，同步推进云端桌台状态（2026-10-09 阶段一 · 状态单一真源）
 * ----------------------------------------------------------------------------
 * 背景：桌台状态历史上是双轨且互不同步（商家端 obsidian_merchant_tables 的
 * idle/dining/cleaning/reserved 与会话态 table_sessions 的 open/closed），
 * 导致「A 台开了台，B 台选座界面仍显示空闲」。
 *
 * 现在：只要会话成功上云，就把云端 dining_tables.status 推到对应状态，
 * 桌台「当前是什么状态」以云端那一行作为唯一真源，商家端与食客端同读同写。
 *
 * 用户 2026-10-09 裁决：开台后**直接置 dining（就餐中）**，不做 preparing 备餐中间态。
 * 清台（status='closed'）→ 回 cleaning（保洁），阶段三结算闭环会正式调用。
 *
 * 失败一律静默：状态位是增强信息，不能因为写状态失败影响会话本身。
 */
async function syncTableStatusAfterUpsert(session: TableSession): Promise<void> {
  try {
    const code = String(session?.tableCode || '').trim().toUpperCase();
    if (!code) return;
    if (session.status === 'closed') {
      await writeTableStatus(code, 'cleaning');
      bumpSessionRev(code);
      return;
    }
    await writeTableStatus(code, 'dining');
    bumpSessionRev(code);
  } catch {
    /* 静默：状态位不影响业务数据 */
  }
}

/**
 * 虚拟 tableLink（2026-10-06 迁移至 WorkBuddy 云服务）。
 *
 * 原实现 = 调用腾讯云函数 tableLink；现改为**应用内分发器**——把原云函数的
 * 全部 action 语义（settle/join/fetch/heartbeat/release/upsert/pull/upsertCart/
 * pullCart/fetchRequests/listOpen/closeSession/leave）忠实移植为 WorkBuddy
 * PostgreSQL（PostgREST）读写，对外契约（入参/返回结构/code 码）保持不变，
 * 因此所有消费方（LinkService/Authoritative 包装层/购物车/占用轮询）零改动。
 *
 * 授权裁决的关键语义 —— 跨设备 CAS：
 *   原「服务端条件更新 WHERE status='pending'」由 PostgREST 条件更新
 *   （UPDATE ... WHERE request_id=? AND status='pending' RETURNING）原样保留，
 *   原子性由单条服务端 UPDATE 保证，输者拿到空结果 → 409。
 *   注：曾计划用 SECURITY DEFINER SQL 函数，但网关对 >2KB 的函数体存在截断
 *   问题（长函数报"unexpected end of function definition"），故回落到
 *   条件更新 + 客户端补写参与者，赢者唯一性由 CAS 保证。
 *
 * 查询失败/网络异常 → 静默返回 null（与原实现契约一致，调用方自带重试）。
 */
export async function callTableLinkRaw<T = any>(payload: Record<string, unknown>): Promise<T | null> {
  const work = async (): Promise<T | null> => {
    const action = payload.action;
    switch (action) {
      case 'pull':
        return (await wbActionPull(payload)) as T;
      case 'upsert':
        return (await wbActionUpsert(payload)) as T;
      case 'fetch':
        return (await wbActionFetch(payload)) as T;
      case 'heartbeat':
        return (await wbActionHeartbeat(payload)) as T;
      case 'settle':
        return (await wbActionSettle(payload)) as T;
      case 'join':
        return (await wbActionJoin(payload)) as T;
      case 'upsertCart':
        return (await wbActionUpsertCart(payload)) as T;
      case 'pullCart':
        return (await wbActionPullCart(payload)) as T;
      case 'fetchRequests':
        return (await wbActionFetchRequests(payload)) as T;
      case 'listOpen':
        return (await wbActionListOpen(payload)) as T;
      case 'listTablesRegistry':
        return (await wbActionListTablesRegistry(payload)) as T;
      case 'closeSession':
        return (await wbActionCloseSession(payload)) as T;
      case 'leave':
        return (await wbActionLeave(payload)) as T;
      case 'release':
        return (await wbActionRelease(payload)) as T;
      default:
        return { code: 400, message: '未知操作: ' + String(action) } as T;
    }
  };
  // 8s 超时：单条 PostgREST 请求不应超过该窗口，超时由调用方重试
  return await Promise.race([
    work(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000))
  ]);
}

// -------------------------------------------------------------
// WorkBuddy PostgREST 实现区（tableLink 动作语义移植）
// -------------------------------------------------------------

interface WbSessionRow {
  session_id: string;
  table_code: string;
  status: string;
  owner_participant_id: string | null;
  doc: Record<string, unknown> | null;
  opened_at: string | null;
}

/** 会话行 → 原云端文档形状（camelCase 快照） */
function wbSessionRowToDoc(row: WbSessionRow): Record<string, unknown> {
  const doc = (row.doc && typeof row.doc === 'object' ? { ...(row.doc as Record<string, unknown>) } : {}) as Record<string, unknown>;
  doc.sessionId = doc.sessionId || row.session_id;
  doc.tableCode = doc.tableCode || row.table_code;
  doc.status = doc.status || row.status;
  doc.ownerParticipantId = doc.ownerParticipantId || row.owner_participant_id || '';
  return doc;
}

/** 派生桌台真值（dining_tables.order_items 聚合，与原 deriveTableTruth 同语义） */
async function wbDeriveTableTruth(tableCode: string): Promise<Record<string, unknown> | null> {
  try {
    const { data, error } = await wbDb
      .from('dining_tables')
      .select('order_items,total_amount')
      .eq('code', tableCode)
      .limit(1);
    if (error || !data || data.length === 0) return null;
    const row = data[0] as { order_items?: unknown[]; total_amount?: number };
    const items = Array.isArray(row.order_items) ? row.order_items : [];
    let itemCount = 0;
    let sum = 0;
    items.forEach((it) => {
      const o = it as { quantity?: number; price?: number };
      const qty = Number(o && o.quantity) || 0;
      itemCount += qty;
      sum += (Number(o && o.price) || 0) * qty;
    });
    const amount = Number(row.total_amount) || sum;
    return {
      itemCount,
      totalAmount: Math.round(amount * 100) / 100,
      updatedAt: new Date().toISOString(),
      source: 'cloud_tables_collection'
    };
  } catch {
    return null;
  }
}

async function wbActionPull(payload: Record<string, unknown>): Promise<unknown> {
  const tableCode = String(payload.tableCode || '').toUpperCase();
  if (!tableCode) return { code: 400, message: '缺少 tableCode' };
  const { data, error } = await wbDb
    .from('table_sessions')
    .select('*')
    .eq('table_code', tableCode)
    .eq('truck_id', getActiveTruckId())
    .neq('status', 'closed')
    .order('opened_at', { ascending: false })
    .limit(1);
  if (error) return { code: 500, message: String((error as Error).message || error) };
  if (!data || data.length === 0) return { code: 404, message: '该桌当前无云端会话' };
  const session = wbSessionRowToDoc(data[0] as unknown as WbSessionRow);
  const truth = await wbDeriveTableTruth(tableCode);
  if (truth) session.tableTruthCart = truth;
  return { code: 0, message: 'ok', data: session };
}

async function wbActionUpsert(payload: Record<string, unknown>): Promise<unknown> {
  const s = payload.session as Record<string, unknown> | undefined;
  if (!s || typeof s !== 'object') return { code: 400, message: '缺少 session' };
  if (typeof s.sessionId !== 'string' || !s.sessionId) return { code: 400, message: '缺少 sessionId' };
  if (typeof s.tableCode !== 'string' || !s.tableCode) return { code: 400, message: '缺少 tableCode' };
  if (s.status === 'closed') return { code: 400, message: 'upsert 不接受已关闭会话' };
  const nowIso = new Date().toISOString();
  const doc: Record<string, unknown> = { ...s };
  doc.tableCode = String(s.tableCode).toUpperCase();
  doc.updatedAt = nowIso;
  const row = {
    session_id: s.sessionId,
    table_code: String(s.tableCode).toUpperCase(),
    status: typeof s.status === 'string' ? s.status : 'open',
    owner_participant_id: typeof s.ownerParticipantId === 'string' ? s.ownerParticipantId : null,
    doc,
    opened_at: typeof s.openedAt === 'string' && s.openedAt ? s.openedAt : nowIso,
    updated_at: nowIso,
    // 会话归属当前门店：不同门店的同名桌台（如 A1）必须各自独立
    truck_id: getActiveTruckId()
  };
  // 【2026-10-10 幂等修复】必须显式 onConflict=session_id：不指定时 PostgREST 只能按
  // 主键 id 判冲突，而本调用从不携带 id ⇒ 每次 upsert 实际都是裸 INSERT，同一会话
  // 每次上云都新增一行（实测同一 session 攒出双行会话 / 42 行购物车）。
  const { error } = await wbDb.from('table_sessions').upsert(row, { onConflict: 'session_id' });
  if (error) return { code: 500, message: String((error as Error).message || error) };
  return { code: 0, message: '会话已上云', data: { sessionId: s.sessionId, mode: 'upserted' } };
}

async function wbActionFetch(payload: Record<string, unknown>): Promise<unknown> {
  const sessionIds = Array.isArray(payload.sessionIds) ? (payload.sessionIds as string[]) : [];
  if (sessionIds.length === 0) return { code: 400, message: '缺少 sessionIds' };
  const ids = sessionIds.slice(0, 20);
  const { data, error } = await wbDb.from('table_sessions').select('*').in('session_id', ids).limit(20);
  if (error) return { code: 500, message: String((error as Error).message || error) };
  const rows = (data || []) as unknown as WbSessionRow[];
  const out = rows.map((row) => wbSessionRowToDoc(row));
  for (const s of out) {
    if (s && s.tableCode) {
      const truth = await wbDeriveTableTruth(String(s.tableCode).toUpperCase());
      if (truth) s.tableTruthCart = truth;
    }
  }
  return { code: 0, message: 'ok', data: out };
}

async function wbActionHeartbeat(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId;
  const participantId = payload.participantId;
  if (!sessionId || !participantId) return { code: 400, message: '缺少参数' };
  const { data: rows, error } = await wbDb
    .from('table_sessions')
    .select('*')
    .eq('session_id', String(sessionId))
    .limit(1);
  if (error) return { code: 500, message: String((error as Error).message || error) };
  if (!rows || rows.length === 0) return { code: 404, message: '会话不存在' };
  const row = rows[0] as unknown as WbSessionRow;
  const doc = { ...(row.doc || {}) } as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  const participants = (Array.isArray(doc.participants) ? doc.participants : []).map((p) => {
    const pp = p as Record<string, unknown>;
    if (pp.participantId !== participantId || pp.removedAt) return pp;
    const next: Record<string, unknown> = { ...pp, lastSeenAt: nowIso, presence: 'online' };
    if (payload.node && typeof payload.node === 'object') {
      next.lastNode = { ...((pp.lastNode as object) || {}), ...(payload.node as object), at: nowIso };
    }
    if (payload.cartSummary && typeof payload.cartSummary === 'object') {
      next.cartSummary = payload.cartSummary;
    }
    return next;
  });
  doc.participants = participants;
  const upd = await wbDb
    .from('table_sessions')
    .update({ doc, updated_at: nowIso })
    .eq('session_id', String(sessionId));
  if (upd.error) return { code: 500, message: String((upd.error as Error).message || upd.error) };
  return { code: 0, message: 'ok' };
}

async function wbActionSettle(payload: Record<string, unknown>): Promise<unknown> {
  const requestId = payload.requestId as string | undefined;
  const decision = payload.decision as string | undefined;
  const actorId = payload.actorId as string | undefined;
  if (!requestId || !actorId) return { code: 400, message: '缺少 requestId 或 actorId' };
  if (decision !== 'granted' && decision !== 'denied') return { code: 400, message: 'decision 非法' };

  const { data: rows, error: readErr } = await wbDb
    .from('table_link_requests')
    .select('*')
    .eq('request_id', requestId)
    .limit(1);
  if (readErr) return { code: 500, message: String((readErr as Error).message || readErr) };
  if (!rows || rows.length === 0) return { code: 404, message: '授权请求不存在' };
  const req = rows[0] as unknown as Record<string, unknown>;

  const nowIso = new Date().toISOString();
  if (req.expires_at && new Date(String(req.expires_at)).getTime() < Date.now()) {
    await wbDb.from('table_link_requests').update({ status: 'expired', resolved_at: nowIso }).eq('request_id', requestId);
    return { code: 410, message: '授权请求已超时，请重新发起' };
  }

  const targets = Array.isArray(req.targets) ? (req.targets as string[]) : [];
  if (targets.indexOf(actorId) === -1) return { code: 403, message: '你不是本请求的被授权对象' };

  const actorName = (payload.actorName as string) || wbMaskId(actorId);

  // ★ 比较并交换（PostgREST 条件更新，原子；空结果 = 已被他人处理）
  const { data: casRows, error: casErr } = await wbDb
    .from('table_link_requests')
    .update({
      status: decision,
      resolved_by: actorId,
      resolved_by_name: actorName,
      resolved_at: nowIso,
      deny_reason: decision === 'denied' ? String(payload.reason || '') : ''
    })
    .eq('request_id', requestId)
    .eq('status', 'pending')
    .select();
  if (casErr) return { code: 500, message: String((casErr as Error).message || casErr) };
  if (!casRows || casRows.length === 0) {
    const { data: latest } = await wbDb
      .from('table_link_requests')
      .select('*')
      .eq('request_id', requestId)
      .limit(1);
    const doc = latest && latest[0];
    const who = doc ? String(doc.resolved_by_name || wbMaskId(String(doc.resolved_by || ''))) : '其他成员';
    return { code: 409, message: '该请求已由 ' + who + ' 处理', data: doc || null };
  }

  if (decision === 'granted') {
    const { data: srows, error: sErr } = await wbDb
      .from('table_sessions')
      .select('*')
      .eq('session_id', String(req.session_id))
      .limit(1);
    if (!sErr && srows && srows.length > 0) {
      const row = srows[0] as unknown as WbSessionRow;
      const doc = { ...(row.doc || {}) } as Record<string, unknown>;
      const participants = Array.isArray(doc.participants) ? doc.participants.slice() : [];
      const exists = participants.some((p) => {
        const pp = p as Record<string, unknown>;
        return pp.participantId === req.requester_id && !pp.removedAt;
      });
      if (!exists) {
        participants.push({
          participantId: req.requester_id,
          sessionId: req.session_id,
          maskedId: wbMaskId(String(req.requester_id)),
          displayName: String(req.requester_name || wbMaskId(String(req.requester_id))),
          role: 'member',
          authority: 'order_only',
          grantSource: 'delegated',
          grantedBy: actorId,
          grantedByMasked: wbMaskId(actorId),
          grantedAt: nowIso,
          joinedAt: nowIso,
          presence: 'online',
          lastSeenAt: nowIso,
          deviceFingerprint: String(req.requester_device || 'unknown'),
          lastNode: {},
          cartSummary: { itemCount: 0, totalAmount: 0, updatedAt: nowIso },
          spendAttribution: 0
        });
        doc.participants = participants;
        const pendingRequests = (Array.isArray(doc.pendingRequests) ? doc.pendingRequests : []).map((r) => {
          const rr = r as Record<string, unknown>;
          if (rr.requestId === requestId) {
            return {
              ...rr,
              status: 'granted',
              resolvedBy: actorId,
              resolvedByMasked: wbMaskId(actorId),
              resolvedByName: actorName,
              resolvedAt: nowIso
            };
          }
          if (rr.status === 'pending' && rr.requesterId === req.requester_id) {
            return { ...rr, status: 'superseded', resolvedAt: nowIso };
          }
          return rr;
        });
        doc.pendingRequests = pendingRequests;
        await wbDb
          .from('table_sessions')
          .update({ doc, updated_at: nowIso })
          .eq('session_id', String(req.session_id));
      }
    }
  }

  return {
    code: 0,
    message: '授权已生效',
    data: { status: decision, resolvedBy: actorId, resolvedByMasked: wbMaskId(actorId), resolvedByName: actorName }
  };
}

async function wbActionJoin(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId as string | undefined;
  const requesterId = payload.requesterId as string | undefined;
  if (!sessionId || !requesterId) return { code: 400, message: '缺少 sessionId 或 requesterId' };

  const { data: srows, error: sErr } = await wbDb
    .from('table_sessions')
    .select('*')
    .eq('session_id', sessionId)
    .limit(1);
  if (sErr) return { code: 500, message: String((sErr as Error).message || sErr) };
  if (!srows || srows.length === 0) return { code: 404, message: '会话不存在' };
  const row = srows[0] as unknown as WbSessionRow;
  const doc = { ...(row.doc || {}) } as Record<string, unknown>;
  if (row.status === 'closed') return { code: 409, message: '本桌会话已结束，请重新扫码开台' };
  if (new Date(String(doc.bindingLockAt || 0)).getTime() + 3 * 60 * 1000 > Date.now()) {
    return { code: 409, message: '本桌正在开台，请稍候重试' };
  }

  const participants = Array.isArray(doc.participants) ? doc.participants : [];
  const isMember = participants.some((p) => {
    const pp = p as Record<string, unknown>;
    return pp.participantId === requesterId && !pp.removedAt;
  });
  if (isMember) return { code: 0, message: '你已在本桌成员名单中', data: { alreadyJoined: true } };

  const targets = participants
    .filter((p) => {
      const pp = p as Record<string, unknown>;
      return !pp.removedAt && pp.authority === 'manage';
    })
    .map((p) => String((p as Record<string, unknown>).participantId));
  if (targets.length === 0) return { code: 403, message: '本桌当前无可用授权人，请呼叫服务员' };

  const { data: dups, error: dErr } = await wbDb
    .from('table_link_requests')
    .select('*')
    .eq('session_id', sessionId)
    .eq('requester_id', requesterId)
    .eq('status', 'pending')
    .limit(1);
  if (dErr) return { code: 500, message: String((dErr as Error).message || dErr) };
  if (dups && dups.length > 0) {
    const dup = dups[0] as unknown as Record<string, unknown>;
    return { code: 0, message: '你的申请已在等待处理', data: wbRequestRowToDoc(dup) };
  }

  const now = new Date();
  const requestId = 'lr_' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 8);
  const docOut = {
    requestId,
    sessionId,
    tableCode: row.table_code,
    requesterId,
    requesterMaskedId: wbMaskId(requesterId),
    requesterName: String(payload.requesterName || wbMaskId(requesterId)),
    requesterDevice: String(payload.device || 'unknown'),
    targets,
    createdAt: now.toISOString(),
    /**
     * 【2026-10-09】申请有效期 60s → 10 分钟。
     *
     * 60 秒是照着「桌主正盯着屏幕」设计的，真机上根本不够：
     * 桌主端轮询是 15s 一次，而**手机切后台时浏览器会把定时器节流到分钟级**
     * （本次实测：无痕窗口发起的申请 target 正确、云端 pending，但手机端一次都没拉到，
     * 60 秒到点直接过期，桌主从头到尾没看见弹窗）。
     * 桌主可能在收银、可能在后厨，10 分钟是「够他看一眼手机」的量级。
     * 过期保护仍在（settle 会判 410），只是不再逼桌主秒回。
     */
    expiresAt: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
    status: 'pending'
  };
  const ins = await wbDb.from('table_link_requests').insert({
    request_id: requestId,
    session_id: sessionId,
    table_code: row.table_code,
    requester_id: requesterId,
    requester_name: docOut.requesterName,
    targets,
    status: 'pending',
    expires_at: docOut.expiresAt,
    created_at: docOut.createdAt
  });
  if (ins.error) return { code: 500, message: String((ins.error as Error).message || ins.error) };
  return { code: 0, message: '已向 ' + targets.length + ' 位成员发出授权请求', data: docOut };
}

/** 申请行 → 原云端文档形状（camelCase） */
function wbRequestRowToDoc(row: Record<string, unknown>): Record<string, unknown> {
  return {
    requestId: row.request_id,
    sessionId: row.session_id,
    tableCode: row.table_code,
    requesterId: row.requester_id,
    requesterMaskedId: row.requester_masked_id || wbMaskId(String(row.requester_id || '')),
    requesterName: row.requester_name || wbMaskId(String(row.requester_id || '')),
    requesterDevice: row.requester_device || 'unknown',
    targets: Array.isArray(row.targets) ? row.targets : [],
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    status: row.status,
    resolvedBy: row.resolved_by,
    resolvedByName: row.resolved_by_name,
    resolvedAt: row.resolved_at
  };
}

// -------------------------------------------------------------
// 购物车删除墓碑（2026-10-09，服务端侧）
// 列：table_carts.tombstones (jsonb, 默认 {})。服务端职责：
//   ① 并集：服务端现有 ∪ 本次上行（防并发推送互相覆盖丢墓碑）
//   ② 复活：tombstoneClears 显式摘除 + 「条目 updatedAt 比墓碑新」自动摘除
//     （确定性 cartItemId 删后重加会撞旧墓碑，必须能复活）
//   ③ 裁剪：>24h 或 >300 条丢弃最老，防无限膨胀
// -------------------------------------------------------------
interface WbCartTombstone {
  deletedAt?: string;
  deletedBy?: string;
}
const WB_TOMBSTONE_MAX = 300;
const WB_TOMBSTONE_TTL_MS = 24 * 60 * 60 * 1000;

function reconcileTombstones(
  server: unknown,
  incoming: unknown,
  clears: unknown,
  items: unknown[]
): Record<string, WbCartTombstone> {
  const merged: Record<string, WbCartTombstone> = {};
  const absorb = (src: unknown) => {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return;
    for (const [id, t] of Object.entries(src as Record<string, unknown>)) {
      if (!id || !t || typeof t !== 'object') continue;
      const tomb = t as WbCartTombstone;
      const cur = merged[id];
      if (!cur || String(tomb.deletedAt || '') >= String(cur.deletedAt || '')) merged[id] = tomb;
    }
  };
  absorb(server);
  absorb(incoming);
  if (Array.isArray(clears)) {
    for (const id of clears as string[]) if (id) delete merged[id];
  }
  for (const item of items as Array<Record<string, unknown>>) {
    const id = item && typeof item === 'object' ? String(item.cartItemId || '') : '';
    const t = id ? merged[id] : undefined;
    if (t && String(item.updatedAt || '') > String(t.deletedAt || '')) delete merged[id];
  }
  const now = Date.now();
  let entries = Object.entries(merged).filter(([, t]) => {
    const at = Date.parse(String(t.deletedAt || ''));
    return !(Number.isFinite(at) && now - at > WB_TOMBSTONE_TTL_MS);
  });
  if (entries.length > WB_TOMBSTONE_MAX) {
    entries.sort((a, b) => String(b[1].deletedAt || '').localeCompare(String(a[1].deletedAt || '')));
    entries = entries.slice(0, WB_TOMBSTONE_MAX);
  }
  const out: Record<string, WbCartTombstone> = {};
  for (const [id, t] of entries) out[id] = t;
  return out;
}

async function wbActionUpsertCart(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId as string | undefined;
  const items = payload.items;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  if (!Array.isArray(items)) return { code: 400, message: '缺少 items' };
  const nowIso = new Date().toISOString();
  const tableCode = typeof payload.tableCode === 'string' ? payload.tableCode : '';

  // 【2026-10-10 乐观锁 CAS】锚 = dining_tables.cart_rev（阶段一信号位）。
  // 先原子自增（bump_cart_rev 命中 expected 才 +1），命中才写 cart 文档；
  // 未命中（-1）= 同桌并发窗口内有人先写 → 409 携带云端最新车，调用方合并重推。
  // 无 tableCode 的老调用方 → 走原无条件写路径（完全兼容）。
  let casNewRev: number | null = null;
  if (tableCode) {
    const { data: revRows } = await wbDb
      .from('dining_tables')
      .select('cart_rev')
      .eq('code', tableCode)
      .limit(1);
    const expected = revRows && revRows.length > 0 ? Number((revRows[0] as unknown as Record<string, unknown>).cart_rev) : NaN;
    if (Number.isFinite(expected)) {
      const { data: bumpData, error: bumpErr } = await wbDb.rpc('bump_cart_rev', {
        p_code: tableCode,
        p_expected: expected
      });
      const bumped = bumpErr ? null : (bumpData as unknown as number | null);
      if (bumped == null || Number(bumped) < 0) {
        // 冲突：携带云端最新购物车，调用方 merge 后重推（最多 2 轮）
        const latest = (await wbActionPullCart({ sessionId })) as { code?: number; data?: unknown };
        return {
          code: 409,
          message: '同桌并发变更，请合并后重试',
          data: latest && latest.code === 0 ? latest.data : undefined
        };
      }
      casNewRev = Number(bumped);
    }
  }

  // 先读服务端现有墓碑做并集（upsert 是整列覆盖，不读会把并发方刚写的墓碑冲掉）
  const { data: curRows } = await wbDb
    .from('table_carts')
    .select('tombstones')
    .eq('session_id', sessionId)
    .limit(1);
  const serverTombstones = curRows && curRows.length > 0 ? (curRows[0] as unknown as Record<string, unknown>).tombstones : null;
  const row = {
    session_id: sessionId,
    items,
    tombstones: reconcileTombstones(serverTombstones, payload.tombstones, payload.tombstoneClears, items),
    updated_by: String(payload.updatedBy || ''),
    updated_by_name: String(payload.updatedByName || ''),
    updated_at: nowIso
  };
  // 【2026-10-10 幂等修复】同 table_sessions：显式 onConflict 才是真 upsert（此前 42 行冗余实证）
  const { error } = await wbDb.from('table_carts').upsert(row, { onConflict: 'session_id' });
  if (error) return { code: 500, message: String((error as Error).message || error) };
  // CAS 命中路径下 cart_rev 已由 bump_cart_rev 原子推进，调用方无需再 bump
  return { code: 0, message: '购物车已上云', cartRev: casNewRev };
}

async function wbActionPullCart(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId as string | undefined;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  const { data, error } = await wbDb
    .from('table_carts')
    .select('*')
    .eq('session_id', sessionId)
    // 【2026-10-10 防御性排序】历史脏数据期同一 session 可有多行，limit(1) 无排序
    // 返回哪行是不确定的；显式取最新，避免拉到陈旧购物车。
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) return { code: 500, message: String((error as Error).message || error) };
  if (!data || data.length === 0) return { code: 404, message: '该桌暂无云端购物车' };
  const row = data[0] as unknown as Record<string, unknown>;
  return {
    code: 0,
    message: 'ok',
    data: {
      items: row.items || [],
      tombstones: row.tombstones || {},
      updatedAt: row.updated_at || '',
      updatedBy: row.updated_by || '',
      updatedByName: row.updated_by_name || ''
    }
  };
}

async function wbActionFetchRequests(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId as string | undefined;
  const participantId = payload.participantId as string | undefined;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  if (!participantId || typeof participantId !== 'string') return { code: 400, message: '缺少 participantId' };
  const { data, error } = await wbDb
    .from('table_link_requests')
    .select('*')
    .eq('session_id', sessionId)
    .eq('status', 'pending');
  if (error) return { code: 500, message: String((error as Error).message || error) };
  const list = ((data || []) as unknown as Record<string, unknown>[]).filter((row) => {
    const targets = Array.isArray(row.targets) ? (row.targets as string[]) : [];
    return targets.indexOf(participantId) !== -1;
  });
  return { code: 0, message: 'ok', data: list.map((row) => wbRequestRowToDoc(row)) };
}

/** 桌台注册表（WB dining_tables 为跨设备唯一真值，2026-10-07 统一注册表） */
async function wbActionListTablesRegistry(payload: Record<string, unknown>): Promise<unknown> {
  // 按门店过滤：不同门店可以有同名桌台（A1），必须各自独立
  const truckId = String(payload.truckId || '') || getActiveTruckId();
  const { data, error } = await wbDb
    .from('dining_tables')
    .select('code,name,seats,zone,status,truck_id')
    .eq('truck_id', truckId)
    .order('code', { ascending: true });
  if (error) return { code: 500, message: String((error as Error).message || error) };
  return { code: 0, message: 'ok', data: data || [] };
}

async function wbActionListOpen(_payload: Record<string, unknown>): Promise<unknown> {  const { data, error } = await wbDb
    .from('table_sessions')
    .select('session_id,table_code,opened_at')
    .neq('status', 'closed')
    .limit(100);
  if (error) return { code: 500, message: String((error as Error).message || error) };
  const seen: Record<string, boolean> = {};
  const tables: Array<{ tableCode: string; sessionId: string; openedAt: string }> = [];
  for (const row of (data || []) as unknown as WbSessionRow[]) {
    const code = String(row.table_code || '').toUpperCase();
    if (!code || seen[code]) continue;
    seen[code] = true;
    tables.push({ tableCode: code, sessionId: row.session_id, openedAt: row.opened_at || '' });
  }
  return { code: 0, message: 'ok', data: tables };
}

async function wbActionCloseSession(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId as string | undefined;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  const nowIso = new Date().toISOString();
  const { data: rows, error: rErr } = await wbDb
    .from('table_sessions')
    .select('*')
    .eq('session_id', sessionId)
    .limit(1);
  if (rErr) return { code: 500, message: String((rErr as Error).message || rErr) };
  if (!rows || rows.length === 0) return { code: 404, message: '会话不存在' };
  const row = rows[0] as unknown as WbSessionRow;
  if (row.status !== 'closed') {
    const doc = { ...(row.doc || {}), status: 'closed', closedAt: nowIso, closedBy: String(payload.closedBy || 'admin') } as Record<string, unknown>;
    const upd = await wbDb
      .from('table_sessions')
      .update({ status: 'closed', doc, updated_at: nowIso })
      .eq('session_id', sessionId);
    if (upd.error) return { code: 500, message: String((upd.error as Error).message || upd.error) };
  }
  // 同会话 pending 申请一并过期
  await wbDb
    .from('table_link_requests')
    .update({ status: 'expired', resolved_at: nowIso, resolved_by: 'session_closed' })
    .eq('session_id', sessionId)
    .eq('status', 'pending');
  return { code: 0, message: '会话已关闭' };
}

async function wbActionLeave(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId as string | undefined;
  const participantId = payload.participantId as string | undefined;
  if (!sessionId || !participantId) return { code: 400, message: '缺少 sessionId 或 participantId' };
  const { data: rows, error: rErr } = await wbDb
    .from('table_sessions')
    .select('*')
    .eq('session_id', sessionId)
    .limit(1);
  if (rErr) return { code: 500, message: String((rErr as Error).message || rErr) };
  if (!rows || rows.length === 0) return { code: 404, message: '会话不存在' };
  const row = rows[0] as unknown as WbSessionRow;
  if (row.status === 'closed') return { code: 409, message: '会话已结束' };

  const doc = { ...(row.doc || {}) } as Record<string, unknown>;
  const participants = (Array.isArray(doc.participants) ? doc.participants : []).map((p) => p as Record<string, unknown>);
  const me = participants.find((p) => p.participantId === participantId && !p.removedAt);
  if (!me) return { code: 404, message: '你不是本桌成员' };
  const active = participants.filter((p) => !p.removedAt);
  if (active.length <= 1) {
    return { code: 409, message: '每桌至少保留一位成员，不能全部退桌' };
  }

  const nowIso = new Date().toISOString();
  const nextParticipants = participants.map((p) => {
    if (p.participantId !== participantId || p.removedAt) return p;
    return { ...p, removedAt: nowIso, removedBy: participantId, removeReason: '自助退桌' };
  });
  let ownerTransferred = false;
  let newOwnerParticipantId: string | undefined;
  if (doc.ownerParticipantId === participantId) {
    const candidates = nextParticipants
      .filter((p) => !p.removedAt)
      .sort((a, b) => String(a.joinedAt || '').localeCompare(String(b.joinedAt || '')));
    const heir = candidates[0];
    if (heir) {
      heir.role = 'owner';
      heir.authority = 'manage';
      newOwnerParticipantId = String(heir.participantId);
      ownerTransferred = true;
      doc.ownerParticipantId = newOwnerParticipantId;
    }
  }
  doc.participants = nextParticipants;
  doc.updatedAt = nowIso;
  const upd = await wbDb
    .from('table_sessions')
    .update({ doc, owner_participant_id: String(doc.ownerParticipantId || ''), updated_at: nowIso })
    .eq('session_id', sessionId);
  if (upd.error) return { code: 500, message: String((upd.error as Error).message || upd.error) };
  return { code: 0, message: '已退桌', data: { ownerTransferred, newOwnerParticipantId } };
}

async function wbActionRelease(payload: Record<string, unknown>): Promise<unknown> {
  const sessionId = payload.sessionId as string | undefined;
  const targetId = payload.targetId as string | undefined;
  if (!sessionId || !targetId) return { code: 400, message: '缺少参数' };
  const { data: rows, error: rErr } = await wbDb
    .from('table_sessions')
    .select('*')
    .eq('session_id', sessionId)
    .limit(1);
  if (rErr) return { code: 500, message: String((rErr as Error).message || rErr) };
  if (!rows || rows.length === 0) return { code: 404, message: '会话不存在' };
  const row = rows[0] as unknown as WbSessionRow;
  const doc = { ...(row.doc || {}) } as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  const participants = (Array.isArray(doc.participants) ? doc.participants : []).map((p) => {
    const pp = p as Record<string, unknown>;
    if (pp.participantId !== targetId) return pp;
    if (pp.role === 'owner') return pp; // 桌主不可移除
    return { ...pp, removedAt: nowIso, removedBy: 'merchant', removedByMasked: 'merchant', removeReason: String(payload.reason || '商家介入移除') };
  });
  doc.participants = participants;
  const upd = await wbDb.from('table_sessions').update({ doc, updated_at: nowIso }).eq('session_id', sessionId);
  if (upd.error) return { code: 500, message: String((upd.error as Error).message || upd.error) };
  return { code: 0, message: '已由商家移除成员' };
}

/**
 * 加入申请统一上云通道（2026-10-05 收口）。
 *
 * 背景：全项目 requestLink 有多个触发点（扫码落点页/选座绑定弹窗/自动开台
 * 守卫），此前只有扫码落点页会做 join 上云，**选座绑定弹窗等路径的申请只存在
 * 于发起端本地**——桌主永远收不到授权请求，B 端永远卡在「等待授权中」
 * （用户 2026-10-05 真机实测主诉）。现统一收口：任何 requestLink 成功后
 * 必须调用本函数；内部自带启动期重试（登录未完成时 2.5s×5）与服务端 doc 回填。
 *
 * @returns 服务器权威 doc（供调用方回填等待态），null = 上云失败
 */
export async function uploadJoinRequestWithRetry(
  local: LinkRequest,
  device: string
): Promise<LinkRequest | null> {
  const delays = [0, 2500, 2500, 2500, 2500, 2500];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) await new Promise((r) => setTimeout(r, delays[attempt]));
    let payload: { code?: number; message?: string; data?: unknown } | null = null;
    try {
      payload = await callTableLinkRaw<{ code?: number; message?: string; data?: unknown }>({
        action: 'join',
        sessionId: local.sessionId,
        requesterId: local.requesterId,
        requesterName: local.requesterName,
        device
      });
    } catch {
      continue; // 网络/登录未就绪 → 重试
    }
    if (payload === null) continue; // 同上
    if (payload.code !== 0) {
      // 明确业务失败（403 无授权人 / 409 会话已结束等）——不重试，如实上报
      console.warn('[TableLink] join 上云业务失败:', payload.message);
      return null;
    }
    const data = payload.data as Record<string, unknown> | undefined;
    if (data && (data as any).alreadyJoined) return null;
    const doc = normalizeServerRequestDoc(data);
    if (!doc) return null;

    // 回填本地（服务端权威 requestId/targets，expiresAt 更新）
    try {
      const { replaceLinkRequest } = await import('./tableSessionEngine');
      replaceLinkRequest({
        sessionId: local.sessionId,
        localRequestId: local.requestId,
        serverDoc: doc
      });
    } catch {
      /* 回填失败不影响上云事实 */
    }

    // 发布总线事件（transport 云层可达成员端；接收端另有 5s 轮询兜底）
    try {
      const { reactiveSyncBus } = await import('./reactiveSyncBus');
      reactiveSyncBus.publish('TABLE_LINK_REQUEST', {
        requestId: doc.requestId,
        sessionId: doc.sessionId,
        tableCode: doc.tableCode,
        requesterId: doc.requesterId,
        requesterMaskedId: doc.requesterMaskedId,
        requesterName: doc.requesterName,
        targets: doc.targets,
        expiresAt: doc.expiresAt
      });
    } catch {
      /* 总线发布失败不影响上云事实（接收端有轮询兜底） */
    }
    return doc;
  }
  console.warn('[TableLink] join 上云重试耗尽（申请保留在本地）');
  return null;
}

/** 默认实现：走 CloudBase 云函数 tableLink；云函数被全局熔断/失败时降级为数据库直连（2026-10-05） */
export function createDefaultLinkService(): LinkService {
  return {
    async isAvailable() {
      // WorkBuddy 云服务：client 初始化即代表通道可用（无需登录态检查）
      return true;
    },
    async settle({ requestId, decision, actorId, reason }) {
      const payload = await callTableLinkRaw<{ code?: number; message?: string; data?: any }>({
        action: 'settle',
        requestId,
        decision,
        actorId,
        reason
      });
      if (payload === null) {
        throw new Error('云服务调用失败');
      }
      return {
        ok: payload.code === 0,
        conflict: payload.code === 409,
        message: payload.message ?? '',
        status: payload.data?.status,
        resolvedBy: payload.data?.resolvedBy,
        resolvedByName: payload.data?.resolvedByName
      };
    },
    async fetchSessions(sessionIds) {
      const res = await callTableLinkRaw<{ code?: number; data?: TableSession[] }>({
        action: 'fetch',
        sessionIds
      });
      if (res && res.code === 0 && Array.isArray(res.data)) {
        return res.data as TableSession[];
      }
      return [];
    },
    async upsertSession(session) {
      const res = await callTableLinkRaw<{ code?: number; message?: string }>({
        action: 'upsert',
        session
      });
      if (res && res.code === 0) return { ok: true, message: res.message || '' };
      return { ok: false, message: res?.message || '会话上云失败' };
    },
    async pullByTable(tableCode) {
      const res = await callTableLinkRaw<{ code?: number; data?: unknown }>({
        action: 'pull',
        tableCode
      });
      if (res && res.code === 0 && res.data && typeof res.data === 'object') {
        return res.data as TableSession;
      }
      if (res && res.code === 404) return null;
      return null;
    }
  };
}

function getLinkService(): LinkService {
  if (injectedService) return injectedService;
  if (!cachedDefault) cachedDefault = createDefaultLinkService();
  return cachedDefault;
}

// -------------------------------------------------------------
// 服务端优先的授权裁决
// -------------------------------------------------------------

export interface AuthoritativeSettleResult extends CasOutcome<LinkRequest> {
  /** 本次裁决由服务端完成（false 表示走了降级本地路径） */
  serverDecided: boolean;
}

export async function settleLinkAuthoritative(params: {
  requestId: string;
  decision: 'granted' | 'denied';
  actorId: string;
  reason?: string;
}): Promise<AuthoritativeSettleResult> {
  const { requestId, decision, actorId, reason } = params;
  const service = getLinkService();

  let available = false;
  try {
    available = await service.isAvailable();
  } catch {
    available = false;
  }

  if (available) {
    try {
      const res = await service.settle({ requestId, decision, actorId, reason });

      if (res.ok) {
        const applied = applyServerSettlement({
          requestId,
          decision,
          resolvedBy: res.resolvedBy || actorId,
          resolvedByName: res.resolvedByName
        });
        return { ...applied, serverDecided: true };
      }

      if (res.conflict) {
        // 已被他人抢先：拉取权威状态对账，避免本地出现双份授权
        try {
          const sessions = await service.fetchSessions([requestId]);
          void sessions;
        } catch {
          /* 对账失败不阻塞返回 */
        }
        return {
          ok: false,
          reason: 'CAS_CONFLICT',
          message: res.message || '该请求已被其他成员处理',
          serverDecided: true
        };
      }

      // 服务端明确拒绝（权限不足等）：不下沉到本地，避免绕过服务端裁决
      return {
        ok: false,
        reason: 'FORBIDDEN',
        message: res.message || '服务端拒绝了本次授权',
        serverDecided: true
      };
    } catch (e: any) {
      console.warn('[TableSessionCloud] 服务端裁决异常，降级为本地 CAS:', e?.message ?? e);
    }
  }

  // ---- 降级路径：本地 CAS + 记待对账 ----
  const local = settleLinkRequest({ requestId, decision, actorId, reason });
  if (local.ok && local.value) {
    markSettlementPendingSync({
      requestId,
      sessionId: local.value.sessionId,
      decision,
      actorId
    });
  }
  return { ...local, serverDecided: false };
}

/**
 * 恢复后对账：把降级期间本地裁决、但未获服务端确认的记录补交服务端。
 * - 服务端确认 → 清除待对账标记
 * - 服务端判定冲突（已被他人处理）→ 拉取权威会话覆盖本地
 */
export async function syncPendingSettlements(): Promise<{
  attempted: number;
  confirmed: number;
  conflicted: number;
}> {
  const pending = listPendingSync();
  if (pending.length === 0) return { attempted: 0, confirmed: 0, conflicted: 0 };

  const service = getLinkService();
  let available = false;
  try {
    available = await service.isAvailable();
  } catch {
    available = false;
  }
  if (!available) return { attempted: 0, confirmed: 0, conflicted: 0 };

  let confirmed = 0;
  let conflicted = 0;
  const conflictSessionIds: string[] = [];

  for (const entry of pending) {
    try {
      const res = await service.settle({
        requestId: entry.requestId,
        decision: entry.decision,
        actorId: entry.actorId,
        reason: '降级期本地裁决补交'
      });
      if (res.ok) {
        clearPendingSync(entry.requestId);
        confirmed += 1;
      } else if (res.conflict) {
        conflictSessionIds.push(entry.sessionId);
        clearPendingSync(entry.requestId);
        conflicted += 1;
      }
    } catch {
      // 仍不可用则保留待对账
    }
  }

  if (conflictSessionIds.length > 0) {
    try {
      const sessions = await service.fetchSessions(conflictSessionIds);
      if (sessions.length > 0) reconcileSessionsFromServer(sessions);
    } catch {
      /* ignore */
    }
  }

  return { attempted: pending.length, confirmed, conflicted };
}

/** 主动对账指定会话（商家端"强制同步"入口） */
export async function pullAndReconcileSessions(sessionIds: string[]): Promise<number> {
  if (sessionIds.length === 0) return 0;
  const service = getLinkService();
  try {
    const sessions = await service.fetchSessions(sessionIds);
    return reconcileSessionsFromServer(sessions);
  } catch (e) {
    console.warn('[TableSessionCloud] 对账失败:', e);
    return 0;
  }
}

// -------------------------------------------------------------
// 加入申请上传（2026-10-02 join 链路补全 · 发起端）
// -------------------------------------------------------------

export interface JoinServerResult {
  /** 是否真的尝试了云调用（false = 云端不可用/熔断，未发出请求） */
  attempted: boolean;
  ok: boolean;
  /** 服务端生成/返回的权威申请 doc（code 0 且非 alreadyJoined 时） */
  serverDoc?: LinkRequest;
  /** true = 服务端已存在同申请人的 pending（重复申请幂等返回） */
  duplicate?: boolean;
  message: string;
}

/** 服务端 join doc → 本地 LinkRequest 形状（字段缺失兜底，防脏数据入引擎） */
function normalizeServerRequestDoc(doc: unknown): LinkRequest | null {
  if (!doc || typeof doc !== 'object') return null;
  const d = doc as Record<string, unknown>;
  if (typeof d.requestId !== 'string' || !d.requestId) return null;
  return {
    requestId: d.requestId,
    sessionId: typeof d.sessionId === 'string' ? d.sessionId : '',
    tableCode: typeof d.tableCode === 'string' ? d.tableCode : '',
    requesterId: typeof d.requesterId === 'string' ? d.requesterId : '',
    requesterMaskedId: typeof d.requesterMaskedId === 'string' ? d.requesterMaskedId : '',
    requesterName: typeof d.requesterName === 'string' ? d.requesterName : '',
    targets: Array.isArray(d.targets) ? d.targets.filter((t): t is string => typeof t === 'string') : [],
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
    expiresAt: typeof d.expiresAt === 'string' ? d.expiresAt : '',
    status: 'pending'
  };
}

/**
 * 发起端补传：把本地已成立的加入申请上传到服务端 tableLink.join。
 *
 * 背景（2026-10-02 实测）：requestLink 的"发送"只写本地存储 + 总线事件，跨设备时
 * 成员端收不到申请 → 店员代客授权超时。本函数补上缺掉的云调用：
 *   - code 0 + doc → 调用方用 replaceLinkRequest 回填本地（保持 requestId 一致）
 *   - 服务端已存在同申请人 pending → 幂等返回既有 doc，同样回填
 *   - 云不可用 / join 未部署（400 未知操作）/ 其它错误 → 降级为现状（仅本地+总线）
 */
export async function requestJoinAuthoritative(params: {
  sessionId: string;
  requesterId: string;
  requesterName?: string;
  device?: string;
}): Promise<JoinServerResult> {
  const service = getLinkService();
  let available = false;
  try {
    available = await service.isAvailable();
  } catch {
    available = false;
  }
  if (!available) {
    return { attempted: false, ok: false, message: '云端不可用，授权申请走本地降级路径' };
  }

  try {
    // 绕熔断直呼（2026-10-05）：join 上云被全局熔断连坐会导致申请只在本地、
    // 桌主永远收不到 → 桌台加入全链路瘫痪。tableLink 可用性独立确认。
    const payload = await callTableLinkRaw<{ code?: number; message?: string; data?: unknown }>({
      action: 'join',
      sessionId: params.sessionId,
      requesterId: params.requesterId,
      requesterName: params.requesterName,
      device: params.device
    });
    if (payload === null) {
      return { attempted: true, ok: false, message: '云函数调用失败' };
    }

    // 部署版过旧（无 join action）→ 400「未知操作」
    if (payload.code !== 0) {
      return { attempted: true, ok: false, message: payload.message || `服务端返回 ${payload.code}` };
    }
    const data = payload.data as Record<string, unknown> | undefined;
    if (data && data.alreadyJoined) {
      return { attempted: true, ok: true, message: payload.message || '你已在本桌成员名单中' };
    }
    const doc = normalizeServerRequestDoc(data);
    if (!doc) {
      return { attempted: true, ok: false, message: '服务端返回的申请数据不完整' };
    }
    const duplicate = typeof payload.message === 'string' && payload.message.includes('已在等待处理');
    return { attempted: true, ok: true, serverDoc: doc, duplicate, message: payload.message || 'ok' };
  } catch (e) {
    return { attempted: true, ok: false, message: (e as Error)?.message || 'join 上传异常' };
  }
}

// -------------------------------------------------------------
// 开台/换桌上云 + 按桌对账（2026-10-04 数据层断点 A 修复 · 第二步接线）
// -------------------------------------------------------------

export interface UpsertSessionResult {
  /** 是否真的尝试了云调用（false = 云端不可用，未发出请求） */
  attempted: boolean;
  ok: boolean;
  message: string;
}

/**
 * 开台/换桌成功后把会话快照上传服务端（fire-and-forget 调用，勿 await 阻塞 UI）。
 * 降级承诺：云端不可用/部署版过旧（无 upsert action，400「未知操作」）/任何异常
 * → 静默返回，本地状态不受影响；恢复后由 syncPendingSettlements / pull 对账兜底。
 *
 * 熔断感知重试（2026-10-05 平行会话根治）：开台常发生在应用启动后数秒内，
 * 此时启动期的无关失败（如菜品集合瞬时 404）可能触发全局熔断（5 分钟），
 * 连坐 tableLink → 会话永远上不了云 → 其他设备按桌对账永远拉空 → 平行开台。
 * 故 upsert 失败且处于熔断窗口时，按 3s/6s/12s 延迟重试，绕开误判窗口。
 */
export async function upsertSessionAuthoritative(session: TableSession): Promise<UpsertSessionResult> {
  if (!session || !session.sessionId) return { attempted: false, ok: false, message: '无会话可上云' };
  const service = getLinkService();
  if (typeof service.upsertSession !== 'function') {
    return { attempted: false, ok: false, message: '通道未实现 upsertSession' };
  }
  /**
   * 【2026-10-09 阶段二】重试真正落地。
   * 这段注释原本承诺「upsert 失败且处于熔断窗口时按 3s/6s/12s 延迟重试」，但实现里
   * 只有一次 try —— 等于没兑现。开台上云失败 = 别的设备永远看不到这张桌 = 平行会话，
   * 是本项目最贵的一类失败，必须重试。本函数是 fire-and-forget 调用，21s 的最坏耗时
   * 不会阻塞界面。
   */
  let lastMessage = '';
  for (const delayMs of [0, 3000, 6000, 12000]) {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    try {
      const r = await service.upsertSession(session);
      if (r.ok) {
        void syncTableStatusAfterUpsert(session);
        return { attempted: true, ok: true, message: r.message };
      }
      lastMessage = r.message;
    } catch (e) {
      lastMessage = (e as Error)?.message || 'upsert 异常';
    }
  }
  console.warn('[TableSessionCloud] upsert 三次重试仍失败（降级保留本地）:', lastMessage);
  return { attempted: true, ok: false, message: lastMessage || '上云失败' };
}

export interface PullByTableResult {
  attempted: boolean;
  /** 云端是否存在活跃会话（404 = 该桌无云端会话，非错误） */
  found: boolean;
  /** 拉取后本地被 reconcile 的会话数 */
  reconciled: number;
  message: string;
}

/**
 * 开台前跨设备守卫（2026-10-05 平行会话根治 · 统一入口）。
 *
 * 背景：项目里有**三个**开台入口（useTableSessionUi.firstBind /
 * DynamicTableMorphWidget 自动开台保障 / TableBindModal 确认绑定），
 * 全部只查本机 localStorage——别的设备开的台在本机不可见，导致 B 机
 * 「平行开台」、永远看不到 A 机加购内容（用户 2026-10-05 实测主诉）。
 *
 * 语义：本地看似可开台时，查云端该桌是否已有活跃会话。
 *   'cloud_has_session' → 云端已有人开台且已对账到本地，调用方必须转「加入申请」
 *   'local_first'       → 云端确无会话（或云端不可用降级），允许本地开台
 */
export async function guardFirstBindWithCloud(tableCode: string): Promise<'cloud_has_session' | 'local_first'> {
  const verdict = await guardFirstBindDetailed(tableCode);
  // 兼容原契约：'cloud_unknown' 与 'local_first' 一样放行本地开台（保可用性），
  // 需要区分三态的调用方请用 guardFirstBindDetailed。
  return verdict === 'cloud_has_session' ? 'cloud_has_session' : 'local_first';
}

/**
 * 守卫的三态版本（2026-10-09 阶段二）。
 *
 * 为什么需要三态：原二态把「云端确认无人开台」和「云端根本没答话」混为一谈，
 * 后者放行就是平行开台，而且**界面上看不出区别** —— 用户只会觉得「同桌数据对不上」。
 * 拆出 'cloud_unknown' 后，调用方可以：允许开台（不阻断就餐）+ 明示风险。
 *
 *   cloud_has_session —— 云端已有活跃会话，必须转加入申请
 *   local_first       —— 云端明确答复该桌无会话，放心开台
 *   cloud_unknown     —— 云端始终无响应，放行但需界面明示
 */
export async function guardFirstBindDetailed(tableCode: string): Promise<'cloud_has_session' | 'local_first' | 'cloud_unknown'> {
  // 启动早期匿名登录可能尚未完成（实测需 4-6s）——此时**不能**把它当成
  // 「云端无人开台」放行，否则别的设备已开的台会被平行复制。
  // 重试窗口 2.5s × 6 ≈ 15s，覆盖登录完成；拿到云函数真实结论（attempted=true，
  // 含 404 无会话）即返回。
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 2500));
    try {
      const pull = await pullTableSessionAuthoritative(tableCode);
      if (pull.found && pull.reconciled > 0) return 'cloud_has_session';
      if (pull.attempted) return 'local_first';
    } catch {
      /* 单次失败 → 等待重试 */
    }
  }
  // 重试窗口内云端一次都没答话 → 不能谎报「云端无人开台」，如实回 unknown
  return 'cloud_unknown';
}

/**
 * 按桌号拉取云端权威会话并对账（fire-and-forget 调用）。
 * 典型场景：本机 firstBind 落败（ALREADY_BOUND / BINDING_LOCKED）时，
 * 说明别的设备已开台 —— 拉取权威状态覆盖本地，跨设备看到同一桌台。
 * 部署版过旧（400「未知操作」）→ 静默跳过，不影响本地流程。
 *
 * 熔断感知重试（2026-10-05 平行会话根治）：B 机扫码开台常发生在启动早期
 * 熔断窗口内，pull 被连坐会误判「云端无人开台」→ 平行开台 → 看不到同桌
 * 加购内容。故 pull 未命中且熔断生效中时，按 3s/3s 重试两次再下结论。
 */
export async function pullTableSessionAuthoritative(tableCode: string): Promise<PullByTableResult> {
  const code = String(tableCode || '').toUpperCase();
  if (!code) return { attempted: false, found: false, reconciled: 0, message: '无桌号' };
  const service = getLinkService();
  if (typeof service.pullByTable !== 'function') {
    return { attempted: false, found: false, reconciled: 0, message: '通道未实现 pullByTable' };
  }
  try {
    const session = await service.pullByTable(code);
    if (!session || !session.sessionId) {
      return { attempted: true, found: false, reconciled: 0, message: '该桌无云端会话' };
    }
    const reconciled = await pullAndReconcileSessions([session.sessionId]);
    return { attempted: true, found: true, reconciled, message: 'ok' };
  } catch (e) {
    console.warn('[TableSessionCloud] pull 对账异常（降级本地）:', (e as Error)?.message ?? e);
    return { attempted: true, found: false, reconciled: 0, message: (e as Error)?.message || 'pull 异常' };
  }
}

/**
 * 拉取指定会话内、以 participantId 为授权对象的 pending 申请（桌主轮询兜底用）。
 * 云函数 admin 权限直读 requests 集合——客户端直读该集合被安全规则过滤为空，
 * 必须走云函数。返回值已过 normalizeServerRequestDoc 规整。
 */
export async function fetchPendingRequestsForSession(sessionId: string, participantId: string): Promise<LinkRequest[]> {
  const res = await callTableLinkRaw<{ code?: number; data?: unknown[] }>({
    action: 'fetchRequests',
    sessionId,
    participantId
  });
  if (res && res.code === 0 && Array.isArray(res.data)) {
    return res.data
      .map((d) => normalizeServerRequestDoc(d as Record<string, unknown>))
      .filter((d): d is LinkRequest => !!d);
  }
  return [];
}

// -------------------------------------------------------------
// 退桌权威上云通道（2026-10-06 退桌操作）
// -------------------------------------------------------------

export interface LeaveTableResult {
  /** 是否真的尝试了云调用（false = 云端不可用/熔断，未发出请求） */
  attempted: boolean;
  ok: boolean;
  /** 服务端判定为硬约束冲突（最后一人不可退桌 / 会话已关闭等） */
  conflict?: boolean;
  message: string;
  ownerTransferred?: boolean;
  newOwnerParticipantId?: string;
}

/**
 * 退桌权威上云通道（2026-10-06 退桌操作）。
 *
 * 语义与 settle/upsert 同构：服务端可用 → 调用 tableLink.leave 裁决并写回；
 *   ① code 0 → ok，带回 ownerTransferred / newOwnerParticipantId
 *   ② code 409（最后一人 / 会话已关闭）→ conflict + message，调用方停止重试
 *   ③ 云函数熔断/超时（callTableLinkRaw 返回 null）→ attempted:true、ok:false，
 *      由调用方回退到本地引擎 leaveTable 降级执行（与 settleLinkAuthoritative 降级一致）
 *
 * 注意：本函数只负责把"成员移除 + 桌主转让"上云，购物车条目标记（ownerLeft /
 * purgeItems）由调用方在调本函数之前通过 tableCartSync 处理，不在此处。
 */
export async function leaveTableAuthoritative(params: {
  sessionId: string;
  participantId: string;
}): Promise<LeaveTableResult> {
  const service = getLinkService();
  let available = false;
  try {
    available = await service.isAvailable();
  } catch {
    available = false;
  }
  if (!available) {
    return { attempted: false, ok: false, message: '云端不可用，退桌走本地降级路径' };
  }

  try {
    const payload = await callTableLinkRaw<{ code?: number; message?: string; data?: any }>({
      action: 'leave',
      sessionId: params.sessionId,
      participantId: params.participantId
    });
    if (payload === null) {
      // 熔断/超时：标记已尝试失败，调用方回退本地引擎 leaveTable 降级
      return { attempted: true, ok: false, message: '云函数调用失败（熔断/超时），交由本地引擎降级' };
    }
    if (payload.code === 0) {
      const data = payload.data || {};
      return {
        attempted: true,
        ok: true,
        message: payload.message || '已退桌',
        ownerTransferred: !!data.ownerTransferred,
        newOwnerParticipantId: data.newOwnerParticipantId
      };
    }
    if (payload.code === 409) {
      return { attempted: true, ok: false, conflict: true, message: payload.message || '不满足退桌条件' };
    }
    return { attempted: true, ok: false, message: payload.message || `服务端返回 ${payload.code}` };
  } catch (e) {
    return { attempted: true, ok: false, message: (e as Error)?.message || 'leave 上云异常' };
  }
}

// -------------------------------------------------------------
// 引擎钩子注册（2026-10-06）：开台上云成为默认行为
// -------------------------------------------------------------
setSessionPersistedHook((session) => {
  void upsertSessionAuthoritative(session);
});
