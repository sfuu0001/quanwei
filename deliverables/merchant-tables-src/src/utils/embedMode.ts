/**
 * embed 预览会话识别（单一事实源）
 * ----------------------------------------------------------------------------
 * URL 带 ?embed=customer 的页面 = 「客食端预览」iframe 实例。
 *
 * 该实例必须退出一切跨文档总线（BroadcastChannel / storage 事件监听 /
 * 云端 watch WebSocket / 实时通道），只消费挂载时刻的本地快照：
 *  - 同源 iframe 与宿主共享主线程，跨文档事件风暴会同时拖垮两端帧率；
 *  - 若预览实例订阅并回写共享键，会与宿主形成「写 → storage 事件 →
 *    onChange → broadcast → 对端 setState → 再写」的回声循环（实测
 *    4 秒内 71 次 storage 事件 + 105 次 BroadcastChannel 消息）。
 *  - 预览列底部标注「独立会话 · 互不影响」即为本模块的行为契约。
 */
import { logHere } from './opsLogger';
import {
  emitAssistAck,
  recordAssistAck,
  setAckSender,
  type AckVia,
  type AssistAck,
} from './assistAck';

export const IS_EMBED_CUSTOMER = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('embed') === 'customer';

/**
 * CCTV 镜像实例（?embed=cctv）——与「只读预览」是**两种不同语义**：
 *   embed=customer（预览列）：独立快照会话，退出一切跨文档总线（防回声，现状保留）；
 *   embed=cctv（CCTV 手机舱）  ：**可操作的真实会话镜像**——
 *     · 参与数据同步（syncEngine / 订单变更广播），与真实食客端状态同源；
 *     · 接受协助注入（本端起点击/悬停真实执行）；
 *     · 其内的真实操作（含注入）会广播回真实食客端 → 双向映射。
 * 以下两个语义别名用于 App 内副作用门控：
 *   IS_READONLY_EMBED —— 只读独立预览（跳总线/跳副作用）
 *   IS_MIRROR_EMBED   —— 可操作镜像（参与同步与副作用）
 */
export const IS_EMBED_CCTV = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('embed') === 'cctv';

export const IS_READONLY_EMBED = IS_EMBED_CUSTOMER;
export const IS_MIRROR_EMBED = IS_EMBED_CCTV;

/* ============================================================================
 * CCTV 注入桥（阶段②：远程协助「鼠标跟踪 + 真实操作点击」）
 * ----------------------------------------------------------------------------
 * 背景：embed=customer 实例是真实客食端 App——CCTV 手机舱内嵌它之后，
 *   ① 同页通道：宿主覆盖层捕获鼠标 → postMessage → 本实例注入真实 DOM 事件
 *   ② 跨设备通道：CCTV 控台与顾客手机（同机不同窗口）→ BroadcastChannel
 * 注入方式：elementFromPoint 命中 → 派发完整指针事件序列
 *   (pointerdown → mousedown → pointerup → mouseup → click)，
 *   让 React 合成事件体系真实响应（framer-motion / 按钮点击均生效）。
 * ========================================================================== */

export const CCTV_ASSIST_CHANNEL = 'URBAN_RADAR_CCTV_ASSIST';

export interface CctvAssistMessage {
  kind: 'move' | 'click' | 'wheel';
  /** 归一化坐标（0-1，相对视口） */
  nx: number;
  ny: number;
  /** 来源标记（同页宿主 iframe / 跨端广播） */
  from?: 'host-iframe' | 'broadcast';
  /** 滚轮增量（kind==='wheel' 时必填） */
  deltaY?: number;
  /** 会话/桌位过滤（可选） */
  table?: string;
  /** 宿主生成的操作 id（回执配对用，原样回传） */
  id?: string;
  /** 源宿主 assist id（跨端 ack 定向回传用） */
  srcId?: string;
}

/* ============================================================================
 * 映射回执：注入端「命中描述 + UI 指纹」证据采集
 * ========================================================================== */

/** 单次注入的元信息（由指令携带） */
interface InjectMeta {
  id?: string;
  srcId?: string;
  via?: AckVia;
}

/**
 * 命中描述：就近向上归一到「可点祖先」，返回元素描述 + 可读文案。
 * 目的：宿主能直接看到「这一击点到了哪个按钮」，而不是只有 ok/fail。
 *
 * 2026-10-04 P0 · ROOT-2 增补 `interactive` / `blockedByModal`：
 *   interactive    —— 命中元素或其祖先是否为可交互控件（button/a/input/…）。
 *                     命中纯展示文字（p/span/img）时为false，此前会误报 ok:true。
 *   blockedByModal —— 命中元素是否位于**全屏模态**内部（配送费详情/授权等待页等）。
 *                     实测证明这类模态会吃掉宿主覆盖层的全部点击，业务零效果。
 */
function describeHit(el: Element | null): { hit: string; label?: string; interactive: boolean; blockedByModal: boolean } {
  if (!el) return { hit: 'none', interactive: false, blockedByModal: false };
  const clickable = (el.closest(
    'button,a,[role="button"],[data-nav-tab-id],input,select,textarea,label'
  ) as HTMLElement | null) || (el as HTMLElement);
  // 命中元素自身不是可交互控件、也没有可交互祖先 → 视为纯展示元素
  const interactive =
    el.closest('button,a,[role="button"],[data-nav-tab-id],input,select,textarea,label,[data-dish-id]') != null;
  // 命中元素是否落在模态/倒计时遮罩里（含其祖先链）
  const modalHost = el.closest('[role="dialog"],[aria-modal="true"],[role="timer"],.fixed.inset-0');
  const blockedByModal = modalHost != null && modalHost !== document.body;
  const tag = clickable.tagName.toLowerCase();
  const id = clickable.id ? '#' + clickable.id : '';
  let cls = '';
  const raw = clickable.className;
  if (typeof raw === 'string' && raw.trim()) {
    cls = '.' + raw.trim().split(/\s+/).slice(0, 2).join('.');
  }
  const text =
    (clickable.getAttribute('aria-label') || '').trim() ||
    (clickable.innerText || clickable.textContent || '').replace(/\s+/g, ' ').trim();
  return {
    hit: `${tag}${id}${cls}`,
    label: text ? text.slice(0, 20) : undefined,
    interactive,
    blockedByModal
  };
}

/**
 * UI 指纹：注入前后各取一次，指纹变化 = 「操作真的生效了」的强证据。
 * 只用 O(1) 级查询（固定 id + 极少属性），不遍历 DOM，不影响帧率。
 */
export function probeUiSignature(): string {
  if (typeof document === 'undefined') return '';
  try {
    // 活动页签（BottomNavBar 对当前页签输出 aria-current="page"）
    const activeTab = document.querySelector('[data-nav-tab-id][aria-current="page"]');
    return [
      window.location.pathname + window.location.hash,
      document.title || '',
      // 金额/按钮类稳定锚点（结算页、购物车条）
      document.getElementById('bottomTotalAmount')?.textContent || '',
      document.getElementById('btnPriceAmount')?.textContent || '',
      document.getElementById('btn-goto-stage2') ? '1' : '0',
      // 导航结构 + 活动页签
      document.querySelectorAll('[data-nav-tab-id]').length.toString(),
      activeTab ? activeTab.getAttribute('data-nav-tab-id') || '' : '',
      // 购物车条出现与否（加购成功的直接证据）
      document.querySelectorAll('[data-cart-target]').length.toString(),
      // 弹层数量（应用内 portal / aria-modal 弹层；本次实测：仅靠金额与导航信号会漏判）
      document.querySelectorAll('[role="dialog"],[aria-modal="true"]').length.toString(),
      // 元素总数（对「新增/移除一块界面」最灵敏的粗粒度信号；单次点击级调用，开销可忽略）
      document.querySelectorAll('*').length.toString(),
      // 菜品卡数量（菜单列表增减）
      document.querySelectorAll('[data-dish-id]').length.toString(),
      document.body ? String(document.body.childElementCount) : '',
      String(Math.round(document.documentElement.scrollHeight)),
    ].join('|');
  } catch {
    return '';
  }
}

function emitAck(meta: InjectMeta | undefined, ack: Omit<AssistAck, 'via'>): void {
  // via 必须用**模块加载时**判定的镜像语义（IS_MIRROR_EMBED），不能回看 location.search：
  // 应用启动后 routerPatch 会规范化 URL（丢掉 ?embed=…），此时再读 URL 会把镜像误标成 client，
  // 导致宿主账本「镜像 ✓ / 食客端 ✓」两栏错位（2026-10-02 实测踩坑）。
  emitAssistAck({ ...ack, via: IS_MIRROR_EMBED ? 'mirror' : 'client' }, meta?.srcId);
}

/** 在坐标处注入一次真实点击（完整指针事件序列）+ 回执（命中描述 / 指纹变化） */
export function injectRealClick(nx: number, ny: number, meta?: InjectMeta): boolean {
  logHere('inject-click', nx.toFixed(3) + ',' + ny.toFixed(3));
  if (typeof document === 'undefined') return false;
  const t0 = performance.now();
  const x = Math.round(nx * window.innerWidth);
  const y = Math.round(ny * window.innerHeight);
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const desc = describeHit(el);
  if (!el) {
    emitAck(meta, { id: meta?.id || '', kind: 'click', ok: false, hit: 'none', changed: false, costMs: Math.round(performance.now() - t0), t: Date.now() });
    logHere('inject-click', 'miss', false);
    return false;
  }
  const pre = probeUiSignature();
  const opts: MouseEventInit = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window, button: 0 };
  try {
    el.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.dispatchEvent(new MouseEvent('click', opts));
  } catch {
    emitAck(meta, { id: meta?.id || '', kind: 'click', ok: false, hit: desc.hit, label: desc.label, changed: false, costMs: Math.round(performance.now() - t0), t: Date.now() });
    return false;
  }
  const costMs = Math.round(performance.now() - t0);
  logHere('inject-click', 'ok ' + desc.hit, true);
  // 回执稍延后 160ms：等React 提交 + 一帧渲染后再取指纹，才能判定 changed
  const emitClickAck = (changed: boolean, settle: boolean) =>
    emitAck(meta, {
      id: meta?.id || '',
      kind: 'click',
      // 2026-10-04 ROOT-2：命中不可交互元素（如菜品行里的 p/span）时不再报 ok:true，
      // 否则宿主诊断面板显示「命中了菜品名」而实际零业务效果（静默失效）。
      ok: desc.interactive,
      hit: desc.hit,
      label: desc.label,
      changed,
      blockedByModal: desc.blockedByModal,
      costMs,
      t: Date.now(),
      ...(settle ? { settle: true } : {}),
    });
  window.setTimeout(() => {
    const changed = pre !== probeUiSignature();
    emitClickAck(changed, false);
    // 首帧未见变化 → 700ms 再确认一次（懒加载弹层/异步渲染的补救），变化则补发 settle 回执
    if (!changed) {
      window.setTimeout(() => {
        if (pre !== probeUiSignature()) emitClickAck(true, true);
      }, 700);
    }
  }, 160);
  return true;
}

/** 注入滚轮滚动（CCTV 内滚动 → 镜像/真实端同步滚动）+ 回执 */
export function injectRealWheel(nx: number, ny: number, deltaY: number, meta?: InjectMeta): boolean {
  logHere('inject-wheel', 'd=' + Math.round(deltaY));
  if (typeof document === 'undefined') return false;
  const t0 = performance.now();
  const x = Math.round(nx * window.innerWidth);
  const y = Math.round(ny * window.innerHeight);
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!el) {
    emitAck(meta, { id: meta?.id || '', kind: 'wheel', ok: false, hit: 'none', changed: false, costMs: Math.round(performance.now() - t0), t: Date.now() });
    return false;
  }
  const pre = probeUiSignature();
  try {
    // 先在命中元素上派发（现代浏览器支持 Element 上的 wheel）
    el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaY, deltaMode: 0 }));
    // 再补一层：让最近的滚动容器真实滚动（覆盖 React 虚拟列表/自定义滚动实现）
    let node: HTMLElement | null = el;
    let scrolled = false;
    while (node && node !== document.body) {
      const st = getComputedStyle(node);
      const canScroll = (st.overflowY === 'auto' || st.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1;
      if (canScroll) {
        node.scrollTop += deltaY;
        scrolled = true;
        break;
      }
      node = node.parentElement;
    }
    if (!scrolled) window.scrollBy(0, deltaY);
  } catch {
    emitAck(meta, { id: meta?.id || '', kind: 'wheel', ok: false, hit: 'none', changed: false, costMs: Math.round(performance.now() - t0), t: Date.now() });
    return false;
  }
  const costMs = Math.round(performance.now() - t0);
  window.setTimeout(() => {
    emitAck(meta, {
      id: meta?.id || '',
      kind: 'wheel',
      ok: true,
      hit: describeHit(el).hit,
      changed: pre !== probeUiSignature(),
      costMs,
      t: Date.now(),
    });
  }, 120);
  return true;
}

/** 在坐标处注入指针移动（hover/拖拽体验）+ ≤1Hz 的通道活性回执（心跳兜底） */
let lastHoverAckAt = 0;
export function injectRealHover(nx: number, ny: number, meta?: InjectMeta): boolean {
  logHere('inject-move', nx.toFixed(3) + ',' + ny.toFixed(3));
  if (typeof document === 'undefined') return false;
  const x = Math.round(nx * window.innerWidth);
  const y = Math.round(ny * window.innerHeight);
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!el) return false;
  const opts: MouseEventInit = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window };
  el.dispatchEvent(new MouseEvent('mousemove', opts));
  el.dispatchEvent(new PointerEvent('pointermove', { ...opts, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
  // 通道活性心跳（≤1 次/秒）：让宿主能显示「链路最近 x 秒前有回执」，
  // 断链时立刻可见（无需等一次点击才发现不通）
  const now = Date.now();
  if (now - lastHoverAckAt > 1000) {
    lastHoverAckAt = now;
    emitAck(meta, { id: meta?.id || '', kind: 'move', ok: true, hit: describeHit(el).hit, changed: false, costMs: 0, t: now });
  }
  return true;
}

/**
 * 注入接收门控（2026-10-02 新增）
 * ----------------------------------------------------------------------------
 * 只有「顾客界面」才允许执行协助注入：CCTV 镜像实例（embed=cctv）与真实食客端
 * （role=customer）。**CCTV 商家端宿主页自身必须关闭接收**——否则它自己发出的
 * BroadcastChannel 广播会被本页自己的接收器收到，进而在商家端 UI 上乱点
 * （实测会误触弹窗遮罩/关闭按钮），既污染状态又浪费主线程。
 * 由 App 依据当前角色显式声明。默认 **关闭**（安全侧）：宁可前 50ms 丢一次协调指令，
 * 也不能让商家端在自己界面上乱点。真实食客端/镜像实例在挂载后立即开启。
 */
let assistReceiverEnabled = false;
export function setAssistReceiverEnabled(enabled: boolean): void {
  assistReceiverEnabled = enabled;
}
export function isAssistReceiverEnabled(): boolean {
  return assistReceiverEnabled;
}

/**
 * 安装 CCTV 注入桥（仅在 embed=customer 实例中调用）。
 * 返回卸载函数。幂等：重复调用只安装一次。
 */
let cctvBridgeInstalled = false;
export function installCctvInjectionBridge(): () => void {
  // 所有实例均可接收协助注入：CCTV 镜像、只读预览列、以及**真实食客端**
  // （跨端 BroadcastChannel 通道下，真实端收到命令即在本端真实执行）
  if (cctvBridgeInstalled || typeof window === 'undefined') {
    return () => undefined;
  }
  cctvBridgeInstalled = true;
  // 诊断标记（便于 CCTV 控台/自动化验证注入链路）
  (window as unknown as Record<string, unknown>).__cctvBridgeInstalled = true;
  (window as unknown as Record<string, unknown>).__cctvAssistLog = [] as unknown[];

  const logAssist = (entry: unknown) => {
    const log = (window as unknown as { __cctvAssistLog?: unknown[] }).__cctvAssistLog;
    if (Array.isArray(log)) {
      log.push(entry);
      if (log.length > 50) log.shift();
    }
  };

  // ① 同页通道：宿主 iframe postMessage
  const onMessage = (ev: MessageEvent) => {
    const data = ev.data as { __cctvAssist?: CctvAssistMessage } | null;
    const msg = data?.__cctvAssist;
    if (!msg) return;
    if (!assistReceiverEnabled) return; // 商家端宿主不消费注入
    const meta = { id: msg.id, srcId: msg.srcId };
    const ok = msg.kind === 'click'
      ? injectRealClick(msg.nx, msg.ny, meta)
      : msg.kind === 'move'
      ? injectRealHover(msg.nx, msg.ny, meta)
      : injectRealWheel(msg.nx, msg.ny, Number(msg.deltaY) || 0, meta);
    logAssist({ via: 'postMessage', kind: msg.kind, id: msg.id, ok, t: Date.now() });
  };
  window.addEventListener('message', onMessage);

  // ② 跨设备通道：BroadcastChannel（同机不同窗口的顾客端）
  let ch: BroadcastChannel | null = null;
  try {
    ch = new BroadcastChannel(CCTV_ASSIST_CHANNEL);
    ch.onmessage = (ev: MessageEvent<CctvAssistMessage & { targetId?: string }>) => {
      const msg = ev.data;
      if (!msg || !msg.kind) return;
      if (msg.targetId && msg.targetId !== myAssistId) return; // 定向：只由目标端执行
      if (!assistReceiverEnabled) return; // 商家端宿主不消费注入
      const meta = { id: msg.id, srcId: msg.srcId };
      const ok = msg.kind === 'click'
        ? injectRealClick(msg.nx, msg.ny, meta)
        : msg.kind === 'move'
        ? injectRealHover(msg.nx, msg.ny, meta)
        : injectRealWheel(msg.nx, msg.ny, Number(msg.deltaY) || 0, meta);
      logAssist({ via: 'broadcast', kind: msg.kind, id: msg.id, ok, t: Date.now() });
    };
  } catch {
    ch = null;
  }

  // ③ 本端回执出口：WS 发送能力注入（assistAck 不反向依赖本模块）
  setAckSender((ack, targetId) => wsSendAck(ack, targetId));

  return () => {
    window.removeEventListener('message', onMessage);
    ch?.close();
    cctvBridgeInstalled = false;
  };
}

/** 连接 WS 中继（room 默认取 URL 的 table 参数；由安装桥时自动调用，也可手动调） */
export function connectAssistRelayForMe(): void {
  if (typeof window === 'undefined') return;
  // 统一房间：CCTV 宿主页无 table 参数、镜像 iframe 带 table=A2、食客端无参数——
  // 若按 URL 取 room 会导致三端房间不一致（实测踩坑），统一为固定房间。
  connectAssistRelay('cctv');
}

/**
 * 广播一次协助事件到跨端通道（宿主/CCTV 控台调用）。
 * 修复：早期实现「postMessage 后立即 close()」会取消尚未投递的消息——
 * 改用模块级持久 channel（懒创建，不主动 close）。
 * 扩展：同时经 WebSocket 中继转发（跨浏览器/跨设备；中继未启动时静默跳过）。
 */
let assistChannel: BroadcastChannel | null = null;
function getAssistChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined') return null;
  if (!assistChannel) {
    try {
      assistChannel = new BroadcastChannel(CCTV_ASSIST_CHANNEL);
    } catch {
      assistChannel = null;
    }
  }
  return assistChannel;
}

export function broadcastAssist(msg: CctvAssistMessage, targetId?: string): void {
  // 定向场景（按桌号路由到桌主客户端）：广播通道也带上目标，非目标端自行忽略；
  // srcId = 本源宿主 id —— 注入端据此把回执定向回传（跨端 WS 通道）
  getAssistChannel()?.postMessage({
    ...msg,
    from: 'broadcast',
    srcId: myAssistId,
    ...(targetId ? { targetId } : {}),
  });
  wsSendAssist(msg, targetId);
}

/* ============================================================================
 * WebSocket 中继通道（跨浏览器 / 跨设备）
 * ----------------------------------------------------------------------------
 * 服务：print-bridge/assist-relay.js（零依赖 node，端口 17779）
 *   · 每个实例带唯一 fromId 加入 room（按桌位）→ 中继把 assist 转发给同 room
 *     的其他实例（不回发来源端，避免双注入）；
 *   · 中继未启动 / 跨主机不可达时全部静默降级（BroadcastChannel 通道仍生效）。
 * ========================================================================== */

export const ASSIST_WS_PORT = 17779;

const myAssistId: string =
  typeof window !== 'undefined'
    ? `c-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`
    : 'c-server';

export function getMyAssistId(): string {
  return myAssistId;
}

let ws: WebSocket | null = null;
let wsRoom = 'default';
let wsRetryTimer: number | null = null;
const wsLog: unknown[] = [];

function logWs(entry: unknown): void {
  wsLog.push(entry);
  if (wsLog.length > 50) wsLog.shift();
  (window as unknown as Record<string, unknown>).__assistWsLog = wsLog;
}

function wsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.hostname}:${ASSIST_WS_PORT}`;
}

/** 建立（或重建）WS 中继连接；失败静默并定时重试 */
export function connectAssistRelay(room: string): void {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
  wsRoom = room || 'default';
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  try {
    ws = new WebSocket(wsUrl());
  } catch {
    scheduleWsRetry();
    return;
  }
  ws.onopen = () => {
    logWs({ ev: 'open', room: wsRoom, id: myAssistId });
    try {
      ws?.send(JSON.stringify({ type: 'hello', fromId: myAssistId, room: wsRoom }));
      // 补发建链前的待注册（避免首帧注册被跳过导致路由表为空）
      if (pendingRegister) {
        ws?.send(JSON.stringify({ type: 'register', fromId: myAssistId, table: pendingRegister.table, role: pendingRegister.role }));
        logWs({ ev: 'register-flushed', table: pendingRegister.table, role: pendingRegister.role });
      }
    } catch {
      /* ignore */
    }
  };
  ws.onmessage = (ev) => {
    let msg: { type?: string; kind?: string; nx?: number; ny?: number; deltaY?: number; fromId?: string; id?: string; ok?: boolean; hit?: string; label?: string; changed?: boolean; via?: AckVia; costMs?: number; t?: number; settle?: boolean };
    try {
      msg = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    // 回执帧（注入端 → 宿主，定向回传）：交给回执总线记账
    if (msg.type === 'ack') {
      recordAssistAck({
        id: msg.id,
        kind: msg.kind as never,
        ok: msg.ok,
        hit: msg.hit,
        label: msg.label,
        changed: msg.changed,
        via: msg.via,
        costMs: msg.costMs,
        t: msg.t,
        settle: msg.settle,
      });
      logWs({ ev: 'ack-recv', id: msg.id, kind: msg.kind, ok: msg.ok, changed: msg.changed, via: msg.via });
      return;
    }
    if (msg.type === 'assist' && msg.kind && msg.fromId !== myAssistId) {
      if (!assistReceiverEnabled) return; // 商家端宿主不消费注入
      const nx = Number(msg.nx);
      const ny = Number(msg.ny);
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
      const meta = { id: msg.id, srcId: msg.fromId };
      const ok = msg.kind === 'click'
        ? injectRealClick(nx, ny, meta)
        : msg.kind === 'move'
        ? injectRealHover(nx, ny, meta)
        : injectRealWheel(nx, ny, Number(msg.deltaY) || 0, meta);
      logWs({ ev: 'inject', via: 'ws', kind: msg.kind, id: msg.id, ok });
    }
  };
  ws.onclose = () => {
    logWs({ ev: 'close' });
    ws = null;
    scheduleWsRetry();
  };
  ws.onerror = () => {
    /* onclose 会跟随触发重试 */
  };
}

function scheduleWsRetry(): void {
  if (wsRetryTimer !== null) return;
  wsRetryTimer = window.setTimeout(() => {
    wsRetryTimer = null;
    connectAssistRelay(wsRoom);
  }, 3000);
}

/**
 * 以「桌号 + 角色」把自己登记到中继路由表。
 * 规则：同桌第一个登记者为桌主（owner），CCTV 优先路由到桌主客户端。
 * CCTV 镜像实例（IS_MIRROR_EMBED）**不登记**——它不是真实客户端，不能占桌主位。
 */
/** 待注册（WS 尚未建链时暂存；连接 open 后自动补发） */
let pendingRegister: { table: string; role: 'owner' | 'guest' } | null = null;

export function registerAssistEndpoint(table: string, role: 'owner' | 'guest' = 'owner'): void {
  if (IS_MIRROR_EMBED || !table) return; // 镜像实例不占桌主位
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    pendingRegister = { table, role }; // 暂存，onopen 后补发
    logWs({ ev: 'register-pending', table, role });
    return;
  }
  try {
    ws.send(JSON.stringify({ type: 'register', fromId: myAssistId, table, role }));
    logWs({ ev: 'register', table, role });
    logHere('route-register', table + ' as ' + role);
  } catch {
    /* ignore */
  }
}

/** 查询某桌号当前绑定的客户端（桌主优先）；返回目标或 null（中继离线/未注册） */
export function lookupAssistEndpoint(table: string, timeoutMs = 1500): Promise<{ fromId: string; ip?: string; isOwner?: boolean; count?: number } | null> {
  return new Promise((resolve) => {
    if (!ws || ws.readyState !== WebSocket.OPEN || !table) {
      resolve(null);
      return;
    }
    const onMsg = (ev: MessageEvent) => {
      let msg: { type?: string; table?: string; found?: boolean; target?: unknown };
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      logHere('route-lookup-result', JSON.stringify({ table: msg.table, found: msg.found }));
      if (msg.type === 'lookup-result' && msg.table === table) {
        ws?.removeEventListener('message', onMsg);
        resolve((msg.found && msg.target ? (msg.target as never) : null));
      }
    };
    ws.addEventListener('message', onMsg);
    try {
      ws.send(JSON.stringify({ type: 'lookup', fromId: myAssistId, table }));
    } catch {
      ws.removeEventListener('message', onMsg);
      resolve(null);
    }
    window.setTimeout(() => {
      try { ws?.removeEventListener('message', onMsg); } catch { /* ignore */ }
      resolve(null);
    }, timeoutMs);
  });
}

/** 经 WS 中继发送协助事件（未连接时静默；连接中则排队到 open 后由宿主重发不现实，直接丢帧可接受） */
export function wsSendAssist(msg: CctvAssistMessage, targetId?: string): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    logWs({ ev: 'send-skip', reason: 'not-open', kind: msg.kind });
    return;
  }
  try {
    ws.send(
      JSON.stringify({
        type: 'assist',
        fromId: myAssistId,
        room: wsRoom,
        // 定向路由：指定目标客户端（按桌号查得的桌主优先）；未指定时退回房间广播
        ...(targetId ? { targetId } : {}),
        kind: msg.kind,
        nx: msg.nx,
        ny: msg.ny,
        // 操作 id 原样透传：注入端回执时带回，宿主据此配对
        ...(msg.id ? { id: msg.id } : {}),
        ...(msg.kind === 'wheel' ? { deltaY: Number((msg as { deltaY?: number }).deltaY) || 0 } : {}),
      })
    );
    logWs({ ev: 'send', kind: msg.kind, room: wsRoom, ...(msg.id ? { id: msg.id } : {}) });
  } catch {
    logWs({ ev: 'send-error', kind: msg.kind });
  }
}

/**
 * 经 WS 中继回传一条映射回执（注入端 → 源宿主）。
 * 定向：targetId = 源宿主的 assist id（assist 帧已携带，回执原样带回）。
 * 中继未启动时静默（同页/同浏览器通道仍可完成回执）。
 */
export function wsSendAck(ack: AssistAck, targetId?: string): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    logWs({ ev: 'ack-send-skip', reason: 'not-open', id: ack.id });
    return;
  }
  try {
    ws.send(
      JSON.stringify({
        type: 'ack',
        fromId: myAssistId,
        room: wsRoom,
        ...(targetId ? { targetId } : {}),
        id: ack.id,
        kind: ack.kind,
        ok: ack.ok,
        hit: ack.hit,
        ...(ack.label ? { label: ack.label } : {}),
        changed: ack.changed,
        via: ack.via,
        costMs: ack.costMs,
        t: ack.t,
        ...(ack.settle ? { settle: true } : {}),
      })
    );
    logWs({ ev: 'ack-send', id: ack.id, kind: ack.kind, via: ack.via });
  } catch {
    logWs({ ev: 'ack-send-error', id: ack.id });
  }
}


/** 协助通道诊断状态（CCTV 浮层显示用） */
export function getAssistChannelStatus(): {
  bridge: boolean;
  ws: 'open' | 'connecting' | 'closed';
  bc: boolean;
  lastEvents: unknown[];
} {
  let wsState: 'open' | 'connecting' | 'closed' = 'closed';
  if (ws) {
    wsState = ws.readyState === WebSocket.OPEN ? 'open' : ws.readyState === WebSocket.CONNECTING ? 'connecting' : 'closed';
  }
  return {
    bridge: typeof window !== 'undefined' && (window as unknown as { __cctvBridgeInstalled?: boolean }).__cctvBridgeInstalled === true,
    ws: wsState,
    bc: typeof BroadcastChannel !== 'undefined' && assistChannel !== null,
    lastEvents: (typeof window !== 'undefined'
      ? ((window as unknown as { __cctvAssistLog?: unknown[] }).__cctvAssistLog || [])
      : []
    ).slice(-3),
  };
}
