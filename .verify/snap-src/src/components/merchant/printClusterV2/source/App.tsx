/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Header } from './components/Header';
import { TelemetryDeck } from './components/TelemetryDeck';
import { Toolbar } from './components/Toolbar';
import { PrinterCard } from './components/PrinterCard';
import { PrinterSlotCard } from './components/PrinterSlotCard';
import { PrinterTableView } from './components/PrinterTableView';
import { CircularGalleryView } from './components/CircularGalleryView';
import { GalleryCustomizer, DEFAULT_GALLERY_CONFIG, GalleryConfig } from './components/GalleryCustomizer';
import { TiltedCardWrapper } from './components/TiltedCardWrapper';
import { GridMotionCardMatrix } from './components/GridMotionCardMatrix';
import { MobilePlaceholderView } from './components/MobilePlaceholderView';
import { ConnectionManagerPanel } from './components/ConnectionManagerPanel';
import { InterfaceMatrixPanel } from '../../printer/InterfaceMatrixPanel';
import { TelemetryConsole } from './components/TelemetryConsole';
import { PairModal } from './components/PairModal';
import { ThermalStudioApp } from '../../../thermal-studio/ThermalStudioApp';
import { animModalIn, animModalOut } from '../../../thermal-studio/utils/studioAnimations';
import { TicketPreviewModal } from './components/TicketPreviewModal';
import { HardwareSettingsModal } from './components/HardwareSettingsModal';
import { ToastContainer, ToastMessage } from './components/Toast';
import { PrinterNode, TelemetryLog } from './types';
import {
  playPingSound,
  playPrintSound,
  playCutterSound,
  playBuzzerSound,
  playSuccessSound,
} from './utils/audio';


// ---------------------------------------------------------------------------
// 真实接线层（2026-09-27 接入）
// ---------------------------------------------------------------------------
// 本文件原为 1:1 移植的**演示原型**，其数据与动作全部写死（mock 打印机 / 伪造遥测 /
// 19 处无依据的成功提示）。现按「接上真实打印机」要求接入真实数据与真实下发：
//   · 节点数据  ← localStorage.obsidian_printer_stations（bridge/useRealPrinters）
//   · 硬件动作  ← 本机 GDI 打印桥 + ESC/POS 裸字节（bridge/nodeActions）
//   · 打印机桥  ← 127.0.0.1:17778 真实轮询（useLocalBridge）
// 视觉层（components/*）保持 1:1 不动，仅数据与动作被替换。
// 产品决策：信道不支持时**不降级模拟、不假报成功**（printClusterCommands.ts:9-11）。
// ---------------------------------------------------------------------------
import { useRealPrinters, useLocalBridge } from '../bridge/useRealPrinters';
import {
  runNodeAction,
  probeFleet,
  runFleetCutterCheck,
  type NodeActionKind,
} from '../bridge/nodeActions';
import type { PrinterStation } from '../../../../types';
import { TakeoverMasterCard, type TakeoverState } from './components/TakeoverMasterCard';
import {
  TAKEOVER_CHANGED_EVENT,
  disableTakeover,
  enableTakeover,
  getAutoPrintPolicy,
} from '../../../../utils/autoPrintDispatcherEngine';
import {
  LINKED_CHANGED_EVENT,
  bindStationToDevice as bindStationFields,
  unbindStationFromDevice,
  dedupeLinkedPrinters,
  getLinkedPrinters,
  recordHandshake,
  remarkLinkedPrinter,
  renameLinkedPrinter,
  resolveStationForDevice,
} from '../../../../utils/linkedPrinterStore';
import type { LinkedPrinterDevice } from '../../../../types/linkedPrinter';
import { deviceLabel } from '../../../../types/linkedPrinter';
import { linkProbeViaBridge } from '../../../../utils/localPrintBridge';
import {
  resolveDispatchTarget,
  summarizeTarget,
  type BindingPanel,
  type DecisionReason,
} from '../bridge/dispatchTarget';
import { DispatchDecisionDialog } from './components/DispatchDecisionDialog';

export default function App() {
  // ---- 真实数据源：localStorage.obsidian_printer_stations（含跨标签页变更监听）----
  const real = useRealPrinters(0);
  const bridge = useLocalBridge(15000);

  // 视觉专属标记（isBuzzerActive / isPairing 等非真实字段）：仅存内存，
  // 既不写库也不伪装成设备状态；真实配置变更一律走 real.patchStation。
  const [nodeOverrides, setNodeOverrides] = useState<Record<string, Partial<PrinterNode>>>({});
  const printers = useMemo<PrinterNode[]>(
    () => real.nodes.map((n) => ({ ...n, ...(nodeOverrides[n.id] || {}) })),
    [real.nodes, nodeOverrides]
  );

  // 遥测日志：**初值为空**，只由真实事件写入（原实现预置 6 条伪造报文，已移除）
  const [logs, setLogs] = useState<TelemetryLog[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'gallery'>('grid');
  const [galleryConfig, setGalleryConfig] = useState<GalleryConfig>(DEFAULT_GALLERY_CONFIG);
  const [tiltedHoverEnabled, setTiltedHoverEnabled] = useState(true);
  const [gridMotionEnabled, setGridMotionEnabled] = useState(true);
  const [forceDesktopOnMobile, setForceDesktopOnMobile] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // 真实延迟：优先取真实设备 pingLatencyMs 均值；无采样时回落本机打印桥实测往返；
  // 两者都无 → null，界面显示「未采样」而不是编造 11.4ms。
  const latencyAvg = useMemo<number | null>(() => {
    const vals = real.stations
      .map((s) => s.pingLatencyMs)
      .filter((v): v is number => typeof v === 'number');
    if (vals.length) {
      return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
    }
    return bridge.lastProbeMs;
  }, [real.stations, bridge.lastProbeMs]);

  const [spoolerPendingCount, setSpoolerPendingCount] = useState(0);
  const [spoolerPendingKb, setSpoolerPendingKb] = useState(0);

  // ---- 单机接管模式（PRD-PRT-2026-001）----
  // 真实状态源：localStorage.obsidian_auto_print_policy 的 takeover* 三个字段。
  // 只手动解除，故此处不做任何自动过期判断。
  const [takeover, setTakeover] = useState<TakeoverState>(() => {
    const p = getAutoPrintPolicy();
    return {
      enabled: !!p.takeoverEnabled,
      stationId: p.takeoverStationId || '',
      startedAt: p.takeoverStartedAt || '',
    };
  });

  useEffect(() => {
    const sync = () => {
      const p = getAutoPrintPolicy();
      setTakeover({
        enabled: !!p.takeoverEnabled,
        stationId: p.takeoverStationId || '',
        startedAt: p.takeoverStartedAt || '',
      });
    };
    window.addEventListener(TAKEOVER_CHANGED_EVENT, sync);
    window.addEventListener('obsidian_auto_print_policy_changed', sync);
    return () => {
      window.removeEventListener(TAKEOVER_CHANGED_EVENT, sync);
      window.removeEventListener('obsidian_auto_print_policy_changed', sync);
    };
  }, []);

  // ---- 已链接设备（真实打印机）注册表：PRD-PRT-2026-002 ----
  // 收纳目标选择器的主列表来源；接口管分单规则，设备管物理连接。
  const [linkedDevices, setLinkedDevices] = useState<LinkedPrinterDevice[]>(() =>
    getLinkedPrinters()
  );
  useEffect(() => {
    const sync = () => setLinkedDevices(getLinkedPrinters());
    // 存量重复合并（IA-2026-09-28）：同一台真机历史多次链接产生的重复行，
    // 挂载时幂等合并一次（无重复时零写入）；合并会自动重指向接口绑定，不留悬空引用。
    try {
      const deduped = dedupeLinkedPrinters();
      setLinkedDevices(deduped);
    } catch { /* 去重失败不影响正常加载 */ }
    window.addEventListener(LINKED_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(LINKED_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Modals state
  const [isPairModalOpen, setIsPairModalOpen] = useState(false);
  // 票面样式设计器（thermal-studio 零污染副本，独立弹窗）
  const [isStyleStudioOpen, setIsStyleStudioOpen] = useState(false);
  // 设计器弹窗壳（animModalIn/Out 作用目标；useEffect 只在开合时触发一次动画）
  const studioShellRef = React.useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (isStyleStudioOpen && studioShellRef.current) {
      animModalIn(studioShellRef.current);
    }
  }, [isStyleStudioOpen]);
  const [pairInitialTab, setPairInitialTab] = useState<'ble' | 'usb' | 'ip' | 'serial' | 'bridge'>('ble');

  // ---- 出单去向决策口（PRD-PRT-2026-003 §4.2）----
  // 未指定去向时**不静默失败、也不乱打**：弹决策口让用户选「被接管」还是「自主绑定」。
  // `replay` 记住刚才被拦下的动作，用户选完①或②后自动重放（不必再点一次）。
  const [decision, setDecision] = useState<{
    printer: PrinterNode;
    reason: DecisionReason;
    detail: string;
    replay: NodeActionKind;
  } | null>(null);
  const [previewPrinter, setPreviewPrinter] = useState<PrinterNode | null>(null);
  const [settingsPrinter, setSettingsPrinter] = useState<PrinterNode | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (type: 'success' | 'info' | 'warning' | 'error', title: string, detail?: string) => {
      const id = 'toast-' + Date.now() + Math.random().toString(36).slice(2, 6);
      setToasts((prev) => [...prev, { id, type, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3500);
    },
    []
  );

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const getFormatTime = () => {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    return `${timeStr}.${ms}`;
  };

  const addLog = useCallback(
    (tag: string, message: string, tagColor = 'text-[#4ade80]') => {
      const newEntry: TelemetryLog = {
        id: 'log-' + Date.now() + Math.random().toString(36).slice(2, 6),
        timestamp: getFormatTime(),
        tag,
        tagColor,
        message,
      };
      setLogs((prev) => [...prev, newEntry]);
    },
    []
  );

  // ---------------------------------------------------------------------------
  // 真实动作下发管道（2026-09-27 接入）
  // ---------------------------------------------------------------------------
  // 铁律：每次点击都必须产生「真实调用 → 真实结论」，三条禁止：
  //   ① 禁止无依据的成功文案（原实现有 19 处）
  //   ② 禁止编造遥测数值（原实现编造 14.8ms / 24ms / MTU 512 frame 等）
  //   ③ 禁止静默吞错（失败必须可见）
  const actionCtx = useMemo(
    () => ({ bridgeOnline: bridge.online, patchStation: real.patchStation }),
    [bridge.online, real.patchStation]
  );

  /** 统一管道：出单去向解析 → runNodeAction → 遥测日志 + Toast */
  const runAction = useCallback(
    async (kind: NodeActionKind, node: PrinterNode, opts?: { skipDecision?: boolean }) => {
      const voice: Partial<Record<NodeActionKind, () => void>> = {
        printTest: playPrintSound,
        resetCutter: playCutterSound,
        feedPaper: playPingSound,
        silenceBuzzer: playPingSound,
        buzzerOn: playBuzzerSound,
        wakeDevice: playPingSound,
        rePairBle: playPingSound,
        refillPaper: playSuccessSound,
        calibrateGap: playPingSound,
      };
      voice[kind]?.();

      // ① 出单去向解析（唯一真源）：接管优先 → 自身绑定 → 都没有则弹决策口
      const target = resolveDispatchTarget(node.id, {
        stations: real.stations,
        devices: linkedDevices,
        takeover,
      });

      if (target.kind === 'needs-decision') {
        // **零网络请求**：未指定去向时不试探、不乱打
        addLog(
          'NEED-DECISION',
          `[${node.name}] ${target.label} —— 未发出任何打印请求；等待用户选择「被接管」或「自主绑定」`,
          'text-[#fbbf24]'
        );
        setDecision({ printer: node, reason: target.reason, detail: target.detail, replay: kind });
        return { outcome: 'unsupported' as const, channel: 'unknown' as const, message: target.detail };
      }

      if (target.kind === 'blocked') {
        addLog('BLOCKED', `[${node.name}] ${target.label} —— ${target.detail}`, 'text-[#f87171]');
        addToast('error', `${node.name} 出单已停发`, target.detail);
        return { outcome: 'failed' as const, channel: 'unknown' as const, message: target.detail };
      }

      // ② 接管生效时，真正下发用的是**总控接口**（不是被点的这张卡）
      const effective = target.station;
      const viaTakeover = target.via === 'takeover';
      if (viaTakeover) {
        addLog(
          'ROUTE-TAKEOVER',
          `[${node.name}] 出单去向：${target.label} —— ${target.detail}`,
          'text-[#cbe6ff]'
        );
      }

      const res = await runNodeAction(kind, effective, actionCtx);

      const tag =
        res.outcome === 'success' ? 'ACK-OK' : res.outcome === 'unsupported' ? 'BLOCKED' : 'FAILED';
      const color =
        res.outcome === 'success'
          ? 'text-[#4ade80]'
          : res.outcome === 'unsupported'
            ? 'text-[#fbbf24]'
            : 'text-[#f87171]';
      // 遥测行必须标明**真实去向**，否则"点了这台、打的是那台"无从核对
      addLog(
        tag,
        `[${res.channel}]${viaTakeover ? '（经接管机 ' + effective.name + '）' : ''} ${res.message}${
          res.detail ? ' — ' + res.detail : ''
        }`,
        color
      );

      const toastType =
        res.outcome === 'success' ? 'success' : res.outcome === 'unsupported' ? 'warning' : 'error';
      addToast(
        toastType,
        res.message,
        viaTakeover ? `出单去向：${target.label}（本接口已被接管）${res.detail ? ' · ' + res.detail : ''}` : res.detail
      );

      if (res.outcome === 'success') playSuccessSound();
      void opts;
      return res;
    },
    [actionCtx, real.stations, linkedDevices, takeover, addLog, addToast]
  );

  // ---- 视觉层回调 → 真实动作 ----
  const handlePrintTest = (p: PrinterNode) => void runAction('printTest', p);
  const handleResetCutter = (p: PrinterNode) => void runAction('resetCutter', p);
  const handleFeedPaper = (p: PrinterNode) => void runAction('feedPaper', p);
  const handleSilenceBuzzer = (p: PrinterNode) => void runAction('silenceBuzzer', p);
  const handleLocateDevice = (p: PrinterNode) => void runAction('buzzerOn', p);
  const handleWakeDevice = (p: PrinterNode) => void runAction('wakeDevice', p);
  const handleCalibrateGap = (p: PrinterNode) => void runAction('calibrateGap', p);
  const handleRePairBle = (p: PrinterNode) => void runAction('rePairBle', p);
  // 软重启 = 下发初始化指令 1B 40（非断电重启；文案在 nodeActions 中已如实区分）
  const handleRebootDevice = (p: PrinterNode) => void runAction('wakeDevice', p);
  // 换纸 = 真实写回 sensorStatus.paperOut=false，adapter 据此重算纸路状态
  const handleRefillPaper = (p: PrinterNode) => void runAction('refillPaper', p);

  const handlePreviewTicket = (printer: PrinterNode) => {
    setPreviewPrinter(printer);
  };

  const handleOpenSettings = (printer: PrinterNode) => {
    setSettingsPrinter(printer);
  };

  /**
   * 保存硬件参数 —— 真实写回 localStorage.obsidian_printer_stations。
   * 原实现只改内存却提示「配置已写入 EEPROM 存储」，属伪造；现按 schema 实际支持的
   * 字段真实落库，并把不在 schema 内的字段如实告知用户。
   */
  const handleSaveSettings = (updated: PrinterNode) => {
    const station = real.stationById.get(updated.id);
    if (!station) {
      addToast('warning', '该槽位未绑定真实设备', '配置未写入：请先在「配对新设备」中完成绑定');
      return;
    }
    const [ipPart, portPart] = (updated.address || '').split(':');
    try {
      real.patchStation(updated.id, {
        name: updated.name,
        deviceIp: /^\d+\.\d+\.\d+\.\d+$/.test(ipPart || '') ? ipPart : station.deviceIp,
        port: Number(portPart) || station.port,
      });
      addLog(
        'CONFIG-WRITE',
        `档口配置已落库：${updated.name} · IP ${ipPart || station.deviceIp} · 切刀 ${updated.cutterMode}`,
        'text-[#4ade80]'
      );
      addToast(
        'success',
        '硬件参数已保存',
        `${updated.name} 名称与通信地址已写入档口配置；切刀模式/热敏浓度不在配置 schema 内，仅本次会话生效`
      );
    } catch (e) {
      addToast('error', '参数保存失败', (e as Error)?.message || '本地存储写入失败');
    }
  };

  // ---- 全网动作：真实探测 ----
  const handlePingAll = async () => {
    playPingSound();
    addLog('PING-START', `开始真实可达性探测：${real.stations.length} 台档口 + 本机打印桥`, 'text-[#cbe6ff]');
    const report = await probeFleet(real.stations);
    report.probes.forEach((p) => {
      const color =
        p.reachable === true
          ? 'text-[#4ade80]'
          : p.reachable === false
            ? 'text-[#f87171]'
            : 'text-[#8a8f98]';
      const verdict =
        p.reachable === true
          ? `可达 ${p.latencyMs}ms`
          : p.reachable === false
            ? '不可达'
            : '无法从浏览器探测';
      addLog('PING', `${p.name} [${p.channel}] ${verdict} — ${p.note}`, color);
    });
    addLog(
      'PING-DONE',
      `探测完成 · 可达 ${report.okCount} · 不可达 ${report.failCount} · 无法探测 ${report.unknownCount} · 打印桥${report.bridgeOnline ? '在线' : '离线'} · 实测耗时 ${report.elapsedMs}ms`,
      report.failCount ? 'text-[#fbbf24]' : 'text-[#4ade80]'
    );
    addToast(
      report.failCount ? 'warning' : 'success',
      '全网测通完成（真实探测）',
      `可达 ${report.okCount} · 不可达 ${report.failCount} · 无法探测 ${report.unknownCount} · 耗时 ${report.elapsedMs}ms`
    );
    void bridge.reprobe();
  };

  const handleAutocutCheck = async () => {
    playCutterSound();
    addLog(
      'BLADE-START',
      `逐档口真实下发切刀复位指令（GS V），共 ${real.stations.length} 台`,
      'text-[#e2e2e2]'
    );
    const report = await runFleetCutterCheck(real.stations, actionCtx);
    report.entries.forEach((e) => {
      const color =
        e.result.outcome === 'success'
          ? 'text-[#4ade80]'
          : e.result.outcome === 'unsupported'
            ? 'text-[#fbbf24]'
            : 'text-[#f87171]';
      addLog('BLADE', `${e.name}：${e.result.message}${e.result.detail ? ' — ' + e.result.detail : ''}`, color);
    });
    // 原实现无条件报「全部机械切刀行程电平自检正常」；此处按真实结果分档
    addToast(
      report.failedCount ? 'warning' : report.okCount ? 'success' : 'info',
      '切刀巡检完成（真实下发）',
      `成功 ${report.okCount} · 信道不支持 ${report.unsupportedCount} · 失败 ${report.failedCount}`
    );
  };

  // ---- 单机接管模式：开启 / 解除（真实写回 obsidian_auto_print_policy）----
  const takeoverMaster = real.stationById.get(takeover.stationId);

  const handleEnableTakeover = (stationId: string) => {
    const st = real.stationById.get(stationId);
    try {
      enableTakeover(stationId);
      addLog(
        'TAKEOVER-ON',
        `单机接管已开启：全部订单改由「${st?.name || stationId}」出纸；其余 ${Math.max(0, real.stations.length - 1)} 台档口暂停接单（仅可手动解除）`,
        'text-[#006494]'
      );
    } catch (e) {
      addToast('error', '接管开启失败', (e as Error)?.message || '本地存储写入失败');
    }
  };

  const handleDisableTakeover = () => {
    try {
      disableTakeover();
      addLog(
        'TAKEOVER-OFF',
        '单机接管已解除，各档口恢复按菜品品类分流接单',
        'text-[#4ade80]'
      );
    } catch (e) {
      addToast('error', '解除接管失败', (e as Error)?.message || '本地存储写入失败');
    }
  };

  /**
   * 硬件握手复检（PRD-PRT-2026-002 Phase 6）
   * ---------------------------------------------------------------------------
   * 结果一律**真实**：
   *   · 网口 / WiFi —— 经本机打印桥做真实 TCP 握手，记录实测延迟；
   *   · 蓝牙 / USB / 串口 —— 浏览器授权只在页面会话内有效，**无法在无用户手势时静默重连**，
   *     故如实记录为「需重新授权」，而不是伪造一个成功。
   */
  const handleRehandshake = async (device: LinkedPrinterDevice) => {
    const proto = device.protocol;

    if (proto === 'network' || proto === 'wifi') {
      if (!device.ipAddress) {
        recordHandshake(device.id, {
          ok: false,
          channel: proto,
          detail: '该设备未记录 IP，无法握手；请在配对弹窗中重新链接',
        });
        setLinkedDevices(getLinkedPrinters());
        addToast('warning', `「${deviceLabel(device)}」未记录 IP`, '请在配对弹窗中重新链接一次');
        return;
      }
      const r = await linkProbeViaBridge(device.ipAddress, device.port ?? 9100, 3000);
      recordHandshake(device.id, {
        ok: !!r.ok,
        channel: proto,
        latencyMs: r.latencyMs,
        viaBridge: true,
        detail: r.ok
          ? `TCP ${device.ipAddress}:${device.port ?? 9100} 握手成功（经本机打印桥代连）`
          : r.error || '握手失败',
      });
      setLinkedDevices(getLinkedPrinters());
      addLog(
        r.ok ? 'HANDSHAKE-OK' : 'HANDSHAKE-FAIL',
        `设备「${deviceLabel(device)}」握手${r.ok ? '成功' : '失败'}：${
          r.ok ? `实测 ${r.latencyMs}ms` : r.error
        }`,
        r.ok ? 'text-[#4ade80]' : 'text-[#fbbf24]'
      );
      addToast(
        r.ok ? 'success' : 'error',
        `「${deviceLabel(device)}」${r.ok ? '握手成功' : '握手失败'}`,
        r.ok ? `实测 ${r.latencyMs}ms（经桥代连）` : r.error
      );
      return;
    }

    recordHandshake(device.id, {
      ok: false,
      channel: proto,
      detail:
        '该协议需在弹出的系统窗口中重新授权——浏览器不允许在无用户手势时静默重连，故此处不伪造成功',
    });
    setLinkedDevices(getLinkedPrinters());
    addLog(
      'HANDSHAKE-GRANT',
      `设备「${deviceLabel(device)}」需重新授权（${proto}）`,
      'text-[#fbbf24]'
    );
    addToast(
      'warning',
      `「${deviceLabel(device)}」需重新授权`,
      '请在「扫描配对与硬件握手」中重新选择该设备'
    );
  };

  // ---- 设备命名 / 备注（PRD-PRT-2026-002 第七章）----
  const handleRenameDevice = (deviceId: string, displayName: string) => {
    const r = renameLinkedPrinter(deviceId, displayName);
    if (!r.ok) {
      addToast('error', '设备命名保存失败', r.error || '');
      return;
    }
    setLinkedDevices(r.list || getLinkedPrinters());
    addLog('DEVICE-NAME', `设备命名已更新：${displayName || '（沿用硬件名）'}`, 'text-[#006494]');
  };

  const handleRemarkDevice = (deviceId: string, remark: string) => {
    const r = remarkLinkedPrinter(deviceId, remark);
    if (!r.ok) {
      addToast('error', '设备备注保存失败', r.error || '');
      return;
    }
    setLinkedDevices(r.list || getLinkedPrinters());
  };

  /**
   * 为尚未加入分单规则的已链接设备，新建一个引用它的虚拟接口。
   * 这是「设备 → 规则」的桥：接管必须作用于规则层，故设备若无接口需先补一个。
   */
  const handleBindDevice = (device: LinkedPrinterDevice): string | undefined => {
    const existing = resolveStationForDevice(device, real.stations);
    if (existing) return existing.id;

    const newId = `prt-${Date.now().toString(36)}`;
    // 新建接口的档口类型：新设备无既有业务语义，统一归入收银台（cashier），
    // 用户可后续按品类细分（PrinterStationType = grill|bar|fry|cashier|pass）
    const stationType: PrinterStation['stationType'] = 'cashier';
    const station: PrinterStation = {
      id: newId,
      name: deviceLabel(device),
      stationType,
      // 虚拟接口的 connectionType 只声明物理信道；串口（USB 转 TTL/RS232）
      // 的物理链路本质是 USB，故归入 usb —— 控制指令层对 usb 一律如实拒绝，不会误报可用。
      // 本机打印桥是独立信道（GDI / Windows 打印队列），必须原样透传，
      // 否则会被 resolveChannel 的 IP 兜底误判成网口，从而走 TCP 裸字节（GDI 机不听 9100）。
      connectionType: device.protocol === 'serial' ? 'usb' : device.protocol,
      windowsPrinterName: device.windowsPrinterName,
      deviceIp: device.ipAddress || '',
      port: device.port ?? 9100,
      macAddress: device.macAddress,
      usbVendorId: device.usbVendorId,
      usbProductId: device.usbProductId,
      modelBrand: device.modelBrand || device.hardwareName,
      paperWidth: device.paperWidth || '80mm',
      copies: device.copies || 1,
      autoPrintOnNewOrder: false,
      // 新建接口默认承接全部品类；用户后续可按品类细分
      categoriesHandled: ['all'],
      status: 'online',
      boundDeviceId: device.id,
    };
    try {
      real.save([...real.stations, station]);
      addLog(
        'BIND-DEVICE',
        `已为设备「${deviceLabel(device)}」新建虚拟接口 ${newId}（默认承接全部品类，可后续细分）`,
        'text-[#006494]'
      );
      return newId;
    } catch (e) {
      addToast('error', '新建虚拟接口失败', (e as Error)?.message || '本地存储写入失败');
      return undefined;
    }
  };

  const handleOpenPairModal = (tab: 'ble' | 'usb' | 'ip' | 'serial' | 'bridge' = 'ble') => {
    setPairInitialTab(tab);
    setIsPairModalOpen(true);
  };

  // ---------------------------------------------------------------------------
  // 绑定 / 解绑（PRD-PRT-2026-003 §六~九）
  // 铁规则：① 绑定即同步信道（否则 resolveChannel 会用残留 IP 把本机桥误判成网口）；
  //         ② 解绑只断"去向"，**分单规则（stationType / categoriesHandled / name）原样保留**；
  //         ③ 解绑接管总控 ⇒ 接管自动解除（不留"指向没有设备的接口"的半死状态）。
  // ---------------------------------------------------------------------------
  const handleBindDeviceToStation = (node: PrinterNode, deviceId: string) => {
    const station = real.stationById.get(node.id);
    const device = linkedDevices.find((d) => d.id === deviceId);
    if (!station || !device) {
      addToast('error', '绑定失败', '接口或设备不存在，请刷新后重试');
      return;
    }
    try {
      real.patchStation(node.id, bindStationFields(station, device) as Partial<PrinterStation>);
      addLog(
        'BIND-OK',
        `[${station.name}] 已绑定设备「${deviceLabel(device)}」· 信道 ${device.protocol} · 出单去向已固定`,
        'text-[#4ade80]'
      );
      addToast(
        'success',
        `已绑定「${deviceLabel(device)}」`,
        `「${station.name}」的出单去向已指定为这台设备；点「测试出单」即从它出纸。解绑后可随时改。`
      );
    } catch (e) {
      addToast('error', '绑定失败', (e as Error)?.message || '本地存储写入失败');
    }
  };

  const handleUnbindStation = (node: PrinterNode) => handleUnbindStationIds([node.id]);

  /**
   * 按**接口 id 列表**解绑（总控卡里一台设备可能被多个接口引用，需一次解绑全部引用）。
   * 与单卡解绑共用同一写入路径，保证口径一致；含接管总控时一并解除接管。
   */
  const handleUnbindStationIds = (ids: string[]) => {
    if (!ids.length) return;
    const releasingMaster = takeover.enabled && ids.includes(takeover.stationId);
    const names: string[] = [];
    try {
      ids.forEach((id) => {
        const station = real.stationById.get(id);
        if (!station) return;
        // 解绑只清"去向"，不动分单规则（stationType / categoriesHandled / name 全部保留）
        real.patchStation(id, unbindStationFromDevice(station) as Partial<PrinterStation>);
        names.push(station.name);
      });
      if (releasingMaster) disableTakeover();
      addLog(
        'UNBIND',
        `[${names.join(' / ')}] 已解绑出单设备${
          releasingMaster ? '；因含接管总控，接管模式已一并解除' : ''
        }；分单规则保持不变`,
        'text-[#fbbf24]'
      );
      addToast(
        'warning',
        names.length > 1 ? `已解绑 ${names.length} 个接口的出单设备` : `已解绑「${names[0]}」`,
        releasingMaster
          ? '出单去向变为「未指定」；因其中包含单机接管总控，接管模式已自动解除，各档口恢复按品类分流。'
          : '出单去向变为「未指定」；分单规则（档口类型 / 承接品类）保持原样未改动，随时可再绑定。'
      );
    } catch (e) {
      addToast('error', '解绑失败', (e as Error)?.message || '本地存储写入失败');
    }
  };

  /** 决策口：选项① 交给单机接管总控 */
  const handleDecisionTakeover = () => {
    const d = decision;
    setDecision(null);
    if (!d) return;
    if (takeover.enabled && takeover.stationId) {
      // 接管已开启：直接重放刚才被拦下的动作（此时解析器会走 via=takeover）
      addToast('info', '已按接管链路出单', '出单去向 = 单机接管总控绑定的设备');
      void runAction(d.replay, d.printer, { skipDecision: true });
    } else {
      // 接管未开启：引导到总控卡选定收纳目标
      addToast(
        'info',
        '请先在「单机接管总控」中指定一台设备',
        '选定并启用接管后，所有接口的出单都会由它代打；本接口无需单独绑机。'
      );
    }
  };

  /** 决策口：选项② 给本接口自主绑定 */
  const handleDecisionBind = () => {
    const d = decision;
    setDecision(null);
    if (!d) return;
    handleOpenPairModal('bridge');
    addToast(
      'info',
      '已打开配对弹窗',
      '链接成功后回到卡片点「绑定设备」选定它即可；也可以直接用卡片上的「绑定设备」从已链接设备里挑。'
    );
  };

  /** 出单去向面板：每个节点一份（App 组装，矩阵透传，卡片只渲染） */
  const bindingFor = useCallback(
    (node: PrinterNode): BindingPanel => {
      const t = resolveDispatchTarget(node.id, {
        stations: real.stations,
        devices: linkedDevices,
        takeover,
      });
      const outbound = summarizeTarget(t);
      return {
        outbound,
        devices: linkedDevices,
        onBind: (deviceId: string) => handleBindDeviceToStation(node, deviceId),
        onUnbind: () => handleUnbindStation(node),
        onNewDevice: () => handleOpenPairModal('bridge'),
        onOpenDecision: () =>
          setDecision({
            printer: node,
            reason: t.kind === 'needs-decision' ? t.reason : 'unbound-no-takeover',
            detail: t.kind === 'needs-decision' ? t.detail : outbound.detail,
            replay: 'printTest',
          }),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [real.stations, linkedDevices, takeover, real.stationById]
  );

  /**
   * 链接成功回调（PRD-PRT-2026-002 Phase 4）
   * ---------------------------------------------------------------------------
   * PairModal 已完成**真实握手**并写入 `obsidian_linked_printers`；
   * 本回调负责把「设备」接入「分单规则」：已有接口引用它则复用，
   * 否则自动新建一个虚拟接口（默认承接全部品类），使它能立刻被收纳接口选用。
   */
  const handleLinkedDevice = (device: LinkedPrinterDevice) => {
    setLinkedDevices(getLinkedPrinters());

    const existing = resolveStationForDevice(device, real.stations);
    if (existing) {
      addLog(
        'DEVICE-LINKED',
        `设备「${deviceLabel(device)}」已链接，归属既有虚拟接口「${existing.name}」`,
        'text-[#4ade80]'
      );
      addToast(
        'success',
        `「${deviceLabel(device)}」已链接`,
        `归属虚拟接口「${existing.name}」，可在「收纳接口」中选择它`
      );
      return;
    }

    const newId = handleBindDevice(device);
    if (newId) {
      addLog(
        'DEVICE-LINKED',
        `设备「${deviceLabel(device)}」已链接，并自动新建虚拟接口 ${newId}`,
        'text-[#4ade80]'
      );
      addToast(
        'success',
        `「${deviceLabel(device)}」已链接`,
        '已自动为它新建虚拟接口（默认承接全部品类），可在「收纳接口」中选择它'
      );
    }
  };

  // 启动日志（替代原先每 14s 生成一条伪造遥测的定时器）
  useEffect(() => {
    addLog(
      'BOOT',
      `档口打印集群控制台就绪 · 真实档口 ${real.stations.length} 台 · 数据源 localStorage.obsidian_printer_stations`,
      'text-[#3bb4fe]'
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 打印桥状态变化 → 真实日志（含真实实测往返耗时）
  useEffect(() => {
    addLog(
      bridge.online ? 'BRIDGE-OK' : 'BRIDGE-OFF',
      bridge.online
        ? `本机打印桥在线：${bridge.status?.printer || '未知机型'} · 可打印宽度 ${bridge.status?.printableWidthMm ?? '?'}mm · 实测往返 ${bridge.lastProbeMs ?? '?'}ms`
        : '本机打印桥离线（127.0.0.1:17778）—— 出纸类操作将按信道回落或明确拒绝',
      bridge.online ? 'text-[#4ade80]' : 'text-[#fbbf24]'
    );
  }, [
    bridge.online,
    bridge.status?.printer,
    bridge.status?.printableWidthMm,
    bridge.lastProbeMs,
    addLog,
  ]);

  // Filter printers
  const filteredPrinters = printers.filter((printer) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        printer.name.toLowerCase().includes(q) ||
        printer.address.toLowerCase().includes(q) ||
        printer.tag.toLowerCase().includes(q);
      if (!match) return false;
    }
    if (statusFilter === 'all') return true;
    if (statusFilter === 'printing') return printer.status === 'PRINTING';
    if (statusFilter === 'standby') return printer.status === 'STANDBY';
    if (statusFilter === 'warning') return printer.status === 'LOW_PAPER';
    if (statusFilter === 'offline') return printer.status === 'OFFLINE';
    return true;
  });

  const onlineCount = printers.filter(
    (p) =>
      p.status === 'PRINTING' ||
      p.status === 'STANDBY' ||
      p.status === 'GAP_LOCKED' ||
      p.status === 'LOW_PAPER'
  ).length;

  return (
    <>
      {/* Mobile Placeholder (Visible on mobile screens < 768px when not forced) */}
      {!forceDesktopOnMobile && (
        <div className="block md:hidden">
          <MobilePlaceholderView
            onlineCount={onlineCount}
            totalCount={printers.length}
            onForceDesktopPreview={() => setForceDesktopOnMobile(true)}
          />
        </div>
      )}

      {/* Desktop Main Console (Visible on md: ≥768px, or when forced on mobile) */}
      <div
        className={`${
          forceDesktopOnMobile ? 'flex' : 'hidden md:flex'
        } flex-col min-h-screen bg-[#f9f9f9] overflow-x-hidden`}
      >
        {/* Floating return pill on forced mobile preview */}
        {forceDesktopOnMobile && (
          <div className="md:hidden bg-[#001e30] text-white text-[11px] px-3 py-1.5 flex items-center justify-between sticky top-0 z-50 shadow-md">
            <span>🖥️ 移动端强制预览桌面控制台模式</span>
            <button
              onClick={() => setForceDesktopOnMobile(false)}
              className="text-[#cbe6ff] font-bold underline cursor-pointer"
            >
              返回手机占位符
            </button>
          </div>
        )}

        <main className="relative bg-[#f9f9f9] flex-1 w-full max-w-[1720px] mx-auto">
        <div className="p-3 sm:p-5 lg:p-6 space-y-4">
          {/* Header Bar */}
          <Header
            onlineCount={onlineCount}
            totalCount={printers.length}
            onRefresh={handlePingAll}
          />

          {/* Top Telemetry Deck (4 Major KPIs) */}
          <TelemetryDeck
            printers={printers}
            latencyAvg={latencyAvg}
            spoolerPendingCount={spoolerPendingCount}
            spoolerPendingKb={spoolerPendingKb}
          />

          {/* 实体打印机连接管理（IA-2026-09-28）：协议状态自动检测 + 打印方式双配置 */}
          <ConnectionManagerPanel onNotify={addToast} />

          {/* ── 接口适配矩阵（批次六交付物挂载点 · L0 设备接入层可视化） ──
              打开即自动扫描；顶部常驻已链接设备；每格结论只来自真实探测，
              探测不到的或未经真机验证的一律「待验证」，不臆造「支持」。
              批次七收口：本面板不自行写绑定，onRequestBind 一律回到本页的
              handleBindDevice（其内部经 bindStationToDevice 三字段统一写入）。 */}
          <InterfaceMatrixPanel
            devices={linkedDevices}
            autoScan
            showToast={(msg, type) =>
              addToast(
                type === 'warning' ? 'warning' : type === 'error' ? 'error' : 'info',
                msg
              )
            }
            onRequestBind={device => {
              const id = handleBindDevice(device);
              if (id) addToast('success', `已把「${deviceLabel(device)}」绑定到虚拟接口 ${id}`);
            }}
            onRehandshake={handleRehandshake}
          />

          {/* Cluster Toolbar */}
          <Toolbar
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            tiltedHoverEnabled={tiltedHoverEnabled}
            onToggleTiltedHover={() => {
              const nextState = !tiltedHoverEnabled;
              setTiltedHoverEnabled(nextState);
              addToast(
                'info',
                nextState ? '3D 倾斜悬停已开启' : '3D 倾斜悬停已关闭',
                nextState
                  ? '卡片矩阵已启用 React Bits 3D 动力学倾角与高光跟随'
                  : '卡片矩阵已恢复常规静态工控边框悬停'
              );
            }}
            gridMotionEnabled={gridMotionEnabled}
            onToggleGridMotion={() => {
              const nextState = !gridMotionEnabled;
              setGridMotionEnabled(nextState);
              addToast(
                'info',
                nextState ? '卡片网格运动已开启' : '卡片网格运动已暂停',
                nextState
                  ? '卡片矩阵已启用 React Bits Grid Motion 交替多行运动学'
                  : '卡片矩阵已锁定静态排布'
              );
            }}
            onPingAll={handlePingAll}
            onAutocutCheck={handleAutocutCheck}
            onOpenPairModal={() => handleOpenPairModal('ble')}
            onOpenStyleStudio={() => setIsStyleStudioOpen(true)}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            totalPrintersCount={printers.length}
            printingCount={printers.filter((p) => p.status === 'PRINTING').length}
            standbyCount={printers.filter((p) => p.status === 'STANDBY').length}
            warningCount={printers.filter((p) => p.status === 'LOW_PAPER').length}
            offlineCount={printers.filter((p) => p.status === 'OFFLINE').length}
          />

          {/* 空态提示（IA-2026-09-28）：搜索/筛选到空集时不再是一片空白 */}
          {filteredPrinters.length === 0 && (
            <div className="rounded-[4px] border border-dashed border-[#c4c7c8]/60 bg-white p-8 text-center space-y-1">
              <div className="text-[13px] font-bold text-[#444748]">没有匹配条件的打印节点</div>
              <div className="text-[11px] text-[#5f6368]">
                {searchQuery ? `搜索「${searchQuery}」无结果，` : ''}当前可见 0 台 · 可调整搜索关键字，或把状态筛选切回「全部」
              </div>
            </div>
          )}

          {/* Main Matrix Grid View with React Bits Grid Motion on initial open / refresh and mouse drift */}
          {viewMode === 'grid' && filteredPrinters.length > 0 && (
            <GridMotionCardMatrix
              printers={filteredPrinters}
              gridMotionEnabled={gridMotionEnabled}
              tiltedHoverEnabled={tiltedHoverEnabled}
              leadingCard={
                <TakeoverMasterCard
                  stations={real.stations}
                  devices={linkedDevices}
                  takeover={takeover}
                  onEnable={handleEnableTakeover}
                  onDisable={handleDisableTakeover}
                  onNotify={addToast}
                  onRenameDevice={handleRenameDevice}
                  onRemarkDevice={handleRemarkDevice}
                  onBindDevice={handleBindDevice}
                  onUnbindStations={handleUnbindStationIds}
                  onRehandshake={handleRehandshake}
                  onOpenScan={() => handleOpenPairModal('ble')}
                  onTakeoverPulse={(name) =>
                    addLog(
                      'TAKEOVER-PULSE',
                      `「${name}」开始接管，其余档口已进入退让状态（出单权已交出，维护操作仍可用）`,
                      'text-[#B45309]'
                    )
                  }
                />
              }
              takeoverActive={takeover.enabled}
              takeoverMasterName={takeoverMaster?.name}
              takeoverMasterId={takeover.stationId}
              onPrintTest={handlePrintTest}
              onResetCutter={handleResetCutter}
              onFeedPaper={handleFeedPaper}
              onRePairBle={handleRePairBle}
              onPreviewTicket={handlePreviewTicket}
              onRefillPaper={handleRefillPaper}
              onSilenceBuzzer={handleSilenceBuzzer}
              onCalibrateGap={handleCalibrateGap}
              onWakeDevice={handleWakeDevice}
              onLocateDevice={handleLocateDevice}
              onOpenSettings={handleOpenSettings}
              onOpenPairModal={handleOpenPairModal}
              bindingFor={bindingFor}
            />
          )}

          {/* Table / List View */}
          {viewMode === 'list' && filteredPrinters.length > 0 && (
            <PrinterTableView
              printers={filteredPrinters}
              onPrintTest={handlePrintTest}
              onResetCutter={handleResetCutter}
              onRePairBle={handleRePairBle}
              onRefillPaper={handleRefillPaper}
              onSilenceBuzzer={handleSilenceBuzzer}
              onCalibrateGap={handleCalibrateGap}
              onWakeDevice={handleWakeDevice}
              onLocateDevice={handleLocateDevice}
              onOpenPairModal={() => handleOpenPairModal('ble')}
            />
          )}

          {/* React Bits Circular Gallery Focus View */}
          {viewMode === 'gallery' && filteredPrinters.length > 0 && (
            <div className="space-y-4">
              {/* Customizer Attribute Panel (Matching image.png) */}
              <GalleryCustomizer
                config={galleryConfig}
                onChange={setGalleryConfig}
                onReset={() => {
                  setGalleryConfig(DEFAULT_GALLERY_CONFIG);
                  addToast('info', '属性面板已重置', '已恢复至默认弯曲水平、滚动速度与边界半径参数');
                }}
              />

              {/* Circular Gallery Viewport */}
              <CircularGalleryView
                printers={filteredPrinters}
                config={galleryConfig}
                onPrintTest={handlePrintTest}
                onResetCutter={handleResetCutter}
                onFeedPaper={handleFeedPaper}
                onRePairBle={handleRePairBle}
                onPreviewTicket={handlePreviewTicket}
                onRefillPaper={handleRefillPaper}
                onSilenceBuzzer={handleSilenceBuzzer}
                onCalibrateGap={handleCalibrateGap}
                onWakeDevice={handleWakeDevice}
                onLocateDevice={handleLocateDevice}
                onOpenSettings={handleOpenSettings}
                onOpenPairModal={handleOpenPairModal}
              />
            </div>
          )}

          {/* Bottom Protocol Telemetry Drawer */}
          <TelemetryConsole
            logs={logs}
            onClearLogs={() => setLogs([])}
            onCopyLogs={async () => {
              const text = logs
                .map((l) => `[${l.timestamp}] [${l.tag}] ${l.message}`)
                .join('\n');
              // 诚实边界：先写剪贴板、后报结果 —— 权限拒绝/非安全上下文时如实告知，不假报成功
              try {
                await navigator.clipboard.writeText(text);
                addToast('info', '日志已复制', `共 ${logs.length} 条报文已写入系统剪贴板`);
              } catch {
                addToast(
                  'warning',
                  '复制失败',
                  '浏览器拒绝了剪贴板写入权限（非 HTTPS 或未授权）。请手动选中报文复制。'
                );
              }
            }}
          />
        </div>
      </main>

      {/* Pairing Modal */}
      <PairModal
        isOpen={isPairModalOpen}
        initialTab={pairInitialTab}
        onClose={() => setIsPairModalOpen(false)}
        onLinked={handleLinkedDevice}
      />

      {/* Ticket Preview Modal */}
      <TicketPreviewModal
        printer={previewPrinter}
        isOpen={previewPrinter !== null}
        onClose={() => setPreviewPrinter(null)}
        onSendPrint={handlePrintTest}
      />

      {/* Hardware Settings Modal */}
      <HardwareSettingsModal
        printer={settingsPrinter}
        isOpen={settingsPrinter !== null}
        onClose={() => setSettingsPrinter(null)}
        onSave={handleSaveSettings}
        onReboot={handleRebootDevice}
      />

      {/* 出单去向决策口（PRD-PRT-2026-003）：未指定去向时不静默失败，给两条明路 */}
      <DispatchDecisionDialog
        open={decision !== null}
        stationName={decision?.printer.name || ''}
        reason={decision?.reason || 'unbound-no-takeover'}
        detail={decision?.detail || ''}
        takeoverEnabled={takeover.enabled && !!takeover.stationId}
        onPickTakeover={handleDecisionTakeover}
        onPickBind={handleDecisionBind}
        onCancel={() => {
          if (decision) {
            addLog(
              'DECISION-CANCEL',
              `[${decision.printer.name}] 用户选择「先不打印」—— 未发出任何请求`,
              'text-[#8a8f98]'
            );
          }
          setDecision(null);
        }}
      />

      {/* Toast notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* 热敏票面样式设计器（thermal-studio 零污染副本）—— 独立大弹窗 */}
      {isStyleStudioOpen && (
        <div className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-sm flex items-center justify-center p-3">
          <div
            ref={studioShellRef}
            className="thermal-studio-shell relative w-[95vw] h-[92vh] rounded-[8px] overflow-hidden shadow-2xl border border-[#e2e8f0]"
          >
            <button
              type="button"
              onClick={() => {
                const shell = document.querySelector('.thermal-studio-shell');
                if (shell instanceof HTMLElement) {
                  animModalOut(shell, () => setIsStyleStudioOpen(false));
                } else {
                  setIsStyleStudioOpen(false);
                }
              }}
              title="关闭票面样式设计器"
              className="absolute top-2.5 right-3 z-[130] h-8 px-3 rounded-[4px] bg-white/90 backdrop-blur-md border border-[#e2e8f0] shadow-md text-[12px] font-semibold text-[#334155] hover:bg-white hover:border-[#94a3b8] cursor-pointer inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">close</span>
              关闭设计器
            </button>
            <ThermalStudioApp />
          </div>
        </div>
      )}
    </div>
    </>
  );
}
