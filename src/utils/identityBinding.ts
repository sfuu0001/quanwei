/**
 * 顾客身份绑定（C5）
 * ---------------------------------------------------------------------------
 * 【2026-10-09 设备身份隔离改造 · 阶段一】身份模型已收敛为
 *        **本地随机 UUID · 写一次即锁**（spec《设备身份隔离改造需求》§4 阶段一）
 *
 * 身份真源（唯一）：
 *   首次进入  → crypto.randomUUID()（不支持则 getRandomValues 拼 32 位十六进制）
 *              生成 `cust_local_<uuid32>`，写入 localStorage 并**永久锁定**。
 *   之后每次  → 直接读取该锁定值，任何代码（含 autoAuthEngine）不得覆盖。
 *
 * 【为什么必须放弃「确定性哈希」】
 *   改造前 participantId 由 7 个**型号级**信号（分辨率/色深/像素比/CPU 核数/
 *   平台/时区）哈希派生。两台**同型号**手机这些值完全相同 → 哈希必然相等 →
 *   被判定为同一个顾客 → 同桌点餐时购物车合并、结账合并 → **账实不符（钱的问题）**。
 *   更早的随机兜底天然唯一、撞不了，改成确定性哈希后撞车从「理论可能」变成
 *   「同型号必撞」。项目原有的 collectDeviceHardwareDetails()（GPU + Canvas + 音频）
 *   同为型号级，一样会撞，**本次改造不再向它对齐**。
 *   关键认知：**稳定性不靠「算法确定」，靠「写一次即锁」** ——
 *   确定性哈希给不了唯一性；写一次即锁同时给到唯一性与稳定性。
 *
 * 【已排除的方案（勿再尝试）】加更多指纹信号（字体/WebGL 扩展/音频/Canvas）上限仍是
 *   型号级；IP 区分（同门店 WiFi 共用出口）；取 IMEI/IDFA/Android ID（Web 层不开放）；
 *   指望指纹稳定（iOS Safari 主动随机化，同一设备两次访问可能不同值）。
 *
 * 【非目标】不做跨浏览器识别同一台设备（依赖已停服的腾讯云，实际不可用，明确放弃）；
 *   不做反作弊级指纹；不改动 UI。
 *
 * 【阶段一之外】阶段二（服务端签发 seatToken）/ 阶段三（撞车兜底检测与迁移）/
 *   阶段四（席位锚点）待后端接口就绪后再开 —— 本文件已按 §6 预留接口形状。
 *
 * 历史沿革（保留供追溯）：
 *   决策书 §3.3 曾以「由 CloudBase 登录 uid 派生」为权威值；该链路依赖的腾讯云
 *   环境已欠费停服（2026-10-06 迁移至 WorkBuddy），顾客侧不再有云端匿名登录，
 *   故 cloud_bound 模式保留为类型兼容，实际恒为 device_local。
 */

import { hashString } from './deviceFingerprint';

export type IdentityMode = 'cloud_bound' | 'device_local';

export interface ResolvedIdentity {
  participantId: string;
  mode: IdentityMode;
  cloudUid?: string;
  deviceFingerprint: string;
  resolvedAt: string;
  /** 降级原因（用于 UI 明确提示） */
  degradedReason?: string;
}

export interface IdentityProvider {
  /** 返回登录 uid；不可用时给出原因。permanent=true 表示确定不可用（勿重试等待） */
  getUid(): Promise<{ ok: boolean; uid?: string; error?: string; permanent?: boolean }>;
}

const STORAGE_KEY_IDENTITY_CACHE = 'obsidian_participant_identity_v1';
/**
 * 硬件哈希（**诊断信息**，2026-10-09 起**不再参与 participantId 派生**）。
 * 保留原因：既有的云端设备绑定/用户匹配链路（autoAuthEngine）仍在用它，
 * 且它是阶段一迁移旧值的来源。仅作诊断，不得再作为身份真源。
 */
const STORAGE_KEY_HARDWARE_HASH = 'obsidian_hardware_hash';
/** 身份真源（写一次即锁）：存完整 participantId，形如 `cust_local_<uuid32>` */
const STORAGE_KEY_LOCAL_PARTICIPANT_ID = 'obsidian_local_participant_id';
/** 锁定标记："1" 表示身份真源已写入且永不被覆盖 */
const STORAGE_KEY_IDENTITY_LOCKED = 'obsidian_identity_locked';

/** 进程内 device_local 缓存的会话有效期：10 分钟 */
const DEVICE_LOCAL_TTL_MS = 10 * 60 * 1000;
/** 首解析时等待匿名登录完成的重试间隔 */
const UID_RETRY_INTERVAL_MS = 500;
/** 首解析时等待匿名登录完成的最大重试次数（500ms × 20 = 10s） */
const UID_RETRY_MAX = 20;

let injectedProvider: IdentityProvider | null = null;
let cached: ResolvedIdentity | null = null;
/** 进行中的解析 Promise，用于并发去重 */
let inflight: Promise<ResolvedIdentity> | null = null;

export function setIdentityProvider(provider: IdentityProvider | null): void {
  injectedProvider = provider;
}

/**
 * 默认身份提供者（2026-10-09 改为**永不联网**）。
 *
 * 【原实现】惰性接入 CloudBase 匿名登录：
 *   `ensureCloudbaseAuth()` → 成功则 mode='cloud_bound'，participantId 由**云端 uid** 派生。
 *
 * 【为何废除】这是「身份双真源」的另一半，与 obsidian_hardware_hash 双写入者同类的病：
 *   · wbCloud.ts 会注入一个 permanent:true 的短路 provider（WB 一期无匿名登录）；
 *   · 但注入是**模块副作用**，只有当 wbCloud 已被 import 时才生效。
 *   · 注入未及生效时，本函数就会落到真实的腾讯云匿名登录 —— 而该环境**已欠费停服**，
 *     时通时不通；通了就得到 mode='cloud_bound'，pid 由那个 uid 派生。
 * 实测同一台设备在同一台 PC 上先后拿到三个 pid：
 *   cust_local_6pi5epgn（device_local）→ cust_1yps1n21qel38（cloud_bound）
 *   → cust_07oydbe0dzfxl（cloud_bound，**uid 又变了一个**）
 * 后果与身份漂移完全一样：上一轮建立的桌台成员身份对不上 → activeSession=null →
 * tableCartKey=null → **同步轮询整条不启动**（真人观感「A 加菜 B 不刷新」）。
 *
 * 【修法】顾客侧身份收敛为**唯一真源**：设备指纹（device_local）。
 * 这也与已定架构一致（2026-10-06 迁移说明：一期无匿名登录，顾客链路走
 * anon 公开读写表 + 设备指纹身份）。返回 permanent:true 让 doResolve 立即短路，
 * 既不再访问已停服的腾讯云，也不会出现两种身份模式。
 */
function defaultProvider(): IdentityProvider {
  return {
    async getUid() {
      return {
        ok: false,
        permanent: true,
        error: '顾客侧云登录已停用（WorkBuddy 一期无匿名登录），身份以设备指纹为准'
      };
    }
  };
}

// -------------------------------------------------------------
// 稳定短哈希（FNV-1a）
// -------------------------------------------------------------

/**
 * 由 uid 派生 participantId。
 * 不直接使用原始 uid：一是避免把登录 uid 暴露在业务数据与界面里，
 * 二是不同环境（测试/生产）可通过盐值隔离。
 */
export function deriveParticipantId(uid: string, salt = 'obsidian_table'): string {
  let h = 2166136261;
  const input = `${salt}:${uid}`;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const a = (h >>> 0).toString(36).padStart(7, '0');
  let h2 = 2166136261 ^ 0x9e3779b9;
  for (let i = input.length - 1; i >= 0; i -= 1) {
    h2 ^= input.charCodeAt(i);
    h2 = Math.imul(h2, 16777619);
  }
  const b = (h2 >>> 0).toString(36).padStart(7, '0');
  return `cust_${a}${b}`.slice(0, 18);
}

// -------------------------------------------------------------
// 设备指纹（辅助归并）
// -------------------------------------------------------------

/**
 * **诊断用**确定性设备哈希（2026-10-09 起不再参与身份派生）。
 *
 * 【历史】它曾一度被用来修「身份漂移」：当时 obsidian_hardware_hash 有两个互相打架的
 * 写入者（本模块写随机值、autoAuthEngine 写确定性值），同一次加载内互相覆盖，导致
 * 下次加载 participantId 就变 → 云端桌台成员对不上 → activeSession=null →
 * 同步轮询整条不启动。把兜底改成确定性确实压住了漂移，**但引入了更严重的问题**：
 * 哈希输入全是型号级信号，两台同型号设备必然算出同一值 → 被判为同一顾客 →
 * 同桌点餐时购物车/结账合并 → 账实不符。
 *
 * 【现状】漂移的真正解法已改为**写一次即锁**（见 getLocalParticipantId）：
 * 稳定性不来自「算法确定」，而来自「写入一次、此后只读」。
 * 本函数退居诊断，仅供既有云端设备绑定链路与旧值迁移参考。
 *
 * 【为何只用同步廉价信号】collectDeviceHardwareDetails() 内部 await
 * `OfflineAudioContext.startRendering()`，而**隐藏页永不让它 resolve**（实测
 * visibilityState=hidden 时 25s/40s 均不返回）。它绝不可进入身份解析关键路径。
 */
function computeDeterministicFallbackHash(): string {
  try {
    const nav: any = globalThis.navigator ?? {};
    const scr: any = globalThis.screen ?? {};
    let timezone = 'unknown';
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
    } catch {
      /* ignore */
    }
    const core = [
      scr.width,
      scr.height,
      scr.colorDepth,
      globalThis.devicePixelRatio,
      nav.hardwareConcurrency,
      (nav as any).platform,
      timezone
    ].join('@@');
    return `HW-${hashString(core).toUpperCase()}`;
  } catch {
    return 'HW-UNKNOWN';
  }
}

/**
 * 读取（必要时生成）**诊断用**硬件哈希。
 * 自 2026-10-09 起它**不再参与 participantId 派生** —— 唯一性由
 * getLocalParticipantId() 的随机 UUID 负责，本值只用于既有云端设备绑定链路与迁移。
 */
function readHardwareHashDiagnostic(): string {
  try {
    const g: any = globalThis as any;
    const existing = g.localStorage?.getItem(STORAGE_KEY_HARDWARE_HASH);
    if (existing) return existing;
    const generated = computeDeterministicFallbackHash();
    g.localStorage?.setItem(STORAGE_KEY_HARDWARE_HASH, generated);
    return generated;
  } catch {
    return 'HW-UNKNOWN';
  }
}

// -------------------------------------------------------------
// 身份真源（写一次即锁）—— 设备身份隔离改造 · 阶段一
// -------------------------------------------------------------

/**
 * 生成 32 位十六进制随机串。
 * 首选 crypto.randomUUID()（去掉连字符即 32 位）；不可用时退化为
 * crypto.getRandomValues() 拼 32 位十六进制。两者都是密码学随机，
 * 碰撞概率约等于 0（与型号、系统、浏览器无关）。
 */
function generateRandom32Hex(): string {
  try {
    const c = (globalThis as any).crypto;
    if (c && typeof c.randomUUID === 'function') {
      return String(c.randomUUID()).replace(/-/g, '').toLowerCase().slice(0, 32);
    }
    if (c && typeof c.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      c.getRandomValues(bytes);
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    /* 落到最后兜底 */
  }
  // 极端兜底（无 crypto 的陈旧内核）：仍保证格式合法，但随机强度下降
  let s = '';
  for (let i = 0; i < 32; i += 1) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

/** 本地草稿 ID 格式：cust_local_<uuid32>（§6 约定） */
function generateLocalDraftId(): string {
  return `cust_local_${generateRandom32Hex()}`;
}

/**
 * 是否已锁定。锁定 = 身份真源已写入且此后永不被覆盖。
 * 兼容两种认定：显式标记为 "1"，或身份键已存在（旧安装升级场景）。
 */
export function isIdentityLocked(): boolean {
  try {
    const g: any = globalThis as any;
    if (g.localStorage?.getItem(STORAGE_KEY_IDENTITY_LOCKED) === '1') return true;
    return !!g.localStorage?.getItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID);
  } catch {
    return false;
  }
}

/**
 * 【身份真源 · 唯一入口】取本机 participantId：无则生成并锁定，有则直接返回。
 *
 * 写一次即锁的实现要点（修掉历史写入竞态）：
 *   1. **先声明后落值**：先写锁定标记，再回读身份键 —— 若同一浏览器另一标签页
 *      抢先写入（localStorage 在同源同档案内跨标签共享且同步可见），则以先到者为准。
 *   2. 任何后续调用只读不写，autoAuthEngine 亦不得覆盖（见其第 7 步注释）。
 *
 * 旧值迁移（§5「保留旧值迁移逻辑」）：若本机从未写过新键，但存在历史
 * obsidian_hardware_hash，则**沿用其派生结果** cust_local_<hash 小写> 并锁定 ——
 * 这样升级上来的老设备 ID 不变，云端既有桌台成员身份不会因本次改造而失效。
 * 注意：迁移**不修复**已经撞车的两台同型号设备（它们的旧哈希本就相等）；
 * 那属于阶段三「撞车兜底检测」的职责。
 */
export function getLocalParticipantId(): string {
  try {
    const g: any = globalThis as any;
    const ls = g.localStorage;
    if (!ls) return generateLocalDraftId();

    // 1) 已锁定 → 直接返回
    const existing = ls.getItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID);
    if (existing) {
      if (ls.getItem(STORAGE_KEY_IDENTITY_LOCKED) !== '1') ls.setItem(STORAGE_KEY_IDENTITY_LOCKED, '1');
      return existing;
    }

    // 2) 旧值迁移：沿用历史硬件哈希的派生结果，保持老设备身份连续
    const legacyHw = ls.getItem(STORAGE_KEY_HARDWARE_HASH);
    const candidate = legacyHw
      ? `cust_local_${String(legacyHw).replace(/^HW-/, '').toLowerCase()}`
      : generateLocalDraftId();

    // 3) 先声明锁定，再回读；被其它标签页抢先则采纳先到者
    ls.setItem(STORAGE_KEY_IDENTITY_LOCKED, '1');
    const winner = ls.getItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID);
    if (winner) return winner;

    ls.setItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID, candidate);
    return candidate;
  } catch {
    // localStorage 不可用（隐私模式等）：返回进程内稳定的草稿，至少保证本次会话一致
    return generateLocalDraftId();
  }
}

/** 显式授权令牌：调用 resetLocalParticipantId 前必须由调用方主动置位 */
const RESET_AUTHORIZATION_FLAG = '__OBSIDIAN_IDENTITY_RESET_AUTHORIZED__';

/**
 * 【仅测试 / 阶段三撞车纠正】重置身份真源。
 * spec §6 要求「需显式授权」，故此处强制校验授权令牌：调用方必须先把
 * globalThis.__OBSIDIAN_IDENTITY_RESET_AUTHORIZED__ 置为 true，否则抛错。
 * 阶段三的服务端裁决路径落地后，应改由服务端签发的新 ID 驱动本函数。
 */
export function resetLocalParticipantId(): void {
  const g: any = globalThis as any;
  if (g[RESET_AUTHORIZATION_FLAG] !== true) {
    throw new Error(
      'resetLocalParticipantId 需要显式授权：请先置 globalThis.__OBSIDIAN_IDENTITY_RESET_AUTHORIZED__ = true'
    );
  }
  try {
    g.localStorage?.removeItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID);
    g.localStorage?.removeItem(STORAGE_KEY_IDENTITY_LOCKED);
    g.localStorage?.removeItem(STORAGE_KEY_IDENTITY_CACHE);
  } catch {
    /* ignore */
  }
  cached = null;
  inflight = null;
  g[RESET_AUTHORIZATION_FLAG] = false;
}

/**
 * 【阶段四】采纳服务端签发的设备身份。
 *
 * 只能由 `deviceIdentity.ensureDeviceIdentity` 判定 adopted 后调用，且调用方必须
 * 先确认**本端尚未加入任何桌台会话**（一旦已是某桌成员，换 id 会让自己在那桌
 * 变成陌生人 —— 这是本项目历史上反复踩过的身份漂移坑）。
 *
 * 内部复用 resetLocalParticipantId 的授权令牌机制，保证「重置 + 写入」是原子的一次动作。
 */
export function adoptServerDeviceUuid(uuid: string): boolean {
  const g: any = globalThis as any;
  if (!uuid) return false;
  try {
    g[RESET_AUTHORIZATION_FLAG] = true;
    resetLocalParticipantId();
    g.localStorage?.setItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID, uuid);
    g.localStorage?.setItem(STORAGE_KEY_IDENTITY_LOCKED, '1');
    cached = null;
    inflight = null;
    return true;
  } catch {
    cached = null;
    inflight = null;
    return false;
  } finally {
    g[RESET_AUTHORIZATION_FLAG] = false;
  }
}

/** 读取当前已锁定的身份（不触发生成） */
export function peekLocalParticipantId(): string | null {
  try {
    const g: any = globalThis as any;
    return g.localStorage?.getItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID) || null;
  } catch {
    return null;
  }
}

// -------------------------------------------------------------
// 缓存时效判定
// -------------------------------------------------------------

function isDeviceLocalExpired(identity: ResolvedIdentity): boolean {
  const resolvedAtMs = Date.parse(identity.resolvedAt);
  if (Number.isNaN(resolvedAtMs)) return true; // 时间戳异常 → 保守视为过期
  return Date.now() - resolvedAtMs > DEVICE_LOCAL_TTL_MS;
}

/**
 * 返回当前有效的进程内缓存：
 * - cloud_bound：永久有效
 * - device_local：仅在 10 分钟 TTL 内有效，过期返回 null
 */
function validInMemoryCache(): ResolvedIdentity | null {
  if (!cached) return null;
  if (cached.mode === 'cloud_bound') return cached;
  if (cached.mode === 'device_local') return isDeviceLocalExpired(cached) ? null : cached;
  return null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// -------------------------------------------------------------
// 解析
// -------------------------------------------------------------

/**
 * 完整解析流程（仅由 resolveIdentity 在需要新解析时调用）。
 * 首解析会等待匿名登录最多 10 秒；成功走 cloud_bound，超时降级 device_local。
 * 结果写缓存：cloud_bound 同时写进程内 + localStorage；device_local 仅写进程内。
 */
async function doResolve(
  options: { force?: boolean; provider?: IdentityProvider }
): Promise<ResolvedIdentity> {
  const provider = options.provider ?? injectedProvider ?? defaultProvider();

  // ⚠️ 顺序至关重要（2026-10-09 实测踩坑）：
  // 必须先定身份、再读**诊断**哈希。反过来的话，首次加载时
  // readHardwareHashDiagnostic() 会先把确定性 HW 写进 localStorage，
  // 紧接着 getLocalParticipantId() 会把刚写下的诊断值误认成「历史遗留值」而迁移它 ——
  // 于是两台全新同型号设备都得到 cust_local_<同一个型号级哈希>，**验收 1 直接撞车**
  // （实测：档案A/档案B 均得 cust_local_a554a556）。
  const localParticipantId = getLocalParticipantId();
  // 诊断信息：硬件哈希已**不再参与身份派生**（阶段一改造）
  const deviceFingerprint = readHardwareHashDiagnostic();

  // 首解析：等待匿名登录完成（最多 20 次重试 × 500ms = 10s）；
  // provider 返回 permanent=true 时立即短路（WB 模式无云端匿名登录）
  let auth = await provider.getUid();
  for (let i = 0; i < UID_RETRY_MAX && !auth.ok && !(auth as { permanent?: boolean }).permanent; i += 1) {
    await delay(UID_RETRY_INTERVAL_MS);
    auth = await provider.getUid();
  }

  let result: ResolvedIdentity;
  if (auth.ok && auth.uid) {
    result = {
      participantId: deriveParticipantId(auth.uid),
      mode: 'cloud_bound',
      cloudUid: auth.uid,
      deviceFingerprint,
      resolvedAt: new Date().toISOString()
    };
  } else {
    result = {
      // 【阶段一】身份真源 = 本地随机 UUID，写一次即锁。
      // 不再由 deviceFingerprint 派生 —— 型号级信号会让两台同型号设备撞成同一顾客。
      participantId: localParticipantId,
      mode: 'device_local',
      deviceFingerprint,
      resolvedAt: new Date().toISOString(),
      degradedReason: auth.error || '云登录不可用'
    };
  }

  // 写缓存：device_local 不持久化，只留进程内
  cached = result;
  if (result.mode === 'cloud_bound') {
    try {
      const g: any = globalThis as any;
      g.localStorage?.setItem(STORAGE_KEY_IDENTITY_CACHE, JSON.stringify(result));
    } catch {
      /* ignore */
    }
  } else {
    // 【2026-10-09】确认为 device_local 时，**抹掉历史遗留的 cloud_bound 持久化条目**。
    // 否则同步调用点 getCachedIdentity() 会继续读到那个由（已停服的）腾讯云 uid 派生的
    // 旧 pid，与异步调用点 resolveIdentity() 给出的设备指纹 pid 不一致 —— 又是一种双真源。
    try {
      const g: any = globalThis as any;
      const stale = g.localStorage?.getItem(STORAGE_KEY_IDENTITY_CACHE);
      if (stale && String(stale).includes('"cloud_bound"')) {
        g.localStorage?.removeItem(STORAGE_KEY_IDENTITY_CACHE);
      }
    } catch {
      /* ignore */
    }
  }
  return result;
}

/**
 * 解析本端身份（幂等，带进程内缓存 + in-flight 去重）。
 * @param options.force 忽略缓存重新解析（登录状态变化后调用）
 *
 * 时序：
 *   - 非 force 且有有效缓存（cloud_bound 永久 / device_local 未过期）→ 秒回
 *   - 已有 in-flight 解析 → 复用同一 Promise，不重复发起登录等待
 *   - 否则进入 doResolve：首解析等待登录最多 10s，成功 cloud_bound、
 *     超时降级 device_local（仅进程内缓存）
 */
export async function resolveIdentity(
  options: { force?: boolean; provider?: IdentityProvider } = {}
): Promise<ResolvedIdentity> {
  if (options.force) {
    // 丢弃旧缓存与进行中的解析，强制重新走完整流程
    cached = null;
    inflight = null;
  } else {
    const valid = validInMemoryCache();
    if (valid) return valid;
  }

  if (inflight) return inflight;

  const p = doResolve(options);
  inflight = p;
  // 解析完成后清理 in-flight（若已被更新的解析替换则不清理）
  p.finally(() => {
    if (inflight === p) inflight = null;
  });
  return p;
}

export function getCachedIdentity(): ResolvedIdentity | null {
  // 1) 进程内缓存，含 device_local TTL 判定
  if (cached) {
    if (cached.mode === 'cloud_bound') return cached;
    if (cached.mode === 'device_local') {
      if (isDeviceLocalExpired(cached)) {
        cached = null; // 过期 → 丢弃，交由 resolveIdentity 重新解析
      } else {
        return cached;
      }
    }
  }
  // 2) localStorage：device_local 历史缓存**仍然可用**（2026-10-06 回滚：
  //    过滤为 null 会让大量同步调用点拿到 null 引发渲染崩溃——真机实测）。
  //    不再持久化「新产生的」device_local（见 doResolve），但历史缓存照常
  //    读取，保证既有设备行为连续。
  try {
    const g: any = globalThis as any;
    const raw = g.localStorage?.getItem(STORAGE_KEY_IDENTITY_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ResolvedIdentity;
    if (!parsed || !parsed.participantId) return null;
    cached = parsed;
    return cached;
  } catch {
    return null;
  }
}

export function clearIdentityCache(): void {
  cached = null;
  try {
    const g: any = globalThis as any;
    g.localStorage?.removeItem(STORAGE_KEY_IDENTITY_CACHE);
  } catch {
    /* ignore */
  }
}

/**
 * 身份模式的用户可见文案。
 *
 * ⚠️【未接线 · UNWIRED】截至 2026-10-09，**全项目无任何组件引用本函数**
 * （grep `describeIdentityMode` 仅命中本文件定义处）。它目前是死代码。
 * 若将来有诊断面板要接上，**必须连同下面的文案语义一起评审**：
 * 改造后 device_local 是**正常且唯一**的身份模式（跨浏览器识别已被明确列为非目标），
 * 不再是「降级」，因此 degraded 恒为 false、文案也不得再写「云登录不可用」。
 *
 * 文案语义（2026-10-09 按新身份模型重写，取代旧的「云登录不可用（原因）」降级文案）：
 *   · 身份模式只有 device_local 一种（cloud_bound 保留为类型兼容，实际不再产生）；
 *   · 唯一性由「写一次即锁的随机 UUID」保证，与型号无关；
 *   · 跨设备不共享身份是**设计选择**，不是故障 —— 换设备请重新扫码入座。
 */
export function describeIdentityMode(identity: ResolvedIdentity | null): {
  label: string;
  hint: string;
  degraded: boolean;
} {
  if (!identity) {
    return { label: '身份未就绪', hint: '正在识别本机身份…', degraded: true };
  }
  if (identity.mode === 'cloud_bound') {
    return {
      label: '已绑定云端身份',
      hint: '换设备后仍可保持同桌成员身份',
      degraded: false
    };
  }
  return {
    label: '本机席位身份',
    hint: '本机身份已锁定（同型号设备互不相同）；换设备请重新扫码入座',
    degraded: false
  };
}

/* ------------------------------------------------------------------
 * 【2026-11-21】本设备 6 位码（同桌对齐用）
 *
 * 新版「我的」页与设备身份卡要展示一个 6 位可读码，用于同一台餐车前
 * 多台手机互相对齐成同一参与者。原实现只暴露 participantId（形如
 * cust_local_xxx），既长又不可口述，界面侧各写一份派生逻辑。
 * 这里统一收口：由 participantId 确定性派生，写入独立键做缓存，
 * 保证「同一设备永远同一个码」，且不影响 participantId 本身。
 * ------------------------------------------------------------------ */
const STORAGE_KEY_LOCAL_DEVICE_CODE = 'obsidian_local_device_code';
const DEVICE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function deriveDeviceCode(seed: string): string {
  const raw = hashString(seed);
  let code = '';
  for (let i = 0; i < 6; i++) {
    const slice = parseInt(raw.slice((i % 4) * 2, (i % 4) * 2 + 2), 16) || 7;
    code += DEVICE_CODE_ALPHABET[(slice + i * 11) % DEVICE_CODE_ALPHABET.length];
  }
  return code;
}

/** 读取本设备 6 位码；无 participantId 时按设备指纹兜底生成并缓存 */
export function getLocalDeviceCode(): string {
  try {
    const cached = localStorage.getItem(STORAGE_KEY_LOCAL_DEVICE_CODE);
    if (cached && /^[A-Z0-9]{6}$/.test(cached)) return cached;

    const pid = localStorage.getItem(STORAGE_KEY_LOCAL_PARTICIPANT_ID);
    const seed = pid || `device-${navigator.userAgent.length}-${screen.width}x${screen.height}`;
    const code = deriveDeviceCode(seed);
    localStorage.setItem(STORAGE_KEY_LOCAL_DEVICE_CODE, code);
    return code;
  } catch {
    return 'DEMO01';
  }
}
