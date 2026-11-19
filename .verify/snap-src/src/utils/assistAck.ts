/**
 * Urban Radar · 远程协助「映射回执」总线（Ack Bus）
 * ============================================================================
 * 解决的问题（用户原话）：
 *   「系统没有状态兜底措施，没法实时 100% 确定当前按钮操作是否真实映射」
 *
 * 原状：宿主（CCTV 控台）发出注入指令后**没有任何回执通道**——
 *   注入端只在本地记了 ok/fail，宿主无从知晓这一击是否真的落到食客端界面上。
 *
 * 现在：建立闭合回执链路（三通道，与 assist 指令通道同构、方向相反）
 *   ① 同页镜像：注入端 iframe → window.parent.postMessage({ __cctvAck })
 *   ② 同浏览器：BroadcastChannel URBAN_RADAR_CCTV_ASSIST_ACK
 *   ③ 跨浏览器/跨设备：WebSocket 中继（ack 帧定向回传源宿主 fromId）
 *
 * 回执内容（一次点击 = 一份可核验证据）：
 *   id       宿主生成的操作 id（配对用，指令里带下去、回执里带回来）
 *   ok       是否命中元素并成功派发完整指针事件序列
 *   hit      命中元素描述（就近向上归一到可点祖先：button/a/[role=button]/…）
 *   label    命中元素的可读文案（如「去支付」「去结算」）→ 直接告诉你点到了哪个按钮
 *   changed  注入前后 UI 指纹是否变化 → 「真的生效了」的强证据
 *   via      mirror（CCTV 同页镜像）| client（真实食客端）
 *   costMs   注入端处理耗时
 *   t        注入端时间戳
 *
 * 宿主侧账本（AssistAckState）：
 *   lastByVia    镜像/真实端各自最近一次回执（含延迟 latencyMs）
 *   confirmed    已确认生效（ok && changed）
 *   unchanged    已命中但 UI 未变化（可能是无效点击 / 只读区域）
 *   failed       未命中元素
 *   unconfirmed  已发出但 1500ms 内没等到回执（通道疑断）
 *   channelSeenAt 最近一次通道活性回执时间（move 心跳，≤1Hz）
 *
 * 说明：本模块**不依赖 embedMode**（避免循环依赖）。
 *   WS 发送能力由 embedMode 在初始化时通过 setAckSender 注入。
 */
import { logHere } from './opsLogger';

export type AckVia = 'mirror' | 'client';
export type AckKind = 'click' | 'wheel' | 'move';

export interface AssistAck {
  id: string;
  kind: AckKind;
  ok: boolean;
  hit: string;
  label?: string;
  changed: boolean;
  via: AckVia;
  costMs: number;
  t: number;
  /**
   * 被模态遮挡标记（2026-10-04 P0 · ROOT-2）。
   *
   * 背景（真实点击实测）：镜像内可能叠着「配送费详情」「授权等待」等**全屏模态**，
   * 商家端点覆盖层时事件被这些模态吃掉 —— `elementFromPoint` 仍能返回元素，
   * 于是旧实现报 `ok: true`，商家看诊断面板以为点到了菜品名，实际零业务效果
   * （实测 bodyLen 7528→7528、购物车角标逐位不变、confirmed 仍为 0）。
   *
   * 命中元素位于模态内时置true，让宿主把这类回执归类为「被遮挡」而非「已命中」。
   */
  blockedByModal?: boolean;
  /**
   * 延迟确认（settle）标记：
   * 首帧（+160ms）未观察到 UI 变化，但慢渲染（懒加载弹层 / 异步数据）可能在之后生效 →
   * 注入端在 +700ms 再比一次指纹，若变化则补发一条 settle 回执，
   * 宿主据此把同一操作从「界面未变」**升级**为「已确认生效」。
   */
  settle?: boolean;
}

export interface AssistAckEntry extends AssistAck {
  /** 宿主发出 → 收到回执的往返延迟（ms） */
  latencyMs: number;
  /** 判定结论（宿主侧）：confirmed=生效 / unchanged=改页面未变 / failed=未命中 / late=迟到 */
  verdict: 'confirmed' | 'unchanged' | 'failed' | 'late';
}

export interface AssistAckState {
  last: AssistAckEntry | null;
  lastByVia: { mirror: AssistAckEntry | null; client: AssistAckEntry | null };
  confirmed: number;
  unchanged: number;
  failed: number;
  unconfirmed: number;
  /** 已发出且尚未超时的挂起操作数 */
  pending: number;
  /** 最近一次通道活性（任意 kind 的回执）时间戳 */
  channelSeenAt: number;
  /** 累计点击注入数（宿主发出） */
  clicks: number;
  /** 累计回执数（收到） */
  acks: number;
}

/* ---------------------------------------------------------------- 通道常量 */

export const ASSIST_ACK_CHANNEL = 'URBAN_RADAR_CCTV_ASSIST_ACK';

/* ---------------------------------------------------------------- 内部状态 */

const UNCONFIRMED_TIMEOUT_MS = 1500;
const SWEEP_INTERVAL_MS = 400;
const MAX_ACK_LOG = 120;

let confirmed = 0;
let unchanged = 0;
let failed = 0;
let unconfirmed = 0;
let clicks = 0;
let ackCount = 0;
let channelSeenAt = 0;
let last: AssistAckEntry | null = null;
let lastByVia: { mirror: AssistAckEntry | null; client: AssistAckEntry | null } = { mirror: null, client: null };

/** 挂起中的操作：id → 发出时间 / 类型 */
const pendingOps = new Map<string, { kind: AckKind; t0: number }>();

/** 已判定为超时的 id（迟到的回执不再计数为 confirmed，仅标记 late） */
const timedOutIds = new Set<string>();

/** 回执流水（供 CDP / 诊断面板读取） */
const ackLog: AssistAckEntry[] = [];

const listeners = new Set<(s: AssistAckState) => void>();

let snapshot: AssistAckState = buildSnapshot();

function buildSnapshot(): AssistAckState {
  return {
    last,
    lastByVia,
    confirmed,
    unchanged,
    failed,
    unconfirmed,
    pending: pendingOps.size,
    channelSeenAt,
    clicks,
    acks: ackCount,
  };
}

function publish(): void {
  snapshot = buildSnapshot();
  listeners.forEach((l) => {
    try {
      l(snapshot);
    } catch {
      /* ignore */
    }
  });
  try {
    (window as unknown as { __assistAckState?: AssistAckState }).__assistAckState = snapshot;
  } catch {
    /* ignore */
  }
}

/** [useSyncExternalStore] 订阅 */
export function subscribeAssistAck(cb: (s: AssistAckState) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** [useSyncExternalStore] 快照（引用稳定，仅在变更时替换） */
export function getAssistAckSnapshot(): AssistAckState {
  return snapshot;
}

/** 回执流水读取（诊断用） */
export function getAssistAckLog(): AssistAckEntry[] {
  return ackLog.slice();
}

/* ------------------------------------------------------------ 宿主侧：发出 */

/** 生成一个操作 id（宿主侧调用） */
export function makeAssistOpId(): string {
  clicks += 1;
  return `op-${clicks}-${Date.now().toString(36)}`;
}

/**
 * 宿主登记一次待回执操作（click / wheel）。
 * move 不登记（高频，无配对必要；其回执只做通道活性心跳）。
 */
export function beginAssistAck(id: string, kind: AckKind): void {
  if (kind === 'move') return;
  if (!id) return;
  pendingOps.set(id, { kind, t0: Date.now() });
  publish();
}

/** 宿主侧：取消登记（例如注入被判定为无效时） */
export function cancelAssistAck(id: string): void {
  if (pendingOps.delete(id)) publish();
}

/* -------------------------------------------------------- 注入端：发回执 */

let ackSender: ((ack: AssistAck, targetId?: string) => void) | null = null;
/** 由 embedMode 注入 WS 发送能力（避免循环依赖） */
export function setAckSender(fn: ((ack: AssistAck, targetId?: string) => void) | null): void {
  ackSender = fn;
}

let ackChannel: BroadcastChannel | null = null;
function getAckChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!ackChannel) {
    try {
      ackChannel = new BroadcastChannel(ASSIST_ACK_CHANNEL);
    } catch {
      ackChannel = null;
    }
  }
  return ackChannel;
}

/**
 * 注入端：把一次执行结果回执发回宿主（三通道同发，宿主去重配对）。
 * @param ack    回执内容（via 由本端身份自动推断）
 * @param srcId  源宿主的 assist id（跨端 WS 定向回传用；同页/同浏览器通道可省略）
 */
export function emitAssistAck(
  ack: Omit<AssistAck, 'via'> & { via?: AckVia },
  srcId?: string
): void {
  const payload: AssistAck = {
    ...ack,
    via: ack.via || (isMirrorContext() ? 'mirror' : 'client'),
  };
  // ① 同页：镜像 iframe → 宿主父页
  //    注意 targetOrigin 用 '*'：镜像已改为**跨源**（独立渲染进程，帧率 2.7×），
  //    此时本端无法预知父页 origin。载荷仅回执元数据，且宿主侧会校验 __cctvAck 形状。
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage({ __cctvAck: payload }, '*');
    }
  } catch {
    /* ignore */
  }
  // ② 同浏览器跨窗口
  try {
    getAckChannel()?.postMessage({ __ack: true, ...payload });
  } catch {
    /* ignore */
  }
  // ③ 跨浏览器 / 跨设备：经中继定向回传源宿主
  if (srcId && ackSender) ackSender(payload, srcId);
  // ④ 本地留痕（点击/滚轮回执才落日志，避免 move 刷屏）
  if (payload.kind !== 'move') {
    logHere(
      'ack-' + payload.kind,
      `${payload.hit}${payload.label ? ' 「' + payload.label + '」' : ''} changed=${payload.changed} via=${payload.via} ${payload.costMs}ms`,
      payload.ok && payload.changed
    );
  }
}

function isMirrorContext(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('embed') === 'cctv';
  } catch {
    return false;
  }
}

/* -------------------------------------------------- 宿主侧：接收 + 判定 */

/** 收到一条回执（三通道统一入口；宿主调用） */
export function recordAssistAck(raw: Partial<AssistAck> & { id?: string }): void {
  if (!raw || typeof raw !== 'object') return;
  const kind = (raw.kind || 'click') as AckKind;
  const id = String(raw.id || '');
  const t = Number(raw.t) || Date.now();
  channelSeenAt = t;
  ackCount += 1;

  // move：只做通道活性心跳，不进账本
  if (kind === 'move') {
    publish();
    return;
  }

  const via: AckVia = raw.via === 'mirror' ? 'mirror' : 'client';
  const ok = raw.ok !== false;
  const changed = raw.changed === true;
  const pending = id ? pendingOps.get(id) : undefined;
  const latencyMs = pending ? Math.max(0, Date.now() - pending.t0) : 0;
  const late = !!id && timedOutIds.has(id);

  const verdict: AssistAckEntry['verdict'] = !ok
    ? 'failed'
    : late
    ? 'late'
    : changed
    ? 'confirmed'
    : 'unchanged';

  const entry: AssistAckEntry = {
    id,
    kind,
    ok,
    hit: String(raw.hit || ''),
    label: raw.label ? String(raw.label) : undefined,
    changed,
    via,
    costMs: Number(raw.costMs) || 0,
    t,
    latencyMs,
    verdict,
    ...(raw.settle === true ? { settle: true } : {}),
  };

  // 延迟确认：把同一操作先前「命中但界面未变」的判定升级为「已确认生效」
  if (raw.settle === true && changed && id) {
    const prev = [...ackLog].reverse().find((e) => e.id === id && !e.settle);
    if (prev && !prev.changed) {
      if (prev.verdict === 'unchanged') unchanged = Math.max(0, unchanged - 1);
      prev.changed = true;
      prev.verdict = 'confirmed';
      if (lastByVia[via] === prev) lastByVia = { ...lastByVia, [via]: prev };
      if (last === prev) last = prev;
    }
  }

  last = entry;
  lastByVia = { ...lastByVia, [via]: entry };
  ackLog.push(entry);
  while (ackLog.length > MAX_ACK_LOG) ackLog.shift();

  if (id) {
    if (pendingOps.delete(id)) {
      if (!ok) failed += 1;
      else if (changed) confirmed += 1;
      else unchanged += 1;
    } else if (!late) {
      // 无挂起记录的迟到回执：仅记账，不重复计入 unconfirmed
      if (!ok) failed += 1;
      else if (changed) confirmed += 1;
      else unchanged += 1;
    }
  }

  publish();
}

/**
 * 安装宿主侧回执总线：监听同页 message + 同浏览器 BroadcastChannel，
 * 并启动「超时未回执」扫描（兜底：发出 1.5s 无回执 → 判为未确认）。
 * 返回卸载函数。仅宿主（CCTV 控台）安装即可，幂等。
 */
let busInstalled = false;
let sweepTimer: number | null = null;

export function installAssistAckBus(): () => void {
  if (busInstalled || typeof window === 'undefined') return () => undefined;
  busInstalled = true;

  const onMessage = (ev: MessageEvent) => {
    const data = ev.data as { __cctvAck?: Partial<AssistAck> } | null;
    if (data && data.__cctvAck) recordAssistAck(data.__cctvAck);
  };
  window.addEventListener('message', onMessage);

  let ch: BroadcastChannel | null = null;
  try {
    ch = new BroadcastChannel(ASSIST_ACK_CHANNEL);
    ch.onmessage = (ev: MessageEvent<{ __ack?: boolean } & Partial<AssistAck>>) => {
      const d = ev.data;
      if (d && d.__ack) recordAssistAck(d);
    };
  } catch {
    ch = null;
  }

  sweepTimer = window.setInterval(() => {
    if (pendingOps.size === 0) return;
    const now = Date.now();
    let changedAny = false;
    pendingOps.forEach((p, id) => {
      if (now - p.t0 < UNCONFIRMED_TIMEOUT_MS) return;
      pendingOps.delete(id);
      timedOutIds.add(id);
      if (timedOutIds.size > 200) {
        const first = timedOutIds.values().next().value as string | undefined;
        if (first) timedOutIds.delete(first);
      }
      unconfirmed += 1;
      changedAny = true;
    });
    if (changedAny) publish();
  }, SWEEP_INTERVAL_MS);

  publish();

  return () => {
    window.removeEventListener('message', onMessage);
    ch?.close();
    if (sweepTimer !== null) window.clearInterval(sweepTimer);
    sweepTimer = null;
    busInstalled = false;
  };
}

/** 重置账本（重新开始一次协助会话时调用） */
export function resetAssistAckLedger(): void {
  confirmed = 0;
  unchanged = 0;
  failed = 0;
  unconfirmed = 0;
  clicks = 0;
  ackCount = 0;
  channelSeenAt = 0;
  last = null;
  lastByVia = { mirror: null, client: null };
  pendingOps.clear();
  timedOutIds.clear();
  ackLog.length = 0;
  publish();
}
