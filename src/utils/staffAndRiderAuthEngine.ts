/**
 * Urban Radar 流动餐车专送平台 - 商家端与骑手端手机号实名登录认证中枢
 * 
 * 核心安全规则:
 * 1. 骑手端和商家端账号登录必须通过手机号 (手机短信验证码 / 密码实名核验)
 * 2. 设备多维硬件指纹 (Hardware Signature, Canvas, WebGL, Audio DSP) 100% 保持绑定不变，
 *    手机号身份与底层硬件指纹无损绑定，防止设备身份丢失或被重置。
 */

import { StaffRole } from '../types';
import { checkStaff, reportStaffLogin } from './smsService';
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { collectDeviceHardwareDetails, DeviceHardwareDetails } from './deviceFingerprint';
import { saveDeviceBinding, getDeviceBindingsRegistry } from './autoAuthEngine';

// Storage Keys
export const STORAGE_KEY_MERCHANT_AUTH = 'obsidian_merchant_auth';
export const STORAGE_KEY_RIDER_AUTH = 'obsidian_rider_auth';

// Events
export const EVENT_MERCHANT_AUTH_CHANGED = 'obsidian_merchant_auth_changed';
export const EVENT_RIDER_AUTH_CHANGED = 'obsidian_rider_auth_changed';

// 会话安全存储键（设备绑定 / 强制下线标记）
export const STORAGE_KEY_DEVICE_BINDING = 'obsidian_device_binding_v1';
export const STORAGE_KEY_SESSION_REVOKED = 'obsidian_session_revoked_v1';

// 演示环境固定凭证（非真实短信/实名核验）
// 与 UI 层 StaffRiderPhoneAuthModal 的 mockCode='888888' 一致。
// 仅用于演示型 POS：演示系统未接入真实短信网关与实名核验，固定验证码/密码占位。
export const DEMO_AUTH_CODE = '888888';

export interface MerchantSession {
  isLoggedIn: boolean;
  phone: string;
  staffId: string;
  staffNo: string;
  name: string;
  role: StaffRole;
  roleTitle: string;
  permissions: string[];
  hardwareHash: string;
  deviceFingerprint: string;
  deviceDetails?: Partial<DeviceHardwareDetails>;
  loginAt: string;
  authMethod: 'phone_sms' | 'phone_pwd' | 'one_click';
  /** 演示模式标记：本系统未接入真实短信/实名核验，登录成功均为演示语义 */
  demoMode?: boolean;
  /** 所属门店 id；'*' 表示总部 */
  truckId?: string;
  /** 账号作用域：store=仅限本店，all=总部可跨店 */
  scope?: 'store' | 'all';
}

export interface RiderSession {
  isLoggedIn: boolean;
  phone: string;
  riderId: string;
  riderNo: string;
  name: string;
  levelGrade: number;
  levelTitle: string;
  hardwareHash: string;
  deviceFingerprint: string;
  deviceDetails?: Partial<DeviceHardwareDetails>;
  loginAt: string;
  authMethod: 'phone_sms' | 'phone_pwd' | 'one_click';
  /** 演示模式标记：本系统未接入真实短信/实名核验，登录成功均为演示语义 */
  demoMode?: boolean;
  /** 所属门店 id；'*' 表示总部 */
  truckId?: string;
  /** 账号作用域：store=仅限本店，all=总部可跨店 */
  scope?: 'store' | 'all';
}

// Preset Accounts for Rapid Testing & Operational Roster
export interface PresetStaffAccount {
  phone: string;
  name: string;
  staffNo: string;
  role: StaffRole;
  roleTitle: string;
  avatar: string;
  tag: string;
}

export interface PresetRiderAccount {
  phone: string;
  name: string;
  riderNo: string;
  levelGrade: number;
  levelTitle: string;
  avatar: string;
  tag: string;
}

export const PRESET_MERCHANT_STAFF: PresetStaffAccount[] = [
  {
    phone: '13800138000',
    name: '张伟 (店长)',
    staffNo: 'ST-001',
    role: 'manager',
    roleTitle: '店长 / 运营总管',
    avatar: '👨‍💼',
    tag: '全域管理权限'
  },
  {
    phone: '13800138002',
    name: '李晓芳',
    staffNo: 'ST-002',
    role: 'cashier',
    roleTitle: '前台领班 / 收银员',
    avatar: '👩‍💼',
    tag: 'POS收银·排队叫号'
  },
  {
    phone: '13800138003',
    name: '王铁柱 (烤师)',
    staffNo: 'ST-003',
    role: 'grill_chef',
    roleTitle: '炭烤主厨 / 档口负责人',
    avatar: '👨‍🍳',
    tag: 'KDS出餐·烤炉温控'
  },
  {
    phone: '13800138004',
    name: '陈清风 (调饮师)',
    staffNo: 'ST-004',
    role: 'barista',
    roleTitle: '特调水吧师',
    avatar: '🧑‍🍳',
    tag: '冷萃出杯·辅料监控'
  }
];

export const PRESET_RIDERS: PresetRiderAccount[] = [
  {
    phone: '13818299201',
    name: '陈志远 (王牌骑士)',
    riderNo: 'R-8821',
    levelGrade: 5,
    levelTitle: '黑曜石王牌骑士',
    avatar: '⚡',
    tag: '准时率 99.8% · 优先派单'
  },
  {
    phone: '13800138005',
    name: '刘飞 (专送骑手)',
    riderNo: 'ST-005',
    levelGrade: 4,
    levelTitle: '先锋金牌骑士',
    avatar: '🛵',
    tag: '餐车专送 · 恒温箱已配'
  },
  {
    phone: '13888889201',
    name: '墨客 (资深骑士)',
    riderNo: 'R-9908',
    levelGrade: 5,
    levelTitle: '雷达极速巡航官',
    avatar: '🚴',
    tag: '夜间驻点 · VIP专送'
  }
];

// Helper: Normalize phone string (remove spaces, hyphens)
export function normalizePhoneNumber(raw: string): string {
  return raw.replace(/\D/g, '');
}

// Helper: Format phone for display (138****8000)
/**
 * 解析员工头像地址（2026-11-22 新顶栏 StaffAvatar 依赖）
 * 主工程暂无演示头像资源，因此只回传会话自带 avatarUrl；
 * 为空时由 StaffAvatar 退化为姓名首字圆形徽标。
 */
export function resolveSessionAvatar(session?: MerchantSession | null): string | undefined {
  const url = (session as { avatarUrl?: string } | null | undefined)?.avatarUrl;
  return url || undefined;
}

export function maskPhoneNumber(phone: string): string {
  const clean = normalizePhoneNumber(phone);
  if (clean.length === 11) {
    return `${clean.slice(0, 3)}****${clean.slice(7)}`;
  }
  return phone;
}

/* ============================================================================
 * 会话安全：设备指纹绑定 / 新设备感知 / 强制下线
 * ----------------------------------------------------------------------------
 * 与硬件指纹（deviceFingerprint.ts 的 Canvas/WebGL/Audio 采集）不同，这一层是
 * 轻量的「终端环境指纹」：UA + 屏幕尺寸 + 时区 + 语言，djb2 短哈希即可，
 * 目标是识别「换了一台设备」，不承担加密强度。
 * 所有读写都吞异常并回落安全默认值 —— 存储不可用（隐身模式 / 配额超限）
 * 不得阻断登录，也不得误判为已撤销。
 * ========================================================================== */

export interface DeviceBinding {
  deviceId: string;
  firstSeenAt: string;
  lastSeenAt: string;
  label: string;
}

/** 本次登录是否来自新设备：由登录成功路径写入，登录门读取一次即清空 */
let pendingNewDeviceFlag = false;

/** djb2 字符串散列 → 36 进制短串（仅用于设备标识，无需抗碰撞强度） */
function djb2ShortHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = (((hash << 5) + hash) ^ input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36).padStart(7, '0');
}

/** 当前终端环境指纹：UA + 屏幕尺寸/色深 + 时区 + 语言；异常时返回固定占位值 */
export function getDeviceFingerprint(): string {
  try {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    let screenSig = '';
    if (typeof window !== 'undefined' && window.screen) {
      const s = window.screen;
      screenSig = `${s.width}x${s.height}x${s.colorDepth}`;
    }
    let timeZone = '';
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      timeZone = '';
    }
    const language = typeof navigator !== 'undefined' ? navigator.language || '' : '';
    return djb2ShortHash([ua, screenSig, timeZone, language].join('|'));
  } catch {
    return 'fp-unavailable';
  }
}

/** 读取当前设备绑定记录；无记录或结构非法时返回 null */
export function getDeviceBinding(): DeviceBinding | null {
  try {
    const raw = safeGetStorage<DeviceBinding | null>(STORAGE_KEY_DEVICE_BINDING, null);
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.deviceId !== 'string' || !raw.deviceId) return null;
    return {
      deviceId: raw.deviceId,
      firstSeenAt: typeof raw.firstSeenAt === 'string' ? raw.firstSeenAt : '',
      lastSeenAt: typeof raw.lastSeenAt === 'string' ? raw.lastSeenAt : '',
      label: typeof raw.label === 'string' ? raw.label : ''
    };
  } catch {
    return null;
  }
}

/**
 * 绑定（或更新）当前设备。
 * - 无绑定：写入并返回 isNewDevice=true（首次见到该终端）
 * - deviceId 变化：覆盖原绑定并返回 true（换了一台设备）
 * - deviceId 一致：仅刷新 lastSeenAt / label，返回 false
 */
export function bindCurrentDevice(actorLabel: string): { isNewDevice: boolean; binding: DeviceBinding } {
  const now = new Date().toISOString();
  const deviceId = getDeviceFingerprint();
  const label = (actorLabel || '').trim().slice(0, 64) || '未命名终端';
  const current = getDeviceBinding();

  if (current && current.deviceId === deviceId) {
    const binding: DeviceBinding = { ...current, lastSeenAt: now, label: label || current.label };
    safeSetStorage(STORAGE_KEY_DEVICE_BINDING, binding);
    return { isNewDevice: false, binding };
  }

  const binding: DeviceBinding = { deviceId, firstSeenAt: now, lastSeenAt: now, label };
  safeSetStorage(STORAGE_KEY_DEVICE_BINDING, binding);
  return { isNewDevice: true, binding };
}

/** 标记当前会话被强制下线（踢人）。写入失败时静默忽略，不阻断调用方 */
export function revokeCurrentSession(reason: string): void {
  try {
    safeSetStorage<{ reason: string; at: string }>(STORAGE_KEY_SESSION_REVOKED, {
      reason: reason || '会话已被管理员强制下线',
      at: new Date().toISOString()
    });
  } catch {
    /* 存储不可用：不改动原会话 */
  }
}

/** 查询会话是否已被强制下线；任何异常按「未撤销」处理，避免误踢 */
export function isSessionRevoked(): { revoked: boolean; reason?: string; at?: string } {
  try {
    const raw = safeGetStorage<{ reason?: string; at?: string } | null>(STORAGE_KEY_SESSION_REVOKED, null);
    if (!raw || typeof raw !== 'object') return { revoked: false };
    return {
      revoked: true,
      reason: typeof raw.reason === 'string' && raw.reason ? raw.reason : '会话已被管理员强制下线',
      at: typeof raw.at === 'string' ? raw.at : undefined
    };
  } catch {
    return { revoked: false };
  }
}

/** 清除强制下线标记（重新登录时调用） */
export function clearSessionRevocation(): void {
  try {
    safeSetStorage(STORAGE_KEY_SESSION_REVOKED, null);
  } catch {
    /* 忽略：无标记可清 */
  }
}

/** 读取并立即清空「新设备登录」标记，保证登录门只提示一次 */
export function consumeNewDeviceFlag(): boolean {
  const flag = pendingNewDeviceFlag;
  pendingNewDeviceFlag = false;
  return flag;
}

/**
 * 获取当前已登录的商家员工会话
 */
export function getMerchantSession(): MerchantSession | null {
  // 强制下线：会话被撤销后一律视为未登录；撤销原因保留在 obsidian_session_revoked_v1 供门禁页展示
  if (isSessionRevoked().revoked) {
    return null;
  }
  const session = safeGetStorage<MerchantSession | null>(STORAGE_KEY_MERCHANT_AUTH, null);
  if (session && session.isLoggedIn && session.phone) {
    return session;
  }
  return null;
}

/**
 * 检查商家端是否已通过手机号登录
 */
export function isMerchantLoggedIn(): boolean {
  const session = getMerchantSession();
  return Boolean(session && session.isLoggedIn && session.phone);
}

/**
 * 获取当前已登录的骑手会话
 */
export function getRiderSession(): RiderSession | null {
  const session = safeGetStorage<RiderSession | null>(STORAGE_KEY_RIDER_AUTH, null);
  if (session && session.isLoggedIn && session.phone) {
    return session;
  }
  return null;
}

/**
 * 检查骑手端是否已通过手机号登录
 */
export function isRiderLoggedIn(): boolean {
  const session = getRiderSession();
  return Boolean(session && session.isLoggedIn && session.phone);
}

/**
 * 核心认证方法: 商家端手机号登录
 * 在完成手机号实名认证的同时，完全保持当前设备的硬件指纹不变，并建立双向绑定映射！
 */
export async function loginMerchantWithPhone(params: {
  phone: string;
  smsCode?: string;
  password?: string;
  authMethod?: 'phone_sms' | 'phone_pwd' | 'one_click';
  /** 调用方已向服务端 /api/sms/verify 验签通过（2026-11-18 接入真实短信） */
  smsVerified?: boolean;
}): Promise<{ success: boolean; session?: MerchantSession; message: string }> {
  const cleanPhone = normalizePhoneNumber(params.phone);
  if (cleanPhone.length !== 11) {
    return { success: false, message: '请输入标准的 11 位大陆手机号码' };
  }

  // 1. 登录前白名单校验：短信 / 密码 / 一键三模式统一以服务端 staff_members 为唯一权威
  const chk = await checkStaff(cleanPhone, 'merchant');
  if (!chk.allowed || !chk.member) {
    void reportStaffLogin({ phone: cleanPhone, kind: 'merchant', success: false, reason: 'not_in_list' });
    return { success: false, message: chk.message || '该手机号不在册，请联系店长添加员工' };
  }
  // 服务端 member 新增 truckId/scope，但 smsService 契约类型暂未同步，此处用 any 兜底读取
  const member: any = chk.member;

  // 2. 按 authMethod 分支校验凭证（缺省按 phone_sms 处理）
  //    演示环境未接入真实短信/实名核验，固定凭证 DEMO_AUTH_CODE='888888'。
  const authMethod = params.authMethod || 'phone_sms';
  if (authMethod === 'phone_sms') {
    // 2026-11-18：优先信任服务端验签结果（真实短信）；未走服务端时才回落到演示固定凭证
    if (!params.smsVerified && (!params.smsCode || params.smsCode.trim() !== DEMO_AUTH_CODE)) {
      void reportStaffLogin({ phone: cleanPhone, kind: 'merchant', success: false, reason: 'bad_code' });
      return { success: false, message: '验证码错误（演示环境固定验证码：888888）' };
    }
  } else if (authMethod === 'phone_pwd') {
    // 密码登录：要求密码非空且等于演示固定凭证
    if (!params.password || params.password.trim() !== DEMO_AUTH_CODE) {
      void reportStaffLogin({ phone: cleanPhone, kind: 'merchant', success: false, reason: 'bad_code' });
      return { success: false, message: '登录密码错误（演示环境固定密码：888888）' };
    }
  }
  // one_click：白名单已通过即允许，无需额外凭证；未通过者已在步骤 1 拒绝。

  // 3. 采集并获取当前设备的无损硬件特征码（硬件指纹保持不变）
  const deviceDetails = await collectDeviceHardwareDetails();
  const { hardwareHash, deviceFingerprint } = deviceDetails;

  // 4. 会话身份全部以白名单 member 为准（不再用预设匹配 / 不再自动建号）
  const role = member.role as StaffRole;
  const session: MerchantSession = {
    isLoggedIn: true,
    phone: cleanPhone,
    staffId: `staff-${member.staffNo.toLowerCase()}`,
    staffNo: member.staffNo,
    name: member.name,
    role,
    roleTitle: member.roleTitle,
    // 门店作用域：服务端 member 暂未同步到 smsService 契约类型，用可选链兜底
    truckId: member?.truckId || 'truck-01',
    scope: member?.scope === 'all' ? 'all' : 'store',
    permissions: role === 'manager' ? ['all'] : ['pos_order', 'table_manage', 'print_receipt'],
    hardwareHash,
    deviceFingerprint,
    deviceDetails: {
      physicalResolution: deviceDetails.physicalResolution,
      gpuRenderer: deviceDetails.gpuRenderer,
      cpuCores: deviceDetails.cpuCores,
      audioDspHash: deviceDetails.audioDspHash,
      canvasHash: deviceDetails.canvasHash
    },
    loginAt: new Date().toISOString(),
    authMethod,
    // 演示语义标记：本系统未接入真实短信/实名核验
    demoMode: true
  };

  // 5. 登录成功审计上报（fire-and-forget，写 localStorage 前后，失败不影响登录）
  void reportStaffLogin({
    phone: cleanPhone,
    kind: 'merchant',
    name: member.name,
    role: member.role,
    staffNo: member.staffNo,
    hardwareHash,
    success: true,
    // 门店维度审计：写入 login_logs.truck_id / staff_accounts.truck_id
    ...(member?.truckId ? { truckId: member.truckId } : {})
  } as any);

  // 6. 持久化存储商家手机号鉴权信息（重新登录即清掉上一次的强制下线标记）
  clearSessionRevocation();
  safeSetStorage(STORAGE_KEY_MERCHANT_AUTH, session);

  // 6.1 设备指纹绑定：首次 / 换机返回 isNewDevice，结果留给登录门提示一次
  try {
    const bound = bindCurrentDevice(`${session.name} / ${session.staffNo}`);
    pendingNewDeviceFlag = bound.isNewDevice;
  } catch (err) {
    pendingNewDeviceFlag = false;
    console.warn('[StaffAuth] 设备绑定写入告警 (无阻塞):', err);
  }

  // 7. 将手机号与当前硬件指纹安全注册，确保底层指纹注册表信息完整不变
  try {
    await saveDeviceBinding(
      hardwareHash,
      deviceFingerprint,
      {
        uid: `merchant_${cleanPhone}`,
        nickname: session.name,
        phone: cleanPhone,
        avatar: '👨‍💼',
        bio: `${session.roleTitle} · 设备硬件指纹绑定中`,
        gender: 'secret',
        birthday: '1990-01-01',
        membershipTier: 'vip_black_elite',
        isVIPActive: true,
        points: 0,
        balance: 0,
        addresses: [],
        preferences: {
          spiciness: 'mild',
          cutlery: 'eco',
          autoApplyCoupons: true,
          radarTracking: true,
          smsNotification: true,
          dietaryNote: '商家员工终端'
        },
        walletHistory: [],
        authProvider: 'custom_phone',
        createdAt: new Date().toISOString()
      },
      deviceDetails
    );
  } catch (err) {
    console.warn('[StaffAuth] 指纹绑定注册表更新告警 (无阻塞):', err);
  }

  // 8. 广播变更事件
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_MERCHANT_AUTH_CHANGED, { detail: session }));
  }

  return {
    success: true,
    session,
    message: `手机号 ${maskPhoneNumber(cleanPhone)} 登录成功（演示模式：未接入真实短信/实名核验）！设备硬件指纹 [${hardwareHash}] 保持绑定不变。`
  };
}

/**
 * 商家端退出登录
 */
export function logoutMerchant(): void {
  safeSetStorage(STORAGE_KEY_MERCHANT_AUTH, null);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_MERCHANT_AUTH_CHANGED, { detail: null }));
  }
}

/**
 * 核心认证方法: 骑手端手机号登录
 * 在完成手机号实名认证的同时，完全保持当前设备的硬件指纹不变，并建立双向绑定映射！
 */
export async function loginRiderWithPhone(params: {
  phone: string;
  smsCode?: string;
  password?: string;
  authMethod?: 'phone_sms' | 'phone_pwd' | 'one_click';
  /** 调用方已向服务端 /api/sms/verify 验签通过（2026-11-18 接入真实短信） */
  smsVerified?: boolean;
}): Promise<{ success: boolean; session?: RiderSession; message: string }> {
  const cleanPhone = normalizePhoneNumber(params.phone);
  if (cleanPhone.length !== 11) {
    return { success: false, message: '请输入标准的 11 位大陆手机号码' };
  }

  // 1. 登录前白名单校验：短信 / 密码 / 一键三模式统一以服务端 staff_members 为唯一权威
  const chk = await checkStaff(cleanPhone, 'rider');
  if (!chk.allowed || !chk.member) {
    void reportStaffLogin({ phone: cleanPhone, kind: 'rider', success: false, reason: 'not_in_list' });
    return { success: false, message: chk.message || '该手机号不在册，请联系店长添加员工' };
  }
  // 服务端 member 新增 truckId/scope，但 smsService 契约类型暂未同步，此处用 any 兜底读取
  const member: any = chk.member;

  // 2. 按 authMethod 分支校验凭证（缺省按 phone_sms 处理）
  //    演示环境未接入真实短信/实名核验，固定凭证 DEMO_AUTH_CODE='888888'。
  const authMethod = params.authMethod || 'phone_sms';
  if (authMethod === 'phone_sms') {
    // 2026-11-18：优先信任服务端验签结果（真实短信）；未走服务端时才回落到演示固定凭证
    if (!params.smsVerified && (!params.smsCode || params.smsCode.trim() !== DEMO_AUTH_CODE)) {
      void reportStaffLogin({ phone: cleanPhone, kind: 'rider', success: false, reason: 'bad_code' });
      return { success: false, message: '验证码错误（演示环境固定验证码：888888）' };
    }
  } else if (authMethod === 'phone_pwd') {
    // 密码登录：要求密码非空且等于演示固定凭证
    if (!params.password || params.password.trim() !== DEMO_AUTH_CODE) {
      void reportStaffLogin({ phone: cleanPhone, kind: 'rider', success: false, reason: 'bad_code' });
      return { success: false, message: '登录密码错误（演示环境固定密码：888888）' };
    }
  }
  // one_click：白名单已通过即允许，无需额外凭证；未通过者已在步骤 1 拒绝。

  // 3. 采集并获取当前设备的无损硬件特征码（硬件指纹保持不变）
  const deviceDetails = await collectDeviceHardwareDetails();
  const { hardwareHash, deviceFingerprint } = deviceDetails;

  // 4. 会话身份全部以白名单 member 为准（不再用预设匹配 / 不再自动建号）
  //    等级仅作展示，从 roleTitle 关键字派生，不参与身份判定。
  const levelGrade = /王牌|极速|资深|巡航/.test(member.roleTitle)
    ? 5
    : /金牌|先锋/.test(member.roleTitle)
    ? 4
    : 3;
  const session: RiderSession = {
    isLoggedIn: true,
    phone: cleanPhone,
    riderId: `rider-${member.staffNo.toLowerCase()}`,
    riderNo: member.staffNo,
    name: member.name,
    levelGrade,
    levelTitle: member.roleTitle,
    // 门店作用域：服务端 member 暂未同步到 smsService 契约类型，用可选链兜底
    truckId: member?.truckId || 'truck-01',
    scope: member?.scope === 'all' ? 'all' : 'store',
    hardwareHash,
    deviceFingerprint,
    deviceDetails: {
      physicalResolution: deviceDetails.physicalResolution,
      gpuRenderer: deviceDetails.gpuRenderer,
      cpuCores: deviceDetails.cpuCores,
      audioDspHash: deviceDetails.audioDspHash,
      canvasHash: deviceDetails.canvasHash
    },
    loginAt: new Date().toISOString(),
    authMethod,
    // 演示语义标记：本系统未接入真实短信/实名核验
    demoMode: true
  };

  // 5. 登录成功审计上报（fire-and-forget，写 localStorage 前后，失败不影响登录）
  void reportStaffLogin({
    phone: cleanPhone,
    kind: 'rider',
    name: member.name,
    role: member.role,
    staffNo: member.staffNo,
    hardwareHash,
    success: true,
    // 门店维度审计：写入 login_logs.truck_id / staff_accounts.truck_id
    ...(member?.truckId ? { truckId: member.truckId } : {})
  } as any);

  // 6. 持久化存储骑手手机号鉴权信息
  safeSetStorage(STORAGE_KEY_RIDER_AUTH, session);

  // 7. 将手机号与当前硬件指纹安全注册，确保底层指纹注册表信息完整不变
  try {
    await saveDeviceBinding(
      hardwareHash,
      deviceFingerprint,
      {
        uid: `rider_${cleanPhone}`,
        nickname: session.name,
        phone: cleanPhone,
        avatar: '🛵',
        bio: `${session.levelTitle} · 设备硬件指纹绑定中`,
        gender: 'secret',
        birthday: '1995-01-01',
        membershipTier: 'vip_black_elite',
        isVIPActive: true,
        points: 0,
        balance: 0,
        addresses: [],
        preferences: {
          spiciness: 'mild',
          cutlery: 'eco',
          autoApplyCoupons: true,
          radarTracking: true,
          smsNotification: true,
          dietaryNote: '专送骑士终端'
        },
        walletHistory: [],
        authProvider: 'custom_phone',
        createdAt: new Date().toISOString()
      },
      deviceDetails
    );
  } catch (err) {
    console.warn('[RiderAuth] 指纹绑定注册表更新告警 (无阻塞):', err);
  }

  // 8. 广播变更事件
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_RIDER_AUTH_CHANGED, { detail: session }));
  }

  return {
    success: true,
    session,
    message: `手机号 ${maskPhoneNumber(cleanPhone)} 登录成功（演示模式：未接入真实短信/实名核验）！设备硬件指纹 [${hardwareHash}] 保持绑定不变。`
  };
}

/**
 * 骑手端退出登录
 */
export function logoutRider(): void {
  safeSetStorage(STORAGE_KEY_RIDER_AUTH, null);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_RIDER_AUTH_CHANGED, { detail: null }));
  }
}
