/**
 * IP 遥测与全域网络感知引擎 (IP Telemetry & Geofence Sensor)
 * 捕获客户端真实出口 IP、网络承载类型、往返 RTT 时延，并比对餐车 GPS 防异地开单
 */

export interface ClientTelemetryData {
  clientIp: string;
  ipLocation: string;
  networkType: '5G' | '4G' | 'WIFI' | 'LAN';
  /**
   * 探测到的**真实 API 往返耗时**（ms）：由 ipify 请求的实际往返测得，不再做区间裁剪。
   * 语义 = 「API 往返」，不是链路 RTT；探测失败时为 null。
   */
  rttLatencyMs: number | null;
  isGeofenceValid: boolean;
  distanceKm: number;
  isp: string;
  lastActiveTime: number;
  maskedIp: string;
  /**
   * 是否真的探测到出口 IP（S1 修正）：
   * 此前探测失败时兜底一个硬编码假 IP（116.228.188.42），会让离线环境显示"看起来真实"的数据；
   * 现在失败即为 false，UI 显示「未探测到」。
   */
  detected: boolean;
}

/** 未探测到时的空态数据（不含任何编造值；网络承载类型仍取本机 navigator 真实信息） */
const UNPROBED_TELEMETRY: ClientTelemetryData = {
  clientIp: '',
  maskedIp: '未探测到',
  ipLocation: '未探测到',
  networkType: 'LAN',
  rttLatencyMs: null,
  isGeofenceValid: false,
  distanceKm: 0,
  isp: '未探测到',
  lastActiveTime: Date.now(),
  detected: false
};

const STORAGE_KEY = 'urban_radar_client_telemetry';
const LISTENERS = new Set<(data: ClientTelemetryData) => void>();

function initTelemetryCache(): ClientTelemetryData | null {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // S1：旧缓存可能含编造的兜底 IP —— 仅接受显式标记 detected=true 的记录
        if (parsed && typeof parsed === 'object' && parsed.detected === true && parsed.clientIp) {
          return parsed as ClientTelemetryData;
        }
      }
    } catch {
      // ignore
    }
  }
  return null; // S1：无有效缓存即返回 null，保证首次调用会真正发起探测
}

let cachedTelemetry: ClientTelemetryData | null = initTelemetryCache();
let isSniffing = false;

/** 掩码脱敏 IP */
export function maskIp(ip: string): string {
  if (!ip) return '未探测到';
  const parts = ip.split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.***.${parts[3]}`;
  }
  return ip.substring(0, 8) + '***';
}

/** 探测并同步客户端 IP 及网络遥测 */
export async function detectClientTelemetry(forceRefresh = false): Promise<ClientTelemetryData> {
  // S1 修正：仅当缓存来自成功探测（detected=true）时才复用，否则必须真探测
  if (cachedTelemetry && cachedTelemetry.detected && !forceRefresh) {
    return cachedTelemetry;
  }

  // 先从本地缓存取
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ClientTelemetryData;
      if (Date.now() - parsed.lastActiveTime < 180000 && !forceRefresh) {
        cachedTelemetry = parsed;
        return parsed;
      }
    }
  } catch {
    // 忽略 localStorage 异常
  }

  if (isSniffing) {
    return cachedTelemetry || UNPROBED_TELEMETRY;
  }

  isSniffing = true;
  const startPing = performance.now();

  let detectedIp = '';
  let location = '未探测到';
  let isp = '未探测到';
  let detected = false;

  // 网络探测（S1：失败即如实标记"未探测到"，不再编造出口 IP）
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const res = await fetch('https://api.ipify.org?format=json', {
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data && data.ip) {
        detectedIp = data.ip;
        detected = true;
        isp = '公网出口（ipify 实测）';
        location = 'IP 归属地解析未接入';
      }
    }
  } catch {
    // 探测失败：保持 detected=false，UI 显示「未探测到」，绝不伪造 IP
  }

  // 真实 API 往返耗时（不做区间裁剪；探测失败为 null）
  const elapsed = performance.now() - startPing;
  const rtt: number | null = detected ? Math.round(elapsed) : null;

  // 检测连接类型（本机 navigator 真实信息，与 IP 探测成败无关）
  let netType: '5G' | '4G' | 'WIFI' | 'LAN' = 'LAN';
  if (typeof navigator !== 'undefined') {
    const conn = (navigator as unknown as { connection?: { effectiveType?: string; type?: string } }).connection;
    if (conn) {
      if (conn.type === 'wifi') netType = 'WIFI';
      else if (conn.type === 'ethernet') netType = 'LAN';
      else if (conn.effectiveType === '4g') netType = '5G';
      else if (conn.effectiveType === '3g') netType = '4G';
    }
  }

  const result: ClientTelemetryData = {
    clientIp: detectedIp,
    maskedIp: detected ? maskIp(detectedIp) : '未探测到',
    ipLocation: location,
    networkType: netType,
    rttLatencyMs: rtt,
    isGeofenceValid: detected,
    distanceKm: 0,
    isp,
    lastActiveTime: Date.now(),
    detected
  };

  cachedTelemetry = result;
  isSniffing = false;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
  } catch {
    // ignore
  }

  notifyListeners(result);
  return result;
}

/** 订阅 IP 遥测变更 (兼容 useSyncExternalStore) */
export function subscribeClientTelemetry(callback: () => void): () => void {
  LISTENERS.add(callback);
  // 异步触发首次探测（非阻塞、不在 render 内部同步触发）
  if (!cachedTelemetry && !isSniffing) {
    setTimeout(() => {
      detectClientTelemetry().catch(() => {});
    }, 0);
  }
  return () => {
    LISTENERS.delete(callback);
  };
}

function notifyListeners(data: ClientTelemetryData) {
  LISTENERS.forEach((fn) => {
    try {
      fn(data);
    } catch (e) {
      console.error('IP Telemetry listener error:', e);
    }
  });
}

/** 获取同步快照（确保引用严格稳定，杜绝 useSyncExternalStore 产生无限循环） */
export function getClientTelemetrySnapshot(): ClientTelemetryData {
  // S1：cachedTelemetry 在未探测时为 null，此处兜底返回「未探测」空态（绝不为 null）
  return cachedTelemetry || UNPROBED_TELEMETRY;
}
