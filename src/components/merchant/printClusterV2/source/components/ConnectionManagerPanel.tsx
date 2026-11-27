/**
 * 实体打印机连接管理面板（IA-2026-09-28）
 * ---------------------------------------------------------------------------
 * 三件事：
 *   ① 自动检测当前已连接的打印机与各协议接口状态（可扩展：registerProtocolChannel）；
 *   ② 打印方式双配置：系统默认方案 / 用户自定义方案（落 printScheme，出单链路真实消费）；
 *   ③ 小型可视化状态面板：每协议一枚状态芯片（已接通/未接通），插拔/授权变化实时刷新。
 *
 * 实时刷新的事件面：
 *   · USB        navigator.usb connect/disconnect
 *   · 串口       navigator.serial connect/disconnect
 *   · 蓝牙       navigator.bluetooth availabilitychanged
 *   · 设备名册   LINKED_CHANGED_EVENT / storage / stations_changed
 *   · 打印桥     10s 轻探针 + visibilitychange（桥没有插拔事件，只能探测——如实告知）
 *
 * 诚实边界：检测不到的（浏览器不支持 / 桥离线）一律如实显示「未接通」，不假报。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  type LinkedPrinterDevice,
  deviceLabel,
} from '../../../../../types/linkedPrinter';
import {
  getLinkedPrinters,
  LINKED_CHANGED_EVENT,
  isSessionAvailable,
} from '../../../../../utils/linkedPrinterStore';
import { probeLocalBridge } from '../../../../../utils/localPrintBridge';
import {
  getPrintScheme,
  savePrintScheme,
  PRINT_SCHEME_CHANGED_EVENT,
  type PrintScheme,
} from '../../../../../utils/printScheme';

// ---------------------------------------------------------------------------
// 协议信道注册表（可扩展：新协议 push 一个定义即可，面板自动多一枚芯片）
// ---------------------------------------------------------------------------
export interface ProtocolChannelStatus {
  id: string;
  connected: boolean;
  count: number;
  note: string;
}

export interface ProtocolChannelDef {
  id: string;
  label: string;
  icon: string;
  detect: () => Promise<ProtocolChannelStatus>;
}

/** 蓝牙适配器可见性（浏览器可能不给真实值——如实标注不确定性） */
async function detectBluetooth(): Promise<ProtocolChannelStatus> {
  const nav = navigator as Navigator & {
    bluetooth?: { getAvailability?: () => Promise<boolean> };
  };
  const devices = getLinkedPrinters().filter((d) => d.protocol === 'bluetooth');
  if (!nav.bluetooth?.getAvailability) {
    return { id: 'bluetooth', connected: false, count: devices.length, note: '此浏览器不支持 Web Bluetooth' };
  }
  try {
    const available = await nav.bluetooth.getAvailability();
    return {
      id: 'bluetooth',
      connected: available,
      count: devices.length,
      note: available
        ? `适配器在线 · 已登记 ${devices.length} 台`
        : `适配器不可见 · 已登记 ${devices.length} 台`,
    };
  } catch {
    return { id: 'bluetooth', connected: false, count: devices.length, note: '适配器状态查询失败' };
  }
}

async function detectUsb(): Promise<ProtocolChannelStatus> {
  const nav = navigator as Navigator & { usb?: { getDevices?: () => Promise<unknown[]> } };
  if (!nav.usb?.getDevices) {
    return { id: 'usb', connected: false, count: 0, note: '此浏览器不支持 WebUSB' };
  }
  try {
    const list = await nav.usb.getDevices();
    return { id: 'usb', connected: list.length > 0, count: list.length, note: `${list.length} 台已授权接入` };
  } catch {
    return { id: 'usb', connected: false, count: 0, note: 'USB 设备枚举失败' };
  }
}

async function detectSerial(): Promise<ProtocolChannelStatus> {
  const nav = navigator as Navigator & { serial?: { getPorts?: () => Promise<unknown[]> } };
  if (!nav.serial?.getPorts) {
    return { id: 'serial', connected: false, count: 0, note: '此浏览器不支持 Web Serial' };
  }
  try {
    const list = await nav.serial.getPorts();
    return { id: 'serial', connected: list.length > 0, count: list.length, note: `${list.length} 个串口已授权` };
  } catch {
    return { id: 'serial', connected: false, count: 0, note: '串口枚举失败' };
  }
}

const PROTOCOL_CHANNELS: ProtocolChannelDef[] = [
  {
    id: 'bridge',
    label: '本机打印桥',
    icon: 'print',
    detect: async () => {
      const st = await probeLocalBridge();
      return {
        id: 'bridge',
        connected: !!st.online,
        count: st.present ? 1 : 0,
        note: st.online
          ? `在线 · 队列「${st.printer || '默认'}」${st.status || ''}`
          : '离线 · GDI 出纸通道不可用，请启动 PrintBridge',
      };
    },
  },
  { id: 'bluetooth', label: '蓝牙 BLE', icon: 'bluetooth', detect: detectBluetooth },
  { id: 'usb', label: 'USB 直连', icon: 'usb', detect: detectUsb },
  {
    id: 'network',
    label: '网口 / WiFi',
    icon: 'lan',
    detect: async () => {
      const st = await probeLocalBridge();
      const devices = getLinkedPrinters().filter(
        (d) => d.protocol === 'network' || d.protocol === 'wifi'
      );
      return {
        id: 'network',
        connected: !!st.online,
        count: devices.length,
        note: st.online
          ? `桥在线可代连 · 已登记 ${devices.length} 台`
          : '桥离线无法代连 TCP · 请启动 PrintBridge',
      };
    },
  },
  { id: 'serial', label: '串口 COM', icon: 'cable', detect: detectSerial },
];

const EXTRA_CHANNELS: ProtocolChannelDef[] = [];
/** 扩展点：新协议在此注册，面板自动增加一枚状态芯片 */
export function registerProtocolChannel(def: ProtocolChannelDef): void {
  EXTRA_CHANNELS.push(def);
}

// ---------------------------------------------------------------------------
// 面板
// ---------------------------------------------------------------------------
interface Props {
  onNotify?: (type: 'success' | 'info' | 'warning' | 'error', title: string, detail?: string) => void;
}

export const ConnectionManagerPanel: React.FC<Props> = ({ onNotify }) => {
  const [statuses, setStatuses] = useState<Record<string, ProtocolChannelStatus>>({});
  const [detecting, setDetecting] = useState(false);
  const [lastAt, setLastAt] = useState<string>('');
  const [collapsed, setCollapsed] = useState(false);
  const [scheme, setScheme] = useState<PrintScheme>(() => getPrintScheme());
  const [devices, setDevices] = useState<LinkedPrinterDevice[]>(() => getLinkedPrinters());
  const channelsRef = useRef<ProtocolChannelDef[]>([...PROTOCOL_CHANNELS, ...EXTRA_CHANNELS]);

  const detectAll = useCallback(async () => {
    setDetecting(true);
    try {
      // 单信道超时兜底（IA-2026-09-28）：某个浏览器 API 挂起（如 headless 下
      // usb.getDevices 不返回）不能拖死整个面板——谁超时谁如实报「检测超时」。
      const withTimeout = async (ch: ProtocolChannelDef): Promise<ProtocolChannelStatus> => {
        const timeout = new Promise<ProtocolChannelStatus>((resolve) =>
          setTimeout(() => resolve({ id: ch.id, connected: false, count: 0, note: '检测超时（该接口无响应）' }), 3500)
        );
        try {
          return await Promise.race([ch.detect(), timeout]);
        } catch {
          return { id: ch.id, connected: false, count: 0, note: '检测失败' };
        }
      };
      const results = await Promise.all(channelsRef.current.map(withTimeout));
      const map: Record<string, ProtocolChannelStatus> = {};
      results.forEach((r) => (map[r.id] = r));
      setStatuses(map);
      setLastAt(new Date().toLocaleTimeString('zh-CN', { hour12: false }));
    } finally {
      setDetecting(false);
    }
  }, []);

  // 挂载首检 + 实时刷新事件面
  useEffect(() => {
    detectAll();
    const nav = navigator as Navigator & {
      usb?: EventTarget;
      serial?: EventTarget;
      bluetooth?: EventTarget;
    };
    const refresh = () => detectAll();
    // 轻节流：插拔事件可能连发
    let pending = 0;
    const throttled = () => {
      clearTimeout(pending);
      pending = window.setTimeout(refresh, 400);
    };
    nav.usb?.addEventListener('connect', throttled);
    nav.usb?.addEventListener('disconnect', throttled);
    nav.serial?.addEventListener('connect', throttled);
    nav.serial?.addEventListener('disconnect', throttled);
    nav.bluetooth?.addEventListener('availabilitychanged', throttled);
    window.addEventListener(LINKED_CHANGED_EVENT, throttled);
    window.addEventListener('obsidian_printer_stations_changed', throttled);
    window.addEventListener(PRINT_SCHEME_CHANGED_EVENT, throttled);
    window.addEventListener('storage', throttled);
    const onVis = () => document.visibilityState === 'visible' && throttled();
    document.addEventListener('visibilitychange', onVis);
    // 桥没有插拔事件：10s 轻探针兜底
    const timer = window.setInterval(refresh, 10000);
    const onScheme = () => setScheme(getPrintScheme());
    window.addEventListener(PRINT_SCHEME_CHANGED_EVENT, onScheme);
    const onLinked = () => setDevices(getLinkedPrinters());
    window.addEventListener(LINKED_CHANGED_EVENT, onLinked);
    return () => {
      clearTimeout(pending);
      clearInterval(timer);
      nav.usb?.removeEventListener('connect', throttled);
      nav.usb?.removeEventListener('disconnect', throttled);
      nav.serial?.removeEventListener('connect', throttled);
      nav.serial?.removeEventListener('disconnect', throttled);
      nav.bluetooth?.removeEventListener('availabilitychanged', throttled);
      window.removeEventListener(LINKED_CHANGED_EVENT, throttled);
      window.removeEventListener('obsidian_printer_stations_changed', throttled);
      window.removeEventListener(PRINT_SCHEME_CHANGED_EVENT, throttled);
      window.removeEventListener('storage', throttled);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener(PRINT_SCHEME_CHANGED_EVENT, onScheme);
      window.removeEventListener(LINKED_CHANGED_EVENT, onLinked);
    };
  }, [detectAll]);

  const connectedCount = channelsRef.current.filter(
    (ch) => statuses[ch.id]?.connected
  ).length;
  const total = channelsRef.current.length;
  const bridgeDevices = devices.filter((d) => d.protocol === 'bridge');

  const pickCustom = (d: LinkedPrinterDevice) => {
    const next: PrintScheme = {
      mode: 'custom',
      customDeviceId: d.id,
      customWindowsPrinterName: d.windowsPrinterName,
    };
    savePrintScheme(next);
    setScheme(next);
    onNotify?.(
      'success',
      '已切换为自定义方案',
      `未指定队列的出单将改走「${deviceLabel(d)}」（已绑定设备的档口不受影响）`
    );
  };

  return (
    <div
      className="rounded-[4px] border border-[#d3d1cb]/50 bg-white p-3 shadow-xs select-none"
      data-cmp="connection-manager"
    >
      {/* 头部：标题 + 摘要 + 重新检测 + 折叠 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-[3px] bg-[#cbe6ff]/40 border border-[#3f4a5b]/20 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[14px] text-[#3f4a5b]">monitor_heart</span>
          </span>
          <span className="text-[11px] font-bold text-[#111827] tracking-wide">实体打印机连接管理</span>
          <span className="text-[10px] text-[#5f6368] tabular-nums">
            已接通 <b className={connectedCount > 0 ? 'text-[#2b593f]' : 'text-[#ba1a1a]'}>{connectedCount}</b>/{total} 接口
            {lastAt && !detecting ? ` · ${lastAt}` : ''}
          </span>
          {detecting && (
            <span className="text-[10px] text-[#3f4a5b] anim-pulse-soft">检测中…</span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={detectAll}
            disabled={detecting}
            title="重新枚举各协议接口与打印桥状态"
            className="h-6 px-2 rounded-[3px] border border-[#3f4a5b]/40 bg-white text-[#3f4a5b] text-[10px] font-bold hover:bg-[#cbe6ff]/40 disabled:opacity-50 flex items-center gap-0.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[12px]">refresh</span>
            重新检测
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? '展开状态面板' : '折叠状态面板'}
            className="h-6 px-1.5 rounded-[3px] border border-[#d3d1cb]/50 bg-white text-[#5a5854] hover:bg-[#f3f3f4] flex items-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">
              {collapsed ? 'expand_more' : 'expand_less'}
            </span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {/* 协议状态芯片墙：已接通=绿 / 未接通=灰 */}
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
            {channelsRef.current.map((ch) => {
              const st = statuses[ch.id];
              const connected = !!st?.connected;
              return (
                <div
                  key={ch.id}
                  title={st?.note || '尚未检测'}
                  className={`rounded-[3px] border px-2 py-1.5 flex items-start gap-1.5 transition-colors ${
                    connected
                      ? 'border-[#C6E2C6] bg-[#EEF7EE]'
                      : 'border-[#d3d1cb]/50 bg-[#f9f9f9]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-[5px] shrink-0 ${
                      connected ? 'bg-[#2b593f]' : 'bg-[#9aa0a6]'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-[13px] text-[#5a5854]">
                        {ch.icon}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#111827]">{ch.label}</span>
                    </span>
                    <span
                      className={`block text-[9px] leading-snug truncate ${
                        connected ? 'text-[#2b593f]' : 'text-[#5f6368]'
                      }`}
                    >
                      {detecting && !st
                        ? '检测中…'
                        : connected
                          ? `已接通 · ${st?.note || ''}`
                          : st?.note || '未接通'}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* 打印方式：系统默认 / 自定义 */}
          <div className="mt-2 pt-2 border-t border-[#d3d1cb]/30 flex flex-col sm:flex-row sm:items-start gap-2">
            <span className="text-[10px] font-bold text-[#5a5854] tracking-wide shrink-0 sm:pt-1">
              打印方式
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  savePrintScheme({ mode: 'system' });
                  setScheme({ mode: 'system' });
                  onNotify?.('info', '已切换为系统默认方案', '出单走各信道默认目标（桥用 Windows 默认打印机）');
                }}
                className={`h-6 px-2 rounded-[3px] border text-[10px] font-bold cursor-pointer transition-colors ${
                  scheme.mode === 'system'
                    ? 'border-[#3f4a5b] bg-[#cbe6ff] text-[#001e30]'
                    : 'border-[#d3d1cb]/60 bg-white text-[#5a5854] hover:bg-[#f3f3f4]'
                }`}
              >
                系统默认方案
              </button>
              <span className="text-[10px] text-[#5f6368]">或</span>
              <span
                className={`h-6 px-2 rounded-[3px] border text-[10px] font-bold flex items-center ${
                  scheme.mode === 'custom'
                    ? 'border-[#3f4a5b] bg-[#cbe6ff] text-[#001e30]'
                    : 'border-[#d3d1cb]/60 bg-[#f9f9f9] text-[#5f6368]'
                }`}
                title="在右侧选择一台本机打印桥设备作为自定义出单队列"
              >
                自定义方案
                {scheme.mode === 'custom' && scheme.customWindowsPrinterName
                  ? ` · 「${scheme.customWindowsPrinterName}」`
                  : ''}
              </span>
            </div>
            {/* 自定义目标选择（仅列本机打印桥设备——那是唯一稳定出纸通道） */}
            <div className="flex flex-wrap items-center gap-1 sm:ml-auto">
              {bridgeDevices.length === 0 ? (
                <span className="text-[9.5px] text-[#5f6368]">
                  暂无本机打印桥设备 · 先在「配对新设备 → 本机打印桥」链接
                </span>
              ) : (
                bridgeDevices.map((d) => {
                  const active =
                    scheme.mode === 'custom' && scheme.customDeviceId === d.id;
                  const live = isSessionAvailable(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => pickCustom(d)}
                      title={`把自定义出单队列设为「${d.windowsPrinterName || deviceLabel(d)}」`}
                      className={`h-6 px-2 rounded-[3px] border text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#2b593f] bg-[#EEF7EE] text-[#2b593f]'
                          : 'border-[#d3d1cb]/60 bg-white text-[#5a5854] hover:bg-[#f3f3f4]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          live ? 'bg-[#2b593f]' : 'bg-[#c26d00]'
                        }`}
                      />
                      {deviceLabel(d)}
                      {d.windowsPrinterName ? ` · ${d.windowsPrinterName}` : ''}
                    </button>
                  );
                })
              )}
            </div>
          </div>
          <p className="mt-1.5 text-[9px] text-[#5f6368] leading-relaxed">
            语义：自定义方案只改写「未指定队列」的出单；档口绑定了具体设备的仍走各自绑定。
            桥与网口状态 10s 自动复测；USB / 串口 / 蓝牙随插拔事件即时刷新。
          </p>
        </>
      )}
    </div>
  );
};
