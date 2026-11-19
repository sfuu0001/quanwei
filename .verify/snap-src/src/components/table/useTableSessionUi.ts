/* ============================================================================
 * useTableSessionUi —— 顾客端桌台会话状态聚合 Hook（T3-1）
 * ----------------------------------------------------------------------------
 * 设计约束（见 TABLE-UI-LAYER-DESIGN-SPEC.md §4.1）：
 *  - 模块级单例状态：所有组件共享同一份，避免 Context 嵌套。
 *  - 事件订阅只在此处发生，组件不直接订阅 reactiveSyncBus。
 *  - 所有引擎调用集中于此或事件处理器中，render 体内零引擎调用。
 *  - 行为上报（分类/菜品/购物车）失败静默 + 节流，绝不打断点餐主流程。
 * ==========================================================================*/

import { useEffect, useState } from 'react';
import {
  TableSession,
  DiningParticipant,
  LinkRequest,
  ScanResolution,
  ScanOutcomeKind
} from '../../types/tableSession';
import {
  getSessionById,
  getOpenSessionByTableCode,
  listParticipants,
  listSessionOverviews,
  listPendingRequests,
  acquireFirstBind,
  finalizeFirstBind,
  requestLink,
  replaceLinkRequest,
  ingestRemoteLinkRequest,
  canParticipantOrder,
  updateParticipantNode,
  updateParticipantCart,
  touchPresence,
  refreshPresence,
  writeProbe,
  ParticipantSeed
} from '../../utils/tableSessionEngine';
import { resolveScan } from '../../utils/tableQrEngine';
import {
  settleLinkAuthoritative,
  syncPendingSettlements,
  requestJoinAuthoritative,
  upsertSessionAuthoritative,
  pullTableSessionAuthoritative,
  guardFirstBindDetailed,
  pullAndReconcileSessions,
  fetchPendingRequestsForSession,
  uploadJoinRequestWithRetry
} from '../../utils/tableSessionCloud';
import { resolveIdentity, ResolvedIdentity } from '../../utils/identityBinding';
import { getCurrentBoundTable } from '../../utils/tableStorage';
import { reactiveSyncBus } from '../../utils/reactiveSyncBus';
import { IS_MIRROR_EMBED } from '../../utils/embedMode';

/* ---------------------------------------------------------------------------
 * 模块级单例状态 + 轻量订阅（consoleTokens 同风格，不用 Context）
 * ------------------------------------------------------------------------- */

export interface TableLinkRequestPayload {
  requestId: string;
  sessionId: string;
  tableCode: string;
  requesterId: string;
  requesterMaskedId: string;
  requesterName: string;
  targets: string[];
  expiresAt: string;
}

export interface TableSessionUiState {
  identity: ResolvedIdentity | null;
  activeSession: TableSession | null;
  myParticipant: DiningParticipant | null;
  /** 我自己发出的、等待裁决的申请 */
  pendingLinkRequest: LinkRequest | null;
  /** 收到的待我裁决的请求（弹窗串行队列，FIFO） */
  linkDialogQueue: TableLinkRequestPayload[];
  /** 最近一次加入成功时显示的落名人（"本次授权由 xxx 处理"） */
  lastSettledBy: string | null;
  ready: boolean;
}

let state: TableSessionUiState = {
  identity: null,
  activeSession: null,
  myParticipant: null,
  pendingLinkRequest: null,
  linkDialogQueue: [],
  lastSettledBy: null,
  ready: false
};

const listeners = new Set<() => void>();

function setState(patch: Partial<TableSessionUiState>): void {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

function getState(): TableSessionUiState {
  return state;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ---------------------------------------------------------------------------
 * 内部动作
 * ------------------------------------------------------------------------- */

let initPromise: Promise<void> | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let settleSyncTimer: ReturnType<typeof setInterval> | null = null;
/** 桌主轮询待授权申请的兜底定时器（transport 信封延迟/丢失时的可靠来源，2026-10-05） */
let fetchReqTimer: ReturnType<typeof setInterval> | null = null;
/** 申请方授权结果对账轮询定时器（桌主同意后 B 端收窗的可靠通道，2026-10-06） */
let linkResultTimer: ReturnType<typeof setInterval> | null = null;

function seedOf(identity: ResolvedIdentity): ParticipantSeed {
  return { participantId: identity.participantId, deviceFingerprint: identity.deviceFingerprint };
}

/** 从存储中找到"我所在"的活跃会话并刷新 */
function reloadMySession(participantId: string | undefined): void {
  if (!participantId) {
    setState({ activeSession: null, myParticipant: null });
    return;
  }
  // 遍历会话找自己（顾客端只有一张桌的语义，数量极小）
  const overviews = listSessionOverviews();
  for (const row of overviews) {
    const session = getSessionById(row.sessionId);
    if (!session || session.status === 'closed') continue;
    const me = session.participants.find(
      (p) => p.participantId === participantId && !p.removedAt
    );
    if (me) {
      setState({ activeSession: session, myParticipant: me });
      return;
    }
  }
  setState({ activeSession: null, myParticipant: null });
}

function reloadPendingRequest(participantId: string | undefined): void {
  if (!participantId) {
    setState({ pendingLinkRequest: null });
    return;
  }
  // 重新检索：我发出且仍 pending 的请求
  const mine = listPendingRequests().find(
    (r) => r.requesterId === participantId && r.status === 'pending'
  );
  setState({ pendingLinkRequest: mine ?? null });
}

function startHeartbeat(participantId: string, sessionId: string): void {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => {
    try {
      touchPresence(sessionId, participantId);
      refreshPresence(sessionId);
      reloadMySession(participantId);
    } catch {
      /* 心跳失败静默 —— 网络恢复后下一轮自愈 */
    }
  }, 30_000);
}

function stopHeartbeat(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

/**
 * 会话自动回升（2026-10-10）。
 *
 * 背景（当日实测）：versionPurge / 浏览器进程回收 / 清缓存都会清掉本地会话引擎
 * （obsidian_table_sessions），但绑定表（obsidian_current_bound_table）保留 ——
 * 顾客刷新后跌回菜单页，购物车与同桌全丢，必须重新扫码 + 桌主重新授权。
 *
 * 回升三条件（全部云端真源校验，不信任本地缓存；缺一不升）：
 *   ① 本机绑定表存在；② 云端该桌有非 closed 会话；③ 我的 pid 在成员名单且未被移除。
 * 被移出（removedAt）/ 已结算关闭（closed）一律不回升 —— 不会把已离场的人拉回。
 * 主动离桌走 leaveTableAuthoritative，云端标 removedAt，同样被 ③ 挡住。
 *
 * 节奏：init 后立即一次 + 10s 后补一次（覆盖启动期云端慢就绪），回升成功即停。
 */
function tryResumeSessionFromCloud(): void {
  if (IS_MIRROR_EMBED) return;
  let attempts = 0;
  const tryOnce = () => {
    attempts += 1;
    if (state.activeSession) return; // 已有会话（回升成功或本就在局）
    const me = state.identity?.participantId;
    if (!me) return;
    const bound = getCurrentBoundTable();
    const code = bound?.code ? String(bound.code).toUpperCase() : '';
    if (!code) return;
    void pullTableSessionAuthoritative(code)
      .then((pull) => {
        if (state.activeSession || !pull.found) return;
        const me2 = state.identity?.participantId;
        if (!me2) return;
        const sess = getOpenSessionByTableCode(code);
        const isMember =
          !!sess &&
          sess.status !== 'closed' &&
          (sess.participants || []).some((p) => p.participantId === me2 && !p.removedAt);
        if (!isMember) return; // 云端有会话但我不在其中（被移出/别人的局）→ 不回升
        reloadMySession(me2);
        if (state.activeSession) {
          startHeartbeat(me2, state.activeSession.sessionId);
          console.info('[TableSessionUi] 会话自动回升:', state.activeSession.sessionId, code);
        }
      })
      .catch(() => {});
    if (attempts < 2) setTimeout(tryOnce, 10_000);
  };
  tryOnce();
}

/**
 * join 上传 + 服务端 doc 回填（2026-10-02 join 链路补全）。
 *
 * 背景：本地 requestLink 只写本地存储 + 总线事件（无云调用），跨设备时成员端
 * 收不到申请 → 店员代客授权请求 60s 超时。本地申请成立后异步补传 tableLink.join：
 *   - 服务端返回权威 doc（requestId/targets 与本地不同）→ replaceLinkRequest 回填，
 *     并以服务端 requestId 重发一次 TABLE_LINK_REQUEST（成员端 settle 用它才能
 *     命中服务端 REQUESTS 文档）；
 *   - 云不可用 / join 未部署 / 重复申请等一切异常 → 降级为现状（仅本地+总线），
 *     console.warn 留痕，UI 行为不变。
 */
async function uploadJoinAndReconcile(local: LinkRequest, seed: ParticipantSeed): Promise<void> {
  // 2026-10-05 收口：join 上云+重试+总线发布统一走 tableSessionCloud.uploadJoinRequestWithRetry，
  // 本函数只保留 hook 侧的 pending 状态回填。
  const doc = await uploadJoinRequestWithRetry(local, seed.deviceFingerprint);
  if (doc) {
    reloadPendingRequest(local.requesterId);
  } else {
    console.warn('[TableLink] join 上传未成功（申请保留在本地，等待重新申请）');
  }
}

/* ---------------------------------------------------------------------------
 * 事件订阅（只在首次 init 时绑定一次）
 * ------------------------------------------------------------------------- */

let eventsBound = false;

function bindEventsOnce(): void {
  if (eventsBound) return;
  eventsBound = true;

  const myId = () => state.identity?.participantId;

  reactiveSyncBus.subscribe('TABLE_SESSION_MUTATED', (payload) => {
    // 会话变更 → 若与我相关则整体刷新（事件驱动，禁止组件手动 refetch）
    const session = getSessionById(payload.sessionId);
    const mine = state.activeSession?.sessionId === payload.sessionId;
    const involvesMe =
      session?.participants.some((p) => p.participantId === myId() && !p.removedAt) ?? false;
    if (mine || involvesMe || payload.change === 'closed') {
      reloadMySession(myId());
    }
  });

  reactiveSyncBus.subscribe('TABLE_LINK_REQUEST', (payload) => {
    if (!Array.isArray(payload.targets) || !myId()) return;
    if (!payload.targets.includes(myId()!)) return;
    // 串行队列：同一时刻只弹一个，其余 FIFO。
    // 同一申请人的重复事件（发起端本地 requestId 与服务端权威 requestId 并存）
    // 保留 expiresAt 较新者 —— 服务端 doc 的 expiresAt 晚于发起端本地版本。
    setState({
      linkDialogQueue: [...state.linkDialogQueue, payload]
        .filter((item, idx, arr) => arr.findIndex((x) => x.requestId === item.requestId) === idx)
        .reduce<TableLinkRequestPayload[]>((acc, item) => {
          const dupIdx = acc.findIndex((x) => x.requesterId === item.requesterId);
          if (dupIdx < 0) {
            acc.push(item);
          } else if (item.expiresAt > acc[dupIdx].expiresAt) {
            acc[dupIdx] = item;
          }
          return acc;
        }, [])
    });
  });

  // 远程授权申请物化（2026-10-02 join 链路补全 · 接收端）：
  // 批准 UI（DynamicTableMorphWidget）只渲染本地 getLinkRequests()/pendingRequests，
  // 总线事件到达后必须幂等落成本地数据，跨设备的批准入口才会出现。
  reactiveSyncBus.subscribe('TABLE_LINK_REQUEST', (payload) => {
    // 镜像实例是发起方视图（店员代客操作），不是授权人 —— 不装接收处理
    if (IS_MIRROR_EMBED) return;
    const me = myId();
    if (!me) return;
    // 自己发出的事件回声（发起端重发/多端同身份）不物化
    if (payload.requesterId === me) return;
    if (!Array.isArray(payload.targets) || !payload.targets.includes(me)) return;
    const outcome = ingestRemoteLinkRequest({
      requestId: payload.requestId,
      sessionId: payload.sessionId,
      tableCode: payload.tableCode,
      requesterId: payload.requesterId,
      requesterMaskedId: payload.requesterMaskedId,
      requesterName: payload.requesterName,
      targets: payload.targets,
      // 远端事件未携带 createdAt，用接收时刻（仅展示/审计用途，不参与幂等判定）
      createdAt: new Date().toISOString(),
      expiresAt: payload.expiresAt,
      status: 'pending'
    });
    if (!outcome.ok) {
      // 已存在/已过期/无本地会话等：静默跳过（幂等是常态路径，不是错误）
      return;
    }
    // 物化成功 → 会话内 pendingRequests 变化，广播变更驱动批准 UI 刷新
    writeProbe({
      phase: 'link_request',
      sessionId: payload.sessionId,
      tableCode: payload.tableCode,
      participantId: me,
      payload: { requestId: payload.requestId, ingested: true, targets: payload.targets }
    });
  });

  reactiveSyncBus.subscribe('TABLE_LINK_SETTLED', (payload) => {
    // 1) 从弹窗队列移除该请求（所有端都要做，包括没弹窗的端）
    setState({
      linkDialogQueue: state.linkDialogQueue.filter((x) => x.requestId !== payload.requestId),
      lastSettledBy: payload.resolvedByMasked ?? null
    });
    // 2) 若是我发出的申请被裁决 → 状态机推进
    if (state.pendingLinkRequest?.requestId === payload.requestId) {
      if (payload.status === 'granted') {
        setState({ pendingLinkRequest: null });
        reloadMySession(myId());
      } else if (payload.status === 'denied' || payload.status === 'expired') {
        setState({ pendingLinkRequest: null });
      }
    }
    // 3) 授权给我 → 刷新会话
    if (payload.status === 'granted') {
      reloadMySession(myId());
    }
  });

  // PARTICIPANT_NODE_CHANGED：同桌成员查看菜品/分类变更 -> 协同联动刷新
  reactiveSyncBus.subscribe('PARTICIPANT_NODE_CHANGED', (payload) => {
    if (state.activeSession?.sessionId === payload.sessionId) {
      reloadMySession(myId());
    }
  });
}

/* ---------------------------------------------------------------------------
 * 行为上报节流（分类 ≥1.5s / 菜品 ≥800ms，保留最新值）
 * ------------------------------------------------------------------------- */

let lastCategoryReport = 0;
let lastDishReport = 0;
const CATEGORY_INTERVAL_MS = 1500;
const DISH_INTERVAL_MS = 800;

function safeReportNode(
  node: { categoryId?: string; categoryName?: string; lastClickedDishId?: string; lastClickedDishName?: string },
  at: string
): void {
  const { activeSession, myParticipant, identity } = state;
  if (!activeSession || !myParticipant || !identity) return; // 未入座直接短路
  try {
    updateParticipantNode({
      sessionId: activeSession.sessionId,
      participantId: identity.participantId,
      node: { ...node, at }
    });
  } catch {
    /* 遥测失败静默：永远不允许打断点餐 */
  }
}

/* ---------------------------------------------------------------------------
 * 对外 Hook
 * ------------------------------------------------------------------------- */

export function useTableSessionUi(): TableSessionUiState & {
  actions: {
    init: () => Promise<void>;
    scan: (tableCode: string, token?: string, shortCode?: string) => ScanResolution;
    firstBind: (
      tableId: string,
      tableCode: string,
      guestCount: number
      /**
       * cloudUnconfirmed（2026-10-09 阶段二）：云端在重试窗口内始终无响应。
       * 为保可用性仍允许开台（断网也要能吃饭），但界面需明示「本桌未获云端确认」，
       * 不能再让用户在不知情的情况下开出平行会话。
       */
    ) => Promise<{ ok: boolean; message: string; degradedToLink?: boolean; cloudUnconfirmed?: boolean }>;
    requestLink: (tableCode: string) => { ok: boolean; message: string };
    settle: (
      requestId: string,
      decision: 'granted' | 'denied'
    ) => Promise<{ ok: boolean; message: string; conflictWith?: string }>;
    dismissDialog: (requestId: string) => void;
    reportCategory: (categoryId: string, categoryName: string) => void;
    reportDishClick: (dishId: string, dishName: string) => void;
    reportCart: (
      itemCount: number,
      totalAmount: number,
      items?: Array<{ dishId: string; dishName: string; quantity: number; price?: number }>
    ) => void;
    /** 换桌/绑定已有桌位：更新 activeSession 桌号（保留会话其他字段；无会话则建最小会话） */
    rebindTo: (tableCode: string, guests?: number) => void;
    canOrder: () => boolean;
    leave: () => void;
  };
} {
  const [, force] = useState(0);

  useEffect(() => {
    const unsub = subscribe(() => force((n) => n + 1));
    return unsub;
  }, []);

  // 等待授权对账轮询的生命周期收尾：hook 所在组件卸载（App 级单例，
  // 正常等同应用退出）时清 timer，避免孤儿轮询。pendingLinkRequest 清空
  // 后每轮空转零云调用，运行期无需再停。
  useEffect(() => {
    return () => {
      if (linkResultTimer) {
        clearInterval(linkResultTimer);
        linkResultTimer = null;
      }
    };
  }, []);

  const actions = {
    init: async () => {
      if (initPromise) return initPromise;
      initPromise = (async () => {
        bindEventsOnce();
        const identity = await resolveIdentity();
        reactiveSyncBus.setIdentity(identity.participantId);
        setState({ identity, ready: true });
        reloadMySession(identity.participantId);
        reloadPendingRequest(identity.participantId);
        if (state.activeSession) {
          startHeartbeat(identity.participantId, state.activeSession.sessionId);
        }
        // 会话自动回升（2026-10-10）：绑定表 + 云端活会话 + 我是活跃成员 → 原地恢复
        tryResumeSessionFromCloud();
        // 断网补同步：恢复联网后把本地裁决过的请求补交服务端（静默）
        if (settleSyncTimer) clearInterval(settleSyncTimer);
        settleSyncTimer = setInterval(() => {
          syncPendingSettlements().catch(() => {});
        }, 60_000);
        syncPendingSettlements().catch(() => {});

        // 申请方授权结果对账轮询（2026-10-06 建，2026-10-07 修收窗缺陷）：
        // 桌主同意后，B 端收结果此前只靠 TABLE_LINK_SETTLED 信封事件
        // （实测真机不可靠）→ B 端永远停在「等待授权」。
        // 原实现两个缺陷（e2e 实测 35s+ 不收窗，.tmp/cart-final-round.mjs P5）：
        //   ① 守卫要求 state.activeSession 已存在且 sessionId 匹配 —— 但等待
        //      授权的 B 端恰恰没有 activeSession（转储 session:null 实锤），
        //      守卫永假，对账结果被无条件丢弃；
        //   ② 周期 15s 过长（2026-10-06 轮询降频误伤本链路）。
        // 修复：pendingLinkRequest 存在期间每 5s 限频调 pullAndReconcileSessions
        // （= fetchSessions + reconcileSessionsFromServer，云端事实写入本地），
        // 对账后发现自己已进成员名单 → 清等待态 + reloadMySession 收窗。
        // 读码确认：reconcileSessionsFromServer 只 persistSessions、不派发
        // 总线事件，故收窗驱动由本定时器完成（等价 TABLE_LINK_SETTLED 的
        // 本地收尾）。云不可用时对账内部静默失败（catch→0），不阻塞界面。
        // 配额：每次加入至多 ~12 次 fetch（60s TTL / 5s）；pendingLinkRequest
        // 清空（已裁决/过期/取消）后每轮空转零云调用，无需额外过期机制。
        if (linkResultTimer) clearInterval(linkResultTimer);
        linkResultTimer = setInterval(() => {
          const req = state.pendingLinkRequest;
          const me = state.identity?.participantId;
          if (!req || !me || IS_MIRROR_EMBED) return;
          void pullAndReconcileSessions([req.sessionId])
            .then(() => {
              if (!state.pendingLinkRequest) return; // 对账期间已被其他通道清掉
              const sess = getSessionById(req.sessionId);
              const isMember =
                !!sess &&
                sess.status !== 'closed' &&
                (sess.participants || []).some((p) => p.participantId === me && !p.removedAt);
              if (isMember) {
                setState({ pendingLinkRequest: null });
                reloadMySession(me);
              }
            })
            .catch(() => {});
        }, 5_000);

        // 桌主轮询兜底（2026-10-05）：B 机加入申请虽已上云，但 A 机收弹窗依赖
        // transport 信封链路（延迟/降级时会丢）。改为定期直接从云端拉取
        // 「targets 含我且 pending」的申请，幂等物化进弹窗队列——与事件路径
        // 收敛于同一 ingestRemoteLinkRequest CAS，双通道互为兜底。
        //
        // 【2026-10-09】15s → 5s，并补「回到前台立即拉」：
        // 真机实测无痕窗口发起的申请云端 pending、targets 正确指向桌主，但手机端
        // 一次都没弹窗 —— 手机切后台时浏览器把定时器节流到分钟级，15s 轮询实际
        // 几十秒才跑一次，而旧 TTL 只有 60s，窗口直接错过。三管齐下：
        //   ① 轮询 5s（与 linkResultTimer 同频）② 回前台立刻补拉 ③ TTL 提到 10 分钟。
        const pullPendingRequests = () => {
          const sess = state.activeSession;
          const me = state.identity?.participantId;
          if (!sess || !me || IS_MIRROR_EMBED) return;
          if (sess.ownerParticipantId !== me) return; // 仅桌主拉取（targets 即桌主）
          void fetchPendingRequestsForSession(sess.sessionId, me)
            .then((list) => {
              list.forEach((req) => {
                if (req.requesterId === me) return;
                if (!Array.isArray(req.targets) || !req.targets.includes(me)) return;
                const outcome = ingestRemoteLinkRequest(req);
                if (!outcome.ok) return; // 已存在/已过期/已非成员 —— 幂等短路
                setState({
                  linkDialogQueue: [...state.linkDialogQueue, {
                    requestId: req.requestId,
                    sessionId: req.sessionId,
                    tableCode: req.tableCode,
                    requesterId: req.requesterId,
                    requesterMaskedId: req.requesterMaskedId,
                    requesterName: req.requesterName,
                    targets: req.targets,
                    expiresAt: req.expiresAt
                  }]
                    .filter((item, idx, arr) => arr.findIndex((x) => x.requestId === item.requestId) === idx)
                    .reduce<TableLinkRequestPayload[]>((acc, item) => {
                      const dupIdx = acc.findIndex((x) => x.requesterId === item.requesterId);
                      if (dupIdx < 0) {
                        acc.push(item);
                      } else if (item.expiresAt > acc[dupIdx].expiresAt) {
                        acc[dupIdx] = item;
                      }
                      return acc;
                    }, [])
                });
              });
            })
            .catch(() => {});
        };

        if (fetchReqTimer) clearInterval(fetchReqTimer);
        fetchReqTimer = setInterval(pullPendingRequests, 5_000);
        // 回到前台立即补拉（手机从后台切回时，等下一个 5s 太慢）
        try {
          if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', pullPendingRequests);
          }
        } catch {
          /* 环境无 document 时忽略 */
        }
      })();
      return initPromise;
    },

    scan: (tableCode, token, shortCode) => {
      if (!state.identity) {
        const early: ScanResolution = {
          kind: 'invalid_short_code',
          message: '身份尚未就绪，请稍候重试'
        };
        return early;
      }
      const res = resolveScan({
        tableCode,
        token,
        shortCode,
        seed: seedOf(state.identity)
      });
      try {
        writeProbe({
          phase: 'scan',
          sessionId: res.sessionId ?? '-',
          tableCode: res.tableCode ?? tableCode,
          participantId: state.identity.participantId,
          payload: { kind: res.kind }
        });
      } catch {
        /* 探针失败静默 */
      }

      /**
       * 【2026-10-09 阶段二】扫码路径的云端补漏（第四条入口）。
       *
       * `tableQrEngine.resolveScan` 是**纯同步**函数，只查本机 localStorage
       * （全文件零云端调用），因此：A 机开台后，B 机扫码进来时本机根本没有该会话，
       * resolveScan 必然判定为 open_first_bind → 弹出首绑表单 → B 机开出平行会话。
       * 这正是「扫同一张桌码却各吃各的」的根因。
       *
       * 这里不改变 resolveScan 的同步签名（避免波及全部调用方），改为在**消费方**
       * 补一道异步云端校验：确认云端已有会话 → 自动转加入申请，界面随即呈现
       * 等待授权态（pendingLinkRequest 驱动，App 层已挂载等待页），不再进入首绑。
       * 即便本道补救迟到，firstBind 内还有 guardFirstBindDetailed 兜底，双保险。
       */
      if (res.kind === 'open_first_bind' && res.tableCode) {
        const code = res.tableCode;
        const seed = seedOf(state.identity);
        void pullTableSessionAuthoritative(code)
          .then((pull) => {
            if (!(pull.found && pull.reconciled > 0)) return;
            const link = requestLink({ tableCode: code, seed });
            if (link.ok && link.value) {
              setState({ pendingLinkRequest: link.value });
              void uploadJoinAndReconcile(link.value, seed);
            }
          })
          .catch(() => {});
      }
      return res;
    },

    firstBind: async (tableId, tableCode, guestCount) => {
      if (!state.identity) return { ok: false, message: '身份尚未就绪' };
      // ===== 跨设备平行会话根治（2026-10-05 起，2026-10-09 阶段二收口）=====
      // 原缺陷：acquireFirstBind 只查本机 localStorage，别的设备开的台在本机
      // 看不见 → B 机「开台成功」实际开出平行会话，永远看不到 A 机加购内容。
      //
      // 【2026-10-09 阶段二】原本这里用的是**单次** pullTableSessionAuthoritative，
      // 而另两个开台入口（TableBindModal 确认绑定 / DynamicTableMorphWidget 自动开台）
      // 用的是带 15s 重试窗口的 guardFirstBindWithCloud —— 守卫强度不一致：
      // 应用启动早期匿名登录未完成（实测需 4-6s）时，单次查询会把「云端无响应」
      // 误判成「云端无人开台」而放行，正是平行会话的漏口（登记册 10-05 已定性）。
      // 现统一为 guardFirstBindWithCloud，三入口守卫同强度。
      let cloudUnconfirmed = false;
      try {
        const verdict = await guardFirstBindDetailed(tableCode);
        if (verdict === 'cloud_has_session') {
          const link = requestLink({ tableCode, seed: seedOf(state.identity) });
          if (link.ok && link.value) {
            setState({ pendingLinkRequest: link.value });
            void uploadJoinAndReconcile(link.value, seedOf(state.identity));
          }
          return { ok: false, message: '该桌已开台，已自动发起加入申请', degradedToLink: true };
        }
        if (verdict === 'cloud_unknown') {
          // 云端始终无响应：仍允许开台（断网也要能吃饭），但**不再静默** ——
          // 上抛标记，由界面提示「本桌未获云端确认」，避免用户误以为同桌已同步。
          cloudUnconfirmed = true;
        }
        // 'local_first' = 云端确认该桌无活跃会话，放心开台
      } catch {
        /* 云端对账异常 → 按原本地流程继续（不阻塞界面铁律） */
        cloudUnconfirmed = true;
      }
      const acquired = acquireFirstBind({
        tableId,
        tableCode,
        seed: seedOf(state.identity)
      });
      if (!acquired.ok) {
        // CAS 落败（被抢先 / 绑定锁）→ 自动降级为加入申请，不是报错页
        if (
          acquired.reason === 'ALREADY_BOUND' ||
          acquired.reason === 'BINDING_LOCKED' ||
          acquired.reason === 'CAS_CONFLICT'
        ) {
          const link = requestLink({ tableCode, seed: seedOf(state.identity) });
          if (link.ok && link.value) {
            setState({ pendingLinkRequest: link.value });
            // join 补传（fire-and-forget）：失败降级为现状，不阻塞降级返回
            void uploadJoinAndReconcile(link.value, seedOf(state.identity));
          }
          // 按桌对账（fire-and-forget）：本机落败说明别的设备可能已开台，
          // 拉取云端权威会话覆盖本地，跨设备看到同一桌台（2026-10-04 第二步接线）
          void pullTableSessionAuthoritative(tableCode);
          return { ok: false, message: acquired.message, degradedToLink: true, cloudUnconfirmed };
        }
        return { ok: false, message: acquired.message, cloudUnconfirmed };
      }
      const session = acquired.value!;
      const finalized = finalizeFirstBind(session.sessionId, guestCount);
      if (!finalized.ok) {
        return { ok: false, message: finalized.message, cloudUnconfirmed };
      }
      reloadMySession(state.identity.participantId);
      if (state.activeSession) {
        startHeartbeat(state.identity.participantId, state.activeSession.sessionId);
        // 开台上云（fire-and-forget，2026-10-04 断点 A 修复）：
        // 会话快照上传 tableLink.upsert，跨设备可见；云端不可用时静默保留本地
        // 引擎钩子已兜底，此处保留为双保险（upsert 幂等）
        void upsertSessionAuthoritative(state.activeSession);
      }
      return { ok: true, message: finalized.message, cloudUnconfirmed };
    },

    requestLink: (tableCode) => {
      if (!state.identity) return { ok: false, message: '身份尚未就绪' };
      const seed = seedOf(state.identity);
      const link = requestLink({ tableCode, seed });
      if (link.ok && link.value) {
        setState({ pendingLinkRequest: link.value });
        // join 补传（fire-and-forget）：跨设备成员端依赖服务端 REQUESTS 文档获知申请
        void uploadJoinAndReconcile(link.value, seed);
      }
      return { ok: link.ok, message: link.message };
    },

    settle: async (requestId, decision) => {
      if (!state.identity) return { ok: false, message: '身份尚未就绪' };
      const result = await settleLinkAuthoritative({
        requestId,
        decision,
        actorId: state.identity.participantId
      });
      if (!result.ok && result.reason === 'CAS_CONFLICT') {
        const value = result.value as LinkRequest | undefined;
        return {
          ok: false,
          message: result.message,
          conflictWith: value?.resolvedByMasked
        };
      }
      // 引擎内部已发布 TABLE_LINK_SETTLED；此处只需返回结果供弹窗转成功态
      reloadMySession(state.identity.participantId);
      return { ok: result.ok, message: result.message };
    },

    dismissDialog: (requestId) => {
      setState({
        linkDialogQueue: state.linkDialogQueue.filter((x) => x.requestId !== requestId)
      });
    },

    reportCategory: (categoryId, categoryName) => {
      const now = Date.now();
      if (now - lastCategoryReport < CATEGORY_INTERVAL_MS) return;
      lastCategoryReport = now;
      safeReportNode(
        { categoryId, categoryName, lastClickedDishId: undefined, lastClickedDishName: undefined },
        new Date(now).toISOString()
      );
    },

    reportDishClick: (dishId, dishName) => {
      const now = Date.now();
      if (now - lastDishReport < DISH_INTERVAL_MS) return;
      lastDishReport = now;
      safeReportNode(
        { lastClickedDishId: dishId, lastClickedDishName: dishName },
        new Date(now).toISOString()
      );
    },

    reportCart: (itemCount, totalAmount, items) => {
      const { activeSession, identity } = state;
      if (!activeSession || !identity) return;
      try {
        updateParticipantCart({
          sessionId: activeSession.sessionId,
          participantId: identity.participantId,
          cart: {
            itemCount,
            totalAmount,
            updatedAt: new Date().toISOString(),
            items: items || []
          }
        });
      } catch {
        /* 静默 */
      }
    },

    rebindTo: (tableCode: string) => {
      // 语义收窄：仅就地修正 activeSession 的桌号（换桌 UI 显示与引擎一致）。
      // 无会话时不动（顶栏走 getCurrentBoundTable 兼容分支，显示本就正确）；
      // 涉及真实换桌授权的完整流程仍走 scan→requestLink→settle 体系。
      const code = String(tableCode || '').toUpperCase();
      if (!code) return;
      if (!state.activeSession || state.activeSession.tableCode === code) return;
      setState({ activeSession: { ...state.activeSession, tableCode: code } });
    },

    canOrder: () => {
      const { activeSession, identity } = state;
      if (!activeSession || !identity) return true; // 非桌台模式放行
      return canParticipantOrder(activeSession, identity.participantId).ok;
    },

    leave: () => {
      stopHeartbeat();
      setState({ activeSession: null, myParticipant: null, pendingLinkRequest: null });
    }
  };

  return { ...state, actions };
}

/** 非组件环境读取快照（引擎侧守卫等场景） */
export function getTableSessionUiSnapshot(): TableSessionUiState {
  return getState();
}
