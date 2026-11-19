/**
 * 桌台共享购物车云同步 (Table Cart Sync) — 2026-10-05
 * ---------------------------------------------------------------------------
 * 问题（用户实测，2026-10-05 04:06）：
 *   手机 A 创建桌台 A1 并加购 → 手机 B 绑定 A1 → B 拿不到 A1 已加购的内容。
 *   根因：购物车本体是 App 内纯本地 state，桌台会话体系只同步
 *   成员/授权/摘要（participants[].cartSummary），购物车内容从不落共享层。
 *
 * 方案：
 *   云集合 obsidian_table_carts，以 sessionId 为文档主键，整车 last-write-wins：
 *   · 上行：本地 cart 变更 → 防抖后 set() 上云（App 层负责防抖）
 *   · 下行：会话建立时拉一次 + 会话期间轮询；远端 hash ≠ 本地 hash → 应用
 *   · 回环防护：push 成功后记录 lastPushedHash；pull 时发现自己刚推的版本
 *     （hash 相同）直接跳过，不回调应用
 *   · 降级：云端不可用/未登录 → 静默跳过（返回 null），本地行为完全不变，
 *     遵循 realtimeBootstrap 同款「不阻塞界面」铁律
 *
 * 为什么不走 reactiveSyncBus 信封总线：
 *   该总线每条 publish 落一条信封（接手时已积压 82,988 条），购物车是
 *   高频小变更，直接轮询专用集合更实时、更省、且不加剧信封积压。
 */

import { CartItem } from '../types';
import { callTableLinkRaw } from './tableSessionCloud';
import { reactiveSyncBus } from './reactiveSyncBus';
import { bumpCartRev } from './tableStatusCloud';
import { publishCartHot } from './tablePushCloud';

/**
 * 购物车文档复用 obsidian_table_sessions 集合（kind='table_cart'，docId 由
 * 云函数按 sessionId+kind 定位）。**写必须走云函数**（admin 权限）：匿名直连
 * 写该集合被安全规则拒绝（实测 'Permission denied by security rules'）。
 * 读保留直连兜底（读权限开放）。
 */
export const TCB_COLLECTION_TABLE_CARTS = 'obsidian_table_sessions';
export const TABLE_CART_KIND = 'table_cart';

interface TableCartDoc {
  items: CartItem[];
  updatedAt: string;
  updatedBy: string;
  updatedByName?: string;
}

export interface RemoteTableCart {
  items: CartItem[];
  updatedAt: string;
  updatedByName?: string;
  /** 内容指纹（与本地 hashCart 同源），调用方用于比对是否需要应用 */
  hash: string;
}

// -------------------------------------------------------------
// 内容指纹（稳定序列化：键序无关）
// -------------------------------------------------------------

/** 稳定字符串化（对象键递归排序），保证 A/B 两端对同一内容产出同一 hash */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** 购物车内容指纹：仅取影响语义的字段（菜品/数量/选项/变体/价格/加购人） */
export function hashCart(items: CartItem[]): string {
  const slim = (items || []).map((i) => ({
    id: i.cartItemId,
    q: i.quantity,
    p: i.calculatedPrice,
    o: i.selectedOptions || {},
    v: i.selectedVariant?.id || null,
    pid: i.participantId || null,
    d: i.dish?.id || null
  }));
  return stableStringify(slim);
}

// -------------------------------------------------------------
// 操作者头像 & 多人合并（桌台共享购物车收口）
// -------------------------------------------------------------

/** 固定 8 组动物 emoji，由 participantId 稳定哈希取其一（同人同头像） */
const CART_AVATAR_POOL = ['🐻', '🦊', '🐼', '🐯', '🦁', '🐨', '🐺', '🐸'];

/**
 * 由 participantId 生成稳定的操作者头像 emoji。
 * 纯本地确定性（FNV 风格哈希），不依赖云端，浏览器端两端一致。
 */
export function avatarForId(id: string): string {
  if (!id) return CART_AVATAR_POOL[0];
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return CART_AVATAR_POOL[(h >>> 0) % CART_AVATAR_POOL.length];
}

// -------------------------------------------------------------
// 删除墓碑（2026-10-09）：根治「A 删菜 → B 端残留 → B 整车回推 → 复活」
// -------------------------------------------------------------
// mergeCartItems 的「并集」语义天然无法表达删除——云端只有 items 列表，
// 分不清「被删了」还是「还没同步」。墓碑给每个被删的 cartItemId 留一条
// 死亡记录，随购物车上云；合并前凡进了墓碑的条目一律过滤。
//   生成：① App 层购物车变更时对账（recordLocalDeletions，删除即刻生效）；
//         ② pushTableCart 内自动 diff 兜底（防删除入口遗漏）。
//   传播：随 upsertCart 上云 / pullCart 下行 / TABLE_CART_HOT 广播。
//   复活：确定性 cartItemId（菜品-变体-选项）删后重加会撞旧墓碑 →
//         条目 updatedAt 比墓碑新即视为「重新加购」，放行 + 解除墓碑；
//         显式重加另发 tombstoneClears 让云端摘除（免疫两端时钟偏差）。
//   裁剪：>24h 或总数>300 自动丢弃最老的，防止无限膨胀。
// -------------------------------------------------------------

export interface CartTombstone {
  /** 死亡时间（ISO）。缺省视为无效墓碑（合并时不过滤）——防御畸形数据 */
  deletedAt?: string;
  deletedBy?: string;
}

type TombstoneMap = Record<string, CartTombstone>;

const TOMBSTONE_MAX = 300;
const TOMBSTONE_TTL_MS = 24 * 60 * 60 * 1000;

let tombstoneMap: TombstoneMap = {};
/** 显式复活（重新加购）待上云摘除的墓碑 id，push 成功后清空 */
const pendingTombstoneClears = new Set<string>();

/** 剔除超时/超量墓碑（最老先出） */
function pruneTombstones(): void {
  const now = Date.now();
  const entries = Object.entries(tombstoneMap).filter(([, t]) => {
    const at = Date.parse(t.deletedAt || '');
    return !(Number.isFinite(at) && now - at > TOMBSTONE_TTL_MS);
  });
  if (entries.length > TOMBSTONE_MAX) {
    entries.sort((a, b) => String(b[1].deletedAt || '').localeCompare(String(a[1].deletedAt || '')));
    entries.length = TOMBSTONE_MAX;
  }
  const next: TombstoneMap = {};
  for (const [id, t] of entries) next[id] = t;
  tombstoneMap = next;
}

/** 合并远端墓碑（pull / 热通道下行时调用；已有条目不覆盖，保留更早的死亡时间）。
 *  clears：远端显式复活（重新加购）摘除的墓碑 id，本端同步摘除。 */
export function recordRemoteTombstones(remote?: TombstoneMap | null, clears?: string[] | null): void {
  if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return;
  let changed = false;
  for (const [id, t] of Object.entries(remote)) {
    if (!id || !t || typeof t !== 'object') continue;
    if (!tombstoneMap[id]) {
      tombstoneMap[id] = { deletedAt: String((t as CartTombstone).deletedAt || ''), deletedBy: String((t as CartTombstone).deletedBy || '') };
      changed = true;
    }
  }
  if (Array.isArray(clears) && clears.length > 0) {
    for (const id of clears) {
      if (id && tombstoneMap[id]) {
        delete tombstoneMap[id];
        changed = true;
      }
    }
  }
  if (changed) pruneTombstones();
}

/** 显式复活：重新加购确定性 id 时调用，本地摘墓碑 + 登记待云端摘除 */
export function clearTombstones(ids: string[]): void {
  for (const id of ids) {
    if (!id) continue;
    if (tombstoneMap[id]) {
      delete tombstoneMap[id];
      pendingTombstoneClears.add(id);
    }
  }
}

/**
 * 本地删除对账：prev 有、next 没有的条目即刻记墓碑（删除入口零侵入——
 * 不需要改任何删除按钮，App 层购物车一变化就到这里对账）。
 * 两个保护：已进墓碑的跳过（防重复记时）；ownerLeft 条目跳过（「人走菜留」
 * 是保留语义，退桌清本地购物车绝不能误记成删除）。
 */
export function recordLocalDeletions(prev: CartItem[], next: CartItem[], by: string): void {
  if (!prev || prev.length === 0) return;
  const nextIds = new Set((next || []).map((i) => i.cartItemId));
  let changed = false;
  for (const item of prev) {
    const id = item?.cartItemId;
    if (!id || nextIds.has(id) || tombstoneMap[id] || item.ownerLeft) continue;
    tombstoneMap[id] = { deletedAt: new Date().toISOString(), deletedBy: by || 'unknown' };
    changed = true;
  }
  if (changed) pruneTombstones();
}

/** 推送兜底 diff：上次已推内容 vs 本次内容，消失的条目补记墓碑 */
function diffTombstones(prev: CartItem[] | null, next: CartItem[], by: string): TombstoneMap {
  if (!prev || prev.length === 0) return {};
  const nextIds = new Set((next || []).map((i) => i.cartItemId));
  const out: TombstoneMap = {};
  for (const item of prev) {
    const id = item?.cartItemId;
    if (!id || nextIds.has(id) || tombstoneMap[id] || item.ownerLeft) continue;
    out[id] = { deletedAt: new Date().toISOString(), deletedBy: by || 'unknown' };
  }
  return out;
}

/** 合并语义（merge 用）：墓碑命中且条目不比墓碑新 → 视为已删除 */
function isTombstoned(item: CartItem): boolean {
  const t = item?.cartItemId ? tombstoneMap[item.cartItemId] : undefined;
  if (!t) return false;
  // 复活规则：条目 updatedAt 晚于死亡时间 = 删除后重新加购，放行
  return String(item.updatedAt || '') <= String(t.deletedAt || '');
}

/**
 * 多人合并（收口核心）：按 cartItemId 合并本地与远端购物车，而非整包覆盖。
 * 语义：
 *   · 墓碑过滤（2026-10-09）：两侧先剔除已删除条目——这是「删除随之下发」
 *     的实现点，远端退菜从此能让本端减项（旧版并集语义正是复活根源）
 *   · 远端有、本地无   → 纳入（可能本端刚加还没上云，或他人加购已上云）
 *   · 本地有、远端无   → 保留（本端刚加还没上云）
 *   · 两端都有同 id    → updatedAt 新者胜
 *   · ownerLeft/leftAt → 合并时**绝不清除**：任一方为真即保留（退桌任务写入，
 *                        本任务只读取与保留；取新者胜时若该字段存在则保留其存在性）
 *   · cartId 等其它字段 → 随胜者条目原样透传（展示层渐弃，不在此处理）
 */
export function mergeCartItems(local: CartItem[], remote: CartItem[]): CartItem[] {
  const base = local && local.length > 0 ? local.filter((i) => !isTombstoned(i)) : [];
  const remoteAlive = remote && remote.length > 0 ? remote.filter((i) => !isTombstoned(i)) : [];
  if (remoteAlive.length === 0) return base;
  const byId = new Map<string, CartItem>();
  for (const item of base) byId.set(item.cartItemId, item);
  for (const r of remoteAlive) {
    const existing = byId.get(r.cartItemId);
    if (!existing) {
      byId.set(r.cartItemId, r);
      continue;
    }
    // updatedAt 新者胜（严格大于才让远端胜，避免同毫秒抖动互相覆盖）
    const remoteNewer = typeof r.updatedAt === 'string' && r.updatedAt > (existing.updatedAt || '');
    const winner = remoteNewer ? r : existing;
    const merged: CartItem = { ...winner };
    // 已退桌语义保留：任一方标记过 ownerLeft，则保留（取较早的 leftAt）
    if (existing.ownerLeft || r.ownerLeft) {
      merged.ownerLeft = true;
      merged.leftAt = existing.leftAt || r.leftAt;
    }
    byId.set(r.cartItemId, merged);
  }
  return Array.from(byId.values());
}

// -------------------------------------------------------------
// 模块级基线（内存态，防回环 + 防旧版本回写）
// -------------------------------------------------------------

let lastPushedHash: string | null = null;
let lastPushedKey: string | null = null;
let lastPushInFlight = false;
/** 上次成功上云的整车内容——墓碑 diff 的对账基准（比上次少了谁 = 被删了） */
let lastPushedItems: { key: string; items: CartItem[] } | null = null;
/** 最近一次从云端应用（写入本地 state）的内容指纹：本端因「拉到远端」引发的
 *  本地变更不应再原样推回云端（否则 A↔B 互相 Echo，白耗写配额且扰动 updatedAt） */
let lastAppliedRemoteHash: string | null = null;
/** 最近一次 push 被云端拒绝/失败时的本地待推内容（恢复后由下次 push 兜底） */
let lastPendingPush: { key: string; items: CartItem[]; by: string; name?: string } | null = null;

export function getTableCartSyncDiagnostics() {
  return {
    lastPushedHash: lastPushedHash ? lastPushedHash.slice(0, 16) : null,
    lastPushedKey,
    lastPushInFlight,
    hasPendingPush: !!lastPendingPush,
    // 2026-10-09 墓碑：现场排查「删除复活」时可直接看墓碑数与待摘除数
    tombstoneCount: Object.keys(tombstoneMap).length,
    pendingTombstoneClears: pendingTombstoneClears.size
  };
}

// -------------------------------------------------------------
// 云端读写（写走 tableLink 云函数 admin 权限；读走云函数 + 直连兜底）
// -------------------------------------------------------------

/**
 * 拉取指定会话的云端共享购物车。
 * 返回 null 的情形（调用方一律视为「无事发生」）：
 *   云端不可用 / 未登录 / 无文档 / 拉到的内容就是自己刚推的（hash 相同）
 */
export async function pullLatestTableCart(sessionId: string): Promise<RemoteTableCart | null> {
  if (!sessionId) return null;
  const res = await callTableLinkRaw<{ code?: number; data?: { items?: unknown; updatedAt?: string; updatedByName?: string } }>({
    action: 'pullCart',
    sessionId
  });
  if (res && res.code === 0 && res.data && Array.isArray(res.data.items)) {
    const items = res.data.items as CartItem[];
    // 下行墓碑并入本地（合并时据以过滤，远端删除才能让本端减项）
    recordRemoteTombstones((res.data as { tombstones?: TombstoneMap }).tombstones);
    const hash = hashCart(items);
    // 回环防护：这个版本就是本端刚推上去的 → 不需要应用
    if (lastPushedKey === sessionId && lastPushedHash === hash) return null;
    lastAppliedRemoteHash = hash;
    return {
      items,
      updatedAt: String(res.data.updatedAt || ''),
      updatedByName: res.data.updatedByName || undefined,
      hash
    };
  }
  // 云端无购物车 / 请求失败 → 静默视为「无事发生」（契约：返回 null）
  return null;
}

/**
 * 将本地购物车推上云（经 tableLink 云函数 admin 权限代写）。
 * 串行化：上一笔还在飞时只更新待推内容，由飞行结束后补推。
 */
export async function pushTableCart(
  sessionId: string,
  items: CartItem[],
  meta: { updatedBy: string; updatedByName?: string; tableCode?: string }
): Promise<{ ok: boolean; message: string }> {
  if (!sessionId) return { ok: false, message: '无会话' };
  // 墓碑兜底 diff：上次已推 vs 本次，消失的条目补记（App 层 recordLocalDeletions 为主通道）
  const diffed = diffTombstones(
    lastPushedItems && lastPushedItems.key === sessionId ? lastPushedItems.items : null,
    items,
    meta.updatedBy
  );
  if (Object.keys(diffed).length > 0) {
    for (const [id, t] of Object.entries(diffed)) tombstoneMap[id] = t;
    pruneTombstones();
  }
  // 全量墓碑随车上云（服务端做并集），显式复活清单让云端摘除
  const tombstones: TombstoneMap = { ...tombstoneMap };
  const tombstoneClears = Array.from(pendingTombstoneClears);
  const hash = hashCart(items);
  // 内容没变就不推（同一内容反复写没有意义，还会扰动 updatedAt）
  if (lastPushedKey === sessionId && lastPushedHash === hash) {
    return { ok: true, message: '内容未变化，跳过' };
  }
  // 这份内容就是刚从云端应用来的（远端驱动）→ 原样推回纯属 Echo，跳过
  if (lastPushedKey === sessionId && lastAppliedRemoteHash === hash) {
    return { ok: true, message: '远端驱动变更，无需回推' };
  }
  if (lastPushInFlight) {
    lastPendingPush = { key: sessionId, items, by: meta.updatedBy, name: meta.updatedByName };
    return { ok: true, message: '已有推送在途，登记待推' };
  }
  lastPushInFlight = true;
  try {
    const res = await callTableLinkRaw<{
      code?: number;
      message?: string;
      cartRev?: number;
      data?: { items?: CartItem[]; tombstones?: Record<string, { deletedAt?: string; deletedBy?: string }> };
    }>({
      action: 'upsertCart',
      sessionId,
      items,
      tombstones,
      tombstoneClears,
      updatedBy: meta.updatedBy,
      updatedByName: meta.updatedByName,
      tableCode: meta.tableCode
    });
    // 【2026-10-10 乐观锁 CAS】409 = 同桌并发窗口内有人先写（cart_rev 不匹配）。
    // 服务端已随 409 返回云端最新车：拉并合并本地变更后重推，最多 2 轮；
    // 仍冲突则如实回报，由界面提示（用户方案：版本号冲突提示刷新）。
    if (res && res.code === 409) {
      lastPushInFlight = false;
      const serverItems = res.data && Array.isArray(res.data.items) ? (res.data.items as CartItem[]) : [];
      const merged = mergeCartItems(items, serverItems);
      const retry = await pushTableCart(sessionId, merged, meta);
      return retry.ok ? { ok: true, message: '并发合并后重推成功' } : { ok: false, message: '同桌并发变更，请重试' };
    }
    if (res && res.code === 0) {
      lastPushedHash = hash;
      lastPushedKey = sessionId;
      lastPushedItems = { key: sessionId, items };
      pendingTombstoneClears.clear();
      lastPendingPush = null;
      // 热通道（2026-10-08）：携带全量条目广播同桌，接收端免拉直用（毫秒级）。
      // 失败静默 —— ③ 15s 轮询 + ④ watch 轮询始终兜底。
      try {
        reactiveSyncBus.publish('TABLE_CART_HOT', {
          sessionId,
          items,
          hash,
          tombstones,
          tombstoneClears,
          updatedBy: meta.updatedBy,
          updatedByName: meta.updatedByName,
          at: new Date().toISOString()
        });
      } catch {
        /* 热通道异常不阻塞主链路 */
      }
      // 【2026-10-09 阶段一】推进云端「购物车变更信号位」——同桌各端下一轮轮询
      // 只要比对这一个版本号就知道购物车变了，无需每轮整车拉取（省额度）。
      // 失败静默：信号位是加速手段，不是数据本身。
      // 【2026-10-10 CAS 路径】服务端 bump_cart_rev 已原子推进 → 跳过（防读-加-写竞态 + 双重自增）
      if (meta.tableCode && typeof (res as { cartRev?: number }).cartRev !== 'number') bumpCartRev(meta.tableCode);
      // 【2026-10-09 跨设备推送】成功即经自建 WS 网关扇出整包（items+墓碑），
      // 同桌各端毫秒级直用；失败静默，轮询兜底。fire-and-forget。
      void publishCartHot({
        sessionId,
        items,
        tableCode: meta.tableCode,
        hash,
        tombstones,
        tombstoneClears,
        updatedBy: meta.updatedBy,
        updatedByName: meta.updatedByName,
        at: new Date().toISOString()
      });
      return { ok: true, message: '已上云' };
    }
    lastPendingPush = { key: sessionId, items, by: meta.updatedBy, name: meta.updatedByName };
    return { ok: false, message: (res as any)?.message || '上云失败' };
  } catch (err: any) {
    lastPendingPush = { key: sessionId, items, by: meta.updatedBy, name: meta.updatedByName };
    return { ok: false, message: err?.message || '上云失败' };
  } finally {
    lastPushInFlight = false;
    // 飞行期间又产生了新变更 → 立即补推（fire-and-forget，递归深度恒为 1）
    if (lastPendingPush && lastPendingPush.key === sessionId) {
      const pending = lastPendingPush;
      lastPendingPush = null;
      if (hashCart(pending.items) !== lastPushedHash) {
        void pushTableCart(sessionId, pending.items, {
          updatedBy: pending.by,
          updatedByName: pending.name
        });
      }
    }
  }
}

/** 测试/换会话时清空内存基线（避免跨会话串味） */
export function resetTableCartSyncBaseline(): void {
  lastPushedHash = null;
  lastPushedKey = null;
  lastPushedItems = null;
  lastPendingPush = null;
  lastPushInFlight = false;
  // 墓碑与待摘除清单跨会话保留：cartItemId 全局唯一不会误伤新会话，
  // 待摘除清单是尚未送达云端的服务端操作，丢弃会丢语义
}

/**
 * 退桌·保留模式（2026-10-06）：把该成员在共享购物车中的条目打上 ownerLeft
 * 标记（人走菜留），整车重新上云。App 端 3s 轮询会自动合并应用。
 */
export async function markOwnerLeftInCloud(sessionId: string, participantId: string): Promise<boolean> {
  const remote = await pullLatestTableCart(sessionId);
  if (!remote) return false;
  const nowIso = new Date().toISOString();
  const items = remote.items.map(i =>
    i.participantId === participantId ? { ...i, ownerLeft: true, leftAt: nowIso } : i
  );
  const res = await pushTableCart(sessionId, items, { updatedBy: participantId, updatedByName: 'system-leave' });
  return res.ok;
}

/**
 * 退桌·清空模式（2026-10-06）：把该成员在共享购物车中的条目整体移除后上云。
 */
export async function removeCartItemsByOwnerInCloud(sessionId: string, participantId: string): Promise<boolean> {
  const remote = await pullLatestTableCart(sessionId);
  if (!remote) return false;
  const items = remote.items.filter(i => i.participantId !== participantId);
  const res = await pushTableCart(sessionId, items, { updatedBy: participantId, updatedByName: 'system-leave' });
  return res.ok;
}

/**
 * 商家端退单（2026-10-06）：从共享购物车移除单个条目并上云。
 * 权限：桌主/协管（调用方校验）；App 端 3s 轮询会同步到所有成员端。
 */
export async function removeCartItemInCloud(sessionId: string, cartItemId: string): Promise<boolean> {
  const remote = await pullLatestTableCart(sessionId);
  if (!remote) return false;
  const items = remote.items.filter(i => i.cartItemId !== cartItemId);
  const res = await pushTableCart(sessionId, items, { updatedBy: 'merchant', updatedByName: '商家退单' });
  return res.ok;
}
