/**
 * 出单去向解析器（唯一真源）
 * 编号: PRD-PRT-2026-003 · 方案 §三
 * ---------------------------------------------------------------------------
 * 为什么必须抽成纯函数：
 *   此前**手动按钮**（`runNodeAction`）完全不看接管状态，只查这张卡自己绑没绑设备；
 *   而**自动派单**（`autoPrintDispatcherEngine`）另写了一套 `connectionType` if-else
 *   去看接管。两套逻辑必然漂移 —— 已经漂移出两个真实缺陷：
 *     ① 接口被接管了，点「测试出单」照样去查自己（与总控卡的「被 X 接管中」自相矛盾）；
 *     ② 自动派单的接管分支不认识 `'bridge'`，总控绑到本机桥后自动派单会失败、手动反而能出纸。
 *
 * 本模块把「出单去哪台设备」收敛为**一处判定**，手动与自动共用，结构上不再可能漂移。
 * 纯函数、无副作用、可单测。
 */
import type { PrinterStation, PrinterConnectionType } from '../../../../types';
import {
  type LinkedPrinterDevice,
  deviceAddress,
  deviceLabel,
} from '../../../../types/linkedPrinter';
import { resolveChannel, type ActionChannel } from '../../../../utils/printClusterCommands';
import { resolveDeviceForStation } from '../../../../utils/linkedPrinterStore';

// ---------------------------------------------------------------------------
// 契约
// ---------------------------------------------------------------------------
export type TakeoverSnapshot = {
  enabled: boolean;
  /** 接管总控的**虚拟接口 id**（`PrinterStation.id`，不是设备 id） */
  stationId: string;
};

export type DispatchContext = {
  stations: PrinterStation[];
  devices: LinkedPrinterDevice[];
  takeover: TakeoverSnapshot;
};

/** 需要用户决策（不能静默失败，也不能乱打） */
export type DecisionReason =
  /** 未被接管，且本接口自己也未绑定任何真实设备 → 弹决策口 */
  | 'unbound-no-takeover'
  /** 接管已开启，但总控接口自己没绑定设备 → 提示「接管机还没绑定设备」 */
  | 'takeover-master-unbound';

/** 明确阻断（有真实原因，发不出去） */
export type BlockedReason =
  | 'station-missing'
  | 'takeover-master-missing'
  | 'takeover-master-offline'
  | 'takeover-master-no-paper';

export type DispatchTarget =
  | {
      kind: 'device';
      /** 实际承接出纸的**接口**（接管生效时 = 总控接口，否则 = 本接口） */
      station: PrinterStation;
      /** 若该接口绑定了已链接设备则带上；存量"接口直接填 IP"的数据为 undefined */
      device?: LinkedPrinterDevice;
      via: 'takeover' | 'self';
      channel: ActionChannel;
      /** 界面药丸文案，如「接管机「POS-80」」 */
      label: string;
      /** 详情（Toast / 遥测行 / title） */
      detail: string;
    }
  | { kind: 'needs-decision'; station: PrinterStation; reason: DecisionReason; label: string; detail: string }
  | { kind: 'blocked'; station: PrinterStation; reason: BlockedReason; label: string; detail: string };

// ---------------------------------------------------------------------------
// 辅助判定
// ---------------------------------------------------------------------------
/** 接口是否声明了任何真实物理信道（存量数据可能只填 IP/MAC 而不建设备记录） */
export function stationHasPhysicalTarget(s: PrinterStation | undefined | null): boolean {
  if (!s) return false;
  return !!(s.connectionType || s.deviceIp || s.macAddress || s.usbVendorId);
}

function online(s: PrinterStation): boolean {
  return s.status === 'online';
}

/** 目标设备的展示名：优先已链接设备的显示名，回落接口自身命名 */
function targetLabel(s: PrinterStation, d?: LinkedPrinterDevice): string {
  if (d) return deviceLabel(d);
  return s.name || s.id;
}

/**
 * 出单去向解析（判定顺序**严格按此短路**，不得并行猜测）：
 *   1. 本接口不存在                → blocked(station-missing)
 *   2. 本接口 == 接管总控自身       → device(via=self)   ← 它是**承接方**，不受自己接管
 *   3. 接管关闭                    → 自身绑定？device(via=self) : needs-decision(unbound-no-takeover)
 *   4. 接管开启（本接口 ≠ 总控）
 *        总控接口不存在            → blocked(takeover-master-missing)
 *        总控接口非在线            → blocked(takeover-master-offline)
 *        总控接口缺纸              → blocked(takeover-master-no-paper)
 *        总控无任何物理目标        → needs-decision(takeover-master-unbound)
 *        否则                      → device(via=takeover)
 */
export function resolveDispatchTarget(stationId: string, ctx: DispatchContext): DispatchTarget {
  const station = ctx.stations.find((s) => s.id === stationId);
  if (!station) {
    return {
      kind: 'blocked',
      station: { id: stationId, name: stationId } as PrinterStation,
      reason: 'station-missing',
      label: '接口不存在',
      detail: '该虚拟接口已不在配置中（可能已被删除）。',
    };
  }

  const tk = ctx.takeover;
  const master = tk.enabled && tk.stationId ? ctx.stations.find((s) => s.id === tk.stationId) : undefined;
  const deviceOf = (s: PrinterStation) => resolveDeviceForStation(s, ctx.devices);

  // ② 接管总控自身：承接方，直接走自己的设备
  if (tk.enabled && tk.stationId === station.id) {
    const d = deviceOf(station);
    return {
      kind: 'device',
      station,
      device: d,
      via: 'self',
      channel: resolveChannel(station),
      label: `本机「${targetLabel(station, d)}」`,
      detail: `本接口即单机接管总控（承接方），出单直接走它自己的设备。`,
    };
  }

  // ④ 接管开启，本接口 ≠ 总控 → 出单权已交出
  if (tk.enabled) {
    if (!master) {
      return {
        kind: 'blocked',
        station,
        reason: 'takeover-master-missing',
        label: '接管失联',
        detail: '单机接管已开启，但总控接口已不在配置中；按既定策略**不降级到其他档口**，出单已停发。请在「单机接管总控」卡中重新指定收纳目标。',
      };
    }
    if (!online(master)) {
      return {
        kind: 'blocked',
        station,
        reason: 'takeover-master-offline',
        label: `接管机「${targetLabel(master, deviceOf(master))}」离线`,
        detail: '接管机离线。接管模式下**不降级到其他档口**（避免账实不符），出单已停发。',
      };
    }
    if (master.sensorStatus?.paperOut) {
      return {
        kind: 'blocked',
        station,
        reason: 'takeover-master-no-paper',
        label: `接管机「${targetLabel(master, deviceOf(master))}」缺纸`,
        detail: '接管机缺纸，请立即换卷；接管模式下不降级到其他档口。',
      };
    }
    const md = deviceOf(master);
    if (!md && !stationHasPhysicalTarget(master)) {
      return {
        kind: 'needs-decision',
        station,
        reason: 'takeover-master-unbound',
        label: '接管机未绑定设备',
        detail: '出单权已交给接管总控，但总控自己还没绑定任何真实设备。请为总控绑定一台设备，或改为让本接口自主绑定。',
      };
    }
    return {
      kind: 'device',
      station: master,
      device: md,
      via: 'takeover',
      channel: resolveChannel(master),
      label: `接管机「${targetLabel(master, md)}」`,
      detail: `本接口的出单已由「${master.name}」接管，实际从 ${md ? deviceAddress(md) : master.deviceIp || '其配置信道'} 出纸。`,
    };
  }

  // ③ 未接管：看自己有没有绑定
  const own = deviceOf(station);
  if (own || stationHasPhysicalTarget(station)) {
    return {
      kind: 'device',
      station,
      device: own,
      via: 'self',
      channel: resolveChannel(station),
      label: `本机「${targetLabel(station, own)}」`,
      detail: own
        ? `本接口已绑定设备，实际从 ${deviceAddress(own)} 出纸。`
        : `本接口直接配置了信道，实际从 ${station.deviceIp || station.macAddress || '其信道'} 出纸。`,
    };
  }

  return {
    kind: 'needs-decision',
    station,
    reason: 'unbound-no-takeover',
    label: '未指定',
    detail:
      '本接口是一条**分单规则**，还没指定出单去向。两条路：① 交给「单机接管总控」代打；② 给本接口自主绑定一台真实设备。',
  };
}

// ---------------------------------------------------------------------------
// 便捷：给界面用的「出单去向」摘要
// ---------------------------------------------------------------------------
export type OutboundTone = 'takeover' | 'self' | 'unbound' | 'blocked';

export interface OutboundSummary {
  tone: OutboundTone;
  /** 药丸文案（不含前缀），如「接管机「POS-80」」 */
  label: string;
  detail: string;
  /** 该接口自身是否已绑定真实设备（决定显示「绑定设备」还是「解绑」） */
  selfBound: boolean;
  /** 是否可绑定（未接管且自身未绑定 → 显示绑定键） */
  canBind: boolean;
  /** 是否可解绑（自身已绑定 → 显示解绑键） */
  canUnbind: boolean;
}

export function summarizeTarget(t: DispatchTarget): OutboundSummary {
  const selfBound = stationHasPhysicalTarget(t.station);
  if (t.kind === 'device') {
    const viaTakeover = t.via === 'takeover';
    return {
      tone: viaTakeover ? 'takeover' : 'self',
      label: t.label,
      detail: t.detail,
      selfBound,
      // 被接管时不提供绑定/解绑（出单去向由总控决定，避免两处口径打架）；
      // 自主绑定时**必须**提供「解绑」，否则用户绑上就再也摘不下来（首版漏了这条，实测被抓）。
      canBind: false,
      canUnbind: !viaTakeover,
    };
  }
  if (t.kind === 'blocked') {
    return { tone: 'blocked', label: t.label, detail: t.detail, selfBound, canBind: false, canUnbind: false };
  }
  // 未指定去向：给「绑定设备」键；接管总控未绑定设备时同样允许本接口自主绑定（另一条出路）
  return {
    tone: 'unbound',
    label: t.label,
    detail: t.detail,
    selfBound,
    canBind: true,
    canUnbind: false,
  };
}

/**
 * 卡片「出单去向」交互面板的契约（App 组装 → 矩阵透传 → PrinterCard 渲染）。
 * 之所以打包成一个对象：PrinterCard 已经有很多回调，逐个加会让接口爆炸。
 */
export interface BindingPanel {
  outbound: OutboundSummary;
  /** 可绑定/可解绑时才需要；界面只在未指定去向时列出 */
  devices: LinkedPrinterDevice[];
  onBind: (deviceId: string) => void;
  onUnbind: () => void;
  /** 打开配对弹窗（本机没链接过设备时的入口） */
  onNewDevice: () => void;
  /** 打开三选一决策口 */
  onOpenDecision: () => void;
}

/** 信道 → 中文短名（界面用） */
export const CHANNEL_LABEL: Record<ActionChannel, string> = {
  bridge: '本机打印桥',
  network: '网口 TCP',
  wifi: 'WiFi',
  bluetooth: '蓝牙 BLE',
  usb: 'USB',
  unknown: '未配置',
};

/** `PrinterConnectionType` → 中文短名（用于绑定时的说明文案） */
export const CONNECTION_LABEL: Record<PrinterConnectionType, string> = {
  bridge: '本机打印桥 GDI',
  network: '网口 LAN',
  wifi: 'WiFi 无线',
  bluetooth: '蓝牙 BLE',
  usb: 'USB 直连',
};
