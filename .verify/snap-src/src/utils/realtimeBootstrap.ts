/**
 * 跨设备实时通道 —— 运行时接线（C4 / C5 / C6）
 *
 * 为什么需要单独一个 bootstrap 模块：
 *   transportManager / adapters / identityBinding 都是"能力"，不是"行为"。
 *   若不在应用启动时把三者接起来，它们会一直处于待命状态 ——
 *   表现为"代码都在、功能全不生效"，且不会有任何报错。
 *   （同类陷阱：本仓 governance 层的写入钩子必须由 initGovernance() 装载才生效。）
 *
 * 接线内容：
 *   C5 身份绑定  —— 解析 participantId 作为 emittedBy 与跨设备收件人标识
 *   C4 订阅适配  —— 以身份/桌号收窄订阅，避免一店多桌的快照风暴
 *   C6 降级与恢复 —— 降级状态对外可见；恢复后补投上行队列并补交待对账裁决
 *
 * 设计立场：
 *   1. **不阻塞界面**。身份解析与云通道就绪都是异步且可能失败的，
 *      启动流程绝不能 await 它们 —— 降级为 device_local 是合法状态，不是错误。
 *   2. **降级必须可见**。identity mode 与 transport health 都对外暴露，
 *      供商家端探针与顾客端提示使用。静默降级比崩溃更危险。
 */

import { resolveIdentity, getCachedIdentity, clearIdentityCache, type ResolvedIdentity } from './identityBinding';
import { reactiveSyncBus } from './reactiveSyncBus';
import { syncPendingSettlements } from './tableSessionCloud';
import type { LayerHealth } from './transport/transportManager';

export interface RealtimeBootstrapResult {
  identity: ResolvedIdentity;
  /** 传输层是否已按身份重建（false 表示仅有本地总线） */
  transportConfigured: boolean;
}

export interface RealtimeDiagnostics {
  identity: ResolvedIdentity | null;
  /** 身份模式的用户可读描述（降级时为提示文案） */
  identityLabel: string;
  identityHint: string;
  transport: LayerHealth;
  /** 是否处于"降级但仍可用"状态 —— 商家端探针应据此告警 */
  degraded: boolean;
  /** 降级是否源于身份未绑定云端（换设备会丢失成员身份） */
  identityUnbound: boolean;
}

let initialized = false;
let lastResult: RealtimeBootstrapResult | null = null;
let healthTimer: number | null = null;
/** 首触调度已登记（用于幂等守卫覆盖异步阶段，见 attachHealthWatch） */
let healthWatchScheduled = false;
/** 首触延迟 setTimeout 的句柄：dispose 时必须 clearTimeout，否则 init→dispose→init
 *  会泄漏一个「到点后照起 15s 巡检」的孤儿超时（2026-10-02 修复） */
let healthWatchFirstTimer: number | null = null;
let lastDegraded = false;
let reconcileListenerAttached = false;

/** 健康巡检周期：与 transportManager 的恢复周期同量级 */
const DIAGNOSTIC_INTERVAL_MS = 15000;

/**
 * 启动实时通道（幂等）。
 *
 * @param options.force 强制重新解析身份（登录态变化后调用）
 * @param options.enableCloud 是否启用跨设备通道；缺省 true。
 *        无云端环境（纯本地演示 / 单机离线）应显式传 false，避免无谓的重连开销。
 */
export async function initRealtimeTransport(
  options: { force?: boolean; enableCloud?: boolean } = {}
): Promise<RealtimeBootstrapResult> {
  // 【2026-10-08】跨设备总线通道默认**关闭**（由 `!== false` 改为 `=== true`）。
  // 依据（均为本轮实测，非推断）：
  //   · WorkBuddy SDK 无 realtime/watch/subscribe 任何实时订阅能力；
  //   · 云上不存在通用事件表（11 个候选名全部 not found），且客户端无 DDL/exec_sql；
  //   · 旧的 CloudBaseAdapter 打的是**已欠费停服**的腾讯云，实测
  //     health: cloudbase{connected:false, consecutiveFailures:18}、
  //     activeKind:polling、degraded:true、outboxSize:17（只增不减）。
  // 继续启用只会让每个端白跑失败重连、并把事件沉进永不上行的 outbox，
  // 还让界面以为「实时同步中」。跨设备真实交付由 tableRealtime.ts 的
  // 自适应轮询承担；本总线只负责同浏览器 L0 扇出（毫秒级，真实可用）。
  // 待平台开放实时订阅或提供事件表后，把此处改回 true 并注入 WorkBuddy 版
  // CloudChannel 即可恢复 L1，无需改动其它调用点。
  const enableCloud = options.enableCloud === true;

  let identity: ResolvedIdentity;
  try {
    identity = await resolveIdentity({ force: options.force });
  } catch (e: any) {
    // resolveIdentity 内部已兜底，此处仅防御性处理
    console.warn('[RealtimeBootstrap] 身份解析异常，降级为本地总线:', e?.message ?? e);
    clearIdentityCache();
    identity = await resolveIdentity({ force: true });
  }

  let transportConfigured = false;
  try {
    // 以 participantId 作为本端标识：跨设备事件据此判定收件人。
    // 若用随机 id，换设备后 grantedBy 找不到对应参与者，授权链会断裂。
    reactiveSyncBus.configureTransport({
      enableCloud,
      identity: identity.participantId
    });
    transportConfigured = enableCloud;
  } catch (e: any) {
    // 传输层重建失败不应中断应用 —— 退化为仅本地总线
    console.warn('[RealtimeBootstrap] 传输层接线失败，退化为本地总线:', e?.message ?? e);
  }

  lastResult = { identity, transportConfigured };
  initialized = true;

  attachHealthWatch();
  attachRecoveryReconcile();

  if (identity.mode === 'device_local') {
    // 明确告警而非静默：这是"功能看似正常、换设备后成员身份丢失"的根源
    console.warn(
      '[RealtimeBootstrap] 身份未绑定云端（device_local 模式）：',
      identity.degradedReason,
      '｜换设备需重新申请加入本桌。'
    );
  }

  return lastResult;
}

/** 供 UI 判断是否已启动（未启动时不应展示"实时同步中"之类文案） */
export function isRealtimeInitialized(): boolean {
  return initialized;
}

/**
 * 降级状态巡检：
 * 通道连续失败会由 transportManager 自动切到轮询，但**应用层无人知晓**。
 * 这里把状态变化转成一条可被探针与界面消费的事件，让降级"可见"。
 */
function attachHealthWatch(): void {
  // 幂等守卫必须覆盖**整个**调度过程（含首次 setTimeout）。
  // 2026-10-02 踩过的坑：这里原本只有 `if (healthTimer) return;`，而 healthTimer
  // 是在 setTimeout 回调里才赋值 —— 于是 initRealtimeTransport 被调用 3 次时，
  // 守卫在异步回调执行前就通过了，结果起了 3 个 15s 巡检定时器（实测定时器台账
  // `15xxx: 3` 全部指向 realtimeBootstrap.ts:77），同相位叠加成长帧。
  if (healthTimer !== null || healthWatchScheduled) return;
  healthWatchScheduled = true;
  const probe = () => {
    let health: LayerHealth;
    try {
      health = reactiveSyncBus.transportHealth();
    } catch {
      return;
    }
    const degraded = health.degraded || health.activeKind === 'polling';
    if (degraded !== lastDegraded) {
      lastDegraded = degraded;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('obsidian_transport_degraded', {
            detail: { degraded, activeKind: health.activeKind, outboxSize: health.outboxSize }
          })
        );
      }
      if (degraded) {
        console.warn(
          `[RealtimeBootstrap] 实时通道降级（active=${health.activeKind}，待发队列 ${health.outboxSize} 条）`
        );
      } else {
        console.log('[RealtimeBootstrap] 实时通道已恢复正常');
      }
    }
  };

  // 性能（2026-10-02 实测）：本页另有 3 个 15s 周期任务（syncEngine 心跳 /
  // UserJourneyTracker 空闲巡检 / AutomatedSentinelEngine 自治循环），
  // 它们挂载时刻几乎相同 ⇒ 同一毫秒触发、叠加成长帧。
  // 周期不变，只把首次触发推迟 1.9s，让四个任务在时间轴上摊开。
  const FIRST_DELAY_MS = 1900;
  // 句柄必须存下：dispose 时 clearTimeout，否则 init→dispose→init 会留下
  // 「到点照起巡检」的孤儿超时（泄露第二个 15s interval）
  healthWatchFirstTimer = window.setTimeout(() => {
    healthWatchFirstTimer = null;
    probe();
    healthTimer = window.setInterval(probe, DIAGNOSTIC_INTERVAL_MS);
  }, FIRST_DELAY_MS);
}

/**
 * 恢复后对账：
 * 降级期间本地 CAS 产生的裁决必须补交服务端，
 * 否则"恢复后服务端权威状态"与"本地已生效状态"会长期分叉。
 * 这类分叉不会自愈，必须在通道恢复时主动收敛。
 */
function attachRecoveryReconcile(): void {
  if (reconcileListenerAttached || typeof window === 'undefined') return;
  reconcileListenerAttached = true;

  window.addEventListener('obsidian_transport_degraded', ((e: CustomEvent) => {
    if (e?.detail?.degraded) return; // 仅在恢复时触发对账
    void (async () => {
      try {
        await reactiveSyncBus.flushOutbox();
        const res = await syncPendingSettlements();
        if (res.attempted > 0) {
          console.log(
            `[RealtimeBootstrap] 通道恢复，待对账裁决补交完成：尝试 ${res.attempted}，确认 ${res.confirmed}，冲突 ${res.conflicted}`
          );
        }
      } catch (err: any) {
        console.warn('[RealtimeBootstrap] 恢复对账失败（将在下次恢复时重试）:', err?.message ?? err);
      }
    })();
  }) as EventListener);
}

/**
 * 商家端探针与诊断面板的读数入口。
 * 返回的是**真实**状态，不是占位值 —— 界面不得在此之上编造健康度。
 */
/**
 * ⚠️【未接线 · UNWIRED】截至 2026-10-09，**全项目无任何组件引用本函数**
 * （grep `getRealtimeDiagnostics` 仅命中本文件定义处；App.tsx 只 import 了
 * initRealtimeTransport）。它目前是死代码，故当前界面不会显示任何身份/降级文案。
 *
 * 若将来有诊断面板要接上，**必须连同下面两个文案函数一起评审**：
 * 改造后顾客身份恒为 device_local 且那是**设计选择而非故障**，
 * 文案不得再写「云登录不可用（原因）」，degraded 也不得因身份模式而为真。
 */
export function getRealtimeDiagnostics(): RealtimeDiagnostics {
  const identity = getCachedIdentity();
  let transport: LayerHealth;
  try {
    transport = reactiveSyncBus.transportHealth();
  } catch {
    transport = {
      broadcast: null,
      cloudbase: null,
      polling: null,
      activeKind: 'memory',
      degraded: true,
      outboxSize: 0,
      seenCount: 0
    };
  }

  // 【2026-10-09 设备身份隔离改造 · 阶段一】device_local 不再是「降级」。
  // 改造后顾客侧身份只有 device_local 一种（跨浏览器识别已列为非目标），
  // 若仍以 `mode === 'device_local'` 判定 unbound，则 degraded 会**恒为 true** ——
  // 将来任何接上本诊断的函数都会永久显示降级文案（§8 定时炸弹）。
  // 现改为只反映「身份尚未解析出来」这一瞬时状态。
  const identityUnbound = !identity;
  const degraded = transport.degraded || transport.activeKind === 'polling' || identityUnbound;

  return {
    identity,
    identityLabel: describeIdentity(identity),
    identityHint: describeIdentityHint(identity),
    transport,
    degraded,
    identityUnbound
  };
}

/** ⚠️ 未接线（见 getRealtimeDiagnostics 上方注释）：文案已按新身份模型改写 */
function describeIdentity(identity: ResolvedIdentity | null): string {
  if (!identity) return '身份未解析';
  return identity.mode === 'cloud_bound' ? '云端已绑定' : '本机身份已锁定';
}

/** ⚠️ 未接线（见 getRealtimeDiagnostics 上方注释）：文案已按新身份模型改写 */
function describeIdentityHint(identity: ResolvedIdentity | null): string {
  if (!identity) return '正在解析身份…';
  if (identity.mode === 'cloud_bound') {
    return '换设备登录同一账号仍可保持本桌成员身份';
  }
  // 2026-10-09：device_local 是正常且唯一的模式（唯一性由写一次即锁的随机 UUID 保证），
  // 不再是「云登录不可用」的降级态，故不再拼接 degradedReason。
  return '本机身份已锁定（同型号设备互不相同），换设备请重新扫码入座';
}

/** 释放：测试与登出时使用 */
export function disposeRealtimeTransport(): void {
  if (healthTimer) {
    clearInterval(healthTimer);
    healthTimer = null;
  }
  // 首触延迟超时也要清：否则 dispose 后它到点仍会起一个新的 15s 巡检（孤儿定时器）
  if (healthWatchFirstTimer !== null) {
    clearTimeout(healthWatchFirstTimer);
    healthWatchFirstTimer = null;
  }
  healthWatchScheduled = false;
  initialized = false;
  lastResult = null;
  lastDegraded = false;
}
