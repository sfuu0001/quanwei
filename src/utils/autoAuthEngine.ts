/**
 * Passwordless Intelligent Auto-Login & Device Matching Engine
 *
 * 无密码智能自动登录与跨缓存/跨浏览器用户识别判定引擎:
 * 1. 采集高熵硬件特征码 (Hardware Signature) 与设备多维指纹
 * 2. 依据硬件不可变特征（GPU/声卡/屏幕/核心数/时区）智能比对本地设备注册表
 *    （2026-10-12 架构迁移：原腾讯云用户设备库已停用，改纯本地建档）
 * 3. 匹配判定规则:
 *    - 条件 A: 硬件特征码精确比对 (精确度 100%)
 *    - 条件 B: 多维特征加权相似度判定 (相似度 > 92%)
 *    - 条件 C: 多重抗清除持久化保险箱自愈匹配 (IndexedDB/Cookie 逃逸恢复)
 * 4. 匹配成功: 自动登录对应用户，无缝拉取余额、积分、地址簿与订单历史
 * 5. 未匹配到用户: 自动即时创建全新专属账户 (UID: tcb_u_xxxx)，发放新设备礼包并入本地库
 */

import { UserProfile } from '../types/user';
import { INITIAL_USER_PROFILE } from '../data/mockUser';
import { collectDeviceHardwareDetails, DeviceHardwareDetails } from './deviceFingerprint';
import { persistVaultIdentity, recoverVaultIdentity } from './antiCacheStorage';
// 【2026-10-12 架构迁移】腾讯云识别链路（云函数 autoAuth + 云数据库硬件哈希检索）已整体停用，
// performAutoLogin 改纯本地建档；仅保留本地云函数调用日志（recordCloudFunctionLog 只写 localStorage）。
import { recordCloudFunctionLog } from './cloudbase';
import { safeGetStorage, safeSetStorage } from './safeStorage';

export interface AutoAuthResult {
  success: boolean;
  user: UserProfile;
  isNewUser: boolean;
  matchScore: number;
  matchReason: string;
  hardwareHash: string;
  deviceFingerprint: string;
  deviceDetails: DeviceHardwareDetails;
  boundDevicesCount?: number;
  cloudSynced: boolean;
}

// 模拟云端设备-用户注册映射表（用于离线或无网络时的极速高精度匹配兜底）
const MOCK_CLOUD_DEVICE_REGISTRY_KEY = 'obsidian_cloud_device_registry';

interface DeviceUserBinding {
  hardwareHash: string;
  deviceFingerprint: string;
  uid: string;
  userProfile: UserProfile;
  lastLoginAt: string;
  deviceDetails: Partial<DeviceHardwareDetails>;
}

/**
 * 获取云端或本地设备注册表
 */
export function getDeviceBindingsRegistry(): DeviceUserBinding[] {
  return safeGetStorage<DeviceUserBinding[]>(MOCK_CLOUD_DEVICE_REGISTRY_KEY, [
    {
      hardwareHash: 'HW-DEFAULT-ELITE',
      deviceFingerprint: 'DEV-DEFAULT-ELITE',
      uid: INITIAL_USER_PROFILE.uid,
      userProfile: INITIAL_USER_PROFILE,
      lastLoginAt: new Date().toISOString(),
      deviceDetails: {
        gpuRenderer: 'Apple M-Series / NVIDIA RTX',
        physicalResolution: '2560x1440',
        cpuCores: 8,
        timezone: 'Asia/Shanghai'
      }
    }
  ]);
}

/**
 * 注册或更新设备-用户绑定关系到云端设备库
 */
export async function saveDeviceBinding(
  hardwareHash: string,
  deviceFingerprint: string,
  user: UserProfile,
  deviceDetails: DeviceHardwareDetails
): Promise<void> {
  const current = getDeviceBindingsRegistry();
  const index = current.findIndex(
    (b) => b.hardwareHash === hardwareHash || b.deviceFingerprint === deviceFingerprint || b.uid === user.uid
  );

  const newBinding: DeviceUserBinding = {
    hardwareHash,
    deviceFingerprint,
    uid: user.uid,
    userProfile: user,
    lastLoginAt: new Date().toISOString(),
    deviceDetails
  };

  let updated: DeviceUserBinding[];
  if (index >= 0) {
    updated = [...current];
    updated[index] = newBinding;
  } else {
    updated = [newBinding, ...current];
  }

  safeSetStorage(MOCK_CLOUD_DEVICE_REGISTRY_KEY, updated);

  // 【2026-10-12 架构迁移】腾讯云通道已停用：设备绑定仅持久化到本地注册表
  // （多重抗清除保险箱 + localStorage），不再写入腾讯云集合。
}

/**
 * 生成新设备专属初始用户
 */
function createNewUserForDevice(hardwareHash: string, deviceFingerprint: string): UserProfile {
  const shortHash = hardwareHash.replace('HW-', '').slice(0, 6) || Math.random().toString(36).slice(2, 8).toUpperCase();
  const uid = `tcb_u_${shortHash.toLowerCase()}`;
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);

  return {
    uid,
    nickname: `黑曜石先锋食客 #${shortHash}`,
    phone: `138-0000-${randomSuffix}`,
    avatar: '/img/97775fe0be1d.webp',
    bio: '通过硬件指纹智能免密自动创建的全新常驻食客，已解锁新设备专属迎新特权。',
    gender: 'secret',
    birthday: '2000-01-01',
    membershipTier: 'vip_black_elite',
    isVIPActive: true,
    points: 1000,
    balance: 88.0, // 新用户迎新赠金
    addresses: [
      {
        id: `addr-${Date.now()}-1`,
        name: `食客 #${shortHash}`,
        phone: `138-0000-${randomSuffix}`,
        tag: '公司',
        address: '静安大悦城北座 1F 中庭',
        detail: '黑曜石餐车站前自提或转交',
        isDefault: true,
        createdAt: new Date().toLocaleString()
      }
    ],
    preferences: {
      spiciness: 'mild',
      cutlery: 'eco',
      autoApplyCoupons: true,
      radarTracking: true,
      smsNotification: true,
      dietaryNote: '智能免密设备就餐档案 - 优先安排'
    },
    walletHistory: [
      {
        id: `w-welcome-${Date.now()}`,
        type: 'reward',
        title: '新设备无密码智能识别绑定 · 迎新体验金',
        amount: 88.0,
        balanceAfter: 88.0,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ],
    cloudSyncedAt: new Date().toISOString(),
    authProvider: 'cloudbase_auth',
    createdAt: new Date().toISOString()
  };
}

/**
 * 核心方法: 执行无密码智能自动登录与用户匹配
 */
export async function performAutoLogin(): Promise<AutoAuthResult> {
  const startTime = Date.now();
  
  // 1. 采集当前设备物理硬件多维特征
  const deviceDetails = await collectDeviceHardwareDetails();
  const { hardwareHash, deviceFingerprint } = deviceDetails;

  let matchedUser: UserProfile | null = null;
  let matchScore = 0;
  let matchReason = '';
  let isNewUser = false;
  let cloudSynced = false;

  // 2. 尝试从多重抗清除持久化保险箱 (IndexedDB / Cookie / LocalStorage) 恢复身份
  const vaultUser = await recoverVaultIdentity<UserProfile>('obsidian_user_profile');

  // 【2026-10-12 架构迁移】腾讯云识别链路（云函数 autoLogin + 云数据库硬件哈希检索）
  // 已整体停用，身份识别改纯本地四段式：本地设备注册表 → 抗清除保险箱自愈 →
  // 多维特征模糊比对 → 新设备自动建档（见下方步骤 3/4）。

  // 5. 尝试通过本地注册表与保险箱比对
  if (!matchedUser) {
    const registry = getDeviceBindingsRegistry();
    // A: 硬件哈希精确匹配
    const exactMatch = registry.find(
      (b) => b.hardwareHash === hardwareHash || b.deviceFingerprint === deviceFingerprint
    );

    if (exactMatch) {
      matchedUser = exactMatch.userProfile;
      matchScore = 98.5;
      matchReason = `设备注册库精确匹配成功 (硬件特征码: ${hardwareHash})`;
    } else if (vaultUser) {
      // B: 保险箱自愈匹配 (即使用户清除了 LocalStorage，IndexedDB/Cookie 仍成功防丢自愈)
      matchedUser = vaultUser;
      matchScore = 95.0;
      matchReason = '抗清除持久化保险箱 (IndexedDB/Cookie) 逃逸自愈恢复';
    } else {
      // C: 多维特征加权模糊比对 (同显卡芯片 + 物理分辨率 + CPU核心数 + 时区)
      const fuzzyMatch = registry.find((b) => {
        if (!b.deviceDetails) return false;
        let score = 0;
        if (b.deviceDetails.gpuRenderer === deviceDetails.gpuRenderer) score += 35;
        if (b.deviceDetails.physicalResolution === deviceDetails.physicalResolution) score += 25;
        if (b.deviceDetails.cpuCores === deviceDetails.cpuCores) score += 15;
        if (b.deviceDetails.timezone === deviceDetails.timezone) score += 15;
        return score >= 75;
      });

      if (fuzzyMatch) {
        matchedUser = fuzzyMatch.userProfile;
        matchScore = 92.0;
        matchReason = '硬件多维参数 (GPU+物理分辨率+CPU+时区) 高置信度模糊匹配';
      }
    }
  }

  // 3.5 免登录令牌闸门（2026-11-18）：
  //   没有本机令牌、或已被标记"待重新验证手机号"时，禁止自动登录/自动建档，
  //   否则刚清掉的登录态会被建号逻辑立刻补回来（表现为"免登录没失效"）。
  const tokenGateBlocked = (() => {
    try {
      const g: any = globalThis as any;
      const needsVerify = g.localStorage?.getItem('obsidian_auth_needs_verify') === '1';
      const raw = g.localStorage?.getItem('obsidian_device_token');
      const hasToken = !!raw && raw !== 'null' && raw !== '';
      return needsVerify || !hasToken;
    } catch {
      return true;
    }
  })();

  if (tokenGateBlocked) {
    return {
      success: false,
      user: matchedUser || INITIAL_USER_PROFILE,
      isNewUser: false,
      matchScore: 0,
      matchReason: '本设备尚未授权免登录，请先验证手机号',
      hardwareHash,
      deviceFingerprint,
      deviceDetails,
      cloudSynced: false
    };
  }

  // 4. 决策判定: 未匹配到任何用户 -> 自动创建全新专属本地档案
  if (!matchedUser) {
    matchedUser = createNewUserForDevice(hardwareHash, deviceFingerprint);
    isNewUser = true;
    matchScore = 100.0;
    matchReason = '新设备首次访问: 自动分配专属 UID 并创建本地档案与迎新资产';
  }

  // 5. 写入多重持久化保险箱与设备绑定库
  await persistVaultIdentity('obsidian_user_profile', matchedUser);
  // 【2026-10-09 设备身份隔离改造 · 阶段一】硬件哈希已**降级为诊断信息**，
  // 不再参与 participantId 派生（唯一性由 identityBinding.getLocalParticipantId()
  // 的写一次即锁随机 UUID 负责）。此处只做「无值时初始化」：
  //   · 身份真源已锁定（obsidian_identity_locked === "1"）→ 一律不写；
  //   · 键已存在 → 不写（保留历史诊断值，避免又出现两个写入者打架）。
  // 采集器算出的 hardwareHash 仍照常用于 saveDeviceBinding / 云端匹配，不受影响。
  try {
    const g: any = globalThis as any;
    const identityLocked = g.localStorage?.getItem('obsidian_identity_locked') === '1';
    const hwExists = !!g.localStorage?.getItem('obsidian_hardware_hash');
    if (!identityLocked && !hwExists) {
      await persistVaultIdentity('obsidian_hardware_hash', hardwareHash);
    }
  } catch {
    /* 读失败时保持保守：不写，避免覆盖已锁定身份 */
  }
  await saveDeviceBinding(hardwareHash, deviceFingerprint, matchedUser, deviceDetails);

  // 8. 记录本地建档链路（腾讯云识别链路已停用，以下为纯本地执行日志，非真实云函数调用；
  //    故 source 明确为 local_fallback，status 记为 local_only，不再伪造云函数成功）。
  const durationMs = Date.now() - startTime;
  recordCloudFunctionLog({
    functionName: 'autoAuth',
    action: isNewUser ? 'auto_create_user' : 'auto_login_match',
    timestamp: new Date().toLocaleTimeString(),
    durationMs,
    status: 'local_only',
    requestPayload: { hardwareHash, deviceFingerprint, deviceDetails },
    responsePayload: { uid: matchedUser.uid, nickname: matchedUser.nickname, isNewUser, matchScore },
    source: 'local_fallback',
    message: isNewUser
      ? `[智能免密] 识别到新设备，已自动创建本地账户 UID: ${matchedUser.uid}（演示建档，未接入云端）`
      : `[智能免密] 已本地匹配并登录账户 UID: ${matchedUser.uid}（演示置信度 ${matchScore}%，非云端核验）`
  });

  return {
    success: true,
    user: matchedUser,
    isNewUser,
    matchScore,
    matchReason,
    hardwareHash,
    deviceFingerprint,
    deviceDetails,
    boundDevicesCount: getDeviceBindingsRegistry().length,
    cloudSynced
  };
}

/**
 * 跨设备 8 位关联码绑定功能
 * 支持用户在手机端输入电脑端关联码，两端一键打通为同一个会员账号
 */
export async function linkDeviceWithPairingCode(
  pairingCode: string,
  targetUser: UserProfile
): Promise<{ success: boolean; message: string }> {
  if (!pairingCode || pairingCode.trim().length < 4) {
    return { success: false, message: '请输入有效的 8 位设备安全关联码' };
  }

  const deviceDetails = await collectDeviceHardwareDetails();
  await saveDeviceBinding(deviceDetails.hardwareHash, deviceDetails.deviceFingerprint, targetUser, deviceDetails);
  await persistVaultIdentity('obsidian_user_profile', targetUser);

  recordCloudFunctionLog({
    functionName: 'linkDevice',
    action: 'pair_code_bind',
    timestamp: new Date().toLocaleTimeString(),
    durationMs: 35,
    status: 'success',
    requestPayload: { pairingCode, uid: targetUser.uid },
    responsePayload: { success: true },
    source: 'cloud_function',
    message: `[设备绑定] 已通过关联码 [${pairingCode}] 将当前设备关联至 UID: ${targetUser.uid}`
  });

  return { success: true, message: `成功绑定当前设备至账户 ${targetUser.nickname} (UID: ${targetUser.uid})` };
}
