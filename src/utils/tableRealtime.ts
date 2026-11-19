/**
 * 桌台会话变更感知（2026-10-06 迁移 WorkBuddy 后重构；2026-10-08 真跨设备改造）
 * ----------------------------------------------------------------------------
 * 【能力边界（2026-10-08 实测确认，决定了本模块的形态）】
 *   · WorkBuddy SDK 为 supabase-js 风格 PostgREST 客户端（from/rpc），**无 realtime /
 *     watch / subscribe 任何实时订阅能力**（SDK 类型定义中检索 realtime|watch|
 *     subscribe|channel 零命中）；
 *   · 云上**不存在**通用事件表（reactive_events / app_events / kv_store 等 11 个候选
 *     全部 "Could not find the table"），且客户端**无 DDL / exec_sql RPC**（4 个候选
 *     函数全部 not found）。
 *   ⇒ **跨设备热通道无法用「事件表 + 订阅」实现**，唯一可行传输是**对既有业务表轮询**。
 *   因此本模块就是跨设备热通道本体；「秒级」由下面的双档节奏兑现，而非伪称实时。
 *
 * 【2026-10-08 改造：双档轮询 + 真值入总线】
 *   改造前：**单一 8s tick，每 tick 两次查询**（table_sessions 会话 + table_carts 购物车），
 *   实测跨设备免刷新时延 A→B 5000ms / B→A 6000ms —— 且**接收端也是 8s**，
 *   所以「谁被动谁慢」，时延由接收端的 8s 决定。
 *   改造后（关键：把被感知最快的那条链单独提速）：
 *     ① **购物车档 3s**（`CART_INTERVAL_MS`）：购物车是用户真正会喊「不同步」的对象，
 *        每 tick 必查，接收端最长 3s 即跟上（实测目标 1.5–3s）；
 *     ② **会话档 8s**（`SESSION_INTERVAL_MS`）：成员增减/状态流转频率低得多，
 *        单独降频复用会话行（sid 缓存），把省下的调用额度让给购物车档；
 *     ③ **一次拉取两用**：pullCart 的结果既算指纹又直接作为总线载荷，
 *        不再「只算指纹、随后再拉一次」；
 *     ④ **真值经总线分发**：检测到远端变化即 `publish('TABLE_CART_HOT', {items,hash})`，
 *        同页订阅者与同浏览器其它标签页走**同一条**合并路径。
 *
 * 【成本对照（单端，24h）】每档一次查询计一次调用
 *     改造前：2 次 / 8s  = 21,600 次/天
 *     改造后：1 次 / 3s + 1 次 / 8s ≈ 39,600 次/天（约 1.8×）
 *   若需回到原额度，把 `CART_INTERVAL_MS` 调回 8000 即可（代码其它部分无需改动）；
 *   两个常量是本模块唯一的成本旋钮，改动前请先看 10-06 那次套餐烧穿的教训。
 *
 * 配对通道：同浏览器毫秒级由 reactiveSyncBus L0 BroadcastChannel 承担；
 * 跨设备由本模块承担。二者合并语义一致（mergeCartItems 按 cartItemId 幂等）。
 * 语义边界（既有设计，非本次引入）：mergeCartItems 只做「并集 + 新者胜」，
 * **删项/清空不随之下发** —— 即远端退菜不会让本端减项。
 */
import { pullAndReconcileSessions } from './tableSessionCloud';
import { invalidateOpenTablesCache } from './tableOccupancy';
import { callTableLinkRaw } from './tableSessionCloud';
import { hashCart } from './tableCartSync';
import { reactiveSyncBus } from './reactiveSyncBus';
import { isPushConnected, onTableBell } from './tablePushCloud';
import type { CartItem } from '../types';

/** 购物车档：2026-10-09 用户裁决改**常驻 1s**（点击后 1 秒内必达）。
 *  仅在堂食会话绑定期间运行，一顿饭约 3,600 次/端；退出桌台即停。
 *  历史：3s 档（跨设备时延 1.5–3s）曾因「观感不同步」被裁决提速；
 *  若需回退省额度，把本值调回 3000 即可（其余代码无需改动）。 */
const CART_INTERVAL_MS = 1000;
/** 会话档：成员增减/状态流转，固定 8s（与改造前一致，不额外增支） */
const SESSION_INTERVAL_MS = 8000;

/**
 * 【2026-10-09 秒级感知】自适应节奏 —— 爆发 / 常态 / 极速
 *
 * 背景（用户真机实测）：A（手机）加菜后，B（电脑）要很久才显示。查云端确认数据
 * 早已上云且 B 已在成员名单里 —— 所以不是同步断链，是**拉取节奏**的观感问题。
 *
 * 平台无 watch/订阅/事件表，跨设备只能轮询，于是「多久看到」完全由间隔决定。
 * 固定 3s 意味着任何变化平均要等 1.5s、最坏 3s 才被发现。改为：
 *
 *   常态      3s      —— 便宜的兜底
 *   爆发      1s × 6  —— 一旦检出变化，连追 6 轮把后续连续变更（同桌连续加菜）都吃掉
 *   极速      1s      —— ?fastsync=1 常驻 1s，仅验收/演示时用，非常态
 *
 * 成本：常态不变；只有真的在变时才付 1s 的代价（6 轮共 6 次），
 * 稳态同桌聊天看菜单的场景与改造前完全一致 —— 额度只花在「有变化」的时刻。
 */
const BURST_INTERVAL_MS = 1000;
const BURST_ROUNDS = 6;
const FASTSYNC_INTERVAL_MS = 1000;
/** 【2026-10-09 推送时代】MQTT 推送通道健康时，轮询退居兜底档（省额度 ~87%）；
 *  通道断开自动回 1s 高频档，用户无感。 */
const PUSH_HEALTHY_FALLBACK_MS = 8000;

let pollTimer: ReturnType<typeof setTimeout> | null = null;
let watchedTableCode: string | null = null;
/** 爆发窗口剩余轮数（>0 表示处于「刚检出变化、加急追赶」状态） */
let burstRoundsLeft = 0;
/** 上一轮仍在飞：防止 visibilitychange 与定时器叠加造成并发查询 */
let tickInFlight = false;
/** ?fastsync=1 —— 常驻 1s 极速档（验收/演示用，非常态） */
let fastSync = false;
/** 回到前台立即补拉的监听器句柄 */
let visibilityHandler: (() => void) | null = null;

/** 上次综合指纹（会话档指纹 + 购物车档指纹） */
let lastFingerprint = '';
/** 会话档指纹（会话档降频后需在两次查询之间保持） */
let lastDocFingerprint = '';
/** 缓存的会话 id（会话档降频时购物车档仍需要它） */
let cachedSessionId = '';
/** 上次会话档查询时刻 */
let lastSessionPollAt = 0;

export function getTableWatchDiagnostics(): {
  tableCode: string | null;
  cartIntervalMs: number;
  sessionIntervalMs: number;
  cachedSessionId: string;
  lastFingerprint: string;
  burstRoundsLeft: number;
  fastSync: boolean;
} {
  return {
    tableCode: watchedTableCode,
    cartIntervalMs: CART_INTERVAL_MS,
    sessionIntervalMs: SESSION_INTERVAL_MS,
    cachedSessionId,
    lastFingerprint,
    // 2026-10-09 秒级感知：供 ?urdump 现场判断当前档位
    burstRoundsLeft,
    fastSync
  };
}

/** 会话档：查本桌未关闭会话，产出会话指纹并刷新 sid 缓存 */
async function pollSessionDoc(code: string): Promise<void> {
  const { wbDb } = await import('./wbCloud');
  const { data, error } = await wbDb
    .from('table_sessions')
    .select('*')
    .eq('table_code', code)
    .neq('status', 'closed')
    .order('opened_at', { ascending: false })
    .limit(5);
  if (error) return;
  const rows = (data || []) as Array<Record<string, unknown>>;
  lastDocFingerprint = rows
    .map((r) => {
      const doc = (r.doc || {}) as Record<string, unknown>;
      const parts = Array.isArray(doc.participants) ? doc.participants.length : 0;
      return [r.session_id, r.status, String(doc.updatedAt || ''), parts].join('|');
    })
    .sort()
    .join('#');
  cachedSessionId = String(rows.find((r) => r.status !== 'closed')?.session_id || '');
}

/**
 * 购物车档：拉本桌云端购物车真值。
 * 购物车是独立云文档（table_carts），**不随会话文档变化** —— 此前（2026-10-08 前）
 * 指纹只看 status/updatedAt/成员数，任何一方改购物车都不触发 onChange，各端只能靠
 * 15s 兜底轮询（观感=「必须刷新才更新」）。现把购物车 hash 并入指纹，并把
 * **条目本体**一并返回供总线分发复用。
 */
async function pollCartTruth(): Promise<{
  fp: string;
  items: CartItem[];
  hash: string;
  tombstones?: Record<string, { deletedAt?: string; deletedBy?: string }>;
}> {
  if (!cachedSessionId) return { fp: 'no-sid', items: [], hash: '' };
  try {
    const r = await callTableLinkRaw<{
      code?: number;
      data?: { items?: CartItem[]; tombstones?: Record<string, { deletedAt?: string; deletedBy?: string }> };
    }>({
      action: 'pullCart',
      sessionId: cachedSessionId
    });
    const items = r && r.code === 0 && r.data && Array.isArray(r.data.items) ? r.data.items : [];
    const hash = hashCart(items);
    return {
      fp: `cart:${items.length}:${hash.slice(0, 12)}`,
      items,
      hash,
      tombstones: r && r.code === 0 && r.data ? r.data.tombstones : undefined
    };
  } catch {
    return { fp: 'cart:err', items: [], hash: '' };
  }
}

export function watchTableSession(tableCode: string, onChange: () => void): void {
  stopTableWatch();
  const code = String(tableCode || '').toUpperCase();
  if (!code) return;
  watchedTableCode = code;
  lastFingerprint = '';
  lastDocFingerprint = '';
  cachedSessionId = '';
  lastSessionPollAt = 0;

  const tick = async () => {
    if (watchedTableCode !== code) return;
    if (tickInFlight) return; // 与「回到前台立即补拉」互斥，避免并发打云
    tickInFlight = true;
    try {
      // ① 会话档（降频，8s）
      if (Date.now() - lastSessionPollAt >= SESSION_INTERVAL_MS || !cachedSessionId) {
        lastSessionPollAt = Date.now();
        await pollSessionDoc(code);
      }
      if (watchedTableCode !== code) return;
      // ② 购物车档（每 tick，3s）
      const cart = await pollCartTruth();
      const fingerprint = lastDocFingerprint + '#' + cart.fp;
      if (fingerprint !== lastFingerprint) {
        const first = lastFingerprint === '';
        lastFingerprint = fingerprint;
        if (!first) {
          // 有实质变化 → 进入爆发窗口：同桌往往是连续加菜，1s 连追 6 轮把变更吃干净
          burstRoundsLeft = BURST_ROUNDS;
          // 有实质变化 → 热对账 + 通知（首次建 watch 不触发，避免启动风暴）
          const sid = cachedSessionId;
          if (sid) {
            void pullAndReconcileSessions([sid]).catch(() => {});
          }
          invalidateOpenTablesCache();
          // 真值经总线分发：同页订阅者 + 同浏览器其它标签页走同一条合并路径。
          // 空车不广播（防覆盖语义与 App 的 ② 守卫一致）；总线异常不影响轮询存活。
          if (sid && cart.items.length > 0) {
            try {
              reactiveSyncBus.publish('TABLE_CART_HOT', {
                sessionId: sid,
                items: cart.items,
                hash: cart.hash,
                // 2026-10-09 墓碑随热通道下行，接收端据以过滤已删条目
                tombstones: cart.tombstones,
                updatedBy: 'cloud-poll',
                updatedByName: '云端增量',
                at: new Date().toISOString()
              });
            } catch {
              /* 静默 */
            }
          }
          try {
            onChange();
          } catch {
            /* 回调异常不影响轮询存活 */
          }
        }
      }
    } catch {
      /* 静默：下一轮继续 */
    } finally {
      tickInFlight = false;
      // setTimeout 链而非 setInterval：便于逐轮调速，也让 stop 能立即生效。
      // 调速优先级：爆发窗口 > 极速档 > 推送健康兜底档(8s) > 常态档(1s)。
      if (watchedTableCode === code) {
        let delay = fastSync ? FASTSYNC_INTERVAL_MS : CART_INTERVAL_MS;
        if (!fastSync && isPushConnected()) delay = PUSH_HEALTHY_FALLBACK_MS;
        if (burstRoundsLeft > 0) {
          delay = BURST_INTERVAL_MS;
          burstRoundsLeft -= 1;
        }
        pollTimer = setTimeout(() => void tick(), delay);
      }
    }
  };

  // 极速档开关：?fastsync=1（验收/演示用）。默认关闭，避免常态烧额度。
  try {
    fastSync =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('fastsync');
  } catch {
    fastSync = false;
  }

  /**
   * 回到前台立即补拉。
   * 浏览器对**后台标签页**的定时器有节流（Chrome 可低至 1 次/分钟），于是「电脑开着
   * 别的窗口、餐车页面在后台」时，3s 轮询实际可能几十秒才跑一次 —— 这正是用户说的
   * 「非常慢或不显示」。切回前台时立刻手动补一轮，不用等下一个定时器。
   */
  visibilityHandler = () => {
    try {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
      if (watchedTableCode !== code) return;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      void tick();
    } catch {
      /* 静默 */
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', visibilityHandler);
  }

  /**
   * 【2026-10-10 铃模式】自建 WS 网关的「铃」：DB 触发器 NOTIFY（事务性，写入
   * 成功才响）经网关按桌广播。收铃 = 有实质变更 → 立即补拉真值（与回前台补拉
   * 同一条互斥路径）。铃丢失/断线由轮询兜底；WS 健康时轮询自动降为 8s 兜底档。
   */
  onTableBell((bellCode) => {
    try {
      if (!bellCode || bellCode !== code || watchedTableCode !== code) return;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      void tick();
    } catch {
      /* 静默 */
    }
  });

  void tick();
}

export function stopTableWatch(): void {
  watchedTableCode = null;
  lastFingerprint = '';
  lastDocFingerprint = '';
  cachedSessionId = '';
  lastSessionPollAt = 0;
  burstRoundsLeft = 0;
  tickInFlight = false;
  if (visibilityHandler && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}
