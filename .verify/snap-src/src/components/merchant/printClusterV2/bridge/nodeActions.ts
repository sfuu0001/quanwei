/**
 * 档口打印集群 · 真实硬件动作层
 * ---------------------------------------------------------------------------
 * 设计铁律（沿用 `printClusterCommands.ts:9-11` 的既定产品决策「方案 A」）：
 *   **信道不支持时不降级模拟、不假报成功**，而是明确返回不可用原因与可行信道。
 *
 * 三条真实通道的优先级：
 *   ① 本机打印桥 GDI（`127.0.0.1:17778`）—— 本环境唯一稳定出纸路径，能打完整排版；
 *   ② ESC/POS 裸字节（网口 / WiFi）—— 能下发切刀/走纸/蜂鸣/初始化；
 *   ③ 蓝牙 / USB —— 需先在对应管理页建立 GATT 连接或完成 WebUSB 授权，本层不直接持有句柄。
 *
 * 本文件**不产生任何无依据的成功文案**：每个返回值都有对应的真实调用或明确的不支持原因。
 */
import type { PrinterStation } from '../../../../types';
import {
  buildSelfTestBytes,
  buildSelfTestLayoutLines,
  sendBytesToBluetoothCharacteristic,
} from '../../../../utils/escpos';
import {
  BRIDGE_UNSUPPORTED_MESSAGE,
  BLE_HANDLE_REQUIRED_MESSAGE,
  USB_HANDLE_REQUIRED_MESSAGE,
  dispatchClusterAction,
  resolveChannel,
  type ActionChannel,
  type ClusterAction,
} from '../../../../utils/printClusterCommands';
import { printLayoutViaBridge, printTcpRawViaBridge, probeLocalBridge } from '../../../../utils/localPrintBridge';
import { addressOf, protocolOf } from './stationAdapter';

// ---------------------------------------------------------------------------
// 结果契约
// ---------------------------------------------------------------------------
export type OutcomeKind = 'success' | 'unsupported' | 'failed';

export interface NodeActionResult {
  ok: boolean;
  /** 界面据此决定颜色：success 绿 / unsupported 琥珀 / failed 红 */
  outcome: OutcomeKind;
  channel: ActionChannel;
  /** 主提示（真实结论，非模板话术） */
  message: string;
  /** 补充：真实测量值、失败原因或后续可行路径 */
  detail?: string;
  /** 真实发生时间 */
  at: string;
}

const stamps = () => new Date().toLocaleTimeString('zh-CN', { hour12: false });

function mk(
  outcome: OutcomeKind,
  channel: ActionChannel,
  message: string,
  detail?: string
): NodeActionResult {
  return { ok: outcome === 'success', outcome, channel, message, detail, at: stamps() };
}

export const success = (ch: ActionChannel, m: string, d?: string) => mk('success', ch, m, d);
export const unsupported = (ch: ActionChannel, m: string, d?: string) => mk('unsupported', ch, m, d);
export const failed = (ch: ActionChannel, m: string, d?: string) => mk('failed', ch, m, d);

export type NodeActionKind =
  | 'printTest' // 出单测试 / 测试出票 / 测试打标
  | 'resetCutter' // 切刀复位
  | 'feedPaper' // 进纸 5mm / 进纸对齐
  | 'silenceBuzzer' // 蜂鸣静音
  | 'buzzerOn' // 信号寻向（让目标机发声）
  | 'wakeDevice' // 唤醒出纸（下发初始化指令）
  | 'refillPaper' // 换新纸卷（真实写回纸路状态）
  | 'calibrateGap' // 缝隙对齐（TSPL 专有，当前信道不支持）
  | 'rePairBle'; // 蓝牙重新握手（需先在蓝牙管理建立 GATT）

/** 可直接透传给 printClusterCommands 的动作 */
const PASSTHROUGH: Record<string, ClusterAction> = {
  resetCutter: 'resetCutter',
  feedPaper: 'feedPaper',
  silenceBuzzer: 'silenceBuzzer',
  buzzerOn: 'buzzerOn',
  wakeDevice: 'initDevice',
};

export interface ActionContext {
  /** 本机打印桥是否在线（来自 useLocalBridge 的真实探测） */
  bridgeOnline: boolean;
  /** 按 id 局部更新真实配置（用于换纸等需要持久化的动作） */
  patchStation?: (id: string, patch: Partial<PrinterStation>) => void;
}

// ---------------------------------------------------------------------------
// 出纸测试：优先 GDI 桥打完整排版；桥离线则按信道走裸字节
// ---------------------------------------------------------------------------
async function runPrintTest(
  station: PrinterStation,
  ctx: ActionContext
): Promise<NodeActionResult> {
  const ch = resolveChannel(station);
  const paperWidth = station.paperWidth || '80mm';
  const deviceName = station.modelBrand || station.name || '未知机型';

  // ① **只有 bridge 信道的接口**才走本机桥（GDI 打完整排版）。
  //
  // 【2026-09-27 修正】原实现把「桥在线」当作最高优先级，导致：绑定蓝牙/USB/网口的
  // 接口上点「出单测试」，纸会从**本机 POS-80** 出来，而不是该接口自己那台设备——
  // 用户点蓝牙机却听见本地打印机响，属严重的路由误导。
  // 现改为：**信道路由必须尊重节点自身**，本机桥只服务 bridge 信道的接口。
  if (ch === 'bridge') {
    if (!ctx.bridgeOnline) {
      return unsupported(
        'bridge',
        `${station.name} 暂不能出纸`,
        `本机打印桥离线。${BRIDGE_UNSUPPORTED_MESSAGE}`
      );
    }
    const lines = buildSelfTestLayoutLines({
      deviceName,
      paperWidth,
      channelLabel: protocolOf(station),
      hardwareId: addressOf(station),
      autoPrint: !!station.autoPrintOnNewOrder,
    });
    const res = await printLayoutViaBridge(
      lines,
      '硬件自检样张',
      'selftest',
      // 绑定到本机打印桥的接口可指定目标 Windows 队列；未指定则用系统默认打印机
      station.windowsPrinterName || undefined
    );
    if (res.ok) {
      return success(
        'bridge',
        `${station.name} 已通过本机打印桥出纸`,
        `GDI 直出 · ${station.windowsPrinterName || '系统默认打印机'} · ${lines.length} 行排版${
          typeof res.ms === 'number' ? ` · 桥端耗时 ${res.ms}ms` : ''
        }`
      );
    }
    return failed('bridge', `${station.name} 打印桥出纸失败`, res.error || '桥端未返回具体原因');
  }

  // ② 该接口绑定的是真实外部设备 → 必须走它**自己的信道**下发 ESC/POS 自检字节
  const bytes = buildSelfTestBytes(
    deviceName,
    paperWidth,
    (station.connectionType as 'bluetooth' | 'usb' | 'network' | 'wifi') || 'network',
    addressOf(station)
  );

  if (ch === 'network' || ch === 'wifi') {
    if (!station.deviceIp) {
      return unsupported(ch, `${station.name} 未配置 IP`, '请在配对弹窗中重新链接并填写 IP');
    }
    // 经**打印桥 TCP RAW** 下发：浏览器无法开原始 TCP，这是网口/WiFi 唯一可行通道
    const r = await printTcpRawViaBridge(station.deviceIp, station.port ?? 9100, bytes);
    return r.ok
      ? success(
          ch,
          `${station.name} 自检字节已送达`,
          `经本机打印桥 TCP 写入 ${station.deviceIp}:${station.port ?? 9100}${
            typeof r.ms === 'number' ? ` · ${r.ms}ms` : ''
          }`
        )
      : failed(ch, `${station.name} 自检字节下发失败`, r.error || '写入失败');
  }

  if (ch === 'bluetooth') {
    const gatt = (window as unknown as { __obsidian_active_bt_gatt_char?: unknown })
      .__obsidian_active_bt_gatt_char;
    if (gatt) {
      try {
        await sendBytesToBluetoothCharacteristic(gatt as never, bytes);
        return success('bluetooth', `${station.name} 已通过已连接 GATT 下发自检样张`);
      } catch (e) {
        return failed('bluetooth', `${station.name} 蓝牙下发失败`, (e as Error)?.message || '');
      }
    }
    return unsupported('bluetooth', `${station.name} 暂不能下发`, BLE_HANDLE_REQUIRED_MESSAGE);
  }

  if (ch === 'usb') {
    return unsupported('usb', `${station.name} 暂不能下发`, USB_HANDLE_REQUIRED_MESSAGE);
  }

  // 其余（未配置信道）
  return unsupported(
    ch,
    `${station.name} 暂不能出纸`,
    '该接口未配置连接方式（网口 / WiFi / 蓝牙 / USB 均未声明）'
  );
}

// ---------------------------------------------------------------------------
// 主入口
// ---------------------------------------------------------------------------
export async function runNodeAction(
  kind: NodeActionKind,
  station: PrinterStation | undefined,
  ctx: ActionContext
): Promise<NodeActionResult> {
  if (!station) {
    return unsupported('unknown', '该槽位未绑定真实设备', '请先在「配对新设备」中绑定硬件');
  }
  const ch = resolveChannel(station);

  if (kind === 'printTest') return runPrintTest(station, ctx);

  // ---- 换纸：真实写回纸路状态（这是真实持久化，不是提示）----
  if (kind === 'refillPaper') {
    if (!ctx.patchStation) {
      return failed('bridge', '换纸记录失败', '缺少配置写回通道');
    }
    try {
      ctx.patchStation(station.id, {
        sensorStatus: { ...(station.sensorStatus || {}), paperOut: false },
        status: 'online',
        lastPrintedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      });
      return success(ch, `${station.name} 换纸已记录`, '纸路状态已置为正常并写入档口配置');
    } catch (e) {
      return failed(ch, '换纸记录失败', (e as Error)?.message || '');
    }
  }

  // ---- TSPL 缝隙对齐：GDI 无法注入专有指令 ----
  if (kind === 'calibrateGap') {
    return unsupported(
      ch,
      `${station.name} 缝隙对齐暂不支持`,
      '标签缝隙标定需 TSPL 专有指令，本机打印桥走 GDI 无法注入；请在标签机自带工具中完成'
    );
  }

  // ---- 蓝牙重新握手：需先在蓝牙管理建立 GATT ----
  if (kind === 'rePairBle') {
    return unsupported(ch, `${station.name} 重新握手暂不支持`, BLE_HANDLE_REQUIRED_MESSAGE);
  }

  // ---- 其余动作透传给 ESC/POS 指令层（网口/WiFi 可发，其他信道明确拒绝）----
  const mapped = PASSTHROUGH[kind];
  if (!mapped) {
    return unsupported(ch, `${station.name} 该动作暂未实现`, `动作标识: ${kind}`);
  }

  const res = await dispatchClusterAction(mapped, station);
  if (res.ok) {
    return success(res.channel, `${station.name} ${LABEL[kind]}指令已下发`, res.message);
  }
  // 区分「信道不支持」与「下发失败」：前者是能力问题，后者是通信问题
  const isCapability =
    res.message === BRIDGE_UNSUPPORTED_MESSAGE ||
    res.message === BLE_HANDLE_REQUIRED_MESSAGE ||
    res.message === USB_HANDLE_REQUIRED_MESSAGE;
  return isCapability
    ? unsupported(res.channel, `${station.name} ${LABEL[kind]}不可用`, res.message)
    : failed(res.channel, `${station.name} ${LABEL[kind]}下发失败`, res.message);
}

const LABEL: Record<string, string> = {
  printTest: '出单测试',
  resetCutter: '切刀复位',
  feedPaper: '进纸',
  silenceBuzzer: '蜂鸣静音',
  buzzerOn: '信号寻向',
  wakeDevice: '唤醒',
  initDevice: '初始化',
  refillPaper: '换纸',
  calibrateGap: '缝隙对齐',
  rePairBle: '蓝牙握手',
};

// ---------------------------------------------------------------------------
// 全网动作（测通全网 / 切刀巡检）
// ---------------------------------------------------------------------------
export interface SingleProbe {
  stationId: string;
  name: string;
  channel: ActionChannel;
  reachable: boolean | null; // null = 该信道无法从浏览器探测
  latencyMs: number | null; // 真实测量，非编造
  note: string;
}

/**
 * 真实可达性探测。
 *  · 网口 / WiFi：以 `mode:'no-cors'` 真实发出 HTTP 请求 —— 响应不可读但请求确实送达，
 *    网络不可达时会 reject，因此可用于判定「是否连通」。延迟为真实测量值。
 *  · 蓝牙 / USB / 桥：浏览器侧无法在不持有句柄的前提下探测 → 返回 null 并说明原因，
 *    **不编造延迟数值**。
 */
export async function probeStationReachability(
  station: PrinterStation,
  timeoutMs = 2500
): Promise<SingleProbe> {
  const ch = resolveChannel(station);
  const base: Omit<SingleProbe, 'reachable' | 'latencyMs' | 'note'> = {
    stationId: station.id,
    name: station.name,
    channel: ch,
  };

  if (ch === 'network' || ch === 'wifi') {
    const url = `http://${station.deviceIp}:${station.port ?? 9100}/`;
    const t0 = performance.now();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      await fetch(url, { mode: 'no-cors', signal: ctl.signal, cache: 'no-store' });
      clearTimeout(timer);
      return {
        ...base,
        reachable: true,
        latencyMs: Math.round(performance.now() - t0),
        note: `HTTP 探测已送达 ${station.deviceIp}:${station.port ?? 9100}`,
      };
    } catch {
      clearTimeout(timer);
      return {
        ...base,
        reachable: false,
        latencyMs: Math.round(performance.now() - t0),
        note: `无法连通 ${station.deviceIp}:${station.port ?? 9100}（超时或被拒绝）`,
      };
    }
  }

  const reason =
    ch === 'bluetooth'
      ? '蓝牙信道需先建立 GATT 连接才能探测'
      : ch === 'usb'
        ? 'USB 信道需先完成 WebUSB 授权才能探测'
        : '该档口走本机打印桥，无法按 IP 探测';
  return { ...base, reachable: null, latencyMs: null, note: reason };
}

export interface FleetReport {
  probes: SingleProbe[];
  okCount: number;
  failCount: number;
  unknownCount: number;
  bridgeOnline: boolean;
  /** 真实总耗时 */
  elapsedMs: number;
}

/** 测通全网：真实探测本机打印桥 + 逐档口真实可达性 */
export async function probeFleet(stations: PrinterStation[]): Promise<FleetReport> {
  const t0 = performance.now();
  const bridge = await probeLocalBridge().catch(() => null);
  const probes = await Promise.all(stations.map((s) => probeStationReachability(s)));
  return {
    probes,
    okCount: probes.filter((p) => p.reachable === true).length,
    failCount: probes.filter((p) => p.reachable === false).length,
    unknownCount: probes.filter((p) => p.reachable === null).length,
    bridgeOnline: !!bridge?.online,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

export interface FleetActionReport {
  entries: { stationId: string; name: string; result: NodeActionResult }[];
  okCount: number;
  unsupportedCount: number;
  failedCount: number;
}

/** 切刀巡检：逐档口真实下发切刀复位指令并聚合真实结果 */
export async function runFleetCutterCheck(
  stations: PrinterStation[],
  ctx: ActionContext
): Promise<FleetActionReport> {
  const entries = await Promise.all(
    stations.map(async (s) => ({
      stationId: s.id,
      name: s.name,
      result: await runNodeAction('resetCutter', s, ctx),
    }))
  );
  return {
    entries,
    okCount: entries.filter((e) => e.result.outcome === 'success').length,
    unsupportedCount: entries.filter((e) => e.result.outcome === 'unsupported').length,
    failedCount: entries.filter((e) => e.result.outcome === 'failed').length,
  };
}
