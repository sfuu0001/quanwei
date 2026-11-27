import React, { useEffect, useRef, useState } from 'react';
import {
  type LinkedPrinterDevice,
  type PrinterProtocol,
  PROTOCOL_META,
  requiresBridge,
  requiresUserGrant,
} from '../../../../../types/linkedPrinter';
import {
  markSessionAvailable,
  upsertLinkedPrinter,
} from '../../../../../utils/linkedPrinterStore';
import { linkProbeViaBridge, listBridgePrinters, type BridgePrinterInfo } from '../../../../../utils/localPrintBridge';
import { deviceApiSupport, explainUnavailable, isUserCancellation } from '../../../../../utils/deviceApiSupport';
import { COMMON_PRINTER_USB_FILTERS, DEFAULT_LAN_PROBE_IPS } from '../../../../../utils/printerAutoDetectEngine';
import { POS_BLE_PRINTER_SERVICE_UUIDS } from '../../../../../utils/escpos';

/**
 * 扫描配对与硬件握手（真实版）
 * 编号: PRD-PRT-2026-002 Phase 4
 * ---------------------------------------------------------------------------
 * 本次改造前：蓝牙列表是**3 台写死的假设备**；网口「握手」是 `setTimeout(600)` 后
 * **无条件成功**；串口没有任何真实 API 调用。且**没有任何 UI 会写入**
 * `obsidian_linked_printers`，导致已链接设备列表永远是空的。
 *
 * 改造后：四协议（蓝牙 / USB / 网口·WiFi / 串口）各自执行**真实握手**，
 * 失败一律如实回报并给出可执行建议，成功后**写入设备注册表**并可命名与备注。
 *
 * 协议能力差异（不掩饰）：
 *   · 蓝牙 / USB / 串口 —— 浏览器直接握手（需用户手势授权，**刷新后需重新授权**）
 *   · 网口 / WiFi —— 浏览器无法开原始 TCP，**必须由本机打印桥代连**
 */
interface PairModalProps {
  isOpen: boolean;
  initialTab?: PairTab;
  onClose: () => void;
  /** 链接成功（已写入注册表）后回调，供上层为其创建虚拟接口 */
  onLinked?: (device: LinkedPrinterDevice) => void;
  onNotify?: (type: 'success' | 'info' | 'warning' | 'error', title: string, detail?: string) => void;
}

type PairTab = 'ble' | 'usb' | 'ip' | 'serial' | 'bridge';

interface HandshakeOutcome {
  ok: boolean;
  protocol: PrinterProtocol;
  detail: string;
  latencyMs?: number;
  viaBridge?: boolean;
  /** 用户主动取消了设备选择 —— 不是失败，不应对应任何副作用 */
  cancelled?: boolean;
}

const TABS: { id: PairTab; label: string }[] = [
  { id: 'ble', label: '1. 蓝牙 BLE' },
  { id: 'usb', label: '2. USB 直连' },
  { id: 'ip', label: '3. 网口 / WiFi' },
  { id: 'serial', label: '4. 串口 COM' },
  { id: 'bridge', label: '5. 本机打印桥' },
];

const hex = (n?: number) => (typeof n === 'number' ? `0x${n.toString(16).padStart(4, '0')}` : undefined);

/**
 * 页内蓝牙扫描目标（requestLEScan + getDevices 真实发现，非写死数据）
 * id 即浏览器 BluetoothDevice.id（多为 MAC 或 UUID 串），name 为广播名（可能为空）。
 */
interface BleScanTarget {
  id: string;
  name: string | null;
  /** 最近一次广播的 RSSI（dBm），仅在真实收到广播时才有值 */
  rssi: number | null;
  lastSeen: number;
  /** 广播中包含 ESC/POS 票据机服务 UUID —— 来自真实广播数据，非猜测 */
  printerLikely: boolean;
}

/** 广播里是否出现票据机服务 UUID（与 optionalServices 同源比对） */
const advertisementMatchesPrinter = (ev: { uuids?: unknown[] }): boolean => {
  const uuids = Array.isArray(ev?.uuids) ? ev.uuids : [];
  return uuids.some((u) =>
    POS_BLE_PRINTER_SERVICE_UUIDS.some((s) => String(u).toLowerCase() === String(s).toLowerCase())
  );
};

/** RSSI 信号条：只在真实收到广播时显示，取不到就如实写「信号 —」 */
const RssiBars: React.FC<{ rssi: number | null }> = ({ rssi }) => {
  if (typeof rssi !== 'number') {
    return <span className="text-[10px] text-[#d3d1cb] whitespace-nowrap">信号 —</span>;
  }
  const level = rssi >= -60 ? 4 : rssi >= -75 ? 3 : rssi >= -90 ? 2 : 1;
  return (
    <span className="flex items-end gap-[2px]" title={`${rssi} dBm`}>
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={`w-[3px] rounded-[1px] ${i <= level ? 'bg-[#3f4a5b]' : 'bg-[#e0e0e0]'}`}
          style={{ height: `${3 + i * 2.5}px` }}
        />
      ))}
      <span className="text-[9px] text-[#5f6368] tabular-nums ml-0.5">{rssi}</span>
    </span>
  );
};

/** 统一的结果面板（成功/失败/已取消三态，全部用真实结论，不出现无依据的"成功"） */
const OutcomePanel: React.FC<{ outcome: HandshakeOutcome | null }> = ({ outcome }) => {
  if (!outcome) return null;
  const tone = outcome.cancelled
    ? 'bg-[#f3f3f4] border-[#d3d1cb]/60 text-[#5a5854]'
    : outcome.ok
      ? 'bg-[#EEF7EE] border-[#C6E2C6] text-[#2b593f]'
      : 'bg-[#fdf0ef] border-[#ba1a1a]/40 text-[#ba1a1a]';
  const label = outcome.cancelled ? '已取消选择' : outcome.ok ? '握手成功' : '握手失败';
  const icon = outcome.cancelled ? 'do_not_disturb_on' : outcome.ok ? 'check_circle' : 'error';
  return (
    <div className={`p-2.5 rounded-[3px] border text-[11px] leading-relaxed ${tone}`}>
      <div className="flex items-center gap-1.5 font-bold">
        <span className="material-symbols-outlined text-[14px]">{icon}</span>
        {label}
        <span className={`px-1 py-0.5 rounded-[2px] border text-[9px] ${PROTOCOL_META[outcome.protocol].tone}`}>
          {PROTOCOL_META[outcome.protocol].short}
        </span>
        {typeof outcome.latencyMs === 'number' && (
          <span className="tabular-nums font-normal">实测 {outcome.latencyMs}ms</span>
        )}
        {outcome.viaBridge && <span className="font-normal">· 经本机打印桥代连</span>}
      </div>
      <div className="mt-1">{outcome.detail}</div>
    </div>
  );
};

export const PairModal: React.FC<PairModalProps> = ({
  isOpen,
  initialTab = 'ble',
  onClose,
  onLinked,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<PairTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<HandshakeOutcome | null>(null);
  // 设备 API 可用性（安全上下文诊断）—— 用于**主动预警**，避免用户点了才发现不可用
  const [apiSupport] = useState(() => deviceApiSupport());

  // 通用命名与备注（链接成功后落库）。
  // 2026-09-28：对应输入框已按用户要求从 UI 摘除（「删除元素、功能层保留」）——
  // 状态、五处握手成功后的 setXxx('') 重置、persist() 的落库接线全部保留，
  // 空值经 `|| undefined` 自动回落设备自身名称。若日后恢复输入，在表单区
  // 补回 input 并接回 setCustomName/setRemark 即可（勿动 hook 顺序）。
  const [customName, setCustomName] = useState('');
  const [remark, setRemark] = useState('');

  // 网口 / WiFi
  const [ipProtocol, setIpProtocol] = useState<'network' | 'wifi'>('network');
  const [manualIp, setManualIp] = useState('192.168.1.120');
  const [manualPort, setManualPort] = useState('9100');

  // 串口
  const [baudRate, setBaudRate] = useState('115200');

  // 本机打印桥（Windows 打印队列 / GDI）—— 本环境唯一能稳定出纸的通道
  const [bridgePrinters, setBridgePrinters] = useState<BridgePrinterInfo[] | null>(null);
  const [bridgeDefault, setBridgeDefault] = useState<string>('');
  const [pickedPrinter, setPickedPrinter] = useState<string>('');
  const [bridgeError, setBridgeError] = useState<string>('');
  const [bridgeBusy, setBridgeBusy] = useState(false);

  // 纸张规格（影响后续排版）
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm');

  // 蓝牙页内扫描（把系统选择器的「设备发现」职责收进本弹窗，单一界面完成配对）
  const [bleScanning, setBleScanning] = useState(false);
  const [bleDevices, setBleDevices] = useState<BleScanTarget[]>([]);
  const [blePicked, setBlePicked] = useState('');
  const [bleScanNote, setBleScanNote] = useState('');
  const bleScanRef = useRef<{ stop?: () => void } | null>(null);
  const bleTimerRef = useRef<number | null>(null);
  const bleStopTimerRef = useRef<number | null>(null);
  const bleWatchedRef = useRef<Set<string>>(new Set());
  const bleListRef = useRef<BleScanTarget[]>([]);
  const bleDeviceMapRef = useRef<Map<string, any>>(new Map());

  // 弹窗关闭时必须释放射频与监听，避免后台持续扫描耗电
  useEffect(() => {
    if (isOpen) return;
    try {
      bleScanRef.current?.stop?.();
    } catch {
      /* ignore */
    }
    bleScanRef.current = null;
    if (bleTimerRef.current !== null) {
      clearInterval(bleTimerRef.current);
      bleTimerRef.current = null;
    }
    if (bleStopTimerRef.current !== null) {
      clearTimeout(bleStopTimerRef.current);
      bleStopTimerRef.current = null;
    }
    setBleScanning(false);
  }, [isOpen]);

  // -------------------------------------------------------------------------
  // ⚠ hooks 规则铁律（2026-09-28 修复）：
  // 下面的 USB / 串口状态与打开预取 effect 原先定义在 `if (!isOpen) return null;`
  // 之后 —— 弹窗从关闭到打开的瞬间 hook 数量 27→36 突增，React 抛
  // "Rendered more hooks than during the previous render." 整树崩进错误边界，
  // 点击「+ 配对新打印机」必现。hook 必须无条件、按稳定顺序声明于任何提前返回之前。
  // -------------------------------------------------------------------------
  const [usbDevices, setUsbDevices] = useState<Array<{ id: string; label: string }>>([]);
  const [usbPicked, setUsbPicked] = useState('');
  const usbDeviceMapRef = useRef<Map<string, any>>(new Map());
  const [usbNote, setUsbNote] = useState('');

  const [serialPorts, setSerialPorts] = useState<Array<{ id: string; label: string }>>([]);
  const [serialPicked, setSerialPicked] = useState('');
  const serialPortMapRef = useRef<Map<string, any>>(new Map());
  const [serialNote, setSerialNote] = useState('');

  // 网口 / WiFi 网段自动探测（经本机打印桥并发 probe 常见打印机地址）
  const [lanProbing, setLanProbing] = useState(false);
  const [lanFound, setLanFound] = useState<Array<{ ip: string; latencyMs: number }>>([]);
  const [lanNote, setLanNote] = useState('');

  // 弹窗打开时按初始页签预取一次已授权设备，避免用户进来看到空白列表。
  // 回调只在 commit 后执行，届时守卫之后的 refreshUsbDevices / refreshSerialPorts
  // 已完成初始化，无 TDZ 风险。
  useEffect(() => {
    if (!isOpen) return;
    if (initialTab === 'usb') void refreshUsbDevices();
    if (initialTab === 'serial') void refreshSerialPorts();
    // 仅在打开动作与初始页签变化时触发；refresh 函数为稳定引用，无需列入依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const notify = (
    type: 'success' | 'info' | 'warning' | 'error',
    title: string,
    detail?: string
  ) => onNotify?.(type, title, detail);

  /** 落库：写入设备注册表并标记为「当前可用」 */
  const persist = (
    // paperWidth 由本函数的 paperWidth 状态统一填充，故从入参里排除
    partial: Omit<LinkedPrinterDevice, 'id' | 'registered' | 'linkedAt' | 'paperWidth'>,
    hs: HandshakeOutcome
  ): LinkedPrinterDevice => {
    const dev: LinkedPrinterDevice = {
      ...partial,
      id: `link-${Date.now().toString(36)}`,
      registered: true,
      linkedAt: new Date().toISOString(),
      displayName: customName.trim() || undefined,
      remark: remark.trim() || undefined,
      paperWidth,
      lastHandshake: {
        ok: true,
        at: new Date().toISOString(),
        channel: hs.protocol,
        latencyMs: hs.latencyMs,
        detail: hs.detail,
        viaBridge: hs.viaBridge,
      },
    };
    upsertLinkedPrinter(dev);
    markSessionAvailable(dev.id);
    onLinked?.(dev);
    return dev;
  };

  /**
   * 统一执行器。
   * 必须接收 `protocol`：异常兜底若硬编码协议，会在 USB 页签上错误地显示 BLE 徽章。
   * 并且必须区分「用户取消选择」与「真实失败」——前者无副作用，不该报红。
   */
  const run = async (protocol: PrinterProtocol, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setOutcome(null);
    try {
      await fn();
    } catch (e) {
      const msg = (e as Error)?.message || '未知错误';
      if (isUserCancellation(e)) {
        setOutcome({
          ok: false,
          cancelled: true,
          protocol,
          detail: '已取消设备选择：未选择任何设备，未产生任何改动。可再次点击按钮重试。',
        });
        notify('info', '已取消选择', '未选择任何设备，未做任何改动');
        return;
      }
      setOutcome((prev) => prev ?? { ok: false, protocol, detail: `执行异常：${msg}` });
      notify('error', '链接失败', msg);
    } finally {
      setBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // ① 蓝牙 BLE：页内扫描为主，系统选择器降级为「首次授权」兼容通道
  //
  // 约束修订（2026-09-28 23:30 用户裁决）：页内扫描 `requestLEScan` 是实验性
  // API（实测本机 Edge 无此 API），此前又删除了系统选择器入口 —— 两者叠加
  // 导致蓝牙**完全无法配对**。现恢复 requestDevice 兼容按钮：仅首次需要经
  // 系统窗口选择一次，选择后直接 GATT 握手入库；页内扫描可用时仍是首选。
  //
  // 设备发现（扫描可用时）：`requestLEScan()` + `getDevices()` +
  // `watchAdvertisements()` 在本弹窗内完成；对已授权设备的连接直接走 GATT。
  // 若浏览器不提供页内扫描能力，如实提示并给出兼容按钮。
  // -------------------------------------------------------------------------
  /** 共享握手：对给定 BluetoothDevice 建立 GATT、定位可写特征并落库 */
  const connectGattAndPersist = async (device: any): Promise<void> => {
    if (!device.gatt) {
      setOutcome({ ok: false, protocol: 'bluetooth', detail: '设备未提供 GATT 服务' });
      return;
    }
    const t0 = performance.now();
    const gatt = await device.gatt.connect();
    let writable: any = null;
    for (const uuid of POS_BLE_PRINTER_SERVICE_UUIDS) {
      try {
        const svc = await gatt.getPrimaryService(uuid);
        const chars = await svc.getCharacteristics();
        writable =
          chars.find((c: any) => c.properties?.write || c.properties?.writeWithoutResponse) ||
          null;
        if (writable) break;
      } catch {
        /* 该服务不存在，继续尝试下一个 */
      }
    }
    if (!writable) {
      setOutcome({
        ok: false,
        protocol: 'bluetooth',
        detail:
          '已建立 GATT 连接，但未找到可写特征——该设备可能不是 ESC/POS 票据机。已断开以免占用连接。',
      });
      try {
        gatt.disconnect();
      } catch {
        /* ignore */
      }
      notify('error', '不是可用的票据打印机', '未找到可写特征');
      return;
    }
    // 兼容既有约定：控制面从全局句柄取用
    (window as unknown as { __obsidian_active_bt_gatt_char?: unknown }).__obsidian_active_bt_gatt_char =
      writable;
    const latencyMs = Math.round(performance.now() - t0);
    const o: HandshakeOutcome = {
      ok: true,
      protocol: 'bluetooth',
      latencyMs,
      detail: `已连接 ${device.name || device.id}，可写特征已就绪。注意：刷新页面后需重新授权。`,
    };
    setOutcome(o);
    const dev = persist(
      {
        hardwareName: device.name || `BLE 设备 ${device.id}`,
        protocol: 'bluetooth',
        macAddress: device.id,
        modelBrand: device.name || undefined,
      },
      o
    );
    notify('success', `已链接「${dev.displayName || dev.hardwareName}」`, o.detail);
    setCustomName('');
    setRemark('');
    stopBleScan();
  };

  /** 页内扫描：周期性从 getDevices() 取新发现设备，并对每台监听广播以拿到真实 RSSI */
  const refreshBleDevices = async () => {
    const nav = navigator as unknown as { bluetooth?: any };
    if (!nav.bluetooth || typeof nav.bluetooth.getDevices !== 'function') return;
    let devices: any[] = [];
    try {
      devices = await nav.bluetooth.getDevices();
    } catch {
      return;
    }
    const next: BleScanTarget[] = devices.map((d: any) => {
      const prev = bleListRef.current.find((x) => x.id === d.id);
      return {
        id: d.id,
        name: prev?.name ?? d.name ?? null,
        rssi: prev?.rssi ?? null,
        lastSeen: prev?.lastSeen ?? 0,
        printerLikely: prev?.printerLikely ?? false,
      };
    });
    bleListRef.current = next;
    setBleDevices(next);
    for (const d of devices) {
      bleDeviceMapRef.current.set(d.id, d);
      if (bleWatchedRef.current.has(d.id)) continue;
      bleWatchedRef.current.add(d.id);
      try {
        d.addEventListener('advertisementreceived', (ev: any) => {
          bleListRef.current = bleListRef.current.map((x) =>
            x.id === d.id
              ? {
                  ...x,
                  name: typeof ev?.name === 'string' && ev.name ? ev.name : x.name,
                  rssi: typeof ev?.rssi === 'number' ? ev.rssi : x.rssi,
                  lastSeen: Date.now(),
                  printerLikely: x.printerLikely || advertisementMatchesPrinter(ev || {}),
                }
              : x
          );
          setBleDevices(bleListRef.current);
        });
        d.watchAdvertisements?.().catch(() => {
          /* 浏览器拒绝监听时静默降级：仅失去 RSSI，不影响发现与链接 */
        });
      } catch {
        /* ignore */
      }
    }
  };

  const stopBleScan = (reason?: string) => {
    try {
      bleScanRef.current?.stop?.();
    } catch {
      /* ignore */
    }
    bleScanRef.current = null;
    if (bleTimerRef.current !== null) {
      clearInterval(bleTimerRef.current);
      bleTimerRef.current = null;
    }
    if (bleStopTimerRef.current !== null) {
      clearTimeout(bleStopTimerRef.current);
      bleStopTimerRef.current = null;
    }
    setBleScanning(false);
    if (reason) setBleScanNote(reason);
  };

  const startBleScan = async () => {
    const nav = navigator as unknown as { bluetooth?: any };
    if (!nav.bluetooth) {
      setBleScanNote(explainUnavailable('bluetooth'));
      return;
    }
    if (typeof nav.bluetooth.requestLEScan !== 'function') {
      setBleScanNote(
        '当前浏览器未提供页内蓝牙扫描能力（requestLEScan，需 Chrome 92+ 且为安全上下文 https:// 或 http://localhost）。' +
          '本界面不提供系统弹窗兜底 —— 请改用支持该能力的浏览器，或改走「网口 / WiFi」「本机打印桥」页签链接。'
      );
      return;
    }
    if (bleScanning || busy) return;
    setBleScanNote('');
    try {
      const scan = await nav.bluetooth.requestLEScan({ acceptAllAdvertisements: true });
      bleScanRef.current = scan;
      setBleScanning(true);
      await refreshBleDevices();
      bleTimerRef.current = window.setInterval(() => {
        void refreshBleDevices();
      }, 2000);
      // 30 秒自动停止，避免长期占用射频；列表保留，可选中后直接链接
      bleStopTimerRef.current = window.setTimeout(() => {
        stopBleScan('已连续扫描 30 秒并自动停止。列表中的设备仍可选中链接；附近没找到目标可再开一次扫描。');
      }, 30000);
    } catch (e) {
      setBleScanNote(`页内扫描启动失败：${(e as Error)?.message || '未知错误'}`);
    }
  };

  /** 链接页内选中的设备（不经过系统弹窗，直接 GATT 握手） */
  const handlePairBlePicked = () => {
    const device = bleDeviceMapRef.current.get(blePicked);
    if (!device) {
      setOutcome({
        ok: false,
        protocol: 'bluetooth',
        detail: '选中的设备句柄已失效（页面刷新或会话重置会导致授权失效），请重新扫描后再选。',
      });
      notify('warning', '设备句柄已失效', '请重新扫描后再选');
      return;
    }
    run('bluetooth', () => connectGattAndPersist(device));
  };

  /** 首次授权兼容通道：系统蓝牙窗口选择一次（requestLEScan 不可用时的唯一路径）
   *  gate:allow-first-grant —— 首次授权无技术替代路径，2026-09-28 用户裁决恢复；
   *  仅此入口允许出现系统选择器，链接/握手主流程仍走页内。 */
  const handleBleCompatRequest = () =>
    run('bluetooth', async () => {
      const nav = navigator as unknown as { bluetooth?: any };
      if (!nav.bluetooth) {
        setOutcome({ ok: false, protocol: 'bluetooth', detail: explainUnavailable('bluetooth') });
        notify('warning', '蓝牙链接不可用', explainUnavailable('bluetooth'));
        return;
      }
      const device = await nav.bluetooth.requestDevice({ // gate:allow-first-grant: 首次授权无技术替代路径，2026-09-28 用户裁决恢复，仅此入口
        acceptAllDevices: true,
        optionalServices: POS_BLE_PRINTER_SERVICE_UUIDS,
      });
      if (!device) {
        setOutcome({ ok: false, protocol: 'bluetooth', detail: '未选择设备' });
        return;
      }
      await connectGattAndPersist(device);
    });

  // -------------------------------------------------------------------------
  // ② USB：已授权设备列表 + 「授权 USB 设备」首次授权入口（2026-09-28 用户裁决恢复）
  //
  // WebUSB 没有「扫描」概念（USB 需物理枚举，浏览器不给页面），能拿到的只有
  // 用户此前授权过的设备（getDevices()）。因此本页签做成**已授权设备列表**：
  // 点列表项即完成 open + claimInterface。首次授权由浏览器强制要求经系统窗口
  // 完成 —— 这是新设备出现的唯一路径，故提供「授权 USB 设备」按钮（带
  // gate:allow-first-grant 豁免标记）；授权一次后本界面即可全程嵌入式操作。
  // -------------------------------------------------------------------------
  // （usbDevices / usbPicked / usbDeviceMapRef / usbNote 已上移至提前返回之前
  //   —— 2026-09-28 hooks 规则修复，见函数顶部注释）

  /** 从 getDevices() 取回本页会话内已授权的 USB 设备 */
  const refreshUsbDevices = async () => {
    const nav = navigator as unknown as { usb?: any };
    if (!nav.usb || typeof nav.usb.getDevices !== 'function') {
      setUsbNote(explainUnavailable('usb'));
      return;
    }
    try {
      const list = await nav.usb.getDevices();
      const mapped = list.map((d: any) => ({
        id: String(d.deviceId ?? `${d.vendorId}:${d.productId}`),
        label:
          d.productName ||
          `USB 设备 ${hex(d.vendorId)}:${hex(d.productId)}${d.serialNumber ? ` · ${d.serialNumber}` : ''}`,
      }));
      usbDeviceMapRef.current = new Map(
        list.map((d: any, i: number) => [mapped[i].id, d])
      );
      setUsbDevices(mapped);
      setUsbNote(
        mapped.length === 0
          ? '当前会话内没有已授权的 USB 设备。点上方「授权 USB 设备」经系统窗口完成首次授权（仅此一次，浏览器强制要求），之后本界面即可直接列出并链接。'
          : ''
      );
    } catch (e) {
      setUsbNote(`读取已授权 USB 设备失败：${(e as Error)?.message || '未知错误'}`);
    }
  };

  /** USB 握手核心（open + claimInterface + 落库；不自带 busy 管理，调用方负责 run 包裹） */
  const usbHandshake = async (device: any) => {
    const t0 = performance.now();
    // open / claimInterface 的失败原因必须翻译成人能用的建议：
    // USB 打印类设备通常已被 Windows 打印队列（spooler）独占，此时 claimInterface
    // 会抛 NetworkError，而这与"设备坏了"完全是两回事。
    let ifaceNumber = -1;
    try {
      await device.open();
      if (device.configuration === null) await device.selectConfiguration(1);
      const iface = device.configuration?.interfaces?.[0];
      if (!iface) throw new Error('设备未暴露可用接口');
      await device.claimInterface(iface.interfaceNumber);
      ifaceNumber = iface.interfaceNumber;
    } catch (e) {
      const m = String((e as Error)?.message || '');
      if (/claim|NetworkError|Access denied|SecurityError/i.test(m)) {
        throw new Error(
          '无法占用该设备的接口：它很可能已被 Windows 打印队列（spooler）独占——USB 打印类设备通常如此。' +
            '建议：① 出纸走「本机打印桥」（GDI，已稳定可用）；② 若确需浏览器直写，先在系统的「设备和打印机」中停用该打印机的端口再试。'
        );
      }
      throw e;
    }
    const latencyMs = Math.round(performance.now() - t0);
    const o: HandshakeOutcome = {
      ok: true,
      protocol: 'usb',
      latencyMs,
      detail: `已占用接口 ${ifaceNumber}，可写入。注意：刷新页面后需重新授权。`,
    };
    setOutcome(o);
    const dev = persist(
      {
        hardwareName:
          device.productName || `USB 设备 ${hex(device.vendorId)}:${hex(device.productId)}`,
        protocol: 'usb',
        usbVendorId: hex(device.vendorId),
        usbProductId: hex(device.productId),
        modelBrand: device.productName || undefined,
      },
      o
    );
    notify('success', `已链接「${dev.displayName || dev.hardwareName}」`, o.detail);
    setCustomName('');
    setRemark('');
  };

  /** 链接：对选中的已授权设备执行 open + claimInterface */
  const handleLinkUsb = () =>
    run('usb', async () => {
      const device = usbDeviceMapRef.current.get(usbPicked);
      if (!device) {
        const o: HandshakeOutcome = {
          ok: false,
          protocol: 'usb',
          detail: '未选择设备：请先点「刷新已授权设备」或「授权 USB 设备」并选中一台。',
        };
        setOutcome(o);
        notify('warning', '未选择 USB 设备', o.detail);
        return;
      }
      await usbHandshake(device);
    });

  /** 首次授权：系统窗口选择一次（WebUSB 无扫描 API，这是新设备出现的唯一路径）
   *  gate:allow-first-grant —— 首次授权无技术替代路径，2026-09-28 用户裁决恢复；
   *  仅此入口允许系统选择器，授权后自动入列并直接握手。 */
  const handleFirstGrantUsb = () =>
    run('usb', async () => {
      const nav = navigator as unknown as { usb?: any };
      if (!nav.usb || typeof nav.usb.requestDevice !== 'function') {
        setUsbNote(explainUnavailable('usb'));
        return;
      }
      const device = await nav.usb.requestDevice({ filters: COMMON_PRINTER_USB_FILTERS }); // gate:allow-first-grant: 首次授权无技术替代路径，2026-09-28 用户裁决恢复，仅此入口
      if (!device) return;
      const id = String(device.deviceId ?? `${device.vendorId}:${device.productId}`);
      const label =
        device.productName ||
        `USB 设备 ${hex(device.vendorId)}:${hex(device.productId)}${device.serialNumber ? ` · ${device.serialNumber}` : ''}`;
      usbDeviceMapRef.current.set(id, device);
      setUsbDevices((prev) => (prev.some((p) => p.id === id) ? prev : [...prev, { id, label }]));
      setUsbPicked(id);
      setUsbNote('');
      await usbHandshake(device);
    });

  // -------------------------------------------------------------------------
  // ③ 网口 / WiFi：必须由本机打印桥代连 TCP（浏览器无法开原始 TCP）
  // -------------------------------------------------------------------------
  const handleLinkIp = () =>
    run(ipProtocol, async () => {
      const ip = manualIp.trim();
      const port = Number(manualPort) || 9100;
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
        const o: HandshakeOutcome = {
          ok: false,
          protocol: ipProtocol,
          detail: 'IP 格式不正确，应形如 192.168.1.120',
        };
        setOutcome(o);
        notify('warning', 'IP 格式不正确', o.detail);
        return;
      }
      const r = await linkProbeViaBridge(ip, port, 3000);
      if (!r.ok) {
        const o: HandshakeOutcome = {
          ok: false,
          protocol: ipProtocol,
          latencyMs: r.latencyMs,
          viaBridge: true,
          detail: r.error || '握手失败',
        };
        setOutcome(o);
        notify('error', `未能连通 ${ip}:${port}`, o.detail);
        return;
      }
      const o: HandshakeOutcome = {
        ok: true,
        protocol: ipProtocol,
        latencyMs: r.latencyMs,
        viaBridge: true,
        detail: `TCP ${ip}:${port} 握手成功（本机打印桥代连）。控制指令经此通道下发。`,
      };
      setOutcome(o);
      const dev = persist(
        {
          hardwareName: `${ipProtocol === 'wifi' ? 'WiFi' : '网口'}打印机 ${ip}`,
          protocol: ipProtocol,
          ipAddress: ip,
          port,
        },
        o
      );
      notify('success', `已链接「${dev.displayName || dev.hardwareName}」`, o.detail);
      setCustomName('');
      setRemark('');
    });

  /** 网段自动探测：经本机打印桥并发 probe 常见打印机地址（桥离线时如实报错并给出路） */
  const probeLan = async () => {
    if (lanProbing || busy) return;
    setLanProbing(true);
    setLanNote('');
    setLanFound([]);
    try {
      const port = Number(manualPort) || 9100;
      const seed = manualIp.trim();
      const candidates = new Set<string>(DEFAULT_LAN_PROBE_IPS);
      // 以输入 IP 所在网段为种子，补常见打印机出厂默认地址
      const m = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})$/.exec(seed);
      if (m) {
        const base = m[1];
        for (const tail of [
          seed,
          `${base}.1`,
          `${base}.2`,
          `${base}.87`,
          `${base}.100`,
          `${base}.101`,
          `${base}.102`,
          `${base}.168`,
        ]) {
          candidates.add(tail);
        }
      }
      const list = [...candidates].filter((ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip));
      const found: Array<{ ip: string; latencyMs: number }> = [];
      // 桥离线的判定必须看失败**原因**，不能只看「探测失败」：
      // 桥在线但目标 IP 不通（店内根本没有那台打印机）是正常单点失败，
      // 只有 fetch 层失败（linkProbeViaBridge 会翻译成「打印桥未运行/响应超时」）才是桥断了。
      const bridgeDown = (r: { ok: boolean; error?: string }) =>
        /打印桥未运行|打印桥响应超时|Failed to fetch/i.test(r?.error || '');
      const BATCH = 6;
      for (let i = 0; i < list.length; i += BATCH) {
        const batch = list.slice(i, i + BATCH);
        const rs = await Promise.all(batch.map((ip) => linkProbeViaBridge(ip, port, 1500)));
        if (i === 0 && rs.every((r) => bridgeDown(r))) {
          setLanNote(
            '本机打印桥离线（127.0.0.1:17778 无响应）：网口 / WiFi 的探测与握手都必须经它代连。' +
              '点下方「一键启动打印桥」（浏览器会弹一次打开确认，属安全设计），或手动运行项目 print-bridge 目录下的 start-bridge.cmd。'
          );
          setLanProbing(false);
          return;
        }
        rs.forEach((r, j) => {
          if (r.ok) found.push({ ip: batch[j], latencyMs: r.latencyMs ?? 0 });
        });
      }
      if (found.length === 0) {
        setLanNote(
          `探测完成：预置 ${list.length} 个常见打印机地址（含当前输入网段）均未响应。` +
            '确认打印机已开机、网线已接且与本机同网段；也可直接手输 IP 握手。'
        );
      } else {
        setLanFound(found);
        setLanNote(`发现 ${found.length} 台在线设备，点选后自动填入 IP。`);
      }
    } catch (e) {
      setLanNote(`网段探测失败：${(e as Error)?.message || '未知错误'}`);
    } finally {
      setLanProbing(false);
    }
  };

  // -------------------------------------------------------------------------
  // ④ 串口：已授权端口列表 + 「授权串口」首次授权入口（2026-09-28 用户裁决恢复）
  //
  // Web Serial 的 getPorts() 只能取回已授权端口；首次授权由浏览器强制要求经
  // 系统窗口完成 —— 这是新端口出现的唯一路径，故提供「授权串口」按钮；
  // 授权一次后本界面即可全程嵌入式列出与打开。
  // -------------------------------------------------------------------------
  // （serialPorts / serialPicked / serialPortMapRef / serialNote 已上移至提前
  //   返回之前 —— 2026-09-28 hooks 规则修复，见函数顶部注释）

  /** 从 getPorts() 取回本页会话内已授权的串口 */
  const refreshSerialPorts = async () => {
    const nav = navigator as unknown as { serial?: any };
    if (!nav.serial || typeof nav.serial.getPorts !== 'function') {
      setSerialNote(explainUnavailable('serial'));
      return;
    }
    try {
      const list = await nav.serial.getPorts();
      const mapped = list.map((p: any, i: number) => {
        const info = p.getInfo?.() || {};
        const label =
          info.usbVendorId != null
            ? `串口设备 ${hex(info.usbVendorId)}:${hex(info.usbProductId)}`
            : `串口端口 #${i + 1}`;
        return { id: `${info.usbVendorId ?? 'p'}:${info.usbProductId ?? i}`, label };
      });
      serialPortMapRef.current = new Map(mapped.map((m, i) => [m.id, list[i]]));
      setSerialPorts(mapped);
      setSerialNote(
        mapped.length === 0
          ? '当前会话内没有已授权的串口。点上方「授权串口」经系统窗口完成首次授权（仅此一次，浏览器强制要求），之后本界面即可直接列出并打开。'
          : ''
      );
    } catch (e) {
      setSerialNote(`读取已授权串口失败：${(e as Error)?.message || '未知错误'}`);
    }
  };

  /** 串口握手核心（open + 落库；不自带 busy 管理，调用方负责 run 包裹） */
  const serialHandshake = async (port: any) => {
    const baud = Number(baudRate) || 115200;
    const t0 = performance.now();
    await port.open({ baudRate: baud });
    const latencyMs = Math.round(performance.now() - t0);
    const info = port.getInfo?.() || {};
    const o: HandshakeOutcome = {
      ok: true,
      protocol: 'serial',
      latencyMs,
      detail: `串口已打开 @ ${baud} bps。注意：刷新页面后需重新授权。`,
    };
    setOutcome(o);
    const dev = persist(
      {
        hardwareName:
          info.usbVendorId != null
            ? `串口设备 ${hex(info.usbVendorId)}:${hex(info.usbProductId)}`
            : '串口打印机',
        protocol: 'serial',
        usbVendorId: hex(info.usbVendorId),
        usbProductId: hex(info.usbProductId),
        baudRate: baud,
      },
      o
    );
    notify('success', `已链接「${dev.displayName || dev.hardwareName}」`, o.detail);
    setCustomName('');
    setRemark('');
  };

  /** 打开选中的已授权串口 */
  const handleLinkSerial = () =>
    run('serial', async () => {
      const port = serialPortMapRef.current.get(serialPicked);
      if (!port) {
        const o: HandshakeOutcome = {
          ok: false,
          protocol: 'serial',
          detail: '未选择串口：请先点「刷新已授权串口」或「授权串口」并选中一个端口。',
        };
        setOutcome(o);
        notify('warning', '未选择串口', o.detail);
        return;
      }
      await serialHandshake(port);
    });

  /** 首次授权：系统窗口选择一次（Web Serial 无扫描 API，这是新端口出现的唯一路径）
   *  gate:allow-first-grant —— 首次授权无技术替代路径，2026-09-28 用户裁决恢复；
   *  仅此入口允许系统选择器，授权后自动入列并直接打开。 */
  const handleFirstGrantSerial = () =>
    run('serial', async () => {
      const nav = navigator as unknown as { serial?: any };
      if (!nav.serial || typeof nav.serial.requestPort !== 'function') {
        setSerialNote(explainUnavailable('serial'));
        return;
      }
      const port = await nav.serial.requestPort(); // gate:allow-first-grant: 首次授权无技术替代路径，2026-09-28 用户裁决恢复，仅此入口
      if (!port) return;
      const info = port.getInfo?.() || {};
      const id = `${info.usbVendorId ?? 'p'}:${info.usbProductId ?? Date.now().toString(36)}`;
      const label =
        info.usbVendorId != null
          ? `串口设备 ${hex(info.usbVendorId)}:${hex(info.usbProductId)}`
          : `串口端口 ${new Date().toLocaleTimeString()}`;
      serialPortMapRef.current.set(id, port);
      setSerialPorts((prev) => (prev.some((p) => p.id === id) ? prev : [...prev, { id, label }]));
      setSerialPicked(id);
      setSerialNote('');
      await serialHandshake(port);
    });

  // -------------------------------------------------------------------------
  // ⑤ 本机打印桥：枚举 Windows 打印队列（GDI 直出）
  //
  // 为什么必须有这个页签（本次实测结论）：
  //   USB 类打印机的端口一旦被 Windows 安装，spooler 就持有它，
  //   浏览器 WebUSB 的 claimInterface **必然失败**；蓝牙 BLE 又需每次授权。
  //   **GDI 经本机打印桥是本环境唯一能稳定出纸的通道**，而且不受页面安全上下文限制。
  //   此前没有任何 UI 能把本机打印机登记成「已链接设备」，导致档口接口无法绑定真机、
  //   点击「测试出单」只能得到诚实的失败提示。
  // -------------------------------------------------------------------------
  /** 经自定义协议拉起本机打印桥。
   *  协议注册（系统侧，2026-09-29 安装）：HKCU\Software\Classes\urbanradar-bridge
   *  → print-bridge/start-bridge.cmd。浏览器首次使用会弹「打开 PrintBridge?」
   *  确认框，属浏览器安全设计，无法消除；桥已在运行时 start-bridge.cmd 里的
   *  bridge.js 会因端口占用友好退出（单实例保护）。 */
  const launchBridgeViaProtocol = () => {
    window.location.href = 'urbanradar-bridge:start';
  };

  /** 真实枚举：调用本机桥 /api/printers，列出 Windows 已安装打印机 */
  const enumerateBridgePrinters = async () => {
    if (bridgeBusy) return;
    setBridgeBusy(true);
    setBridgeError('');
    try {
      const res = await listBridgePrinters();
      if (!res.ok || res.printers.length === 0) {
        setBridgePrinters([]);
        const msg = res.error || '打印桥未返回任何已安装打印机';
        setBridgeError(msg);
        notify('warning', '未能枚举到本机打印机', msg);
        return;
      }
      setBridgePrinters(res.printers);
      setBridgeDefault(res.defaultPrinter || '');
      const prefer =
        res.printers.find((p) => p.name === res.defaultPrinter && p.valid) ||
        res.printers.find((p) => p.valid) ||
        res.printers[0];
      setPickedPrinter((prev) => prev || prefer.name);
    } catch (e) {
      const msg = (e as Error)?.message || '枚举失败';
      setBridgeError(msg);
      notify('error', '枚举本机打印机失败', msg);
    } finally {
      setBridgeBusy(false);
    }
  };

  /** 链接：把选中的 Windows 队列登记为「已链接设备」（协议 = 本机打印桥） */
  const handleLinkBridge = () =>
    run('bridge', async () => {
      const res = await listBridgePrinters();
      if (!res.ok) {
        const detail = res.error || '本机打印桥离线';
        setOutcome({ ok: false, protocol: 'bridge', detail });
        notify('error', '本机打印桥不可用', detail);
        return;
      }
      setBridgePrinters(res.printers);
      setBridgeDefault(res.defaultPrinter || '');
      const picked =
        res.printers.find((p) => p.name === pickedPrinter) || res.printers.find((p) => p.valid);
      if (!picked) {
        const detail = '未选择打印机：请先点「枚举本机打印机」并选中一个打印队列';
        setOutcome({ ok: false, protocol: 'bridge', detail });
        return;
      }
      if (!picked.valid) {
        const detail = `「${picked.name}」当前不可用（驱动异常或端口离线），未写入设备注册表`;
        setOutcome({ ok: false, protocol: 'bridge', detail });
        notify('warning', '该打印机当前不可用', detail);
        return;
      }
      const o: HandshakeOutcome = {
        ok: true,
        protocol: 'bridge',
        latencyMs: res.ms,
        viaBridge: true,
        detail:
          `已绑定 Windows 打印队列「${picked.name}」· 可打宽度 ${picked.printableWidthMm ?? '—'}mm` +
          (res.defaultPrinter === picked.name ? '（系统默认打印机）' : '') +
          '。该通道走 GDI，不受浏览器安全上下文限制；切刀 / 走纸等 ESC/POS 指令无法经此通道下发。',
      };
      setOutcome(o);
      const dev = persist(
        {
          hardwareName: picked.name,
          protocol: 'bridge',
          windowsPrinterName: picked.name,
          modelBrand: `Windows 打印队列 · 可打宽 ${picked.printableWidthMm ?? '—'}mm`,
        },
        o
      );
      notify('success', `已链接「${dev.displayName || dev.hardwareName}」`, o.detail);
      setCustomName('');
      setRemark('');
    });

  const busyText: Record<PairTab, string> = {
    ble: '正在建立 GATT 连接…',
    usb: '正在请求 USB 设备并占用接口…',
    ip: '正在经打印桥握手 TCP…',
    serial: '正在打开串口…',
    bridge: '正在枚举 Windows 打印队列…',
  };

  /** 蓝牙主按钮：未选中 = 扫描开关；选中 = 页内直连握手 */
  const blePrimaryAction = () => {
    if (blePicked) return handlePairBlePicked();
    if (bleScanning) return stopBleScan();
    return startBleScan();
  };

  return (
    <div className="fixed inset-0 bg-[#2f3131]/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#d3d1cb]/60 rounded-[3px] w-full max-w-xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-normal">
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-[#f3f3f4] border-b border-[#d3d1cb]/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3f4a5b] animate-pulse" />
            <span className="font-['Space_Grotesk'] text-[15px] font-bold text-[#111827]">
              扫描配对与硬件握手
            </span>
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#e8e8e8] text-[#111827] text-[10px] font-bold">
              真实握手
            </span>
          </div>
          <button
            className="w-7 h-7 text-[#5a5854] hover:text-[#111827] flex items-center justify-center rounded-[2px] hover:bg-[#E2E2DF] transition-colors cursor-pointer"
            onClick={onClose}
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Tabs（四协议） */}
        <div className="flex border-b border-[#d3d1cb]/30 bg-[#f9f9f9] text-[12px] overflow-x-auto scrollbar-none">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`px-3.5 py-2 cursor-pointer transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? 'text-[#111827] border-b-2 border-[#3f4a5b] font-bold bg-white'
                  : 'text-[#5a5854] hover:text-[#111827]'
              }`}
              onClick={() => {
                setActiveTab(t.id);
                setOutcome(null);
                // 进入 USB / 串口页签时自动取回本会话已授权设备，避免看到空白列表
                if (t.id === 'usb') void refreshUsbDevices();
                if (t.id === 'serial') void refreshSerialPorts();
              }}
              type="button"
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-3.5 space-y-3 text-[12px]">
          {/* 主动预警：非安全上下文时**先告知再看按钮**，而不是点了才失败。
              实测证据：http://<局域网IP>:3210 → isSecureContext=false 且
              navigator.usb/bluetooth/serial 全为 undefined；
              http://127.0.0.1:3210 → isSecureContext=true 且三者均为 object。 */}
          {!apiSupport.secureContext && activeTab !== 'ip' && activeTab !== 'bridge' && (
            <div className="p-2.5 rounded-[3px] border border-[#c26d00]/50 bg-[#fdf6e3] text-[11px] leading-relaxed text-[#92400E]">
              <div className="flex items-center gap-1.5 font-bold">
                <span className="material-symbols-outlined text-[14px]">lock_open</span>
                当前访问地址无法使用
                {activeTab === 'ble' ? '蓝牙' : activeTab === 'usb' ? 'USB' : '串口'}链接
              </div>
              <div className="mt-1">{apiSupport.reason}</div>
              <div className="mt-1 font-semibold">{apiSupport.fix}</div>
              <div className="mt-1.5 pt-1.5 border-t border-[#c26d00]/30 text-[10px]">
                提示：<b>网口 / WiFi 打印机不受影响</b> —— 它们经本机打印桥代连 TCP，
                与页面是否安全上下文无关，可照常链接。
              </div>
            </div>
          )}

          {/* 协议能力提示（不掩饰差异） */}
          <div className="p-2.5 bg-[#f3f3f4] rounded-[3px] text-[11px] text-[#5a5854] leading-relaxed">
            {activeTab === 'ble' && '蓝牙：优先页内扫描（扫描、列出、点选、GATT 握手全程内嵌）；若本机浏览器未提供页内扫描能力（requestLEScan 为实验性 API），点下方「系统窗口选一次」完成首次授权，选择后直接握手入库。'}
            {activeTab === 'usb' && 'USB：点「授权 USB 设备」完成首次授权（系统窗口，仅此一次），设备会自动入列并握手；之后点「刷新已授权设备」即可直接列出与链接。'}
            {activeTab === 'ip' &&
              '网口 / WiFi：热敏机走 9100 原始 TCP，浏览器无法发起该连接，故由本机打印桥代连握手与下发。可点「扫描网段」自动发现在线打印机，或直接手输 IP。'}
            {activeTab === 'serial' && '串口：点「授权串口」完成首次授权（系统窗口，仅此一次），端口会自动入列并打开；之后点「刷新已授权串口」即可直接列出与打开。'}
            {activeTab === 'bridge' &&
              '本机打印桥：直接列出**这台收银电脑**在 Windows 里已安装的打印机，经 GDI 走 Windows 打印队列出纸。这是本环境唯一能稳定出纸的通道（USB 端口被系统占用、蓝牙需反复授权的机器都走它），且不受页面是否安全上下文限制。代价：GDI 只能打「排版好的整张样张」，无法下发切刀 / 走纸等 ESC/POS 裸指令。'}
          </div>

          {/* 命名与备注输入框：2026-09-28 按用户要求摘除（「删除元素、功能层保留」）。
              customName / remark 状态与 persist() 落库接线均保留，
              空值经 `|| undefined` 回落设备自身名称。勿在此重复挂载。 */}

          {/* 纸张规格 */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#5a5854]">纸张规格</span>
            {(['80mm', '58mm'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`h-7 px-3 rounded-[3px] border text-[11px] font-semibold cursor-pointer transition-colors ${
                  paperWidth === w
                    ? 'border-[#3f4a5b] bg-[#cbe6ff] text-[#001e30]'
                    : 'border-[#d3d1cb]/60 bg-white text-[#5a5854] hover:bg-[#f3f3f4]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>

          {/* 各协议专属输入 */}
          {activeTab === 'ip' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#5a5854]">连接类型</span>
                {(['network', 'wifi'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setIpProtocol(p)}
                    className={`h-7 px-3 rounded-[3px] border text-[11px] font-semibold cursor-pointer transition-colors ${
                      ipProtocol === p
                        ? 'border-[#3f4a5b] bg-[#cbe6ff] text-[#001e30]'
                        : 'border-[#d3d1cb]/60 bg-white text-[#5a5854] hover:bg-[#f3f3f4]'
                    }`}
                  >
                    {p === 'network' ? '网口 LAN' : 'WiFi 无线'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] text-[#5a5854] mb-1">IP 地址</label>
                  <input
                    type="text"
                    value={manualIp}
                    onChange={(e) => setManualIp(e.target.value)}
                    placeholder="例如: 192.168.1.120"
                    style={{ fontSize: '16px' }}
                    className="w-full h-8 px-2.5 bg-white border border-[#d3d1cb]/50 rounded-[3px] text-[#111827] focus:outline-none focus:border-[#3f4a5b]"
                  />
                </div>
                <div className="w-24">
                  <label className="block text-[11px] text-[#5a5854] mb-1">RAW 端口</label>
                  <input
                    type="text"
                    value={manualPort}
                    onChange={(e) => setManualPort(e.target.value)}
                    placeholder="9100"
                    style={{ fontSize: '16px' }}
                    className="w-full h-8 px-2 bg-white border border-[#d3d1cb]/50 rounded-[3px] text-[#111827] focus:outline-none focus:border-[#3f4a5b] text-center"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => void probeLan()}
                  disabled={lanProbing || busy}
                  title="经本机打印桥并发探测常见打印机地址（预置清单 + 当前输入网段的默认地址）；桥离线时会如实提示"
                  className="h-7 px-2.5 rounded-[3px] border border-[#3f4a5b]/60 bg-[#cbe6ff]/50 text-[#001e30] text-[11px] font-semibold cursor-pointer hover:bg-[#cbe6ff] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <span className={`material-symbols-outlined text-[13px] ${lanProbing ? 'animate-spin' : ''}`}>
                    {lanProbing ? 'sync' : 'radar'}
                  </span>
                  {lanProbing ? '探测中…' : '扫描网段'}
                </button>
                {lanNote && (
                  <div className="p-2.5 rounded-[3px] border border-[#c26d00]/50 bg-[#fdf6e3] text-[11px] leading-relaxed text-[#92400E]">
                    <div>{lanNote}</div>
                    {lanNote.includes('打印桥离线') && (
                      <button
                        type="button"
                        onClick={launchBridgeViaProtocol}
                        className="mt-1.5 h-7 px-2.5 rounded-[3px] border border-[#c26d00]/60 bg-white text-[#92400E] text-[11px] font-semibold cursor-pointer hover:bg-[#fdf6e3] flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[13px]">play_arrow</span>
                        一键启动打印桥
                      </button>
                    )}
                  </div>
                )}
                {lanFound.length > 0 && (
                  <div className="rounded-[3px] border border-[#d3d1cb]/50 divide-y divide-[#d3d1cb]/30 max-h-40 overflow-y-auto pcv2-scroll">
                    {lanFound.map((f) => (
                      <button
                        key={f.ip}
                        type="button"
                        onClick={() => setManualIp(f.ip)}
                        className="w-full text-left px-2.5 py-1.5 flex items-center gap-1.5 bg-white hover:bg-[#f3f3f4] cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-[14px] text-[#0f7b3d]">check_circle</span>
                        <span className="text-[11.5px] font-semibold text-[#111827]">{f.ip}</span>
                        <span className="text-[10px] text-[#5f6368]">· {f.latencyMs}ms</span>
                        <span className="text-[10px] text-[#5f6368] ml-auto">点选填入</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ② USB：已授权设备列表（嵌入式，无系统选择器） */}
          {activeTab === 'usb' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#5a5854]">
                  已授权 USB 设备（本界面内点选链接）
                </span>
                <button
                  type="button"
                  onClick={handleFirstGrantUsb}
                  disabled={busy}
                  title="首次授权：经系统窗口选择一次（WebUSB 无扫描 API，这是新设备出现的唯一路径）；选择后自动入列并握手"
                  className="h-7 px-2.5 rounded-[3px] border border-[#3f4a5b] bg-[#3f4a5b] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#00527a] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px]">usb</span>
                  授权 USB 设备
                </button>
                <button
                  type="button"
                  onClick={() => void refreshUsbDevices()}
                  disabled={busy}
                  className="h-7 px-2.5 rounded-[3px] border border-[#3f4a5b]/60 bg-[#cbe6ff]/50 text-[#001e30] text-[11px] font-semibold cursor-pointer hover:bg-[#cbe6ff] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px]">refresh</span>
                  刷新已授权设备
                </button>
              </div>

              {usbNote && (
                <div className="p-2.5 rounded-[3px] border border-[#c26d00]/50 bg-[#fdf6e3] text-[11px] leading-relaxed text-[#92400E]">
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="material-symbols-outlined text-[14px]">info</span>
                    说明
                  </div>
                  <div className="mt-1">{usbNote}</div>
                </div>
              )}

              {usbDevices.length > 0 && (
                <div className="rounded-[3px] border border-[#d3d1cb]/50 divide-y divide-[#d3d1cb]/30 max-h-52 overflow-y-auto pcv2-scroll">
                  {usbDevices.map((d) => {
                    const active = usbPicked === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setUsbPicked(d.id)}
                        className={`w-full text-left px-2.5 py-2 flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active ? 'bg-[#cbe6ff]/50' : 'bg-white hover:bg-[#f3f3f4]'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[15px] shrink-0 ${
                            active ? 'text-[#3f4a5b]' : 'text-[#d3d1cb]'
                          }`}
                        >
                          {active ? 'radio_button_checked' : 'radio_button_unchecked'}
                        </span>
                        <span className="text-[11.5px] font-semibold text-[#111827] truncate">
                          {d.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ④ 串口：已授权端口列表（嵌入式，无系统选择器）*/}
          {activeTab === 'serial' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#5a5854]">已授权串口（本界面内点选打开）</span>
                <button
                  type="button"
                  onClick={handleFirstGrantSerial}
                  disabled={busy}
                  title="首次授权：经系统窗口选择一次（Web Serial 无扫描 API，这是新端口出现的唯一路径）；选择后自动入列并打开"
                  className="h-7 px-2.5 rounded-[3px] border border-[#3f4a5b] bg-[#3f4a5b] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#00527a] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px]">settings_input_component</span>
                  授权串口
                </button>
                <button
                  type="button"
                  onClick={() => void refreshSerialPorts()}
                  disabled={busy}
                  className="h-7 px-2.5 rounded-[3px] border border-[#3f4a5b]/60 bg-[#cbe6ff]/50 text-[#001e30] text-[11px] font-semibold cursor-pointer hover:bg-[#cbe6ff] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px]">refresh</span>
                  刷新已授权串口
                </button>
              </div>

              {serialNote && (
                <div className="p-2.5 rounded-[3px] border border-[#c26d00]/50 bg-[#fdf6e3] text-[11px] leading-relaxed text-[#92400E]">
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="material-symbols-outlined text-[14px]">info</span>
                    说明
                  </div>
                  <div className="mt-1">{serialNote}</div>
                </div>
              )}

              {serialPorts.length > 0 && (
                <div className="rounded-[3px] border border-[#d3d1cb]/50 divide-y divide-[#d3d1cb]/30 max-h-52 overflow-y-auto pcv2-scroll">
                  {serialPorts.map((p) => {
                    const active = serialPicked === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSerialPicked(p.id)}
                        className={`w-full text-left px-2.5 py-2 flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active ? 'bg-[#cbe6ff]/50' : 'bg-white hover:bg-[#f3f3f4]'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[15px] shrink-0 ${
                            active ? 'text-[#3f4a5b]' : 'text-[#d3d1cb]'
                          }`}
                        >
                          {active ? 'radio_button_checked' : 'radio_button_unchecked'}
                        </span>
                        <span className="text-[11.5px] font-semibold text-[#111827] truncate">
                          {p.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ④ 串口波特率（参数控件，与上方已授权端口列表同页签） */}
          {activeTab === 'serial' && (
            <div>
              <label className="block text-[11px] text-[#5a5854] mb-1">波特率 (Baud)</label>
              <div className="flex items-center gap-2">
                {['115200', '38400', '19200', '9600'].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBaudRate(b)}
                    className={`h-7 px-3 rounded-[3px] border text-[11px] font-semibold cursor-pointer transition-colors ${
                      baudRate === b
                        ? 'border-[#3f4a5b] bg-[#cbe6ff] text-[#001e30]'
                        : 'border-[#d3d1cb]/60 bg-white text-[#5a5854] hover:bg-[#f3f3f4]'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'bridge' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#5a5854]">
                  已安装打印机（真实枚举自本机 Windows 打印队列）
                </span>
                <button
                  type="button"
                  onClick={enumerateBridgePrinters}
                  disabled={bridgeBusy}
                  className="h-7 px-2.5 rounded-[3px] border border-[#3f4a5b]/60 bg-[#cbe6ff]/50 text-[#001e30] text-[11px] font-semibold cursor-pointer hover:bg-[#cbe6ff] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <span className={`material-symbols-outlined text-[13px] ${bridgeBusy ? 'animate-spin' : ''}`}>
                    {bridgeBusy ? 'sync' : 'refresh'}
                  </span>
                  {bridgeBusy ? '枚举中…' : '枚举本机打印机'}
                </button>
              </div>

              {bridgePrinters === null && !bridgeError && (
                <div className="p-2.5 bg-[#f3f3f4] rounded-[3px] text-[11px] text-[#5f6368] leading-relaxed">
                  尚未枚举。点上方「枚举本机打印机」从本机打印桥（127.0.0.1:17778）读取真实队列。
                </div>
              )}

              {bridgeError && (
                <div className="p-2.5 rounded-[3px] border border-[#c26d00]/50 bg-[#fdf6e3] text-[11px] leading-relaxed text-[#92400E]">
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="material-symbols-outlined text-[14px]">warning</span>
                    枚举失败
                  </div>
                  <div className="mt-1">{bridgeError}</div>
                  <div className="mt-1.5 pt-1.5 border-t border-[#c26d00]/30">
                    打印桥离线时的启动方法：点下方「一键启动打印桥」（浏览器会弹一次打开确认，属安全设计），
                    或手动运行本项目 <b>print-bridge/start-bridge.cmd</b>
                    （零依赖 Node 服务，监听 127.0.0.1:17778，窗口保持开启）。已设置开机自启。
                  </div>
                  <button
                    type="button"
                    onClick={launchBridgeViaProtocol}
                    className="mt-1.5 h-7 px-2.5 rounded-[3px] border border-[#c26d00]/60 bg-white text-[#92400E] text-[11px] font-semibold cursor-pointer hover:bg-[#fdf6e3] flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[13px]">play_arrow</span>
                    一键启动打印桥
                  </button>
                </div>
              )}

              {bridgePrinters && bridgePrinters.length > 0 && (
                <div className="rounded-[3px] border border-[#d3d1cb]/50 divide-y divide-[#d3d1cb]/30 max-h-52 overflow-y-auto pcv2-scroll">
                  {bridgePrinters.map((p) => {
                    const active = pickedPrinter === p.name;
                    return (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => setPickedPrinter(p.name)}
                        className={`w-full text-left px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          active ? 'bg-[#cbe6ff]/50' : 'bg-white hover:bg-[#f3f3f4]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`material-symbols-outlined text-[15px] shrink-0 ${
                              active ? 'text-[#3f4a5b]' : 'text-[#d3d1cb]'
                            }`}
                          >
                            {active ? 'radio_button_checked' : 'radio_button_unchecked'}
                          </span>
                          <span className="text-[11.5px] font-semibold text-[#111827] truncate">
                            {p.name}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {p.isDefault && (
                            <span className="px-1 py-0.5 rounded-[2px] border border-[#3f4a5b]/30 bg-[#cbe6ff] text-[#001e30] text-[9px] font-bold whitespace-nowrap">
                              系统默认
                            </span>
                          )}
                          <span
                            className={`px-1 py-0.5 rounded-[2px] border text-[9px] font-bold whitespace-nowrap ${
                              p.valid
                                ? 'border-[#C6E2C6] bg-[#EEF7EE] text-[#2b593f]'
                                : 'border-[#ba1a1a]/40 bg-[#fdf0ef] text-[#ba1a1a]'
                            }`}
                          >
                            {p.valid ? '可用' : '不可用'}
                          </span>
                          {typeof p.printableWidthMm === 'number' && (
                            <span className="text-[10px] text-[#5f6368] tabular-nums whitespace-nowrap">
                              {p.printableWidthMm}mm
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {bridgeDefault && (
                <div className="text-[10px] text-[#5f6368] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px] text-[#3f4a5b]">info</span>
                  系统默认打印机：{bridgeDefault}（选中后档口「测试出单」即从这台出纸）
                </div>
              )}
            </div>
          )}

          {/* ① 蓝牙页内扫描：设备发现收进本弹窗，单一界面完成「扫描 → 选择 → 握手」 */}
          {activeTab === 'ble' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#5a5854]">
                  蓝牙设备（页内嵌入式，全程不弹窗）
                </span>
                <div className="flex items-center gap-2">
                  {bleScanning && (
                    <span className="flex items-center gap-1 text-[10px] text-[#3f4a5b] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#3f4a5b] animate-ping" />
                      扫描中…
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void refreshBleDevices()}
                    disabled={busy}
                    className="h-7 px-2.5 rounded-[3px] border border-[#3f4a5b]/60 bg-[#cbe6ff]/50 text-[#001e30] text-[11px] font-semibold cursor-pointer hover:bg-[#cbe6ff] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[13px]">refresh</span>
                    刷新已授权设备
                  </button>
                </div>
              </div>

              {bleScanNote && (
                <div className="p-2.5 rounded-[3px] border border-[#c26d00]/50 bg-[#fdf6e3] text-[11px] leading-relaxed text-[#92400E]">
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="material-symbols-outlined text-[14px]">info</span>
                    页内扫描提示
                  </div>
                  <div className="mt-1">{bleScanNote}</div>
                </div>
              )}

              {bleDevices.length === 0 && !bleScanning && !bleScanNote && (
                <div className="p-2.5 bg-[#f3f3f4] rounded-[3px] text-[11px] text-[#5f6368] leading-relaxed">
                  尚未扫描。点下方「扫描附近蓝牙设备」在本界面内发现并列出设备 ——
                  全程不弹出系统窗口。已授权过的设备可直接点上方「刷新已授权设备」取回。
                </div>
              )}

              {bleDevices.length === 0 && bleScanning && (
                <div className="p-2.5 bg-[#f3f3f4] rounded-[3px] text-[11px] text-[#5f6368] leading-relaxed flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] animate-pulse text-[#3f4a5b]">
                    radar
                  </span>
                  正在监听蓝牙广播…（最长 30 秒；打印机需处于可配对广播状态）
                </div>
              )}

              {bleDevices.length > 0 && (
                <div className="rounded-[3px] border border-[#d3d1cb]/50 divide-y divide-[#d3d1cb]/30 max-h-52 overflow-y-auto pcv2-scroll">
                  {[...bleDevices]
                    .sort((a, b) => {
                      const ar = typeof a.rssi === 'number' ? a.rssi : -999;
                      const br = typeof b.rssi === 'number' ? b.rssi : -999;
                      if (ar !== br) return br - ar;
                      return (b.name ? 1 : 0) - (a.name ? 1 : 0);
                    })
                    .map((d) => {
                      const active = blePicked === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setBlePicked(d.id)}
                          className={`w-full text-left px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active ? 'bg-[#cbe6ff]/50' : 'bg-white hover:bg-[#f3f3f4]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`material-symbols-outlined text-[15px] shrink-0 ${
                                active ? 'text-[#3f4a5b]' : 'text-[#d3d1cb]'
                              }`}
                            >
                              {active ? 'radio_button_checked' : 'radio_button_unchecked'}
                            </span>
                            <span className="text-[11.5px] font-semibold text-[#111827] truncate">
                              {d.name || '未命名蓝牙设备'}
                            </span>
                            {d.printerLikely && (
                              <span className="px-1 py-0.5 rounded-[2px] border border-[#3f4a5b]/30 bg-[#cbe6ff] text-[#001e30] text-[9px] font-bold whitespace-nowrap">
                                疑似票据机
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-[#5f6368] tabular-nums">{d.id}</span>
                            <RssiBars rssi={d.rssi} />
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* 握手结果（真实结论） */}
          <OutcomePanel outcome={outcome} />

          {/* 链接按钮 */}
          <button
            className="w-full h-9 bg-[#3f4a5b] text-white rounded-[3px] text-[12px] font-bold hover:bg-[#3f4a5b]/90 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:translate-y-px disabled:opacity-60 disabled:cursor-not-allowed"
            onClick={
              activeTab === 'ble'
                ? blePrimaryAction
                : activeTab === 'usb'
                  ? handleLinkUsb
                  : activeTab === 'ip'
                    ? handleLinkIp
                    : activeTab === 'serial'
                      ? handleLinkSerial
                      : handleLinkBridge
            }
            disabled={busy}
            type="button"
          >
            {busy ? (
              <>
                <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
                {busyText[activeTab]}
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[16px]">
                  {activeTab === 'ble'
                    ? blePicked
                      ? 'bluetooth_connected'
                      : 'bluetooth_searching'
                    : activeTab === 'usb'
                      ? 'usb'
                      : activeTab === 'ip'
                        ? 'lan'
                        : activeTab === 'serial'
                          ? 'cable'
                          : 'print_connect'}
                </span>
                {activeTab === 'ble'
                  ? blePicked
                    ? '链接选中的蓝牙打印机（页内直连）'
                    : bleScanning
                      ? '停止扫描'
                      : '扫描附近蓝牙设备（页内完成，不弹系统窗）'
                  : activeTab === 'usb'
                    ? usbPicked
                      ? '链接选中的 USB 打印机'
                      : '请先刷新并点选一个 USB 设备'
                    : activeTab === 'ip'
                      ? '握手并链接网口打印机'
                      : activeTab === 'serial'
                        ? serialPicked
                          ? '打开并链接选中的串口'
                          : '请先刷新并点选一个串口'
                        : '绑定选中的本机打印机（GDI 出纸）'}
              </>
            )}
          </button>

          {/* 蓝牙「首次授权」兼容通道：requestLEScan 为实验性 API，很多环境没有；
              没有它时页内扫描无法发现任何设备，本按钮（系统窗口选一次）是唯一路径。
              gate:allow-first-grant —— 2026-09-28 用户裁决恢复，仅首次授权用。 */}
          {activeTab === 'ble' && (
            <button
              type="button"
              onClick={handleBleCompatRequest}
              disabled={busy}
              title="首次授权 / 兼容通道：经系统蓝牙窗口选择一次设备，选择后直接 GATT 握手入库；页内扫描可用时优先用上方按钮"
              className="w-full h-8 bg-white text-[#3f4a5b] border border-[#3f4a5b]/60 rounded-[3px] text-[11px] font-semibold hover:bg-[#cbe6ff]/40 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[14px]">bluetooth_disabled</span>
              找不到设备？用系统窗口选一次（首次授权）
            </button>
          )}

          {/* 首次授权入口说明（2026-09-28 用户裁决恢复；链接/握手主流程仍全程页内） */}

          {requiresBridge(activeTab as PrinterProtocol) && (
            <div className="text-[10px] text-[#5f6368] flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px] text-[#3f4a5b]">info</span>
              该协议依赖本机打印桥（127.0.0.1:17778）代连；桥离线时会如实报错并给出启动指引。
            </div>
          )}
          {requiresUserGrant(activeTab as PrinterProtocol) && (
            <div className="text-[10px] text-[#5f6368] flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px] text-[#3f4a5b]">info</span>
              浏览器设备授权仅在当前页面会话有效；刷新页面后设备仍在列表中，但会标记为「需重新授权」。
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2 bg-[#f3f3f4] border-t border-[#d3d1cb]/30 flex items-center justify-between text-[11px]">
          <span className="text-[#5a5854]">链接成功后设备进入「已链接设备」列表，可被收纳接口选用</span>
          <button
            className="h-7 px-3 bg-white border border-[#d3d1cb]/40 text-[#111827] rounded-[3px] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
            onClick={onClose}
            type="button"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};

export default PairModal;
