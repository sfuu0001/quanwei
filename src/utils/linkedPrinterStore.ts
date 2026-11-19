/**
 * 已链接设备注册表（单一真源）
 * 编号: PRD-PRT-2026-002 · 存储键 `obsidian_linked_printers`
 * ---------------------------------------------------------------------------
 * 为什么单独建注册表：设备原本散在 `obsidian_bt_printers`（已链接）与
 * `obsidian_detected_printers`（扫描到）两处，语义重叠、无单一真源；且两者都
 * **没有命名/备注字段**。本模块提供统一读写 + 一次性迁移 + 会话可用性跟踪。
 *
 * 迁移策略（安全优先）：
 *   · 首次读取时若新键不存在而旧键有数据 → 迁移；
 *   · **先备份旧键**（`obsidian_bt_printers_backup_v1`），**不删除**原键；
 *   · 迁移后写新键，旧键保留只读，便于回滚。
 */
import type { BluetoothPrinterDevice, PrinterConnectionType } from '../types';
import {
  type LinkedPrinterDevice,
  type PrinterProtocol,
  deviceIdentityKey,
  deviceLabel,
} from '../types/linkedPrinter';

export const LINKED_STORAGE_KEY = 'obsidian_linked_printers';
export const LEGACY_BT_KEY = 'obsidian_bt_printers';
export const LEGACY_BACKUP_KEY = 'obsidian_bt_printers_backup_v1';
export const LINKED_CHANGED_EVENT = 'obsidian_linked_printers_changed';

// ---------------------------------------------------------------------------
// 会话可用性（内存态）：WebUSB / Web Bluetooth 的授权只在当前页面会话有效
// ---------------------------------------------------------------------------
const sessionAvailable = new Set<string>();

/** 真实握手成功后标记为「当前可用」 */
export function markSessionAvailable(id: string): void {
  if (id) sessionAvailable.add(id);
}
export function unmarkSessionAvailable(id: string): void {
  sessionAvailable.delete(id);
}
/** 会话内是否持有可用句柄。刷新后自然为空 —— 这是诚实的状态，不是 bug。 */
export function isSessionAvailable(id: string): boolean {
  return sessionAvailable.has(id);
}
export function clearSessionAvailability(): void {
  sessionAvailable.clear();
}

// ---------------------------------------------------------------------------
// 迁移
// ---------------------------------------------------------------------------
function inferProtocol(d: BluetoothPrinterDevice): PrinterProtocol {
  const ct = d.connectionType as PrinterConnectionType | undefined;
  if (ct) return ct as PrinterProtocol;
  if (d.macAddress) return 'bluetooth';
  if (d.usbVendorId) return 'usb';
  if (d.ipAddress) return 'network';
  return 'bluetooth';
}

function migrateFromLegacy(legacy: BluetoothPrinterDevice[]): LinkedPrinterDevice[] {
  const now = new Date().toISOString();
  return legacy.map((d) => ({
    id: d.id || `link-${Math.random().toString(36).slice(2, 9)}`,
    // 硬件名取自型号，显示名沿用原 name，避免迁移后名字变化让用户困惑
    hardwareName: d.modelBrand || d.name || '未知机型',
    displayName: d.name || undefined,
    protocol: inferProtocol(d),
    macAddress: d.macAddress,
    usbVendorId: d.usbVendorId,
    usbProductId: d.usbProductId,
    ipAddress: d.ipAddress,
    port: d.port ?? 9100,
    paperWidth: d.paperWidth || '80mm',
    modelBrand: d.modelBrand,
    firmwareVersion: d.firmwareVersion,
    copies: d.copies,
    batteryLevel: d.batteryLevel,
    signalRssi: d.signalRssi,
    registered: true,
    linkedAt: now,
    lastPrintedAt: d.lastPrintedAt,
  }));
}

// ---------------------------------------------------------------------------
// 读写
// ---------------------------------------------------------------------------
export function getLinkedPrinters(): LinkedPrinterDevice[] {
  try {
    const raw = localStorage.getItem(LINKED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }

    // 新键不存在 → 尝试从旧键一次性迁移
    const legacyRaw = localStorage.getItem(LEGACY_BT_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (Array.isArray(legacy) && legacy.length) {
        try {
          // 先备份，不删除原键（可回滚）
          localStorage.setItem(LEGACY_BACKUP_KEY, legacyRaw);
        } catch {
          /* 备份失败不阻断迁移，但保留原键 */
        }
        const migrated = migrateFromLegacy(legacy as BluetoothPrinterDevice[]);
        localStorage.setItem(LINKED_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    /* 读失败按空列表处理，由调用方决定提示 */
  }
  return [];
}

export function saveLinkedPrinters(list: LinkedPrinterDevice[]): void {
  try {
    localStorage.setItem(LINKED_STORAGE_KEY, JSON.stringify(list));
  } catch {
    throw new Error('本地存储写入失败（可能处于隐私模式或存储已满）');
  }
  try {
    window.dispatchEvent(new CustomEvent(LINKED_CHANGED_EVENT, { detail: list }));
  } catch {
    /* ignore */
  }
}

export function upsertLinkedPrinter(dev: LinkedPrinterDevice): LinkedPrinterDevice[] {
  const list = getLinkedPrinters();
  // 物理同一性去重（IA-2026-09-28）：同寻址信息的真机无论链接几次只保留一行。
  // 关键：沿用**既有条目的 id** —— 档口接口的 boundDeviceId 指向它，换 id 会留下悬空绑定。
  const identity = deviceIdentityKey(dev);
  const dupIdx = identity
    ? list.findIndex((d) => deviceIdentityKey(d) === identity)
    : -1;
  if (dupIdx >= 0) {
    const prev = list[dupIdx];
    const merged: LinkedPrinterDevice = {
      ...dev,
      id: prev.id, // 绑定引用不悬空
      // 用户没填显示名/备注时不得清掉既有值；两侧都归一化空白
      displayName: dev.displayName?.trim() || prev.displayName?.trim(),
      remark: dev.remark?.trim() || prev.remark?.trim(),
      linkedAt: prev.linkedAt || dev.linkedAt,
      // 握手结果取较新的一次
      lastHandshake:
        prev.lastHandshake && (!dev.lastHandshake || prev.lastHandshake.at >= dev.lastHandshake.at)
          ? prev.lastHandshake
          : dev.lastHandshake,
    };
    const next = list.map((d) => (d.id === prev.id ? merged : d));
    saveLinkedPrinters(next);
    return next;
  }
  const idx = list.findIndex((d) => d.id === dev.id);
  const next = idx >= 0 ? list.map((d) => (d.id === dev.id ? { ...d, ...dev } : d)) : [...list, dev];
  saveLinkedPrinters(next);
  return next;
}

/**
 * 存量重复合并（IA-2026-09-28）：修复上线前已产生的「同一台机器多行」数据。
 * 保留最早链接条目的 id；被合并掉的 id 若已被接口绑定，**重指向**到保留 id，不留悬空引用。
 * 幂等：无重复时零写入。
 */
export function dedupeLinkedPrinters(): LinkedPrinterDevice[] {
  const list = getLinkedPrinters();
  const byKey = new Map<string, LinkedPrinterDevice>();
  const idAlias = new Map<string, string>(); // 被合并 id → 保留 id
  const kept: LinkedPrinterDevice[] = [];
  for (const d of list) {
    const key = deviceIdentityKey(d);
    if (!key) { kept.push(d); continue; }
    const prev = byKey.get(key);
    if (!prev) { byKey.set(key, d); kept.push(d); continue; }
    // prev 与 d 是同一台机器：合并进 prev（保留先出现的，即最早的链接）
    idAlias.set(d.id, prev.id);
    prev.displayName = prev.displayName?.trim() || d.displayName?.trim();
    prev.remark = prev.remark?.trim() || d.remark?.trim();
    prev.linkedAt = (prev.linkedAt && d.linkedAt && prev.linkedAt <= d.linkedAt) ? prev.linkedAt : (d.linkedAt || prev.linkedAt);
    prev.lastHandshake =
      prev.lastHandshake && (!d.lastHandshake || prev.lastHandshake.at >= d.lastHandshake.at)
        ? prev.lastHandshake
        : d.lastHandshake;
  }
  if (idAlias.size === 0) return list;

  // 接口侧绑定重指向，不留悬空 boundDeviceId
  try {
    const stationsRaw = localStorage.getItem('obsidian_printer_stations');
    if (stationsRaw) {
      const stations = JSON.parse(stationsRaw);
      if (Array.isArray(stations)) {
        let repointed = 0;
        const nextStations = stations.map((s: { boundDeviceId?: string }) => {
          if (s && s.boundDeviceId && idAlias.has(s.boundDeviceId)) {
            repointed++;
            return { ...s, boundDeviceId: idAlias.get(s.boundDeviceId) };
          }
          return s;
        });
        if (repointed > 0) {
          localStorage.setItem('obsidian_printer_stations', JSON.stringify(nextStations));
          window.dispatchEvent(new CustomEvent('obsidian_printer_stations_changed', { detail: nextStations }));
        }
      }
    }
  } catch { /* 站点重指向失败不阻断设备去重 */ }

  saveLinkedPrinters(kept);
  return kept;
}

export function removeLinkedPrinter(id: string): LinkedPrinterDevice[] {
  const next = getLinkedPrinters().filter((d) => d.id !== id);
  saveLinkedPrinters(next);
  unmarkSessionAvailable(id);
  return next;
}

// ---------------------------------------------------------------------------
// 接口 ↔ 设备 的绑定 / 解绑（PRD-PRT-2026-003 第六~九章）
// ---------------------------------------------------------------------------
/**
 * 哪些虚拟接口引用了这台设备。
 * 用途有二：① 移除设备前的**引用守卫**；② 界面上展示「被 N 个接口引用」。
 * 判定口径与 `resolveStationForDevice` 保持一致（boundDeviceId 优先，寻址信息回落）。
 */
export function stationsReferencingDevice<
  T extends {
    id: string;
    boundDeviceId?: string;
    deviceIp?: string;
    macAddress?: string;
    usbVendorId?: string;
  }
>(deviceId: string, devices: LinkedPrinterDevice[], stations: T[]): T[] {
  const device = devices.find((d) => d.id === deviceId);
  if (!device) return [];
  return stations.filter((s) => {
    if (s.boundDeviceId) return s.boundDeviceId === deviceId;
    // 兼容早期"接口直接填 IP/MAC"的存量数据
    if (device.ipAddress && s.deviceIp && s.deviceIp === device.ipAddress) return true;
    if (device.macAddress && s.macAddress && s.macAddress === device.macAddress) return true;
    if (device.usbVendorId && s.usbVendorId && s.usbVendorId === device.usbVendorId) return true;
    return false;
  });
}

/** 设备协议 → 接口 connectionType（serial 的物理链路本质是 USB，故归入 usb） */
export function connectionTypeOfDevice(device: LinkedPrinterDevice): PrinterConnectionType {
  return device.protocol === 'serial' ? 'usb' : device.protocol;
}

/**
 * 把一台已链接设备绑到某个虚拟接口。
 *
 * **铁规则：绑定即同步信道。** 只写 `boundDeviceId` 而不写 `connectionType` /
 * `windowsPrinterName`，`resolveChannel` 就会用残留的 `deviceIp` 兜底把本机桥误判成网口
 * （本次已实测踩到），表现为「卡片显示已绑定、点击却打不通」。
 */
export function bindStationToDevice<T extends object>(
  station: T,
  device: LinkedPrinterDevice
): T {
  return {
    ...station,
    boundDeviceId: device.id,
    connectionType: connectionTypeOfDevice(device),
    windowsPrinterName: device.windowsPrinterName,
    // 寻址信息一并对齐，避免解绑后残留旧地址造成误判
    deviceIp: device.ipAddress ?? '',
    port: device.port ?? 9100,
    macAddress: device.macAddress,
    usbVendorId: device.usbVendorId,
    usbProductId: device.usbProductId,
  } as T;
}

/**
 * 解绑：只断「出单去向」，**接口本身与它的分单规则原样保留**。
 * 特别地：`stationType` / `categoriesHandled` / `name` 一律不得改动 ——
 * 否则用户解绑一次就丢掉了品类配置，且极难恢复（方案 §11.6）。
 * 寻址字段一并清空，防止解绑后仍被 `resolveChannel` 兜底判成网口。
 */
export function unbindStationFromDevice<T extends object>(station: T): T {
  return {
    ...station,
    boundDeviceId: undefined,
    connectionType: undefined,
    windowsPrinterName: undefined,
    deviceIp: '',
    macAddress: undefined,
    usbVendorId: undefined,
    usbProductId: undefined,
  } as T;
}

export interface RemoveDeviceResult {
  ok: boolean;
  /** 需要用户二次确认（仍被接口引用且未开启级联） */
  needConfirm?: boolean;
  /** 引用它的接口（确认文案与级联解绑都用它） */
  referencing?: { id: string; name: string }[];
  error?: string;
  list?: LinkedPrinterDevice[];
}

/**
 * 带**引用守卫**的移除设备。
 *
 * 为什么必须有守卫：`removeLinkedPrinter` 此前是**死代码**（全仓零调用者），
 * 一旦被直接接上删除按钮，删掉被引用的设备就会留下悬空的 `boundDeviceId` ——
 * 表现为「卡片显示已绑定、点击却打不出去」，是最难排查的一类故障。
 *
 * 注意：级联解绑**由调用方执行**（它持有接口存储），本函数只如实返回引用清单，
 * 不做跨存储的隐式写入。
 */
export function removeLinkedPrinterGuarded(
  deviceId: string,
  stations: {
    id: string;
    name?: string;
    boundDeviceId?: string;
    deviceIp?: string;
    macAddress?: string;
    usbVendorId?: string;
  }[],
  opts: { cascade?: boolean } = {}
): RemoveDeviceResult {
  const devices = getLinkedPrinters();
  if (!devices.some((d) => d.id === deviceId)) return { ok: false, error: '设备不存在' };
  const refs = stationsReferencingDevice(deviceId, devices, stations);
  if (refs.length > 0 && !opts.cascade) {
    return {
      ok: false,
      needConfirm: true,
      referencing: refs.map((s) => ({ id: s.id, name: s.name || s.id })),
      error: `该设备正被 ${refs.length} 个接口引用`,
    };
  }
  return {
    ok: true,
    referencing: refs.map((s) => ({ id: s.id, name: s.name || s.id })),
    list: removeLinkedPrinter(deviceId),
  };
}

// ---------------------------------------------------------------------------
// 命名与备注（PRD-PRT-2026-002 第七章）
// ---------------------------------------------------------------------------
export const DISPLAY_NAME_MAX = 24;
export const REMARK_MAX = 60;

export function renameLinkedPrinter(
  id: string,
  displayName: string
): { ok: boolean; error?: string; list?: LinkedPrinterDevice[] } {
  const clean = String(displayName || '').trim().slice(0, DISPLAY_NAME_MAX);
  const list = getLinkedPrinters();
  if (!list.some((d) => d.id === id)) return { ok: false, error: '设备不存在' };
  // 显示名允许重复（店里可能真有两台「后厨机」），故不做唯一性校验
  const next = list.map((d) => (d.id === id ? { ...d, displayName: clean } : d));
  try {
    saveLinkedPrinters(next);
    return { ok: true, list: next };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message || '保存失败' };
  }
}

export function remarkLinkedPrinter(
  id: string,
  remark: string
): { ok: boolean; error?: string; list?: LinkedPrinterDevice[] } {
  const clean = String(remark || '').trim().slice(0, REMARK_MAX);
  const list = getLinkedPrinters();
  if (!list.some((d) => d.id === id)) return { ok: false, error: '设备不存在' };
  const next = list.map((d) => (d.id === id ? { ...d, remark: clean } : d));
  try {
    saveLinkedPrinters(next);
    return { ok: true, list: next };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message || '保存失败' };
  }
}

// ---------------------------------------------------------------------------
// 握手结果落库（真实结果，不编造延迟）
// ---------------------------------------------------------------------------
export function recordHandshake(
  id: string,
  result: {
    ok: boolean;
    channel: PrinterProtocol;
    latencyMs?: number;
    detail: string;
    viaBridge?: boolean;
  }
): LinkedPrinterDevice[] {
  const list = getLinkedPrinters();
  const next = list.map((d) =>
    d.id === id ? { ...d, lastHandshake: { ...result, at: new Date().toISOString() } } : d
  );
  if (result.ok) markSessionAvailable(id);
  else unmarkSessionAvailable(id);
  saveLinkedPrinters(next);
  return next;
}

/** 便捷：按 id 取设备 */
export function findLinkedPrinter(id?: string): LinkedPrinterDevice | undefined {
  if (!id) return undefined;
  return getLinkedPrinters().find((d) => d.id === id);
}

/** 便捷：设备标签 */
export { deviceLabel };

// ---------------------------------------------------------------------------
// 设备 ↔ 虚拟接口 的绑定解析
// ---------------------------------------------------------------------------
/**
 * 找出某台已链接设备对应的虚拟接口（分单规则）。
 * 优先按 `boundDeviceId` 精确匹配；其次按寻址信息（IP / MAC / VID）回落匹配，
 * 以便兼容早期"接口直接填 IP"的存量数据。
 */
export function resolveStationForDevice<T extends {
  id: string;
  boundDeviceId?: string;
  deviceIp?: string;
  macAddress?: string;
  usbVendorId?: string;
}>(device: LinkedPrinterDevice, stations: T[]): T | undefined {
  const byId = stations.find((s) => s.boundDeviceId && s.boundDeviceId === device.id);
  if (byId) return byId;

  return stations.find((s) => {
    if (device.ipAddress && s.deviceIp && s.deviceIp === device.ipAddress) return true;
    if (device.macAddress && s.macAddress && s.macAddress === device.macAddress) return true;
    if (device.usbVendorId && s.usbVendorId && s.usbVendorId === device.usbVendorId) return true;
    return false;
  });
}

/** 某虚拟接口绑定的设备（反向解析） */
export function resolveDeviceForStation(
  station: { boundDeviceId?: string; deviceIp?: string; macAddress?: string; usbVendorId?: string } | undefined,
  devices: LinkedPrinterDevice[]
): LinkedPrinterDevice | undefined {
  if (!station) return undefined;
  if (station.boundDeviceId) {
    const hit = devices.find((d) => d.id === station.boundDeviceId);
    if (hit) return hit;
  }
  return devices.find((d) => {
    if (d.ipAddress && station.deviceIp && station.deviceIp === d.ipAddress) return true;
    if (d.macAddress && station.macAddress && station.macAddress === d.macAddress) return true;
    if (d.usbVendorId && station.usbVendorId && station.usbVendorId === d.usbVendorId) return true;
    return false;
  });
}
