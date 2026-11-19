/**
 * 接口适配矩阵 · 主面板
 * 编号: OPT-PRT-2026-002 · 批次六（可视化界面）· 设计 §4 §5 §6 §9
 * ---------------------------------------------------------------------------
 * 一张「设备 × 六种接口」的矩阵，替代原来"只报浏览器支持不支持"的做法。
 *
 * 四件事：
 *   ① 接口适配矩阵 —— 四态视觉，非 absent 的格子都是可点击的动作入口
 *   ② 打开即自动扫描 —— 两阶段真实探测，真实计数，可取消，禁止假动画进度
 *   ③ 已链接设备常驻区 —— 顶部恒显示，会话失效显式标注，孤儿设备归堆
 *   ④ 诚实保鲜 —— verified 超过 30 秒自动降级为「待重新确认」
 *
 * 视觉遵循 `AGENTS.md` §5 §6 §8 §9：
 *   · 严格单排工具条 `flex-nowrap items-center justify-between`
 *   · 废除原生 `<select>`，一律半透明毛玻璃 Popover
 *   · 按钮 / 输入统一 `h-8`，胶囊 `rounded-full px-3.5`，容器 `rounded-xl`
 *   · 白底为主，禁止全黑底按钮；选中态边框/图标/文本三位一体同色 + `ring-1.5`
 *   · 移动端输入框 `text-[16px] md:text-xs` + `touch-manipulation` + `focus({preventScroll:true})`
 *   · 移动端禁表格 → 2 列工控卡片流；桌面端 12 栅格
 *   · 全站无 font-mono；微标一律 `text-[11px] font-bold px-2 py-0.5 rounded-full leading-none`
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Printer,
  Radar,
  RefreshCw,
  X,
  Bluetooth,
  Usb,
  Cable,
  Network,
  Check,
  ChevronDown,
  Loader2,
  Hand,
  type LucideIcon,
} from 'lucide-react';
import type {
  HostCapabilityReport,
  InterfaceKind,
  InterfaceState,
} from '../../../types/printerInterfaceProfile';
import {
  INTERFACE_KINDS,
  INTERFACE_LABELS,
} from '../../../types/printerInterfaceProfile';
import {
  getHostCapabilityReport,
  buildInterfaceProfile,
  probeSingleInterface,
} from '../../../utils/printerInterfaceProfile';
import {
  getLinkedPrinters,
  isSessionAvailable,
  markSessionAvailable,
} from '../../../utils/linkedPrinterStore';
import type { LinkedPrinterDevice } from '../../../types/linkedPrinter';
import { deviceAddress, deviceLabel, requiresUserGrant } from '../../../types/linkedPrinter';
import { DEFAULT_LAN_PROBE_IPS } from '../../../utils/printerAutoDetectEngine';
import { readStations } from '../printClusterV2/bridge/useRealPrinters';
import { fallbackToast } from '../../../utils/fallbackToast';
import { InterfaceBadge } from './InterfaceBadge';
import { LinkedDeviceBar } from './LinkedDeviceBar';
import { useInterfaceScan, PHASE_LABEL, PROBE_TIMEOUT_MS } from './useInterfaceScan';
import {
  FRESHNESS_MS,
  STATE_META,
  displayStateOf,
  type StationRef,
} from './interfaceMatrixShared';

export interface InterfaceMatrixPanelProps {
  className?: string;
  /** 已链接设备；不传则读 `getLinkedPrinters()` 真源 */
  devices?: LinkedPrinterDevice[];
  /** 虚拟接口（档口）清单，用于引用计数；不传则读 `readStations()` 真源 */
  stations?: StationRef[];
  /** 局域网候选 IP；不传则用工程既有清单 `DEFAULT_LAN_PROBE_IPS` */
  lanCandidates?: string[];
  /** 挂载即自动跑一轮轻量扫描（设计 §5），默认 true */
  autoScan?: boolean;
  showToast?: (msg: string, type?: 'success' | 'warning' | 'error') => void;
  /** 探测成功后交给上层的绑定流程（批次七收口）；不传则只探测不绑定 */
  onRequestBind?: (device: LinkedPrinterDevice, kind: InterfaceKind) => void;
  /** 「授权已失效，点击重新握手」的回调；不传则由本面板自行发起单接口探测 */
  onRehandshake?: (device: LinkedPrinterDevice) => void;
}

const CAPSULE =
  'inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white border border-neutral-900 shrink-0';
const BTN =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[11px] font-bold whitespace-nowrap touch-manipulation transition-colors bg-white border-neutral-200/90 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 hover:border-neutral-300 shadow-2xs disabled:opacity-50';
const BADGE =
  'text-[11px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0 whitespace-nowrap';
const INPUT =
  'h-8 px-2.5 rounded-lg border border-neutral-200/90 bg-white text-[16px] md:text-xs ' +
  'text-neutral-900 placeholder:text-neutral-400 touch-manipulation w-full min-w-0';

export const InterfaceMatrixPanel: React.FC<InterfaceMatrixPanelProps> = ({
  className,
  devices,
  stations,
  lanCandidates,
  autoScan = true,
  showToast,
  onRequestBind,
  onRehandshake,
}) => {
  const notify = useCallback(
    (msg: string, type?: 'success' | 'warning' | 'error') => {
      if (showToast) showToast(msg, type);
      else fallbackToast(msg);
    },
    [showToast]
  );

  const deviceList = useMemo(() => devices ?? getLinkedPrinters(), [devices]);
  const stationList = useMemo<StationRef[]>(() => stations ?? (readStations() as StationRef[]), [stations]);
  const candidates = useMemo(() => lanCandidates ?? DEFAULT_LAN_PROBE_IPS, [lanCandidates]);

  const scan = useInterfaceScan({
    devices: deviceList,
    lanCandidates: candidates,
    autoStart: autoScan,
    onToast: notify,
  });

  // 保鲜时钟：每 5 秒推进一次，使超过阈值的 verified 自动降级为「待重新确认」
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  // 手动区：目标设备选择（毛玻璃 Popover，杜绝原生 <select>）
  const [pickerOpen, setPickerOpen] = useState(false);
  const [targetId, setTargetId] = useState<string>('');
  const target = deviceList.find((d) => d.id === targetId) ?? deviceList[0];
  useEffect(() => {
    if (!targetId && deviceList[0]) setTargetId(deviceList[0].id);
  }, [deviceList, targetId]);

  // 手动 IP / 端口探测（直接走契约 API，不针对某台设备）
  const [manualOpen, setManualOpen] = useState(false);
  const [manualIp, setManualIp] = useState('');
  const [manualPort, setManualPort] = useState('9100');
  const [manualBusy, setManualBusy] = useState(false);
  const ipRef = useRef<HTMLInputElement | null>(null);
  const openManual = () => {
    setManualOpen(true);
    // AGENTS §6：程序化聚焦必须 preventScroll，避免视口跳动
    window.setTimeout(() => ipRef.current?.focus({ preventScroll: true }), 0);
  };

  const runManualProbe = async () => {
    const ip = manualIp.trim();
    const port = Number(manualPort) || 9100;
    if (!ip) {
      notify('请先填写要探测的 IP', 'warning');
      return;
    }
    setManualBusy(true);
    try {
      const slot = await probeSingleInterface('wan', { ip, port });
      if (slot?.state === 'verified') {
        notify(
          `${ip}:${port} 握手成功${typeof slot.evidence?.probeMs === 'number' ? `（${slot.evidence.probeMs} ms）` : '（未记录耗时）'}`,
          'success'
        );
      } else {
        notify(
          `${ip}:${port} ${STATE_META[slot?.state ?? 'unknown'].short}${slot?.evidence?.reason ? `：${slot.evidence.reason}` : ''}`,
          'warning'
        );
      }
    } catch (e) {
      notify(`探测 ${ip}:${port} 失败：${(e as Error)?.message ?? '未知错误'}`, 'error');
    } finally {
      setManualBusy(false);
    }
  };

  /** 点击矩阵格子：非 absent 均可点，触发对应接口的探测/绑定动作 */
  const handleCellProbe = useCallback(
    async (device: LinkedPrinterDevice, kind: InterfaceKind) => {
      const addr =
        kind === 'wan' || kind === 'wifi'
          ? { ip: device.ipAddress, port: device.port ?? 9100 }
          : {};
      if ((kind === 'wan' || kind === 'wifi') && !device.ipAddress) {
        notify(`${deviceLabel(device)} 未记录 IP，无法探测${INTERFACE_LABELS[kind]}；请先用下方「手动探测 IP:端口」或补全设备档案`, 'warning');
        return;
      }
      const slot = await scan.probeCell(device, kind, addr);
      if (!slot) {
        notify(`${INTERFACE_LABELS[kind]} 探测超时（${PROBE_TIMEOUT_MS / 1000} 秒内无响应）`, 'warning');
        return;
      }
      // 真实握手成功才登记会话可用性（蓝牙 / USB / 串口的授权仅当前会话有效）
      if (slot.state === 'verified' && requiresUserGrant(device.protocol)) {
        markSessionAvailable(device.id);
      }
      notify(
        `${deviceLabel(device)} · ${INTERFACE_LABELS[kind]}：${STATE_META[displayStateOf(slot, Date.now())].short}`,
        slot.state === 'verified' ? 'success' : 'warning'
      );
      if (slot.state === 'verified') onRequestBind?.(device, kind);
    },
    [notify, onRequestBind, scan]
  );

  /** 「授权已失效，点击重新握手」 */
  const handleRehandshake = useCallback(
    async (device: LinkedPrinterDevice) => {
      if (onRehandshake) {
        onRehandshake(device);
        return;
      }
      const kind: InterfaceKind =
        device.protocol === 'serial' ? 'serial' : device.protocol === 'usb' ? 'usb' : 'bluetooth';
      const slot = await scan.probeCell(device, kind);
      if (slot?.state === 'verified') {
        markSessionAvailable(device.id);
        notify(`${deviceLabel(device)} 已重新握手，本会话授权恢复`, 'success');
      } else {
        notify(
          `${deviceLabel(device)} 重新握手未成功${slot?.evidence?.reason ? `：${slot.evidence.reason}` : ''}（未假装成功）`,
          'warning'
        );
      }
    },
    [notify, onRehandshake, scan]
  );

  /** 手动手势区：蓝牙 / USB / 串口（浏览器要求用户手势，绝不混进自动扫描） */
  const runGestureProbe = useCallback(
    async (kind: InterfaceKind) => {
      if (!target) {
        notify('尚无已链接设备可作为手动握手目标', 'warning');
        return;
      }
      await handleCellProbe(target, kind);
    },
    [handleCellProbe, notify, target]
  );

  /** 手动重新盘查宿主能力（桥是否在线） */
  const [hostBusy, setHostBusy] = useState(false);
  const [host, setHost] = useState<HostCapabilityReport | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);
  const refreshHost = async () => {
    setHostBusy(true);
    try {
      const r = await getHostCapabilityReport();
      setHost(r);
      setHostError(null);
    } catch (e) {
      setHost(null);
      setHostError(`宿主能力盘查失败：${(e as Error)?.message ?? '未知错误'}`);
    } finally {
      setHostBusy(false);
    }
  };

  const hostReport = host ?? scan.host;
  const hostErr = hostError ?? scan.hostError;

  /** 单行设备重新建档（契约 API 直接使用） */
  const rebuildProfile = async (device: LinkedPrinterDevice) => {
    try {
      const profile = await buildInterfaceProfile(device);
      scan.setProfile(device.id, profile);
      notify(`${deviceLabel(device)} 接口档案已重建`, 'success');
    } catch (e) {
      notify(`建档失败：${(e as Error)?.message ?? '未知错误'}（未伪造任何一格）`, 'error');
    }
  };

  const pct = scan.progress.total
    ? Math.round((scan.progress.done / scan.progress.total) * 100)
    : 0;

  return (
    <section className={`w-full min-w-0 space-y-2.5 ${className ?? ''}`}>
      {/* ────────── ③ 已链接设备常驻区（顶部恒显示） ────────── */}
      <LinkedDeviceBar
        devices={deviceList}
        stations={stationList}
        onRehandshake={handleRehandshake}
      />

      {/* ────────── ② 打开即自动扫描 · 单排工具条 ────────── */}
      <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
        <span className={CAPSULE}>
          <Printer className="w-3.5 h-3.5 text-neutral-950 shrink-0" />
          <span className="text-xs font-bold tracking-tight text-neutral-950 whitespace-nowrap">
            接口适配矩阵
          </span>
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              scan.running ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`}
          />
        </span>

        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
          {scan.running ? (
            <>
              <span className="relative inline-flex items-center justify-center w-3.5 h-3.5 shrink-0">
                <Radar className="w-3.5 h-3.5 text-amber-600 animate-ping absolute inset-0" />
                <Radar className="w-3.5 h-3.5 text-amber-600 relative" />
              </span>
              <button type="button" className={`${BTN} border-amber-500 text-amber-600 ring-1.5 ring-amber-500/15`} onClick={scan.cancel}>
                <X className="w-3.5 h-3.5 shrink-0" />
                取消扫描
              </button>
            </>
          ) : (
            <button type="button" className={BTN} onClick={() => void scan.start()}>
              {scan.running ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              )}
              重新扫描
            </button>
          )}
          <button
            type="button"
            className={`${BTN} ${manualOpen ? 'border-neutral-900 text-neutral-950 ring-1.5 ring-neutral-900/10' : ''}`}
            onClick={() => (manualOpen ? setManualOpen(false) : openManual())}
          >
            <Network className="w-3.5 h-3.5 shrink-0" />
            手动探测 IP
          </button>
        </div>
      </div>

      {/* ────────── 扫描进度：真实计数，禁止假动画进度 ────────── */}
      <div className="rounded-xl bg-white border border-neutral-200/90 shadow-2xs px-3.5 py-2.5">
        <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] font-bold text-neutral-800 whitespace-nowrap shrink-0 tabular-nums">
            已探测 {scan.progress.done} / 共 {scan.progress.total}
          </span>
          <span className={`${BADGE} bg-neutral-900/[0.07] text-neutral-700`}>
            {PHASE_LABEL[scan.progress.phase]}
          </span>
        </div>
        {/* 进度条宽度直接来自真实计数，不做匀速假动画 */}
        <div className="mt-1.5 h-1 w-full rounded-full bg-neutral-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-normal"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-neutral-600">
          {scan.summary ? scan.summary.message : scan.running ? '扫描进行中，逐格完成后才更新状态，不会先标绿再改判' : '尚未开始扫描'}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-neutral-400">
          扫描分两阶段：① 本地盘查（桥是否在线）② 局域网候选 9100 握手。蓝牙 / USB /
          串口需用户手势，已单列为下方手动按钮，不混进自动扫描。
        </p>
      </div>

      {/* ────────── 宿主能力（A 层）：只回答「这个环境支持哪些 Web API」 ────────── */}
      <div className="rounded-xl bg-white border border-neutral-200/90 shadow-2xs px-3.5 py-2.5">
        <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] font-bold text-neutral-800 whitespace-nowrap shrink-0">
            宿主能力盘查
          </span>
          <button type="button" className={BTN} onClick={() => void refreshHost()} disabled={hostBusy}>
            {hostBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            )}
            重新盘查
          </button>
        </div>
        {hostReport ? (
          <>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              <span
                className={`${BADGE} ${
                  hostReport.bridgeOnline
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                    : 'bg-amber-50 text-amber-700 border border-amber-200/80'
                }`}
              >
                本机打印桥 {hostReport.bridgeOnline ? '在线' : '离线'}
              </span>
              {(
                [
                  { key: 'bluetooth', text: '宿主蓝牙' },
                  { key: 'usb', text: '宿主 USB' },
                  { key: 'serial', text: '宿主串口' },
                  { key: 'networkViaBridge', text: '网口代连' },
                ] as { key: keyof HostCapabilityReport; text: string }[]
              ).map(({ key, text }) => {
                const st = hostReport[key] as InterfaceState;
                return (
                  <span
                    key={String(key)}
                    className={`${BADGE} ${
                      st === 'verified'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                        : st === 'blocked'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                          : st === 'absent'
                            ? 'bg-neutral-50 text-neutral-400 border border-neutral-200/80'
                            : 'bg-neutral-50 text-neutral-600 border border-neutral-200/80'
                    }`}
                  >
                    {text} · {STATE_META[st].short}
                  </span>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-neutral-600">{hostReport.details}</p>
          </>
        ) : (
          <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">
            {hostErr ?? '未获取宿主能力（未作任何推测）'}
          </p>
        )}
      </div>

      {/* ────────── 手动探测 IP:端口（AGENTS §6：移动端 16px 防缩放） ────────── */}
      <AnimatePresence>
        {manualOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="rounded-xl bg-white border border-neutral-200/90 shadow-2xs px-3.5 py-2.5"
          >
            <div className="flex flex-nowrap items-center gap-1.5">
              <input
                ref={ipRef}
                className={INPUT}
                placeholder="打印机 IP，如 192.168.1.87"
                value={manualIp}
                onChange={(e) => setManualIp(e.target.value)}
                inputMode="decimal"
              />
              <input
                className={`${INPUT} w-[88px] shrink-0`}
                placeholder="端口"
                value={manualPort}
                onChange={(e) => setManualPort(e.target.value)}
                inputMode="numeric"
              />
              <button
                type="button"
                className={`${BTN} border-emerald-600 text-emerald-700 ring-1.5 ring-emerald-600/15 shrink-0`}
                disabled={manualBusy}
                onClick={() => void runManualProbe()}
              >
                {manualBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Network className="w-3.5 h-3.5 shrink-0" />
                )}
                探测
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-neutral-400">
              网口链路需由本机打印桥代连（浏览器不能开 TCP）。未填网段信息前不会臆测任何结论。
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ────────── ① 接口适配矩阵 ────────── */}
      <div className="rounded-xl bg-white border border-neutral-200/90 shadow-2xs px-3.5 py-2.5">
        <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] font-bold text-neutral-800 whitespace-nowrap shrink-0">
            设备 × 接口
          </span>
          <span className={`${BADGE} bg-amber-50 text-amber-700 border border-amber-200/80`}>
            保鲜 {FRESHNESS_MS / 1000} 秒
          </span>
        </div>

        {deviceList.length === 0 ? (
          <p className="mt-2 text-[11px] leading-snug text-neutral-500">
            没有已链接设备，矩阵暂无内容。此处不会用演示设备填充 ——
            请先登记一台设备（推荐「本机打印桥」，只要 Windows 装了驱动就能稳定出纸）。
          </p>
        ) : (
          <>
            {/* 桌面端：12 栅格工业精密表格 */}
            <div className="hidden md:block mt-2">
              <div className="grid grid-cols-12 gap-2 px-1 pb-1.5 border-b border-neutral-100">
                <div className="col-span-4 text-[11px] font-bold text-neutral-500 truncate">设备</div>
                <div className="col-span-8 grid grid-cols-6 gap-1.5">
                  {INTERFACE_KINDS.map((k) => (
                    <div key={k} className="text-[11px] font-bold text-neutral-500 truncate">
                      {INTERFACE_LABELS[k]}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-1.5 space-y-1.5">
                {deviceList.map((d) => {
                  const profile = scan.profiles[d.id];
                  const sessionOk = isSessionAvailable(d.id);
                  return (
                    <div key={d.id} className="grid grid-cols-12 gap-2 px-1 items-center">
                      <div className="col-span-4 min-w-0">
                        <div className="flex flex-nowrap items-center gap-1.5 min-w-0">
                          <Printer className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
                          <span className="text-[11px] font-bold text-neutral-900 truncate min-w-0">
                            {deviceLabel(d)}
                          </span>
                          {requiresUserGrant(d.protocol) && !sessionOk && (
                            <span className={`${BADGE} bg-amber-50 text-amber-700 border border-amber-200/80`}>
                              授权已失效
                            </span>
                          )}
                        </div>
                        <div className="flex flex-nowrap items-center gap-1.5 min-w-0 mt-0.5">
                          <span className="text-[11px] text-neutral-400 truncate min-w-0">
                            {deviceAddress(d)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void rebuildProfile(d)}
                            className="text-[11px] font-bold text-neutral-500 hover:text-neutral-900 whitespace-nowrap shrink-0 touch-manipulation"
                          >
                            重新建档
                          </button>
                        </div>
                      </div>
                      <div className="col-span-8 grid grid-cols-6 gap-1.5">
                        {INTERFACE_KINDS.map((k) => (
                          <InterfaceBadge
                            key={k}
                            kind={k}
                            slot={profile?.interfaces?.[k]}
                            now={now}
                            busy={scan.busyKey === `${d.id}:${k}`}
                            onProbe={(kind) => void handleCellProbe(d, kind)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 移动端：禁表格 → 2 列工控卡片流（AGENTS §9.2） */}
            <div className="md:hidden mt-2 space-y-2">
              {deviceList.map((d) => {
                const profile = scan.profiles[d.id];
                const sessionOk = isSessionAvailable(d.id);
                return (
                  <div
                    key={d.id}
                    className="rounded-xl border border-neutral-200/90 bg-white shadow-2xs px-2.5 py-2"
                  >
                    <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
                      <div className="flex flex-nowrap items-center gap-1.5 min-w-0">
                        <Printer className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
                        <span className="text-[11px] font-bold text-neutral-900 truncate min-w-0">
                          {deviceLabel(d)}
                        </span>
                      </div>
                      {requiresUserGrant(d.protocol) && !sessionOk && (
                        <span className={`${BADGE} bg-amber-50 text-amber-700 border border-amber-200/80`}>
                          授权已失效
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-neutral-400 truncate">{deviceAddress(d)}</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {INTERFACE_KINDS.map((k) => (
                        <InterfaceBadge
                          key={k}
                          kind={k}
                          slot={profile?.interfaces?.[k]}
                          now={now}
                          withLabel
                          busy={scan.busyKey === `${d.id}:${k}`}
                          onProbe={(kind) => void handleCellProbe(d, kind)}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void rebuildProfile(d)}
                      className="mt-1.5 text-[11px] font-bold text-neutral-500 hover:text-neutral-900 touch-manipulation"
                    >
                      重新建档
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <p className="mt-2 text-[11px] leading-snug text-neutral-400">
          四态含义：已通（真机握手成功，附真实耗时）· 待重新确认（超过 {FRESHNESS_MS / 1000}{' '}
          秒未复探，自动降级）· 不可用（悬停看原因与替代路径）· 待验证（未探测过，不猜）·
          无此口（型号档案判定，不可点击）。
        </p>
      </div>

      {/* ────────── 手动触发区：需用户手势的接口 ────────── */}
      <div className="rounded-xl bg-white border border-neutral-200/90 shadow-2xs px-3.5 py-2.5">
        <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Hand className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
            <span className="text-[11px] font-bold text-neutral-800 whitespace-nowrap">
              手动触发（需用户手势）
            </span>
          </span>

          {/* 目标设备选择：毛玻璃 Popover，杜绝原生 <select> */}
          <div className="relative shrink-0">
            <button
              type="button"
              className={`${BTN} ${pickerOpen ? 'border-neutral-900 text-neutral-950 ring-1.5 ring-neutral-900/10' : ''}`}
              onClick={() => setPickerOpen((v) => !v)}
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[120px]">{target ? deviceLabel(target) : '无设备'}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </button>
            <AnimatePresence>
              {pickerOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 top-full z-50 mt-1.5 w-[240px] rounded-xl backdrop-blur-xl bg-white/92 border border-neutral-200/90 shadow-xl shadow-neutral-950/10 p-1.5"
                >
                  {deviceList.length === 0 ? (
                    <p className="px-2.5 py-2 text-[11px] text-neutral-500">尚无已链接设备</p>
                  ) : (
                    deviceList.map((d) => {
                      const selected = target?.id === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setTargetId(d.id);
                            setPickerOpen(false);
                          }}
                          className={`flex flex-nowrap items-center gap-1.5 w-full px-2.5 py-2 rounded-lg text-left touch-manipulation ${
                            selected
                              ? 'bg-neutral-900/[0.07] text-neutral-950 font-bold'
                              : 'text-neutral-600 hover:bg-neutral-50'
                          }`}
                        >
                          <Printer className="w-3.5 h-3.5 shrink-0" />
                          <span className="text-[11px] truncate min-w-0">{deviceLabel(d)}</span>
                          {selected && <Check className="w-3.5 h-3.5 shrink-0 ml-auto text-emerald-700" />}
                        </button>
                      );
                    })
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {(
            [
              { kind: 'bluetooth', icon: Bluetooth, text: '蓝牙握手' },
              { kind: 'usb', icon: Usb, text: 'USB 授权' },
              { kind: 'serial', icon: Cable, text: '串口授权' },
            ] as { kind: InterfaceKind; icon: LucideIcon; text: string }[]
          ).map(({ kind, icon: Icon, text }) => (
            <button
              key={kind}
              type="button"
              className={`${BTN} justify-center w-full`}
              disabled={scan.busyKey === `${target?.id}:${kind}`}
              onClick={() => void runGestureProbe(kind)}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {text}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-neutral-400">
          蓝牙 / WebUSB / Web Serial 必须由您点击才能发起（浏览器用户手势规则），
          因此这里单独成区，不混进上面的自动扫描假装全自动。GATT 授权仅当前页面有效，刷新后需重新握手。
        </p>
      </div>

      {/* ────────── 局域网候选的真实结果 ────────── */}
      {scan.lanFindings.length > 0 && (
        <div className="rounded-xl bg-white border border-neutral-200/90 shadow-2xs px-3.5 py-2.5">
          <span className="text-[11px] font-bold text-neutral-800 whitespace-nowrap">
            局域网候选探测结果
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {scan.lanFindings.map((f) => (
              <span
                key={`${f.ip}:${f.port}`}
                className={`${BADGE} tabular-nums ${
                  f.state === 'verified'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                    : f.state === 'blocked'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                      : f.state === 'absent'
                        ? 'bg-neutral-50 text-neutral-400 border border-neutral-200/80'
                        : 'bg-neutral-50 text-neutral-600 border border-neutral-200/80'
                }`}
                title={f.reason ?? ''}
              >
                {f.ip}:{f.port} · {STATE_META[f.state].short}
                {typeof f.probeMs === 'number' ? ` · ${f.probeMs} ms` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ────────── 待确认事项（诚实标注，不藏问题） ────────── */}
      <div className="rounded-xl bg-white border border-dashed border-neutral-300 px-3.5 py-2.5">
        <span className="text-[11px] font-bold text-neutral-700">待确认</span>
        <ul className="mt-1 space-y-0.5 list-disc pl-4">
          <li className="text-[11px] leading-snug text-neutral-500">
            各接口的绑定/写入流程属批次七（收口到 `bindStationToDevice` 三字段统一写入），
            本面板探测成功后仅通过 `onRequestBind` 抛出事件，不自行写绑定。
          </li>
          <li className="text-[11px] leading-snug text-neutral-500">
            「无此口」完全依赖型号档案（source: spec）；未经真机探测回填前，其余各格一律显示「待验证」，不当结论用。
          </li>
          <li className="text-[11px] leading-snug text-neutral-500">
            在途探测无法真正 abort（契约未暴露 signal），取消后未发起的任务不再发起，已发出的结果作废旧代次丢弃。
          </li>
        </ul>
      </div>
    </section>
  );
};

export default InterfaceMatrixPanel;
