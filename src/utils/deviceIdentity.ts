/**
 * 设备身份（阶段四，2026-10-09）：服务端签发 + 心跳撞车检测 + 设备码兜底
 * ----------------------------------------------------------------------------
 * 【要同时满足的两件事】
 *   ① 同一台手机的多个浏览器 → **同一个 uuid**
 *   ② 两台同型号手机         → **不同 uuid**
 *
 * 【为什么难】
 * 纯本地存储做不到 ①（localStorage 不跨浏览器）；纯设备指纹做不到 ②
 * （`deviceFingerprint.ts` 采集的 GPU/Canvas/音频全是**型号级**信号，同型号必然相同）。
 * 唯一能同时成立的地方是服务端，故引入 `devices` 表：按指纹认领 uuid。
 *
 * 【判据与边界（重要）】
 * 同一指纹下出现两个 uuid 时，服务端无法 100% 断定是「同设备换浏览器」还是
 * 「两台同型号手机」，只能靠心跳并发来猜：
 *   · 已有记录**没有活跃心跳**（>30s 没动静）→ 认定为同一台设备换浏览器 → **采纳**
 *   · 已有记录**正在活跃**（30s 内有心跳且 token 不同）→ 认定为另一台在用 → **不采纳**
 *     （此时本端保留自己的 uuid，同指纹允许并存多条）
 * 这条规则会误判的场景：两台同型号手机**先后**使用（间隔 >30s）→ 后者会采纳前者身份。
 * 这正是需要「设备码兜底」的原因：真机上用短码手动对齐，可控且零歧义。
 *
 * 【铁律】本模块全程静默失败 —— 身份是首屏关键路径，云端不可用时退回阶段一的
 * 本地随机 uuid，行为与改造前完全一致。
 */
import { wbDb } from './wbCloud';

/** 心跳周期（用户裁决：10s） */
const HEARTBEAT_INTERVAL_MS = 10_000;
/** 活跃判定窗口（用户裁决：30s）—— 30s 内有心跳即视为「另一台正在用」 */
const ACTIVE_WINDOW_MS = 30_000;

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let heartbeatToken = '';

function randomToken(): string {
  try {
    return (globalThis as any).crypto?.randomUUID?.().replace(/-/g, '').slice(0, 16) || '';
  } catch {
    return '';
  }
}

/** 6 位设备码（去掉易混淆的 0/O/1/I） */
function randomDeviceCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

/**
 * 粗粒度指纹（**只用于「疑似同一台设备」的粗筛**，不是身份依据）。
 * 刻意只用同步、廉价、同设备恒定的信号 —— 屏幕/像素比/语言/时区/平台。
 * 不复用 deviceFingerprint 的采集：它内部 await 的 OfflineAudioContext 在隐藏页
 * 永不 resolve（历史踩坑），而身份是首屏关键路径，不能挂在它上面。
 */
export function collectCoarseFingerprint(): string {
  try {
    const g: any = globalThis as any;
    const raw = [
      `${g.screen?.width || 0}x${g.screen?.height || 0}x${g.devicePixelRatio || 1}`,
      g.navigator?.language || '',
      (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        } catch {
          return '';
        }
      })(),
      g.navigator?.platform || ''
    ].join('|');
    // FNV-1a 短哈希（与 deviceFingerprint 同款思路，够用即可）
    let h = 0x811c9dc5;
    for (let i = 0; i < raw.length; i += 1) {
      h ^= raw.charCodeAt(i);
      h = (h * 0x01000193) >>> 0;
    }
    return `CF-${h.toString(16)}`;
  } catch {
    return 'CF-unknown';
  }
}

export interface DeviceIdentityResult {
  /** 本设备最终采用的 uuid */
  deviceUuid: string;
  /** 可见设备码（用于手动对齐同设备的另一个浏览器） */
  deviceCode: string;
  /** 是否采纳了服务端已有身份（判定为同设备换浏览器） */
  adopted: boolean;
  /** 服务端已有记录是否正在被别的设备活跃占用（撞车） */
  conflict: boolean;
  /** 云端是否可用（false = 走了本地兜底） */
  cloudOk: boolean;
}

function isActive(heartbeatAt: string | null | undefined): boolean {
  if (!heartbeatAt) return false;
  const t = new Date(String(heartbeatAt)).getTime();
  if (!Number.isFinite(t)) return false;
  return Date.now() - t < ACTIVE_WINDOW_MS;
}

/**
 * 认领/校验设备身份。建议在应用启动后 fire-and-forget 调用一次。
 * @param localPid 本端当前的 participantId（阶段一的本地随机 uuid）
 * @param fingerprint 设备指纹（型号级，仅用于「疑似同一台」的粗筛）
 */
export async function ensureDeviceIdentity(
  localPid: string,
  fingerprint: string,
  authUid?: string | null
): Promise<DeviceIdentityResult> {
  const fallback: DeviceIdentityResult = {
    deviceUuid: localPid,
    deviceCode: '',
    adopted: false,
    conflict: false,
    cloudOk: false
  };
  if (!localPid) return fallback;
  heartbeatToken = heartbeatToken || randomToken() || String(Date.now());
  const nowIso = new Date().toISOString();

  /**
   * 【已登录路径】认领依据从「指纹猜」升级为「账号认」：
   * 同一个 auth_uid 在任何设备、任何浏览器都指向同一个 device_uuid —— 不受同型号撞车影响。
   */
  if (authUid) {
    try {
      const { data: byUid, error: uidErr } = await wbDb
        .from('devices')
        .select('device_uuid,device_code')
        .eq('auth_uid', authUid)
        .limit(1);
      if (!uidErr && byUid && byUid.length > 0) {
        const target = byUid[0] as { device_uuid?: string; device_code?: string };
        const targetUuid = String(target.device_uuid || '');
        if (targetUuid && targetUuid !== localPid) {
          return {
            deviceUuid: targetUuid,
            deviceCode: String(target.device_code || ''),
            adopted: true,
            conflict: false,
            cloudOk: true
          };
        }
        if (targetUuid === localPid) {
          startHeartbeat(localPid);
          return {
            deviceUuid: localPid,
            deviceCode: String(target.device_code || ''),
            adopted: false,
            conflict: false,
            cloudOk: true
          };
        }
      }
      // 该账号还没绑过设备 → 把当前身份绑上去（没有记录就新建）
      const upd = await wbDb.from('devices').update({ auth_uid: authUid, last_seen_at: nowIso }).eq('device_uuid', localPid);
      if (upd.error) {
        await wbDb.from('devices').insert({
          device_uuid: localPid,
          fingerprint,
          auth_uid: authUid,
          device_code: randomDeviceCode(),
          heartbeat_token: heartbeatToken,
          heartbeat_at: nowIso,
          first_seen_at: nowIso,
          last_seen_at: nowIso
        });
      }
      startHeartbeat(localPid);
      return { deviceUuid: localPid, deviceCode: '', adopted: false, conflict: false, cloudOk: true };
    } catch {
      /* 登录路径失败 → 落到指纹路径，不阻塞 */
    }
  }

  try {
    // 查同指纹的全部记录
    const { data, error } = await wbDb
      .from('devices')
      .select('device_uuid,device_code,heartbeat_token,heartbeat_at')
      .eq('fingerprint', fingerprint)
      .limit(20);
    if (error) return fallback;

    const rows = (data || []) as Array<{
      device_uuid?: string;
      device_code?: string;
      heartbeat_token?: string;
      heartbeat_at?: string;
    }>;

    // ① 自己已注册 → 只刷新心跳
    const mine = rows.find((r) => r.device_uuid === localPid);
    if (mine) {
      await wbDb
        .from('devices')
        .update({ heartbeat_token: heartbeatToken, heartbeat_at: nowIso, last_seen_at: nowIso })
        .eq('device_uuid', localPid);
      startHeartbeat(localPid);
      return {
        deviceUuid: localPid,
        deviceCode: String(mine.device_code || ''),
        adopted: false,
        conflict: false,
        cloudOk: true
      };
    }

    // ② 同指纹下已有别的记录 —— 用心跳活跃度判断「同设备换浏览器」还是「另一台在用」
    const others = rows.filter((r) => r.device_uuid && r.device_uuid !== localPid);
    const activeOther = others.find((r) => isActive(r.heartbeat_at));

    if (others.length > 0 && !activeOther) {
      // 都安静着 → 认定为同一台设备换浏览器，采纳第一条（保持老身份连续）
      const target = others[0];
      await wbDb
        .from('devices')
        .update({ heartbeat_token: heartbeatToken, heartbeat_at: nowIso, last_seen_at: nowIso })
        .eq('device_uuid', String(target.device_uuid));
      return {
        deviceUuid: String(target.device_uuid),
        deviceCode: String(target.device_code || ''),
        adopted: true,
        conflict: false,
        cloudOk: true
      };
    }

    // ③ 首次出现，或判定为撞车（别人正在用）→ 建立自己的记录
    let code = '';
    for (let attempt = 0; attempt < 5 && !code; attempt += 1) {
      const candidate = randomDeviceCode();
      const ins = await wbDb.from('devices').insert({
        device_uuid: localPid,
        fingerprint,
        device_code: candidate,
        heartbeat_token: heartbeatToken,
        heartbeat_at: nowIso,
        first_seen_at: nowIso,
        last_seen_at: nowIso
      });
      if (!ins.error) code = candidate; // device_code 有唯一约束，撞了就换一个重试
    }
    startHeartbeat(localPid);
    return {
      deviceUuid: localPid,
      deviceCode: code,
      adopted: false,
      conflict: !!activeOther,
      cloudOk: true
    };
  } catch {
    return fallback;
  }
}

/** 心跳：让别的同类设备知道「这个 uuid 正被占用」（撞车检测的依据） */
export function startHeartbeat(deviceUuid: string): void {
  if (!deviceUuid) return;
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  const beat = () => {
    void (async () => {
      try {
        await wbDb
          .from('devices')
          .update({ heartbeat_at: new Date().toISOString(), heartbeat_token: heartbeatToken })
          .eq('device_uuid', deviceUuid);
      } catch {
        /* 心跳失败静默，下一轮再来 */
      }
    })();
  };
  beat();
  heartbeatTimer = setInterval(beat, HEARTBEAT_INTERVAL_MS);
}

export function stopHeartbeat(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

export function getDeviceCodeCached(): string {
  try {
    return String((globalThis as any).localStorage?.getItem('obsidian_device_code') || '');
  } catch {
    return '';
  }
}

/**
 * 设备码兜底：按短码查到对应 uuid，供调用方把本端身份强制对齐到它。
 * 典型用法：同一台手机的第二个浏览器输入第一个浏览器显示的 6 位码。
 */
export async function findUuidByDeviceCode(code: string): Promise<string | null> {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return null;
  try {
    const { data, error } = await wbDb
      .from('devices')
      .select('device_uuid')
      .eq('device_code', normalized)
      .limit(1);
    if (error || !data || data.length === 0) return null;
    return String((data[0] as { device_uuid?: string }).device_uuid || '') || null;
  } catch {
    return null;
  }
}
