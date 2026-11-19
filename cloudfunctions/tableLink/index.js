const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

const SESSIONS = 'obsidian_table_sessions';
const REQUESTS = 'obsidian_table_link_requests';
/** 商家端桌台真值集合（与 src/utils/cloudbase.ts 的 TCB_COLLECTIONS.TABLES 同名 —— 数据层单一数据源的云端载体） */
const TABLES = 'obsidian_tables';
const LINK_TTL_MS = 60 * 1000;

/** TableSessionStatus 合法枚举（与 src/types/tableSession.ts 保持一致） */
const SESSION_STATUS = ['open', 'locked', 'closing'];

function maskId(id) {
  if (!id) return '';
  if (id.length <= 8) return id.replace(/.(?=.{2})/g, '*');
  return id.slice(0, 5) + '****' + id.slice(-4);
}

/** 参与者白名单过滤 —— 跨设备上行数据不可信，杜绝垃圾/越权字段入库 */
function sanitizeParticipant(p) {
  if (!p || typeof p !== 'object') return null;
  if (typeof p.participantId !== 'string' || !p.participantId) return null;
  const nowIso = new Date().toISOString();
  const out = {
    participantId: p.participantId,
    sessionId: typeof p.sessionId === 'string' ? p.sessionId : '',
    maskedId: typeof p.maskedId === 'string' ? p.maskedId : maskId(p.participantId),
    displayName: typeof p.displayName === 'string' ? p.displayName : '',
    role: p.role === 'owner' ? 'owner' : 'member',
    authority: ['manage', 'order_only', 'view_only'].indexOf(p.authority) !== -1 ? p.authority : 'order_only',
    grantSource: typeof p.grantSource === 'string' ? p.grantSource : 'delegated',
    grantedBy: typeof p.grantedBy === 'string' ? p.grantedBy : undefined,
    grantedByMasked: typeof p.grantedByMasked === 'string' ? p.grantedByMasked : undefined,
    grantedAt: typeof p.grantedAt === 'string' ? p.grantedAt : undefined,
    joinedAt: typeof p.joinedAt === 'string' ? p.joinedAt : nowIso,
    presence: ['online', 'idle', 'offline'].indexOf(p.presence) !== -1 ? p.presence : 'offline',
    lastSeenAt: typeof p.lastSeenAt === 'string' ? p.lastSeenAt : nowIso,
    deviceFingerprint: typeof p.deviceFingerprint === 'string' ? p.deviceFingerprint : 'unknown',
    lastNode: p.lastNode && typeof p.lastNode === 'object' ? p.lastNode : {},
    cartSummary: p.cartSummary && typeof p.cartSummary === 'object'
      ? {
          itemCount: Number(p.cartSummary.itemCount) || 0,
          totalAmount: Number(p.cartSummary.totalAmount) || 0,
          updatedAt: typeof p.cartSummary.updatedAt === 'string' ? p.cartSummary.updatedAt : nowIso
        }
      : { itemCount: 0, totalAmount: 0, updatedAt: nowIso },
    spendAttribution: Number(p.spendAttribution) || 0
  };
  if (typeof p.removedAt === 'string') {
    out.removedAt = p.removedAt;
    out.removedBy = typeof p.removedBy === 'string' ? p.removedBy : undefined;
    out.removedByMasked = typeof p.removedByMasked === 'string' ? p.removedByMasked : undefined;
    out.removeReason = typeof p.removeReason === 'string' ? p.removeReason : undefined;
  }
  return out;
}

/**
 * 服务端真值派生：读同库 obsidian_tables 集合（商家端桌台真值），按桌号聚合订单摘要。
 * 与本地 deriveCartSummaryFromTableTruth 同构（本地读 localStorage，云端读集合）——
 * 单一数据源原则：订单真值只在 tables 一处，cartSummary 永远是派生值。
 * 集合不存在/查询失败 → 返回 null，调用方按原样返回（静默降级，不阻塞）。
 */
async function deriveTableTruth(tableCode) {
  try {
    const res = await db.collection(TABLES).where({ code: tableCode }).limit(1).get();
    const t = res.data && res.data[0];
    if (!t) return null;
    const items = Array.isArray(t.orderItems) ? t.orderItems : [];
    let itemCount = 0;
    let sum = 0;
    items.forEach(function (it) {
      const qty = Number(it && it.quantity) || 0;
      itemCount += qty;
      sum += (Number(it && it.price) || 0) * qty;
    });
    const amount = Number(t.totalAmount) || sum;
    return {
      itemCount: itemCount,
      totalAmount: Math.round(amount * 100) / 100,
      updatedAt: new Date().toISOString(),
      source: 'cloud_tables_collection'
    };
  } catch (e) {
    return null;
  }
}

exports.main = async (event) => {
  const action = event && event.action;
  try {
    if (action === 'settle') return await settle(event);
    if (action === 'join') return await join(event);
    if (action === 'fetch') return await fetch(event);
    if (action === 'heartbeat') return await heartbeat(event);
    if (action === 'release') return await release(event);
    if (action === 'upsert') return await upsert(event);
    if (action === 'pull') return await pull(event);
    if (action === 'upsertCart') return await upsertCart(event);
    if (action === 'pullCart') return await pullCart(event);
    if (action === 'fetchRequests') return await fetchRequests(event);
    if (action === 'listOpen') return await listOpen(event);
    if (action === 'closeSession') return await closeSession(event);
    if (action === 'leave') return await leave(event);
    // 一次性迁移备份通道（2026-10-06）：仅读操作，导出完成后将移除
    if (action === 'backupCounts') return await backupCounts(event);
    if (action === 'backupDump') return await backupDump(event);
    return { code: 400, message: '未知操作: ' + action };
  } catch (err) {
    return { code: 500, message: err.message || '云函数执行异常' };
  }
};

/**
 * 授权裁决 —— 本函数的核心价值。
 * 比较并交换条件：status === 'pending'。
 * 两个授权人在不同设备同时点"同意"时，先到者 updated === 1，后者 updated === 0，
 * 后者拿到 409 与"已被 X 处理"，从根上杜绝双份授权。
 */
async function settle(event) {
  const requestId = event.requestId;
  const decision = event.decision;
  const actorId = event.actorId;
  if (!requestId || !actorId) return { code: 400, message: '缺少 requestId 或 actorId' };
  if (decision !== 'granted' && decision !== 'denied') return { code: 400, message: 'decision 非法' };

  const reqCol = db.collection(REQUESTS);
  const cur = await reqCol.where({ requestId }).limit(1).get();
  if (!cur.data || cur.data.length === 0) return { code: 404, message: '授权请求不存在' };
  const request = cur.data[0];

  const nowIso = new Date().toISOString();
  if (new Date(request.expiresAt).getTime() < Date.now()) {
    await reqCol.where({ requestId, status: 'pending' }).update({ status: 'expired', resolvedAt: nowIso });
    return { code: 410, message: '授权请求已超时，请重新发起' };
  }

  const targets = Array.isArray(request.targets) ? request.targets : [];
  if (targets.indexOf(actorId) === -1) return { code: 403, message: '你不是本请求的被授权对象' };

  const actorName = event.actorName || maskId(actorId);

  // ★ 比较并交换
  const upd = await reqCol.where({ requestId, status: 'pending' }).update({
    status: decision,
    resolvedBy: actorId,
    resolvedByMasked: maskId(actorId),
    resolvedByName: actorName,
    resolvedAt: nowIso,
    denyReason: decision === 'denied' ? (event.reason || '') : ''
  });

  if (!upd.updated || upd.updated === 0) {
    const latest = await reqCol.where({ requestId }).limit(1).get();
    const doc = latest.data && latest.data[0];
    const who = doc ? (doc.resolvedByName || maskId(doc.resolvedBy)) : '其他成员';
    return { code: 409, message: '该请求已由 ' + who + ' 处理', data: doc || null };
  }

  if (decision === 'granted') {
    const sessCol = db.collection(SESSIONS);
    const sres = await sessCol.where({ sessionId: request.sessionId }).limit(1).get();
    const session = sres.data && sres.data[0];
    if (session) {
      const participants = Array.isArray(session.participants) ? session.participants.slice() : [];
      const exists = participants.some(function (p) {
        return p.participantId === request.requesterId && !p.removedAt;
      });
      if (!exists) {
        participants.push({
          participantId: request.requesterId,
          sessionId: request.sessionId,
          maskedId: maskId(request.requesterId),
          displayName: request.requesterName || maskId(request.requesterId),
          role: 'member',
          authority: 'order_only',
          grantSource: 'delegated',
          grantedBy: actorId,
          grantedByMasked: maskId(actorId),
          grantedAt: nowIso,
          joinedAt: nowIso,
          presence: 'online',
          lastSeenAt: nowIso,
          deviceFingerprint: request.requesterDevice || 'unknown',
          lastNode: {},
          cartSummary: { itemCount: 0, totalAmount: 0, updatedAt: nowIso },
          spendAttribution: 0
        });
      }
      const pendingRequests = (session.pendingRequests || []).map(function (r) {
        if (r.requestId === requestId) {
          return Object.assign({}, r, {
            status: 'granted',
            resolvedBy: actorId,
            resolvedByMasked: maskId(actorId),
            resolvedByName: actorName,
            resolvedAt: nowIso
          });
        }
        if (r.status === 'pending' && r.requesterId === request.requesterId) {
          return Object.assign({}, r, { status: 'superseded', resolvedAt: nowIso });
        }
        return r;
      });
      await sessCol.doc(session._id).update({ participants: participants, pendingRequests: pendingRequests });
    }
  }

  return {
    code: 0,
    message: '授权已生效',
    data: { status: decision, resolvedBy: actorId, resolvedByMasked: maskId(actorId), resolvedByName: actorName }
  };
}

/**
 * 加入申请 —— 必须在服务端生成 targets。
 * 若允许客户端自行指定 targets，客户端即可伪造"被请求对象集合"绕过授权链。
 */
async function join(event) {
  const sessionId = event.sessionId;
  const requesterId = event.requesterId;
  if (!sessionId || !requesterId) return { code: 400, message: '缺少 sessionId 或 requesterId' };

  const sessCol = db.collection(SESSIONS);
  const sres = await sessCol.where({ sessionId }).limit(1).get();
  const session = sres.data && sres.data[0];
  if (!session) return { code: 404, message: '会话不存在' };
  if (session.status === 'closed') return { code: 409, message: '本桌会话已结束，请重新扫码开台' };
  if (new Date(session.bindingLockAt || 0).getTime() + 3 * 60 * 1000 > Date.now()) {
    return { code: 409, message: '本桌正在开台，请稍候重试' };
  }

  const participants = Array.isArray(session.participants) ? session.participants : [];
  const isMember = participants.some(function (p) {
    return p.participantId === requesterId && !p.removedAt;
  });
  if (isMember) return { code: 0, message: '你已在本桌成员名单中', data: { alreadyJoined: true } };

  const targets = participants
    .filter(function (p) { return !p.removedAt && p.authority === 'manage'; })
    .map(function (p) { return p.participantId; });
  if (targets.length === 0) return { code: 403, message: '本桌当前无可用授权人，请呼叫服务员' };

  const reqCol = db.collection(REQUESTS);
  const dup = await reqCol.where({ sessionId: sessionId, requesterId: requesterId, status: 'pending' }).limit(1).get();
  if (dup.data && dup.data.length > 0) {
    return { code: 0, message: '你的申请已在等待处理', data: dup.data[0] };
  }

  const now = new Date();
  const requestId = 'lr_' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 8);
  const doc = {
    _id: requestId,
    requestId: requestId,
    sessionId: sessionId,
    tableCode: session.tableCode,
    requesterId: requesterId,
    requesterMaskedId: maskId(requesterId),
    requesterName: event.requesterName || maskId(requesterId),
    requesterDevice: event.device || 'unknown',
    targets: targets,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + LINK_TTL_MS).toISOString(),
    status: 'pending'
  };
  await reqCol.add(doc);
  return { code: 0, message: '已向 ' + targets.length + ' 位成员发出授权请求', data: doc };
}

/** 拉取会话权威状态（对账用），限制返回字段避免整体倾倒 */
async function fetch(event) {
  const sessionIds = Array.isArray(event.sessionIds) ? event.sessionIds : [];
  if (sessionIds.length === 0) return { code: 400, message: '缺少 sessionIds' };
  const _c = db.command;
  const res = await db
    .collection(SESSIONS)
    .where({ sessionId: _c.in(sessionIds.slice(0, 20)) })
    .limit(20)
    .get();
  const rows = res.data || [];
  // 服务端真值派生（2026-10-04 数据层断点修复）：按桌号聚合 tables 集合订单真值，
  // 附为 tableTruthCart —— 各端展示以服务端聚合为准，保证跨设备一致。
  for (const s of rows) {
    if (s && s.tableCode) {
      const truth = await deriveTableTruth(String(s.tableCode).toUpperCase());
      if (truth) s.tableTruthCart = truth;
    }
  }
  return { code: 0, message: 'ok', data: rows };
}

/**
 * 开台/换桌后的会话快照上云（桌主端调用）—— 断点 A 修复：开台不留在本地。
 * 白名单字段写入；拒绝 closed 状态（关闭会话必须走服务端裁决链，防客户端伪造）。
 */
async function upsert(event) {
  const s = event && event.session;
  if (!s || typeof s !== 'object') return { code: 400, message: '缺少 session' };
  if (typeof s.sessionId !== 'string' || !s.sessionId) return { code: 400, message: '缺少 sessionId' };
  if (typeof s.tableCode !== 'string' || !s.tableCode) return { code: 400, message: '缺少 tableCode' };
  if (s.status === 'closed') return { code: 400, message: 'upsert 不接受已关闭会话' };

  const nowIso = new Date().toISOString();
  const doc = {
    sessionId: s.sessionId,
    tableId: typeof s.tableId === 'string' ? s.tableId : '',
    tableCode: s.tableCode.toUpperCase(),
    occupancySeq: Number(s.occupancySeq) || 1,
    status: SESSION_STATUS.indexOf(s.status) !== -1 ? s.status : 'open',
    bindingLockAt: typeof s.bindingLockAt === 'string' ? s.bindingLockAt : undefined,
    bindingLockBy: typeof s.bindingLockBy === 'string' ? s.bindingLockBy : undefined,
    qrToken: typeof s.qrToken === 'string' ? s.qrToken : '',
    qrVersion: Number(s.qrVersion) || 1,
    qrIssuedAt: typeof s.qrIssuedAt === 'string' ? s.qrIssuedAt : nowIso,
    openedAt: typeof s.openedAt === 'string' ? s.openedAt : nowIso,
    ownerParticipantId: typeof s.ownerParticipantId === 'string' ? s.ownerParticipantId : '',
    participants: (Array.isArray(s.participants) ? s.participants : [])
      .map(sanitizeParticipant)
      .filter(Boolean),
    pendingRequests: Array.isArray(s.pendingRequests) ? s.pendingRequests : [],
    guestCount: Number(s.guestCount) || 2,
    riskFlags: Array.isArray(s.riskFlags) ? s.riskFlags : [],
    updatedAt: nowIso
  };

  const sessCol = db.collection(SESSIONS);
  const cur = await sessCol.where({ sessionId: doc.sessionId }).limit(1).get();
  if (cur.data && cur.data.length > 0) {
    await sessCol.doc(cur.data[0]._id).update(doc);
    return { code: 0, message: '会话已更新', data: { sessionId: doc.sessionId, mode: 'updated' } };
  }
  await sessCol.add(doc);
  return { code: 0, message: '会话已上云', data: { sessionId: doc.sessionId, mode: 'created' } };
}

/**
 * 按桌号拉取当前活跃会话（进入/切桌时对账）—— 跨设备看到他人开的台。
 * 返回前附服务端真值派生 tableTruthCart。
 */
async function pull(event) {
  const tableCode = String((event && event.tableCode) || '').toUpperCase();
  if (!tableCode) return { code: 400, message: '缺少 tableCode' };
  const _c = db.command;
  const res = await db
    .collection(SESSIONS)
    .where({ tableCode: tableCode, status: _c.neq('closed') })
    .orderBy('openedAt', 'desc')
    .limit(1)
    .get();
  if (!res.data || res.data.length === 0) return { code: 404, message: '该桌当前无云端会话' };
  const session = res.data[0];
  const truth = await deriveTableTruth(tableCode);
  if (truth) session.tableTruthCart = truth;
  return { code: 0, message: 'ok', data: session };
}

/** 心跳 —— 白名单字段写入，客户端无法借心跳篡改 authority / role */
async function heartbeat(event) {
  const sessionId = event.sessionId;
  const participantId = event.participantId;
  if (!sessionId || !participantId) return { code: 400, message: '缺少参数' };

  const sessCol = db.collection(SESSIONS);
  const sres = await sessCol.where({ sessionId }).limit(1).get();
  const session = sres.data && sres.data[0];
  if (!session) return { code: 404, message: '会话不存在' };

  const nowIso = new Date().toISOString();
  const participants = (session.participants || []).map(function (p) {
    if (p.participantId !== participantId || p.removedAt) return p;
    const next = Object.assign({}, p, { lastSeenAt: nowIso, presence: 'online' });
    if (event.node && typeof event.node === 'object') {
      next.lastNode = Object.assign({}, p.lastNode || {}, event.node, { at: nowIso });
    }
    if (event.cartSummary && typeof event.cartSummary === 'object') {
      next.cartSummary = event.cartSummary;
    }
    return next;
  });
  await sessCol.doc(session._id).update({ participants: participants });
  return { code: 0, message: 'ok' };
}

/** 商家兜底：强制解除隔离 / 释放成员（需在安全规则中限定为商家角色） */
async function release(event) {
  const sessionId = event.sessionId;
  const targetId = event.targetId;
  if (!sessionId || !targetId) return { code: 400, message: '缺少参数' };
  const sessCol = db.collection(SESSIONS);
  const sres = await sessCol.where({ sessionId }).limit(1).get();
  const session = sres.data && sres.data[0];
  if (!session) return { code: 404, message: '会话不存在' };

  const nowIso = new Date().toISOString();
  const participants = (session.participants || []).map(function (p) {
    if (p.participantId !== targetId) return p;
    if (p.role === 'owner') return p; // 桌主不可移除
    return Object.assign({}, p, {
      removedAt: nowIso,
      removedBy: 'merchant',
      removedByMasked: 'merchant',
      removeReason: event.reason || '商家介入移除'
    });
  });
  await sessCol.doc(session._id).update({ participants: participants });
  return { code: 0, message: '已由商家移除成员' };
};
/**
 * 桌台共享购物车上云（2026-10-05 购物车内容级同步）。
 * 文档与会话快照同集合隔离：docId = 'cart__' + sessionId，顶层平铺 items/updatedAt。
 * 匿名直连写被安全规则拒绝，故由本函数（admin 权限）代写。
 */
const TABLE_CART_DOC_PREFIX = 'cart__';

async function upsertCart(event) {
  const sessionId = event && event.sessionId;
  const items = event && event.items;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  if (!Array.isArray(items)) return { code: 400, message: '缺少 items' };
  const docId = TABLE_CART_DOC_PREFIX + sessionId;
  const nowIso = new Date().toISOString();
  const doc = {
    sessionId: sessionId,
    kind: 'table_cart',
    items: items,
    updatedAt: nowIso,
    updatedBy: typeof event.updatedBy === 'string' ? event.updatedBy : '',
    updatedByName: typeof event.updatedByName === 'string' ? event.updatedByName : ''
  };
  const col = db.collection(SESSIONS);
  const cur = await col.where({ sessionId: sessionId, kind: 'table_cart' }).limit(1).get();
  if (cur.data && cur.data.length > 0 && cur.data[0]._id) {
    await col.doc(cur.data[0]._id).update({ items: items, updatedAt: nowIso, updatedBy: doc.updatedBy, updatedByName: doc.updatedByName });
    return { code: 0, message: '购物车已更新' };
  }
  await col.add(doc);
  return { code: 0, message: '购物车已上云' };
}

async function pullCart(event) {
  const sessionId = event && event.sessionId;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  const col = db.collection(SESSIONS);
  const cur = await col.where({ sessionId: sessionId, kind: 'table_cart' }).limit(1).get();
  if (!cur.data || cur.data.length === 0) return { code: 404, message: '该桌暂无云端购物车' };
  const doc = cur.data[0];
  return { code: 0, message: 'ok', data: { items: doc.items || [], updatedAt: doc.updatedAt || '', updatedBy: doc.updatedBy || '', updatedByName: doc.updatedByName || '' } };
}

/**
 * 拉取指定会话内、以 participantId 为授权对象的 pending 申请
 * （2026-10-05 桌主轮询兜底：transport 信封延迟/丢失时，授权弹窗仍有可靠来源）。
 */
async function fetchRequests(event) {
  const sessionId = event && event.sessionId;
  const participantId = event && event.participantId;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  if (!participantId || typeof participantId !== 'string') return { code: 400, message: '缺少 participantId' };
  const res = await db.collection(REQUESTS).where({ sessionId: sessionId, status: 'pending' }).get();
  const rawCount = (res.data || []).length;
  let rawSample = [];
  try {
    const all = await db.collection(REQUESTS).orderBy('createdAt', 'desc').limit(5).get();
    rawSample = (all.data || []).map(function (d) { return { sessionId: (d.sessionId || '').slice(-6), status: d.status, targets: d.targets, createdAt: d.createdAt }; });
  } catch (e) { rawSample = [{ err: String(e.message || e).slice(0, 80) }]; }
  const list = (res.data || []).filter(function (d) {
    return Array.isArray(d.targets) && d.targets.indexOf(participantId) !== -1;
  });
  return { code: 0, message: 'ok', data: list, debug: { rawCount: rawCount, rawSample: rawSample, askedParticipant: participantId.slice(-6) } };
}

/**
 * 关闭指定会话（2026-10-05）：孤儿会话治理——桌主设备弃用/离线后 open 会话
 * 永久占桌，新顾客 guard 命中后申请发给不在线的旧 owner，永远无人批准。
 * 商家端清台/管理动作均可调用。
 */
async function closeSession(event) {
  const sessionId = event && event.sessionId;
  if (!sessionId || typeof sessionId !== 'string') return { code: 400, message: '缺少 sessionId' };
  const sessCol = db.collection(SESSIONS);
  const cur = await sessCol.where({ sessionId: sessionId }).limit(1).get();
  if (!cur.data || cur.data.length === 0) return { code: 404, message: '会话不存在' };
  const nowIso = new Date().toISOString();
  await sessCol.where({ sessionId: sessionId, status: db.command.neq('closed') }).update({
    status: 'closed',
    closedAt: nowIso,
    closedBy: typeof event.closedBy === 'string' ? event.closedBy : 'admin'
  });
  // 同会话的 pending 申请一并过期
  await db.collection(REQUESTS).where({ sessionId: sessionId, status: 'pending' }).update({
    status: 'expired',
    resolvedAt: nowIso,
    resolvedBy: 'session_closed'
  });
  return { code: 0, message: '会话已关闭' };
}

/**
 * 退桌 —— 成员自行退出桌台（2026-10-06 退桌操作）。
 * 硬约束：每桌至少保留 1 人，最后一人退桌返回 409 拦截。
 * 桌主退桌：桌主权转让给剩余成员中最早加入者（joinedAt 最早）。
 * 软移除（removedAt 打标，与 release 的移除语义一致），会话内待决申请一并清理。
 * 注：共享购物车条目的 ownerLeft 标记 / 移除由客户端在调本 action 之前处理，
 * 本函数不触碰条目，只负责成员名单与桌主关系的权威写回。
 */
async function leave(event) {
  const sessionId = event && event.sessionId;
  const participantId = event && event.participantId;
  if (!sessionId || !participantId) return { code: 400, message: '缺少参数' };

  const sessCol = db.collection(SESSIONS);
  const sres = await sessCol.where({ sessionId }).limit(1).get();
  const session = sres.data && sres.data[0];
  if (!session) return { code: 404, message: '会话不存在' };
  if (session.status === 'closed') return { code: 409, message: '本桌会话已关闭' };

  const participants = Array.isArray(session.participants) ? session.participants : [];
  const leaver = participants.find(function (p) {
    return p.participantId === participantId && !p.removedAt;
  });
  if (!leaver) return { code: 404, message: '你不在本桌成员名单中' };

  // 硬约束：最后一个成员不允许退桌
  const activeCount = participants.filter(function (p) { return !p.removedAt; }).length;
  if (activeCount <= 1) {
    return { code: 409, message: '每桌至少保留一位成员，不能全部退桌' };
  }

  const nowIso = new Date().toISOString();
  const wasOwner = session.ownerParticipantId === participantId;

  // 软移除
  let nextParticipants = participants.map(function (p) {
    if (p.participantId !== participantId) return p;
    return Object.assign({}, p, {
      removedAt: nowIso,
      removedBy: participantId,
      removedByMasked: maskId(participantId),
      removeReason: '自行退桌'
    });
  });

  // 桌主退桌：剩余活跃成员中 joinedAt 最早者继位
  let ownerTransferred = false;
  let newOwnerParticipantId = undefined;
  if (wasOwner) {
    const remaining = nextParticipants.filter(function (p) {
      return !p.removedAt && p.participantId !== participantId;
    });
    let successor = null;
    let earliest = Infinity;
    remaining.forEach(function (p) {
      const t = new Date(p.joinedAt || 0).getTime();
      if (t < earliest) { earliest = t; successor = p; }
    });
    if (successor) {
      newOwnerParticipantId = successor.participantId;
      nextParticipants = nextParticipants.map(function (p) {
        if (p.participantId !== successor.participantId) return p;
        return Object.assign({}, p, { role: 'owner', authority: 'manage' });
      });
      ownerTransferred = true;
    }
  }

  // 清理该成员作为申请人的未决加入申请
  const pendingRequests = (session.pendingRequests || []).map(function (r) {
    if (r.requesterId === participantId && r.status === 'pending') {
      return Object.assign({}, r, { status: 'superseded', resolvedAt: nowIso });
    }
    return r;
  });

  const updateDoc = { participants: nextParticipants, pendingRequests: pendingRequests };
  if (newOwnerParticipantId) updateDoc.ownerParticipantId = newOwnerParticipantId;

  await sessCol.doc(session._id).update(updateDoc);

  return {
    code: 0,
    message: '已退桌' + (ownerTransferred ? '，桌主已转让' : ''),
    data: { ownerTransferred: ownerTransferred, newOwnerParticipantId: newOwnerParticipantId }
  };
}

/**
 * 列出当前全部开台桌号（2026-10-06 架构审查 P0-3）：
 * 桌台占用真值 = 会话集合中 status != 'closed' 的 tableCode 去重列表。
 * 供客户端桌台矩阵渲染全局一致的占用状态。
 */
async function listOpen(event) {
  const _c = db.command;
  const res = await db.collection(SESSIONS)
    .where({ status: _c.neq('closed') })
    .limit(100)
    .get();
  const seen = {};
  const tables = [];
  for (const d of (res.data || [])) {
    const code = String(d.tableCode || '').toUpperCase();
    if (!code || seen[code]) continue;
    seen[code] = true;
    tables.push({ tableCode: code, sessionId: d.sessionId, openedAt: d.openedAt || '' });
  }
  return { code: 0, message: 'ok', data: tables };
}

/** ===== 一次性迁移备份通道（2026-10-06，仅读操作，导出完成后移除）===== */
const BACKUP_COLLECTIONS = [
  'obsidian_truck_users', 'obsidian_truck_orders', 'obsidian_order_chats', 'shaokao-sku',
  'obsidian_truck_info', 'obsidian_truck_locations', 'obsidian_truck_coupons', 'obsidian_members',
  'obsidian_recharges', 'obsidian_staff', 'obsidian_print_stations', 'obsidian_print_templates',
  'obsidian_linked_printers', 'obsidian_queue_tickets', 'obsidian_craft_standards',
  'obsidian_loss_records', 'obsidian_stocktake', 'obsidian_shift_records', 'obsidian_tables',
  'obsidian_settled_deliveries', 'obsidian_merchant_materials', 'obsidian_merchant_purchases',
  'obsidian_version_pointers', 'obsidian_version_milestones', 'obsidian_payment_channels',
  'obsidian_contingency_audits', 'obsidian_table_sessions', 'obsidian_table_link_requests',
  'obsidian_truck_expand_config', 'obsidian_truck_business_statuses', 'obsidian_franchise_tenants',
  'obsidian_merchant_commission_configs', 'obsidian_dish_channel_overrides', 'obsidian_workspace_preferences'
];

async function backupCounts() {
  const out = {};
  for (const name of BACKUP_COLLECTIONS) {
    try {
      const r = await db.collection(name).count();
      out[name] = (r && r.total) || 0;
    } catch (e) {
      out[name] = 'ERR: ' + String((e && e.message) || e).slice(0, 60);
    }
  }
  return { code: 0, counts: out };
}

async function backupDump(event) {
  const collection = event && event.collection;
  if (!collection || BACKUP_COLLECTIONS.indexOf(collection) === -1) {
    return { code: 400, message: 'unknown collection' };
  }
  const skip = Math.max(0, Number(event.skip) || 0);
  const limit = Math.min(300, Math.max(1, Number(event.limit) || 200));
  const res = await db.collection(collection).skip(skip).limit(limit).get();
  return { code: 0, collection: collection, skip: skip, count: (res.data || []).length, docs: res.data || [] };
}
