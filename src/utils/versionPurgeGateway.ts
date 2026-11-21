/**
 * 版本感知与自愈清理网关 (Version Purge Gateway)
 *
 * 核心目标:
 * 1. 每次应用构建与更新发布后，客户端自动比对构建指纹 (__APP_BUILD_VERSION__)
 * 2. 发现版本更新时，毫秒级清空旧版本遗留的本地脏数据、用户档案、Base64文件与保险箱缓存
 * 3. 驱动全端数据 100% 切换为从腾讯云开发 (CloudBase/COS) 实时拉取
 * 4. 彻底杜绝版本升级后遗留旧账号、旧订单、旧菜单与本地堆积文件的缺陷
 */

export const ACTIVE_BUILD_VERSION: string =
  typeof __APP_BUILD_VERSION__ !== 'undefined' ? __APP_BUILD_VERSION__ : 'v2.9.0-dev';

export const ACTIVE_BUILD_TIMESTAMP: string =
  typeof __APP_BUILD_TIMESTAMP__ !== 'undefined' ? __APP_BUILD_TIMESTAMP__ : new Date().toISOString();

export const STORAGE_VERSION_KEY = 'URBAN_RADAR_ACTIVE_BUILD_VERSION';
export const STORAGE_PURGE_AUDIT_KEY = 'URBAN_RADAR_VERSION_PURGE_AUDIT';

export interface VersionPurgeAudit {
  oldVersion: string | null;
  newVersion: string;
  purgedAt: string;
  purgedStorageKeysCount: number;
  /** 【2026-11-20】本次实际被清理的键名（上限 200 条），用于发版后取证 */
  purgedStorageKeys?: string[];
  clearedIndexedDB: boolean;
  cloudSyncForced: boolean;
}

/**
 * 需在版本更新时强制清空的 LocalStorage 业务/用户/文件键名前缀清单
 */
const SENSITIVE_STORAGE_PATTERNS = [
  'obsidian_user_profile',
  'obsidian_device_auth',
  'obsidian_cloud_device_registry',
  // 【2026-10-08 移出清理清单】obsidian_hardware_hash 曾列在此处，是「发版即身份漂移」
  // 的结构性根因：它是**设备身份的唯一锚点**，一旦清掉，identityBinding.readHardwareHash()
  // 只能用 `HW-${Math.random()}` 兜底生成**全新随机指纹** → participantId 由
  // cust_local_<旧> 变成 cust_local_<新> → 云端 table_sessions 里该用户的参与者记录
  // 指向旧 id → 用户在自己桌上变成陌生人（amMember=false，被要求重新申请加入）。
  // 关键区分：会话/订单类键是**云端真值的本地缓存**，清掉可从云端重拉（可恢复）；
  // 而设备指纹**没有任何云端副本**，清掉即不可恢复。故本键改为永久豁免
  // （见 WHITELIST_STORAGE_KEYS），并保留 ORPHAN-NOTE 供审计追溯。
  'obsidian_merchant_user_data',
  'obsidian_truck_orders',
  'obsidian_order_chats',
  'obsidian_queue_tickets',
  'obsidian_quick_call_history',
  'obsidian_table_sessions',
  'obsidian_table_link_requests',
  // 【2026-11-20 移出】obsidian_cart_backup 曾列在此处。它是购物车草稿，
  // 在云端**没有任何副本**（桌台购物车走 table_carts 表 + sessionId，与此键无关），
  // 属于「清掉即不可恢复」的本地独有业务数据，现改由 LOCAL_ONLY_BUSINESS_KEYS 分级处理。
  'obsidian_image_library',
  'obsidian_cached_images',
  'obsidian_cf_logs',
  'obsidian_file_',
  'obsidian_upload_',
  'obsidian_avatar_',
  'obsidian_cached_avatar_',
  'obsidian_receipt_',
  'obsidian_draft_',
  'blob_cache_'
];

/**
 * 【2026-11-20】只有这些「文件 / 缓存」命名空间的键，才适用“超大内联资源”判定。
 *
 * 事故复盘：原判定对**任意键**生效 —— 只要值长度 > 50KB 且出现过 `base64` 就整键删除。
 * 而 141 道菜的菜单 JSON（`obsidian_truck_dishes`）一旦携带内联图片，体积轻松破 50KB，
 * 于是每次发版（构建指纹变化触发清理）菜单都被当成脏文件删掉，重载时从云端重拉；
 * 云端主数据上行通道 `dishToRow` 又刻意排除 `available` 字段，
 * 最终表现为「部署新版本 → 菜品沽清与当前在售菜品全部回退」。
 * 现改为白名单式：仅文件/缓存类键参与体积判定，经营数据永不因体积被清。
 */
const CACHE_LIKE_PREFIXES = [
  'obsidian_file_',
  'obsidian_upload_',
  'obsidian_avatar_',
  'obsidian_cached_',
  'obsidian_image_library',
  'obsidian_cached_images',
  'obsidian_receipt_',
  'obsidian_draft_',
  'blob_cache_'
];

/**
 * 【2026-11-20】本地独有经营数据：**没有任何存活云端副本**的业务记录。
 *
 * 判定标准（逐条核对过，不是猜的）：
 * - `domainCloudSync.ts` 只有 dishes / coupons / user_coupons / profile / truck_orders 五个域；
 * - `cloudbase.ts` 的备份清单虽然登记了 loss_records / shift_records 等键，但整条链路由
 *   `TCB_CLOUD_ENABLED=false` 短路，实际从不写云；
 * - 下列键既不在前者，也没有别的云端写入点。
 *
 * 这些键一旦被版本清理删掉就是永久丢失，而它们不影响「换个版本就该重登/重拉」的语义
 * （不是身份、不是缓存），所以与菜品域同一处理：发版保留，手动强刷才清。
 *
 * 特别注意 `obsidian_sold_out_map`：它是盘点沽清（按**品名**记录）的第二套真源，
 * 与 `obsidian_dish_availability_overrides`（按 dishId 记录）并行存在，
 * MerchantInventory 会把它同步进菜品覆盖层。此前它不在任何豁免清单里 →
 * 每次发版清空 → 盘点页沽清记录归零、双键失配。与「发版后沽清回退」是同一类缺陷。
 */
const LOCAL_ONLY_BUSINESS_KEYS = new Set([
  'obsidian_cart_backup',          // 购物车草稿
  'obsidian_sold_out_map',         // 盘点沽清（按品名）
  'obsidian_inventory_stock',      // 库存快照
  'obsidian_merchant_held_orders'  // 挂单
]);

/**
 * 需严格保留的基础只读/UI配置键与商户租户核心策略（免打扰项）
 */
const WHITELIST_STORAGE_KEYS = new Set([
  // 【2026-10-08】设备身份锚点：永久豁免。理由见 SENSITIVE_STORAGE_PATTERNS 上方注释
  // —— 该键无云端副本，清掉即不可恢复，且会让在场顾客在自己桌上失去成员身份。
  // 放在白名单里是「双保险」：即便日后有人重新把某个前缀规则加进清理清单，
  // 白名单判定（purgeLocalStorageUserData 中先于敏感匹配）仍会放行本键。
  'obsidian_hardware_hash',
  // 【2026-10-09 设备身份隔离改造 · 阶段一】新增的身份真源与锁定标记同样永久豁免：
  // obsidian_local_participant_id 是写一次即锁的 participantId 本身，被版本清理误删
  // 会导致该顾客换一个全新身份 → 云端桌台成员全部失配 → 又是「A 加菜 B 不刷新」。
  // obsidian_identity_locked 是锁定标记，丢失会让 autoAuth 重新获得写入权，竞态回归。
  // 两者当前都不命中任何 SENSITIVE 前缀，此处显式列出以防未来规则变动。
  'obsidian_local_participant_id',
  'obsidian_identity_locked',
  'obsidian_theme_preference',
  'obsidian_sound_muted',
  'obsidian_kds_auto_voice',
  'obsidian_truck_expand_config',
  'obsidian_active_truck_id',
  'obsidian_sandbox_context_v1',
  'obsidian_truck_info',
  'obsidian_truck_locations',
  'obsidian_category_brand_configs',
  'obsidian_workspace_preferences',
  'obsidian_workspace_preferences_backup',
  'obsidian_merchant_sidebar_collapsed',
  'obsidian_merchant_active_tab',
  'obsidian_merchant_marketing_tab',
  // 【2026-11-20】菜品经营数据永久豁免：菜单本体 + 商家沽清/渠道/字段覆盖层。
  // 它们是商家的真实经营结果，不是可重建的缓存；云端 dishToRow 不承接 available，
  // 本地丢一次就等于沽清记录不可恢复（见 CACHE_LIKE_PREFIXES 上方复盘）。
  'obsidian_truck_dishes',
  'obsidian_dish_availability_overrides',
  'obsidian_dish_channel_overrides',
  'obsidian_dish_field_overrides'
]);

/**
 * 清除所有关联 Cookie
 */
function purgeRelatedCookies(): void {
  if (typeof document === 'undefined') return;
  const cookieNames = [
    'obsidian_user_profile',
    'obsidian_device_auth',
    // 【2026-10-08】不再清除 obsidian_hardware_hash cookie：与 localStorage 同源同理，
    // 设备身份锚点不参与任何版本清理（见 SENSITIVE_STORAGE_PATTERNS 上方注释）。
    'obsidian_session_token'
  ];
  for (const name of cookieNames) {
    try {
      document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
    } catch {}
  }
}

/**
 * 清空持久化 IndexedDB 中的旧身份保险箱与临时文件缓存
 */
async function purgeIndexedDbVaults(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.indexedDB) return false;

  const targetDatabases = [
    'obsidian_identity_vault',
    'obsidian_file_vault',
    'obsidian_cache_store'
  ];

  let anyCleared = false;
  for (const dbName of targetDatabases) {
    try {
      await new Promise<void>((resolve) => {
        const req = window.indexedDB.deleteDatabase(dbName);
        req.onsuccess = () => {
          anyCleared = true;
          resolve();
        };
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    } catch {
      // ignore deletion errors
    }
  }
  return anyCleared;
}

/**
 * 清理作用域：
 * - `version`：发版触发的自动清理。**保留**商家经营数据（菜单本体 / 沽清 / 渠道 / 字段覆盖），
 *   因为那是不可从云端完整重建的真值（dishToRow 不承接 available）。
 * - `manual`：用户主动点「本地强刷」时的清理。语义是「清空本地 → 回到云端权威」，
 *   菜品域也必须清，否则按钮名不副实（本地脏菜单会一直留着）。
 */
export type PurgeScope = 'version' | 'manual';

/**
 * 清理 LocalStorage 中所有敏感用户数据与文件残留
 *
 * @returns 清理条数与**具体键名**。键名会上报进审计记录——
 * 下次发版后可从 `URBAN_RADAR_VERSION_PURGE_AUDIT` 直接看到「这次到底清掉了什么」，
 * 不必再靠猜。
 */
function purgeLocalStorageUserData(scope: PurgeScope = 'version'): { count: number; keys: string[] } {
  if (typeof window === 'undefined' || !window.localStorage) return { count: 0, keys: [] };

  const keysToRemove: string[] = [];

  try {
    const total = localStorage.length;
    for (let i = 0; i < total; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      // 【2026-11-20】菜品域分级处理：发版自动清理必须保住（见 CACHE_LIKE_PREFIXES 复盘），
      // 手动强刷则按用户意图清掉，让它回到云端权威。
      // 注意：这里必须**显式加入删除队列**——菜品键既不命中敏感前缀、通常也不超大，
      // 仅仅“不跳过”是不会被删的（首版实现漏了 continue，导致手动强刷清不掉菜单）。
      const isDishDomainKey = key === 'obsidian_truck_dishes' || key.startsWith('obsidian_dish_');
      if (isDishDomainKey) {
        if (scope === 'version') continue;
        keysToRemove.push(key);
        continue;
      }

      // 【2026-11-20】本地独有经营数据：无云端副本 → 发版保留，手动才清。
      // 必须早于敏感前缀判定（obsidian_cart_backup 若日后被人加回敏感清单，这里仍然拦得住）。
      if (LOCAL_ONLY_BUSINESS_KEYS.has(key)) {
        if (scope === 'version') continue;
        keysToRemove.push(key);
        continue;
      }

      if (WHITELIST_STORAGE_KEYS.has(key)) {
        // 命中白名单则保留
        continue;
      }

      // 租户策略、沙箱隔离配置、餐车设置与工作台显示偏好永久保留，防误清除
      if (key.startsWith('obsidian:t_') || key.startsWith('obsidian_truck_expand_') || key.startsWith('obsidian_workspace_')) continue;

      // 命中版本 key 本身不删除（稍后更新）
      if (key === STORAGE_VERSION_KEY || key === STORAGE_PURGE_AUDIT_KEY) continue;

      // 检查敏感模式
      const matchesSensitive = SENSITIVE_STORAGE_PATTERNS.some((pattern) => key.startsWith(pattern) || key.includes(pattern));

      // 检查超大 Base64 数据字符串：**仅限文件/缓存命名空间**（2026-11-20 收窄）
      let isOversizedData = false;
      const isCacheLikeKey = CACHE_LIKE_PREFIXES.some((prefix) => key.startsWith(prefix));
      if (isCacheLikeKey) {
        try {
          const val = localStorage.getItem(key);
          if (val && val.length > 50000 && (val.startsWith('data:') || val.includes('base64'))) {
            isOversizedData = true;
          }
        } catch {}
      }

      if (matchesSensitive || isOversizedData) {
        keysToRemove.push(key);
      }
    }

    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch (err) {
    console.warn('[VersionPurge] LocalStorage purge error:', err);
  }

  return { count: keysToRemove.length, keys: keysToRemove };
}

/**
 * 核心生命周期入口：在应用最早阶段运行版本探测与清理
 *
 * 1. 比对当前构建指纹 ACTIVE_BUILD_VERSION 与本地记录
 * 2. 若发现版本更新（或首次使用该机制），清空残留的旧用户文件与数据
 * 3. 记录版本审计并触发全局事件通知云端重新同步
 */
export async function checkAndExecuteVersionPurge(): Promise<VersionPurgeAudit | null> {
  if (typeof window === 'undefined') return null;

  let recordedVersion: string | null = null;
  try {
    recordedVersion = localStorage.getItem(STORAGE_VERSION_KEY);
  } catch {}

  /**
   * 【2026-11-21 性能审计】首次访问（无版本记录）不是「版本升级」。
   * 旧逻辑把 null 也判定为版本不匹配，于是新用户在冷启动时执行整套清理
   * （LocalStorage / Session / Cookie / IndexedDB）并广播事件触发云端全量重拉 ——
   * 实测 4G 下这段耗时 ~4.6s，且与首屏渲染争抢主线程与连接。
   * 首次访问本地本来就没有数据可清，直接写入版本戳即可。
   */
  if (!recordedVersion) {
    try {
      localStorage.setItem(STORAGE_VERSION_KEY, ACTIVE_BUILD_VERSION);
    } catch {}
    return null;
  }

  const isVersionMismatch = recordedVersion !== ACTIVE_BUILD_VERSION;

  if (!isVersionMismatch) {
    // 版本完全一致，无需清空
    return null;
  }

  console.info(
    `[VersionPurgeGateway] 🚀 检测到新版本发布! 旧版=[${recordedVersion || 'None'}] -> 新版=[${ACTIVE_BUILD_VERSION}]. 启动全量脏数据与文件清理...`
  );

  // 1. 清理 LocalStorage 用户数据与大文件
  const purged = purgeLocalStorageUserData();

  // 2. 清理 SessionStorage
  try {
    sessionStorage.clear();
  } catch {}

  // 3. 清除相关长效 Cookie
  purgeRelatedCookies();

  // 4. 清空 IndexedDB 保险箱
  const idbCleared = await purgeIndexedDbVaults();

  // 5. 更新最新版本戳
  try {
    localStorage.setItem(STORAGE_VERSION_KEY, ACTIVE_BUILD_VERSION);
  } catch {}

  const audit: VersionPurgeAudit = {
    oldVersion: recordedVersion,
    newVersion: ACTIVE_BUILD_VERSION,
    purgedAt: new Date().toISOString(),
    purgedStorageKeysCount: purged.count,
    purgedStorageKeys: purged.keys.slice(0, 200),
    clearedIndexedDB: idbCleared,
    cloudSyncForced: true
  };

  try {
    localStorage.setItem(STORAGE_PURGE_AUDIT_KEY, JSON.stringify(audit));
  } catch {}

  console.info(
    `[VersionPurgeGateway] ✅ 清理完毕! 共清理 ${purged.count} 个本地用户数据项, IDB清除=${idbCleared}. 数据源已全面重定向至云端实时拉取.`
  );

  // 广播全局清理完成事件，提示 UI 层从云端全新拉取
  try {
    window.dispatchEvent(
      new CustomEvent('urban-radar:version-purged', {
        detail: audit
      })
    );
  } catch {}

  return audit;
}

/**
 * 手动强制一键全量清空本地缓存并从云端刷新拉取
 * 供用户、店长或开发者在个人中心/设置面板手动触发
 */
export async function manualForceCloudPurgeAndReload(): Promise<void> {
  if (typeof window === 'undefined') return;

  console.log('[VersionPurgeGateway] 用户手动触发一键云端强制刷新与本地清空...');

  // 1. 清空全部 LocalStorage（保留白名单系统偏好；菜品域按"回到云端权威"语义一并清空）
  purgeLocalStorageUserData('manual');

  // 2. 清理 SessionStorage 与 Cookie
  try { sessionStorage.clear(); } catch {}
  purgeRelatedCookies();

  // 3. 清空 IndexedDB
  await purgeIndexedDbVaults();

  // 4. 写入最新版本号
  try {
    localStorage.setItem(STORAGE_VERSION_KEY, ACTIVE_BUILD_VERSION);
  } catch {}

  // 5. 重新加载页面，纯净接入云端
  window.location.reload();
}
