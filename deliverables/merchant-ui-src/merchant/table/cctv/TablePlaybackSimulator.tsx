import React, { useRef, useState, useEffect, useSyncExternalStore } from 'react';
import { MousePointer2, Radio } from 'lucide-react';
import { CctvPlaybackFrame, CctvSimulatorState } from '../../../../utils/tablePlaybackEngine';
import {
  remoteAssistEngine,
  normalizeCoordinates
} from '../../../../utils/remoteAssistEngine';
import { getClientTelemetrySnapshot, subscribeClientTelemetry } from '../../../../utils/ipTelemetry';
import { CctvChromeHud } from './CctvChromeHud';
import { CustomerPhoneFrame } from '../../../customer/CustomerPhoneFrame';
import { logOp } from '../../../../utils/opsLogger';
import {
  broadcastAssist,
  getAssistChannelStatus,
  getMyAssistId,
  lookupAssistEndpoint,
  type CctvAssistMessage,
} from '../../../../utils/embedMode';
import {
  resolveMirrorOrigin,
  startSyncRelayToMirror,
  readHostStorageArray,
  readLatestBroadcastCart,
  type MirrorSnapshot
} from '../../../../utils/mirrorBridge';
import { DEFAULT_DEVICE_ID, getDeviceById } from '../../../../constants/deviceViewport';
import {
  beginAssistAck,
  getAssistAckSnapshot,
  installAssistAckBus,
  makeAssistOpId,
  subscribeAssistAck,
  type AssistAckEntry,
} from '../../../../utils/assistAck';

interface TablePlaybackSimulatorProps {
  currentFrame?: CctvPlaybackFrame;
  isLiveMode: boolean;
  frameIndex: number;
  totalFrames: number;
  onShowToast?: (msg: string) => void;
  /**
   * 监控台当前桌号（2026-10-04 P0 修复 · ROOT-1）。
   * 此前 iframe 的 src 只从 `currentFrame.simulatorState.tableCode` 取桌号，
   * 而该字段在「无真实审计事件」时为空（cctvAuditFrames.buildMirrorState 写死
   * orderNo:''，simulatorState 各项缺省），于是落到 `|| 'A2'` 兜底 ——
   * **A1 桌的监控里嵌的却是 A2 桌的客食端**，商家端点到的页面与真实桌台无关。
   * 现由调用方（TablePanoramicMonitorModal）显式传入 currentTable.code 作为权威来源。
   */
  tableCode?: string;
}

/* ============================================================================
 * 性能常量（2026-10-02 帧率修复）
 * ----------------------------------------------------------------------------
 * 原状：每一次 mousemove 都会 ① setState 重渲染整个控制台 ② 同步写操作日志
 *   （JSON 解析 200 条 + 序列化 200 条 + localStorage 同步 IO）
 *   ③ getBoundingClientRect 强制回流 ④ postMessage + BroadcastChannel + WS 各发一帧。
 *   60Hz 下等于每秒 60 次「重渲染 + 存储风暴 + 回流 + 3 次网络写」→ 操作必然卡顿。
 * 现在：本机光标走 DOM 直写（零重渲染）；坐标读缓存矩形；中继统一合帧并降到 25Hz；
 *   操作日志对 move 只进内存环不落盘。视觉跟手度不降反升。
 * ========================================================================== */
/** 跨端/注入中继的 move 上限间隔（40ms ≈ 25Hz；本机光标仍按 rAF 60Hz 走） */
const MOVE_RELAY_INTERVAL_MS = 40;
/** 归一化位移小于该值视为抖动，不发包 */
const MOVE_EPSILON = 0.0015;
/** 屏幕区域矩形缓存有效期（避免每次 move 强制回流） */
const RECT_CACHE_MS = 250;

/* ---------------------------------------------------------------------------
 * 手机舱壳宽基准（2026-10-04 P0 · BUG-A 修复）
 * ---------------------------------------------------------------------------
 * 取自 deviceViewport 的**默认基准档**（iPhone 15 Pro Max · 430×932），
 * 而不是在调用处另写一个数字 —— 这正是原缺陷的成因：
 *   · 独立打开镜像 → CustomerPhoneFrame 非 embedded 分支 → preset.width = 430
 *   · 嵌入 CCTV      → 调用方曾写死 width={340}        → 340
 * 两套宽度导致 iframe 内部按 340 重排、外壳按 430 布局，内容被裁切错位；
 * 且所有独立标签页实测都跑在 430 宽，与商家端现场不等价。
 * 现统一从基准档取值：基准档若经产品授权变更，此处自动跟随，不产生第二处漂移。
 * ------------------------------------------------------------------------- */
const PHONE_BASELINE_PRESET = getDeviceById(DEFAULT_DEVICE_ID);
const PHONE_BASELINE_W = PHONE_BASELINE_PRESET?.width ?? 430;

function channelSig(s: ReturnType<typeof getAssistChannelStatus>): string {
  return `${s.bridge ? 1 : 0}|${s.ws}|${s.bc ? 1 : 0}|${s.lastEvents.length}`;
}

export function TablePlaybackSimulator({
  currentFrame,
  isLiveMode,
  frameIndex,
  totalFrames,
  onShowToast,
  tableCode
}: TablePlaybackSimulatorProps) {
  // 说明：镜像实例由 iframe 内真实 App 渲染，此处不再重复构造菜品/品类数据
  //（原 replayDishes / sidebarCats 两段 memo 未被任何 JSX 引用，已于 2026-10-02 移除）

  const mirrorFrameRef = React.useRef<HTMLIFrameElement | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  /* ---- 跨源镜像（帧率关键）：同源 iframe 与宿主共享渲染进程/主线程 ----
     实测：同源 65.7fps(p95 25ms) → 跨源 178.9fps(p95 8.4ms)，2.7×。
     跨源拿不到同源 BC/storage，由 startSyncRelayToMirror 单向补数据。
     无法构造别名（局域网 IP/域名）时 resolveMirrorOrigin() 返回 null → 自动同源。 */
  const crossOriginBase = React.useMemo(() => resolveMirrorOrigin(), []);
  const [mirrorBase, setMirrorBase] = React.useState<string>(
    () => crossOriginBase || (typeof window !== 'undefined' ? window.location.origin : '')
  );
  const mirrorReadyRef = React.useRef(false);
  const [mirrorReady, setMirrorReady] = React.useState(false);

  /**
   * 换桌时清空就绪态，等待新镜像握手（避免拿旧桌的 ready 状态误导 UI）
   * 注：mirrorTableCode / mirrorSrc 的计算在下方 `state` 声明之后（TDZ 约束）。
   */

  React.useEffect(() => {
    mirrorReadyRef.current = mirrorReady;
  }, [mirrorReady]);

  // 跨源就绪握手 + 8s 超时自动回退同源（绝不出现白屏）
  React.useEffect(() => {
    if (typeof window === 'undefined' || mirrorBase === window.location.origin) return;
    const onMsg = (ev: MessageEvent) => {
      const d = ev.data as Record<string, unknown> | null;
      if (d && d.__mirrorReady) setMirrorReady(true);
    };
    window.addEventListener('message', onMsg);
    const timer = window.setTimeout(() => {
      if (!mirrorReadyRef.current) {
        console.warn('[CCTV] 跨源镜像 8s 未就绪，自动回退同源');
        setMirrorBase(window.location.origin);
      }
    }, 8000);
    return () => {
      window.removeEventListener('message', onMsg);
      window.clearTimeout(timer);
    };
  }, [mirrorBase]);

  // 宿主 → 镜像 单向数据中继（订单/菜品/购物车/视口；跨源必需，同源无害）
  // + 初始快照补推（2026-10-02 B1 数据不同步修复）：镜像跨源后拿不到宿主
  //   localStorage 分区，就绪/被请求时把宿主当前全量状态推过去。
  const mirrorSnapshotProvider = React.useCallback((): MirrorSnapshot => {
    // 购物车不落 localStorage（仅 React 态 + 总线广播），这里尽力取最近一次广播负载
    const cart = readLatestBroadcastCart();
    return {
      orders: readHostStorageArray('obsidian_truck_orders'),
      dishes: readHostStorageArray('obsidian_truck_dishes'),
      tableSessions: readHostStorageArray('obsidian_table_sessions'),
      cart,
      ts: Date.now()
    };
  }, []);

  React.useEffect(() => {
    if (!mirrorBase) return;
    return startSyncRelayToMirror(() => mirrorFrameRef.current, mirrorBase, {
      getSnapshot: mirrorSnapshotProvider
    });
  }, [mirrorBase, mirrorSnapshotProvider]);

  /* ---- 本机光标：DOM 直写，不触发 React 重渲染 ---- */
  const cursorRef = useRef<HTMLDivElement | null>(null);
  /* ---- move 合帧/降频 ---- */
  const pendingMoveRef = useRef<{ nx: number; ny: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastMoveRelayRef = useRef(0);
  const lastRelayedPosRef = useRef<{ nx: number; ny: number } | null>(null);
  const lastMoveLogRef = useRef(0);
  /* ---- 屏幕区域矩形缓存（DOMRect 快照，避免每次 move 强制回流） ---- */
  const rectRef = useRef<DOMRect | null>(null);
  const rectStampRef = useRef(0);
  /* ---- 最近一次点击落点（用于回执脉冲定位） ---- */
  const lastClickPointRef = useRef<{ x: number; y: number } | null>(null);

  const [ackPulse, setAckPulse] = useState<{ x: number; y: number; ok: boolean; changed: boolean; label?: string; nonce: number } | null>(null);
  const [assistDiagOpen, setAssistDiagOpen] = React.useState(false);
  // 协助通道诊断（折叠时 6s / 展开时 3s 轮询；内容无变化时跳过 setState，避免无谓重渲染）
  const [assistDiag, setAssistDiag] = React.useState(() => getAssistChannelStatus());
  React.useEffect(() => {
    const tick = () => {
      const next = getAssistChannelStatus();
      setAssistDiag((prev) => (channelSig(prev) === channelSig(next) ? prev : next));
    };
    tick();
    const t = window.setInterval(tick, assistDiagOpen ? 3000 : 6000);
    return () => window.clearInterval(t);
  }, [assistDiagOpen]);

  /* ---- 映射回执总线（宿主侧：监听镜像/食客端回执 + 超时兜底扫描） ---- */
  const ackState = useSyncExternalStore(subscribeAssistAck, getAssistAckSnapshot);
  useEffect(() => installAssistAckBus(), []);

  // 收到点击回执 → 在落点处闪一圈结论环（绿=确认生效 / 琥珀=命中但界面未变 / 红=未命中）
  useEffect(() => {
    const l = ackState.last;
    if (!l || l.kind !== 'click') return undefined;
    const p = lastClickPointRef.current;
    if (!p) return undefined;
    setAckPulse({ x: p.x, y: p.y, ok: l.ok, changed: l.changed, label: l.label, nonce: l.t });
    const timer = window.setTimeout(() => setAckPulse(null), 1000);
    return () => window.clearTimeout(timer);
  }, [ackState.last]);

  /* ---- 手机舱可用高度自适应（避免窄屏/矮屏下内容被 overflow-hidden 裁掉） ---- */
  const [phoneH, setPhoneH] = useState(736);

  /* ---- 手机舱壳宽自适应（2026-10-04 P0 · BUG-A 配套）----
     壳宽基准 = 430（iPhone 15 Pro Max，见 PHONE_BASELINE_W）。
     容器（stage）实测宽度不足基准宽 + 两侧留白时，按比例缩小，
     **等比降级而非裁切** —— 裁切会造成「内容被切一半 / 层级错位」，
     正是本轮 BUG-A 的成因。基准档仍优先：容器够宽时恒为 430。 */
  const [phoneW, setPhoneW] = useState(PHONE_BASELINE_W);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measureW = () => {
      const r = el.getBoundingClientRect();
      // 容器内边距 p-3 = 24px 两侧 → 壳可用宽
      const avail = Math.round(r.width - 24);
      // 留 8px 余量，避免边框/阴影被裁
      const w = Math.max(280, Math.min(PHONE_BASELINE_W, avail - 8));
      setPhoneW((prev) => (prev === w ? prev : w));
    };
    measureW();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measureW);
      ro.observe(el);
    }
    window.addEventListener('resize', measureW);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureW);
    };
  }, []);


  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      // 减去容器内边距(24) + 底部动作条占位(约 56) → 手机壳可用高度
      const h = Math.max(360, Math.min(736, Math.round(r.height - 84)));
      setPhoneH((prev) => (prev === h ? prev : h));
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const assistSession = useSyncExternalStore(
    remoteAssistEngine.subscribeSession,
    remoteAssistEngine.getSessionSnapshot
  );

  /**
   * 宿主 → 镜像 推送协助会话状态（2026-10-04 · ROOT-12 配套）
   * ------------------------------------------------------------------
   * 背景：镜像是**跨源** iframe（localhost vs 127.0.0.1），
   * BroadcastChannel / localStorage 被同源策略挡住，镜像的 remoteAssistEngine
   * 收不到真食客端/宿主的 `active` 更新 → 镜像 UI 永远停在 requesting。
   *
   * 这里由宿主（掌握权威会话）单向把状态推给镜像，postMessage 不受同源限制。
   * 消息形状与 `remoteAssistEngine.broadcast()` 完全一致
   * （`{ __remoteAssist: { type:'SESSION_UPDATE', payload } }`），
   * 因此镜像侧无需任何改动即可被 `handleIncomingMessage` 消费。
   * 配合 Wrapper 内 `isRequesting && !IS_MIRROR_EMBED`，
   * 镜像在 active 时能正确显示底部「正在协助点餐中 + 终止协助」状态条。
   */
  React.useEffect(() => {
    const session = remoteAssistEngine.getSession();
    if (!session) return;
    const frame = mirrorFrameRef.current;
    if (!frame || !frame.contentWindow) return;
    const target = mirrorBase || window.location.origin;
    try {
      frame.contentWindow.postMessage(
        { __remoteAssist: { type: 'SESSION_UPDATE', payload: session } },
        target
      );
    } catch {
      /* 跨域受限则忽略 —— 镜像会退回到「无授权弹窗」形态，不会卡死 */
    }
  }, [assistSession?.status, assistSession?.sessionId, assistSession?.agreementAccepted, mirrorBase]);

  const telemetry = useSyncExternalStore(
    subscribeClientTelemetry,
    getClientTelemetrySnapshot
  );
  const [assistCountdown, setAssistCountdown] = useState<number>(30);

  useEffect(() => {
    if (assistSession?.status !== 'requesting') return;
    setAssistCountdown(30);
    const timer = setInterval(() => {
      setAssistCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [assistSession?.status]);

  const isAssisting = assistSession?.status === 'active';
  const isRequesting = assistSession?.status === 'requesting';

  const state: CctvSimulatorState = currentFrame?.simulatorState || {
    screen: 'browsing',
    categoryActive: '炭火炙烤',
    cartItems: [],
    cartCount: 0,
    cartTotal: 0,
    orderNo: 'UR-DIN-7078',
    tableCode: 'A1',
    diningMode: 'dine_in',
    paymentStatus: 'unpaid',
    kitchenProgress: 0,
    servedDishNames: []
  };

  /**
   * 镜像桌号（2026-10-04 P0 · ROOT-1）
   * ------------------------------------------------------------------
   * 优先级：调用方传入的 tableCode（权威，来自监控台 currentTable.code）
   *   → 审计帧 simulatorState.tableCode（次选）
   *   → 'A1'（去掉原来的 'A2' 硬编码兜底：A2 是凭空编造的桌号）
   * 强制附加 `mode=dine_in`：镜像默认落在**外卖模式**并叠配送费模态弹窗
   * （2026-10-03 实测：商家端点击全部被该模态吃掉，bodyLen 7528→7528 零变化，
   *  而回执仍报 ok:true）。堂食桌监控必须显式声明 dine_in。
   * 必须置于 `state` 声明之后 —— 否则触发 TDZ（tsc TS2448）。
   */
  const mirrorTableCode = (tableCode || state.tableCode || 'A1').toUpperCase();
  const mirrorSrc = React.useMemo(
    () => `${mirrorBase}/?embed=cctv&perf=low&mode=dine_in&table=${encodeURIComponent(mirrorTableCode)}`,
    [mirrorBase, mirrorTableCode]
  );
  /** 换桌时清空就绪态，等待新镜像握手（避免拿旧桌的 ready 状态误导 UI） */
  const prevMirrorTableRef = React.useRef(mirrorTableCode);
  React.useEffect(() => {
    if (prevMirrorTableRef.current !== mirrorTableCode) {
      prevMirrorTableRef.current = mirrorTableCode;
      setMirrorReady(false);
    }
  }, [mirrorTableCode]);

  // 桌号路由：查当前监控桌位绑定的真实客户端（桌主优先），协助操作定向发给它
  const [assistTarget, setAssistTarget] = React.useState<{ fromId: string; ip?: string; isOwner?: boolean; count?: number } | null>(null);
  React.useEffect(() => {
    // 2026-10-04 P0 · ROOT-1：用权威桌号（调用方传入）查路由，
    // 否则无审计帧时 state.tableCode 为空 → 路由查询整段被跳过 → 定向协助永远找不到人
    const table = mirrorTableCode;
    if (!table) return;
    let alive = true;
    const query = async () => {
      const target = await lookupAssistEndpoint(table);
      logOp('host', 'route-lookup', table + ' -> ' + (target ? target.fromId + (target.isOwner ? ' (owner)' : '') : 'none'), !!target);
      if (alive) setAssistTarget(target);
    };
    query();
    const t = window.setInterval(query, 10000); // 每 10s 复检（客户端可能换人/断线）
    return () => { alive = false; window.clearInterval(t); };
  }, [mirrorTableCode]);

  // 屏幕区域矩形缓存（move 高频路径不再强制回流）；resize / 滚动时失效
  useEffect(() => {
    const invalidate = () => { rectStampRef.current = 0; };
    window.addEventListener('resize', invalidate);
    window.addEventListener('scroll', invalidate, true);
    return () => {
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('scroll', invalidate, true);
    };
  }, []);

  useEffect(() => () => {
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
  }, []);

  const readScreenRect = (): DOMRect | null => {
    const now = performance.now();
    const cached = rectRef.current;
    if (cached && now - rectStampRef.current < RECT_CACHE_MS) return cached;
    const el = screenRef.current;
    if (!el) return null;
    rectRef.current = el.getBoundingClientRect();
    rectStampRef.current = now;
    return rectRef.current;
  };

  const currentActionDesc = currentFrame?.actionSummary || '实时待命中...';
  const actionName = currentFrame?.actionName || '等待指令';

  const handleHandOffAndFinish = () => {
    remoteAssistEngine.sendAssistEvent({
      type: 'HAND_OFF',
      normalizedX: 0.5,
      normalizedY: 0.85,
      tooltipText: '✨ 菜品已配齐，请您核对确认'
    });
    setTimeout(() => {
      remoteAssistEngine.terminateAssist('terminated');
      onShowToast?.('已安全交还控制权，顾客将在本人手机上完成支付');
    }, 400);
  };

  // 协助操作处理
  const handleStartAssist = () => {
    remoteAssistEngine.startAssistRequest(
      mirrorTableCode,
      mirrorTableCode,
      state.orderNo,
      '餐车店长 (No.01)',
      telemetry.clientIp
    );
    onShowToast?.(`已向食客设备 (${telemetry.maskedIp}) 发送协助申请，等待协议确认...`);
  };

  const handleCancelAssist = () => {
    remoteAssistEngine.terminateAssist('terminated');
    onShowToast?.('已取消远程协助申请');
  };

  // 鼠标移动镜像发包
  /** 阶段②：坐标转发至镜像 iframe（同页 postMessage）+ 跨端 BroadcastChannel + 本地光标 */
  const relayAssist = (msg: CctvAssistMessage, opts?: { log?: boolean }) => {
    // 操作日志（host 侧）：click/wheel 全记；move 降频到 ≤1Hz（避免日志风暴）
    if (opts?.log !== false) {
      logOp('host', msg.kind, 'nx=' + msg.nx.toFixed(3) + ' ny=' + msg.ny.toFixed(3) + (msg.kind === 'wheel' ? ' d=' + Math.round(msg.deltaY || 0) : '') + (msg.id ? ' id=' + msg.id : ''));
    }
    // ① 同页：宿主 iframe 实例（镜像画面）—— 定向模式下广播会被目标过滤掉，必须单独投递；
    //    跨源镜像必须显式给出 targetOrigin；srcId 供注入端把回执定向回传
    mirrorFrameRef.current?.contentWindow?.postMessage(
      { __cctvAssist: { ...msg, srcId: getMyAssistId() } },
      mirrorBase || window.location.origin
    );
    // ② 跨端定向：优先发给「当前桌号的桌主客户端」（真实宿主），查不到时退回全体广播
    broadcastAssist(msg, assistTarget?.fromId);
  };

  /** 合帧 flush：本机光标已走 DOM，这里只负责把坐标按 ≤25Hz 中继出去 */
  const flushMove = () => {
    rafRef.current = null;
    const m = pendingMoveRef.current;
    if (!m) return;
    const now = performance.now();
    if (now - lastMoveRelayRef.current < MOVE_RELAY_INTERVAL_MS) {
      rafRef.current = window.requestAnimationFrame(flushMove);
      return;
    }
    // 抖动过滤：位移过小的帧直接丢
    const prevPos = lastRelayedPosRef.current;
    if (prevPos && Math.abs(m.nx - prevPos.nx) < MOVE_EPSILON && Math.abs(m.ny - prevPos.ny) < MOVE_EPSILON) {
      pendingMoveRef.current = null;
      return;
    }
    lastMoveRelayRef.current = now;
    lastRelayedPosRef.current = { nx: m.nx, ny: m.ny };
    pendingMoveRef.current = null;
    remoteAssistEngine.sendAssistEvent({
      type: 'CURSOR_MOVE',
      normalizedX: m.nx,
      normalizedY: m.ny,
      cursorState: 'pointer'
    });
    relayAssist({ kind: 'move', nx: m.nx, ny: m.ny }, { log: now - lastMoveLogRef.current > 1000 });
    if (now - lastMoveLogRef.current > 1000) lastMoveLogRef.current = now;
  };

  const handleScreenMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = readScreenRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    // ① 本机虚拟光标：直接写 DOM（transform + opacity），零 React 重渲染
    const cur = cursorRef.current;
    if (cur) {
      cur.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      cur.style.opacity = '1';
    }
    // ② 归一化坐标入队，等 rAF 合帧后统一中继
    const { x: nx, y: ny } = normalizeCoordinates(e.clientX, e.clientY, rect);
    pendingMoveRef.current = { nx, ny };
    if (rafRef.current === null) rafRef.current = window.requestAnimationFrame(flushMove);
  };

  const handleScreenMouseLeave = () => {
    const cur = cursorRef.current;
    if (cur) cur.style.opacity = '0';
    pendingMoveRef.current = null;
  };

  /** 滚轮滚动中继：CCTV 内滚动 → 镜像 iframe + 真实端同步滚动（带操作 id 以取得回执） */
  const handleScreenWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const rect = readScreenRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const { x, y } = normalizeCoordinates(e.clientX, e.clientY, rect);
    const id = makeAssistOpId();
    beginAssistAck(id, 'wheel');
    relayAssist({ kind: 'wheel', nx: x, ny: y, deltaY: e.deltaY, id });
  };

  const handleScreenClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = readScreenRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const { x, y } = normalizeCoordinates(e.clientX, e.clientY, rect);
    lastClickPointRef.current = { x: cx, y: cy };
    remoteAssistEngine.sendAssistEvent({
      type: 'CLICK_RIPPLE',
      normalizedX: x,
      normalizedY: y,
      tooltipText: '店员代客点选'
    });
    // 操作 id：注入端回执时原样带回 —— 宿主据此确知「这一击是否真实映射」
    const id = makeAssistOpId();
    beginAssistAck(id, 'click');
    relayAssist({ kind: 'click', nx: x, ny: y, id });
  };

  /* ---- 回执账本渲染辅助 ---- */
  const renderAckChip = (label: string, entry: AssistAckEntry | null) => {
    const mark = !entry ? '—' : !entry.ok ? '✗' : entry.changed ? '✓' : '⚠';
    const cls = !entry
      ? 'text-white/40'
      : !entry.ok
      ? 'text-red-400'
      : entry.changed
      ? 'text-emerald-400'
      : 'text-amber-300';
    const title = entry
      ? `${label}: ${entry.ok ? '已注入' : '未命中'} · 命中 ${entry.hit}${entry.label ? ' 「' + entry.label + '」' : ''} · UI${entry.changed ? '已变化' : '未变化'} · 往返 ${entry.latencyMs}ms · 注入端耗时 ${entry.costMs}ms`
      : `${label}: 暂无回执`;
    return (
      <span className={`inline-flex items-center gap-1 ${cls}`} title={title}>
        <span className="text-white/50">{label}</span>
        <span className="font-bold">{mark}</span>
        {entry && <span className="text-white/40 tabular-nums">{entry.latencyMs}ms</span>}
      </span>
    );
  };

  const lastAck = ackState.last;
  const hasPending = ackState.pending > 0;
  const ackHeadline = hasPending
    ? '等待回执中…'
    : lastAck
    ? `命中 ${lastAck.label ? `「${lastAck.label}」` : lastAck.hit}`
    : '尚未产生操作';
  const ackHeadlineCls = hasPending
    ? 'text-amber-300'
    : !lastAck
    ? 'text-neutral-400'
    : !lastAck.ok
    ? 'text-red-400'
    : lastAck.changed
    ? 'text-emerald-400'
    : 'text-amber-300';

  const channelLive = ackState.channelSeenAt
    ? `${Math.max(1, Math.round((Date.now() - ackState.channelSeenAt) / 1000))}s 前`
    : '无回执';

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full bg-cctv-surface-0 relative overflow-hidden select-none">
      {/* 顶部工业机位抬头 HUD（P3：已拆分至 CctvChromeHud） */}
      <CctvChromeHud
        isAssisting={isAssisting}
        isRequesting={isRequesting}
        assistCountdown={assistCountdown}
        frameIndex={frameIndex}
        totalFrames={totalFrames}
        onStartAssist={handleStartAssist}
        onCancelAssist={handleCancelAssist}
        onHandOffAndFinish={handleHandOffAndFinish}
      />

      {/* 手机舱模拟视口容器

          2026-10-04 P0（BUG-A 配套）：壳宽统一到基准档 430 后，窄屏下容器可能容不下。
          原先 `width={340}` 恰好能塞进最窄的桌面视口，改 430 后在 1280px 附近会被
          `overflow-hidden` **硬裁**（与 BUG-A 的裁切错位同源，只是换了个位置）。
          这里用容器实测宽度做一道兜底：容器不够宽时按比例缩小壳，
          保证「基准档优先、装不下则等比降级」，而不是裁切。 */}
      <div
        ref={stageRef}
        className="flex-1 flex items-center justify-center p-3 relative overflow-hidden bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cctv-surface-2 via-cctv-surface-0 to-cctv-surface-0"
      >
        {/* 背景轻微工业网格 */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #384252 1px, transparent 1px), linear-gradient(to bottom, #384252 1px, transparent 1px)',
            backgroundSize: '24px 24px'
          }}
        />

        {/* 用户端手机壳映射（复用 CustomerPhoneFrame——与客食端操作界面同一套外壳/尺寸/标注）

            2026-10-04 P0（会话-06 · BUG-A）：壳宽由 340 改为 **430（iPhone 15 Pro Max 基准档）**。
            原先此处写死 `width={340}`，而 CustomerPhoneFrame 在**非 embedded** 分支用的是
            `preset.width = 430`（见 deviceViewport.ts:37 DEFAULT_DEVICE_ID 基准档）。
            于是同一个客食端 App 存在两套壳宽：
              · 独立打开（`/?embed=cctv` 标签页）→ 430×932
              · 嵌入商家端 CCTV（此处）           → 340×736
            后果：① iframe 内部按 340 重排而壳按 430 布局 → 内容横向裁切、层级错位重叠
            （此前观察到的「桌面导航残影叠在菜品上」即此）；② 一切独立标签页实测都跑在 430 宽，
            与商家端现场 340 宽不等价 → 「测试全 PASS、现场不对」。

            现在统一到基准档 430：**验证环境 == 生产环境 == 基准机型**。
            高度仍走 phoneH 自适应（上限 736），宽度改为同样从基准档取值，
            避免再次出现「基准值写死在调用方」导致的漂移。 */}
        <CustomerPhoneFrame width={phoneW} height={phoneH} embedded>
          {/* 阶段①：iframe 双实例镜像（真实客食端 App · ?embed=cctv 独立会话）
              —— 客户端所有界面（菜单/购物车/结算/订单/消息/我的…）天然全量覆盖，
                 零重绘零漂移；输入注入与协助覆盖层在阶段②接入
              ?perf=low：镜像实例关闭装饰性无限动画（同机双实例同主线程，合成压力减半） */}
          {/* 宿主覆盖层：捕获鼠标/点击 → relayAssist（同页 postMessage + 跨端广播）
              2026-10-04 渲染修复（P0 · ROOT-11）：本层原先带 `bg-white`，
              而它是 iframe 的**兄弟节点且位于其后**（DOM 顺序在 iframe 之上），
              于是这层不透明白底把整个 iframe 内容**完全盖住** ——
              商家端手机舱呈纯白空白。

              实测取证（elementsFromPoint 命中栈，iframe 中心点）：
                [0] div.bg-white.relative.w-full.h-full.overflow-hidden  ← 白布，盖住一切
                [1] div.bg-white...border                              ← 视口壳
                ...
              而 iframe 内部完全正常：
                dishCards:46  bodyTextLen:7149  docHeight:522  isBlank:false
              → 证明是**宿主渲染层遮挡**，不是镜像页面白屏。

              正确做法：白底应垫在**内容下方**（iframe 自身背景），
              覆盖层必须完全透明（它只负责捕获鼠标事件）。
              注：`bg-white` 在 2026-10-04 00:01 的最早备份里已存在（第 497 行），
              属长期潜伏缺陷，非本轮改动引入。 */}
          <div
            ref={screenRef}
            data-assist-surface="true"
            onMouseMove={handleScreenMouseMove}
            onMouseLeave={handleScreenMouseLeave}
            onWheel={handleScreenWheel}
            onClick={handleScreenClick}
            className={`relative w-full h-full overflow-hidden ${isAssisting ? 'cursor-crosshair' : ''}`}
          >
            <iframe
              ref={mirrorFrameRef}
              src={mirrorSrc}
              title="客食端实时镜像"
              /*2026-10-04 修正：iframe 自身**不加 bg-white**。
                 上一轮把它从覆盖层挪到这里是错的 —— 覆盖层的 bg-white 已移除（正确），
                 但 iframe 自身带白底会先绘制白底、再合成跨文档内容；
                 在 assist 态频繁重渲染/跨源合成时会出现「只有白底、内容未合成」，
                 实测 4/4 稳定复现纯白矩形（clip 1420 bytes）。
                 跨文档 iframe 自身不绘制背景，底色由其内部 App 的 body 提供。 */
              className="border-0"
              onError={() => {
                // 跨源加载失败 → 回退同源（不白屏）
                if (typeof window !== 'undefined' && mirrorBase !== window.location.origin) {
                  console.warn('[CCTV] 跨源镜像加载失败，回退同源');
                  setMirrorBase(window.location.origin);
                }
              }}
              style={{
                // 填满宿主容器（内部 App 响应式以窄屏渲染 = 移动布局）——
                // iframe 视口 ≡ 宿主容器，归一化坐标零换算，锚点必然重合
                width: '100%',
                height: '100%',
                // 镜像内输入统一由宿主覆盖层捕获并 relay（iframe 自身不直接吃事件）
                pointerEvents: 'none'
              }}
            />
            {/* 虚拟光标（宿主渲染，零延迟；坐标与注入同源。DOM 直写，不触发重渲染） */}
            <div
              ref={cursorRef}
              className="absolute left-0 top-0 pointer-events-none z-40 will-change-transform"
              style={{ opacity: 0, transform: 'translate3d(-999px, -999px, 0)' }}
            >
              <MousePointer2 className="w-4 h-4 text-emerald-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
              <span className="absolute left-4 top-3 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold whitespace-nowrap shadow-lg">
                店员代客
              </span>
            </div>

            {/* 点击回执结论环：绿=已确认生效 / 琥珀=命中但界面未变化 / 红=未命中 */}
            {ackPulse && (
              <div
                key={ackPulse.nonce}
                className="absolute pointer-events-none z-40"
                style={{ left: ackPulse.x, top: ackPulse.y }}
              >
                <span
                  className={`absolute -left-4 -top-4 w-8 h-8 rounded-full border-2 animate-ping ${
                    ackPulse.ok && ackPulse.changed
                      ? 'border-emerald-400'
                      : ackPulse.ok
                      ? 'border-amber-400'
                      : 'border-red-500'
                  }`}
                />
                <span
                  className={`absolute left-5 -top-5 px-1.5 py-0.5 rounded text-[9px] font-bold whitespace-nowrap shadow-lg ${
                    ackPulse.ok && ackPulse.changed
                      ? 'bg-emerald-600 text-white'
                      : ackPulse.ok
                      ? 'bg-amber-500 text-black'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {ackPulse.ok && ackPulse.changed ? '✓ 已生效' : ackPulse.ok ? '⚠ 界面未变' : '✗ 未命中'}
                  {ackPulse.label ? ` 「${ackPulse.label}」` : ''}
                </span>
              </div>
            )}

            {/* 协助申请中：声纳雷达同心圆波纹遮罩（去掉 backdrop-blur：全屏模糊对集显是持续 GPU 负担） */}
            {isRequesting && (
              <div className="absolute inset-0 z-40 bg-black/75 flex flex-col items-center justify-center p-6 text-center text-white select-none">
                <div className="relative flex items-center justify-center mb-4">
                  <span className="w-20 h-20 rounded-full bg-emerald-500/25 animate-ping absolute" />
                  <span className="w-12 h-12 rounded-full bg-emerald-500/40 animate-pulse absolute" />
                  <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg">
                    <Radio className="w-5 h-5 text-white" />
                  </div>
                </div>
                <h4 className="text-xs font-bold text-neutral-100 tracking-tight">
                  正在呼叫食客授权协助
                </h4>
                <p className="text-[10px] text-neutral-400 mt-1 max-w-[200px]">
                  已向 IP {telemetry.maskedIp} 发送协议确认卡片，等待食客授权同意 (剩余 {assistCountdown}s)
                </p>
                <button
                  type="button"
                  onClick={handleCancelAssist}
                  className="mt-4 px-3 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  取消呼叫
                </button>
              </div>
            )}
          </div>
        </CustomerPhoneFrame>
      </div>

      {/* 底部状态带：诊断徽标 + 动作监视条 + 映射回执（同一行排布，互不遮挡） */}
      <div className="shrink-0 px-2 pb-2 pt-0 bg-cctv-surface-0 z-30">
        <div className="flex items-end gap-2">
          {/* 协助通道诊断（默认折叠为小徽标，点击展开；不再覆盖手机舱内容） */}
          <div className="relative shrink-0 pb-0.5">
            <button
              type="button"
              onClick={() => setAssistDiagOpen((v) => !v)}
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border cursor-pointer transition-colors ${
                assistDiag.ws === 'open' && assistDiag.bridge
                  ? 'bg-black/60 text-emerald-300 border-emerald-500/40 hover:bg-black/80'
                  : 'bg-black/60 text-amber-300 border-amber-500/40 hover:bg-black/80'
              }`}
              title="协助通道诊断（点击展开）"
            >
              协助 {assistDiag.bridge ? '✓' : '✗'}{assistDiag.ws === 'open' ? '·中继✓' : '·中继✗'}
            </button>
            {assistDiagOpen && (
              <div className="absolute bottom-full left-0 mb-1 px-2.5 py-1.5 rounded-lg bg-black/90 border border-white/10 text-[10px] font-mono text-white/90 leading-relaxed whitespace-nowrap z-40">
                <div>
                  桥 {assistDiag.bridge ? '✓' : '✗'} · 同浏览器广播 {assistDiag.bc ? '✓' : '✗'} · 中继{' '}
                  {assistDiag.ws === 'open' ? '✓' : assistDiag.ws === 'connecting' ? '…' : '✗'}
                </div>
                {assistDiag.ws !== 'open' && (
                  <div className="text-amber-300">双击 print-bridge/start-assist-relay.cmd 启动</div>
                )}
                <div>
                  路由目标: {mirrorTableCode} 桌{' '}
                  {assistTarget ? (
                    <span className="text-emerald-300">
                      {assistTarget.isOwner ? '桌主' : '客人'} 已绑定（{assistTarget.count || 1} 端）
                    </span>
                  ) : (
                    <span className="text-amber-300">未绑定客户端（该桌未开台/未连中继）</span>
                  )}
                </div>
                <div className="text-white/60">
                  最近事件: {assistDiag.lastEvents.length === 0 ? '（无——点一下手机舱）' : `${assistDiag.lastEvents.length} 条`}
                </div>
              </div>
            )}
          </div>

          {/* 动作监视条 + 映射回执账本 */}
          <div className="flex-1 min-w-0 bg-cctv-surface-2 border border-cctv-line-inner rounded-xl px-3 py-2 shadow-xl flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-white">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className={`w-2 h-2 rounded-full shrink-0 ${hasPending ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
              <div className="min-w-0">
                <span className="text-[10px] text-neutral-400 block">当前正在映射</span>
                <span className="font-bold text-neutral-100 truncate block text-[11.5px]">
                  {actionName}: {currentActionDesc}
                </span>
              </div>
            </div>

            {/* 映射确认（状态兜底）：镜像端 + 真实食客端 各自的回执 */}
            <div className="flex items-center gap-3 border-l border-neutral-700/80 pl-3 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] text-neutral-400 block">
                  映射确认
                  <span className="ml-1 text-neutral-500">确认 {ackState.confirmed} · 未变 {ackState.unchanged} · 失败 {ackState.failed} · 未确认 {ackState.unconfirmed}</span>
                </span>
                <span className="flex items-center gap-2 text-[11px] font-bold">
                  <span className={`truncate max-w-[190px] ${ackHeadlineCls}`}>{ackHeadline}</span>
                  {renderAckChip('镜像', ackState.lastByVia.mirror)}
                  {renderAckChip('食客端', ackState.lastByVia.client)}
                  <span className="text-white/40 font-normal">链路 {channelLive}</span>
                </span>
              </div>
            </div>

            <div className="shrink-0 border-l border-neutral-700/80 pl-3 text-right">
              <span className="text-[10px] text-neutral-400 block">距上步耗时</span>
              <span className="font-bold text-emerald-400">{currentFrame?.deltaFormatted || '+0.0s'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
