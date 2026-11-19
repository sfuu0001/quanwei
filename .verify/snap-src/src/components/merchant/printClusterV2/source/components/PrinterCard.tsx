import React, { useState, useRef, useEffect } from 'react';
import { Pin, RotateCcw } from 'lucide-react';
import { PrinterNode } from '../types';
import { FuseButton } from './FuseButton';
import { PortalPopover } from './PortalPopover';
import {
  type LinkedPrinterDevice,
  PROTOCOL_META,
  deviceAddress,
  deviceLabel,
  requiresUserGrant,
} from '../../../../../types/linkedPrinter';
import { isSessionAvailable } from '../../../../../utils/linkedPrinterStore';
import type { BindingPanel, OutboundTone } from '../../bridge/dispatchTarget';

interface PrinterCardProps {
  printer: PrinterNode;
  onPrintTest: (printer: PrinterNode) => void;
  onResetCutter: (printer: PrinterNode) => void;
  onFeedPaper: (printer: PrinterNode) => void;
  onRePairBle: (printer: PrinterNode) => void;
  onPreviewTicket: (printer: PrinterNode) => void;
  onRefillPaper: (printer: PrinterNode) => void;
  onSilenceBuzzer: (printer: PrinterNode) => void;
  onCalibrateGap: (printer: PrinterNode) => void;
  onWakeDevice: (printer: PrinterNode) => void;
  onLocateDevice: (printer: PrinterNode) => void;
  onOpenSettings: (printer: PrinterNode) => void;
  /** 单机接管模式生效中：本卡出单已被接管，降饱和并打标签（**维护按钮仍可用**） */
  takeoverDimmed?: boolean;
  /** 接管机名称，用于说明文案 */
  takeoverMasterName?: string;
  /** 多米诺退让动效的错峰延时（ms），由父级按卡片次序下发 */
  takeoverStaggerMs?: number;
  /**
   * 出单去向面板（PRD-PRT-2026-003）：
   * 由 App 用 `resolveDispatchTarget` 解析后组装，矩阵透传 —— 卡片只负责渲染，
   * 不自己判断接管关系（判定必须唯一真源，否则又会漂移）。
   */
  binding?: BindingPanel;
}

/** 出单去向药丸的配色（三位一体：边框 / 图标 / 文字同色） */
const OUTBOUND_TONE: Record<OutboundTone, string> = {
  takeover: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  self: 'bg-[#EEF7EE] text-[#2C682C] border-[#C6E2C6]',
  // 未指定：白底 + 琥珀虚线边框 —— 虚线即"待配置"的视觉语言
  unbound: 'bg-white text-[#92400E] border-dashed border-[#D97706]/70',
  blocked: 'bg-[#ffdad6] text-[#93000a] border-[#ba1a1a]/40',
};
const OUTBOUND_ICON: Record<OutboundTone, string> = {
  takeover: 'alt_route',
  self: 'link',
  unbound: 'link_off',
  blocked: 'error',
};

export const PrinterCard: React.FC<PrinterCardProps> = ({
  printer,
  onPrintTest,
  onResetCutter,
  onFeedPaper,
  onRePairBle,
  onPreviewTicket,
  onRefillPaper,
  onSilenceBuzzer,
  onCalibrateGap,
  onWakeDevice,
  onLocateDevice,
  onOpenSettings,
  takeoverDimmed = false,
  takeoverMasterName,
  takeoverStaggerMs = 0,
  binding,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  /** 「绑定设备」毛玻璃 Popover（禁原生 select，与全站口径一致） */
  const [bindOpen, setBindOpen] = useState(false);
  const bindRef = useRef<HTMLDivElement | null>(null);

  // 外点/Escape 关闭已由 PortalPopover 统一处理（portal 里的选项不在 bindRef 内，
  // 旧的 document mousedown 关闭会在选项 click 之前把浮层卸载掉，选项将永远点不到）。

  // Status-dependent borders & styling
  const isPrinting = printer.status === 'PRINTING';
  const isStandby = printer.status === 'STANDBY';
  const isLowPaper = printer.status === 'LOW_PAPER';
  const isGapLocked = printer.status === 'GAP_LOCKED';
  const isOffline = printer.status === 'OFFLINE';

  const cardBorderClass = isLowPaper
    ? 'border-[#D97706]/50 anim-amber-glow hover:border-[#D97706]'
    : isOffline
    ? 'border-[#ba1a1a]/40 hover:border-[#ba1a1a]'
    : 'border-[#c4c7c8]/40 hover:border-[#006494]/60';

  // Card flip trigger: hovered or pinned
  const isFlipped = isHovered || isPinned;

  // Render Front: Centered Large Animated Icon & Hot-updating Device Visual
  const renderFrontLargeGraphic = () => {
    return (
      <div className="relative w-full h-[256px] bg-gradient-to-b from-[#fafbfc] to-[#f2f4f6] border border-[#c4c7c8]/40 rounded-[3px] p-3 flex flex-col justify-between items-center overflow-hidden shadow-2xs select-none">
        {/* Engineering blueprint subtle grid background */}
        <div className="absolute inset-0 bg-[radial-gradient(#c4c7c8_1px,transparent_1px)] [background-size:12px_12px] opacity-40 pointer-events-none" />

        {/* Top Live Bar */}
        <div className="w-full flex items-center justify-between text-[10px] z-10">
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-white border border-[#c4c7c8]/40 text-[#444748] font-semibold">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOffline ? 'bg-[#ba1a1a]' : isLowPaper ? 'bg-[#D97706]' : 'bg-[#2C682C]'
              }`}
            />
            {printer.protocol}
          </span>

          <span className="text-[#006494] font-semibold bg-[#cbe6ff]/40 px-1.5 py-0.5 rounded-[2px] border border-[#006494]/20 flex items-center gap-1">
            <span className="material-symbols-outlined text-[10px] animate-spin">sync</span>
            {/*
              【2026-09-27 如实化】此处原为写死的三分支文案 —— pos 卡片无条件显示
              「BLE 5.2 低延迟总线」，而同一张卡的左上角却显示真实信道（如「本机打印桥 GDI」），
              同卡自相矛盾。绑定本机桥的接口越来越多后这个谎会被直接看见，故改为**真实信道**。
            */}
            {printer.protocol}
          </span>
        </div>

        {/* Center: Large Hardware Icon with Real-time Hot-updating Animation */}
        <div className="flex flex-col items-center justify-center my-auto relative z-10">
          {/* Large Device Enclosure Illustration */}
          <div className="relative w-28 h-24 rounded-xl bg-white border-2 border-[#c4c7c8]/60 shadow-md flex items-center justify-center overflow-hidden">
            {/* Top Paper Ejection Slot with Metallic Finish */}
            <div className="absolute top-1.5 inset-x-3 h-2 bg-[#2d3135] rounded-xs flex items-center justify-center">
              <div className="w-full h-0.5 bg-[#4f565e]" />
            </div>

            {/* Dynamic Real-time Animation according to Device Type & Status */}
            {printer.type === 'kitchen' && (
              <div className="flex flex-col items-center">
                {/* Continuous emerging paper receipt */}
                <div className="absolute top-1 z-20 w-14 bg-white border border-gray-300 shadow-sm rounded-xs p-1 anim-slide-paper flex flex-col gap-0.5">
                  <div className="w-full h-1 bg-gray-700 rounded-full" />
                  <div className="w-3/4 h-0.5 bg-gray-400 rounded-full" />
                  <div className="w-1/2 h-0.5 bg-gray-400 rounded-full" />
                  <div className="w-full border-b border-dashed border-gray-300 my-0.5" />
                  <div className="w-2/3 h-0.5 bg-gray-400 rounded-full" />
                </div>

                <div className="mt-3 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[36px] text-[#006494]">print</span>
                </div>

                {/* Laser / Cutter Ready Ring */}
                <div className="absolute bottom-1 right-2 flex items-center gap-0.5">
                  <span className="material-symbols-outlined text-[12px] text-[#2C682C] animate-spin">
                    settings
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C] anim-radar-wave" />
                </div>
              </div>
            )}

            {printer.type === 'label' && (
              <div className="flex flex-col items-center relative w-full h-full justify-center">
                {/* Die-cut yellow-bordered label sticker */}
                <div className="w-16 h-12 bg-amber-50 border-2 border-dashed border-amber-300 rounded-[2px] p-1 flex flex-col justify-between items-center shadow-xs relative overflow-hidden">
                  <div className="w-full flex items-center justify-between">
                    <span className="text-[7px] text-amber-800 font-bold">58x40</span>
                    <span className="material-symbols-outlined text-[10px] text-amber-600">crop_free</span>
                  </div>

                  {/* Micro Barcode */}
                  <div className="flex items-center gap-0.5 h-4 w-full justify-center px-1">
                    <div className="w-0.5 h-full bg-black" />
                    <div className="w-1 h-full bg-black" />
                    <div className="w-0.5 h-full bg-black" />
                    <div className="w-1.5 h-full bg-black" />
                    <div className="w-0.5 h-full bg-black" />
                    <div className="w-1 h-full bg-black" />
                  </div>

                  <span className="text-[6px] text-gray-500">2.0mm GAP</span>

                  {/* Scanning Laser Line */}
                  <div className="absolute inset-x-0 h-0.5 bg-[#2C682C] shadow-[0_0_6px_#2C682C] anim-scan-laser pointer-events-none" />
                </div>

                <div className="absolute bottom-1 right-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C] anim-radar-wave inline-block" />
                </div>
              </div>
            )}

            {printer.type === 'pos' && (
              <div className="flex flex-col items-center">
                <span className="material-symbols-outlined text-[36px] text-[#006494]">
                  point_of_sale
                </span>
                <span className="absolute bottom-1 inset-x-4 h-0.5 bg-[#006494] anim-pulse-badge" />
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#006494] anim-radar-wave" />
              </div>
            )}

            {printer.type === 'drink' && (
              <div className="flex flex-col items-center">
                <span className="material-symbols-outlined text-[36px] text-[#D97706]">
                  local_cafe
                </span>
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#D97706] anim-radar-wave" />
                <span className="absolute bottom-1 inset-x-5 h-0.5 bg-[#D97706] rounded-full" />
              </div>
            )}

            {printer.type === 'portable' && (
              <div className="flex flex-col items-center">
                <span className="material-symbols-outlined text-[36px] text-[#ba1a1a]">
                  portable_wifi_off
                </span>
                <span className="absolute top-2 right-2 flex h-3 w-3">
                  <span className="anim-red-beacon absolute inline-flex h-full w-full rounded-full bg-[#ba1a1a] opacity-80" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[#ba1a1a]" />
                </span>
              </div>
            )}
          </div>

          {/* Real-time Status Text directly beneath icon */}
          <div className="mt-2 text-center">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#1a1c1c]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isOffline ? 'bg-[#ba1a1a]' : isLowPaper ? 'bg-[#D97706]' : 'bg-[#2C682C]'
                }`}
              />
              <span>{printer.statusLabel}</span>
            </div>
            <div className="text-[10px] text-[#5f6368] mt-0.5">
              {printer.speedOrRssi.split('·')[0].trim()} · {printer.tempOrDarkness.split(' ')[0]}
            </div>
          </div>
        </div>

        {/* Bottom Hover Cue Strip */}
        <div className="w-full flex items-center justify-between pt-2 border-t border-[#c4c7c8]/30 text-[10px] z-10">
          <span className="text-[#444748]">
            纸卷余量: <b className="text-[#1a1c1c]">{printer.paperRemaining}%</b>
          </span>

          <div className="flex items-center gap-1 px-2.5 py-0.5 bg-white border border-[#006494]/30 rounded-full text-[#006494] font-semibold shadow-2xs group-hover:bg-[#006494] group-hover:text-white transition-colors duration-normal cursor-pointer">
            <RotateCcw size={10} className="animate-spin" />
            <span>悬停翻页展开控制中枢</span>
          </div>
        </div>
      </div>
    );
  };

  // Render Back: The Original Hardware Panel from Screenshot
  const renderBackHardwarePanel = () => {
    return (
      <div className="relative w-full h-[256px] bg-white border border-[#c4c7c8]/50 rounded-[3px] p-2.5 flex flex-col justify-between space-y-2 shadow-xs select-none">
        {/* Visual Hardware Centerpiece (Unit Specific Animation) */}
        {isPrinting && (
          <div className="p-2 bg-[#f3f3f4]/80 rounded-[3px] border border-[#C6E2C6]/60 flex items-center justify-between relative overflow-hidden shadow-inner">
            <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-[#EEF7EE]/50 to-transparent pointer-events-none" />
            <div className="flex items-center gap-2.5 relative z-10">
              <div className="w-9 h-9 rounded-[3px] bg-[#EEF7EE] border border-[#C6E2C6] flex items-center justify-center relative overflow-hidden shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[20px] text-[#2C682C]">print</span>
                <span className="material-symbols-outlined text-[13px] text-[#2C682C] absolute anim-slide-paper">
                  receipt_long
                </span>
                <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#2C682C] anim-pulse-badge" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#1a1c1c]">
                    热敏头实时步进吐纸中
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C] anim-pulse-badge" />
                </div>
                <span className="text-[10px] text-[#444748] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[11px] text-[#2C682C] animate-spin">
                    sync
                  </span>
                  {printer.speedOrRssi}
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end z-10">
              <span className="text-[9px] px-1.5 py-0.5 bg-[#EEF7EE] text-[#2C682C] rounded-[2px] font-bold border border-[#C6E2C6]">
                DISPATCHING
              </span>
              <span className="text-[9px] text-[#444748] mt-0.5 flex items-center gap-1">
                <span className="w-1 h-1 rounded-full bg-[#2C682C]" />
                {printer.activeJob || 'JOB #8841-A'}
              </span>
            </div>
          </div>
        )}

        {isStandby && (
          <div className="p-2 bg-[#f3f3f4]/80 rounded-[3px] border border-[#c4c7c8]/30 flex items-center justify-between relative overflow-hidden shadow-inner">
            <div className="flex items-center gap-2.5 relative z-10">
              <div className="w-9 h-9 rounded-[3px] bg-[#cbe6ff]/40 border border-[#006494]/20 flex items-center justify-center relative overflow-hidden shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[20px] text-[#006494]">
                  bluetooth_searching
                </span>
                <span className="absolute inset-0 rounded-full border border-[#006494] anim-radar-ping pointer-events-none" />
                <span className="absolute -bottom-1 -right-1 w-2 h-2 rounded-full bg-[#006494] anim-pulse-badge" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#1a1c1c]">
                    BLE 5.2 链路就绪待命中
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#006494] anim-pulse-badge" />
                </div>
                <span className="text-[10px] text-[#444748] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[11px] text-[#006494] anim-pulse-badge">
                    radar
                  </span>
                  {printer.speedOrRssi}
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end z-10">
              <span className="text-[9px] px-1.5 py-0.5 bg-[#EEF7EE] text-[#2C682C] rounded-[2px] font-bold border border-[#C6E2C6]">
                STANDBY
              </span>
              <span className="text-[9px] text-[#444748] mt-0.5">HEARTBEAT 1s</span>
            </div>
          </div>
        )}

        {isLowPaper && (
          <div className="p-2 bg-[#FEF3C7]/40 rounded-[3px] border border-[#FCD34D] flex items-center justify-between relative overflow-hidden shadow-inner">
            <div className="flex items-center gap-2.5 relative z-10">
              <div className="w-9 h-9 rounded-[3px] bg-[#FEF3C7] border border-[#FCD34D] flex items-center justify-center relative overflow-hidden anim-warning-shake shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[20px] text-[#D97706]">
                  production_quantity_limits
                </span>
                <span className="absolute -top-0.5 right-0.5 text-[10px] text-[#B45309] font-bold">
                  !
                </span>
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#92400E]">
                    纸仓红外传感器告警
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] anim-pulse-badge" />
                </div>
                <span className="text-[10px] text-[#B45309] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[11px]">warning</span>
                  剩余纸量 {printer.paperRemaining}% · 约剩 12 份客单
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end z-10">
              <span className="text-[9px] px-1.5 py-0.5 bg-[#FDE68A] text-[#92400E] rounded-[2px] font-bold border border-[#FCD34D] anim-pulse-badge">
                LOW_PAPER
              </span>
              <span className="text-[9px] text-[#B45309] mt-0.5 font-bold">REFILL SOON</span>
            </div>
          </div>
        )}

        {isGapLocked && (
          <div className="p-2 bg-[#f3f3f4]/80 rounded-[3px] border border-[#c4c7c8]/40 flex items-center justify-between relative overflow-hidden shadow-inner">
            <div className="flex items-center gap-2.5 relative z-10">
              <div className="w-9 h-9 rounded-[3px] bg-[#eeeeee] border border-[#c4c7c8] flex items-center justify-center relative overflow-hidden shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[20px] text-[#006494]">center_focus_strong</span>
                <div className="absolute inset-0 border border-[#006494]/30 anim-scan-laser pointer-events-none" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#1a1c1c]">
                    穿透缝隙传感器锁定 2.0mm
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#006494] anim-pulse-badge" />
                </div>
                <span className="text-[10px] text-[#444748] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[11px] text-[#006494]">crop_free</span>
                  58×40mm 易撕标签缝对齐标准
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end z-10">
              <span className="text-[9px] px-1.5 py-0.5 bg-[#EEF7EE] text-[#2C682C] rounded-[2px] font-bold border border-[#C6E2C6]">
                GAP_LOCKED
              </span>
              <span className="text-[9px] text-[#444748] mt-0.5">DARKNESS: 12</span>
            </div>
          </div>
        )}

        {isOffline && (
          <div className="p-2 bg-[#ffdad6]/20 rounded-[3px] border border-[#ba1a1a]/30 flex items-center justify-between relative overflow-hidden shadow-inner">
            <div className="flex items-center gap-2.5 relative z-10">
              <div className="w-9 h-9 rounded-[3px] bg-[#ffdad6]/60 border border-[#ba1a1a]/40 flex items-center justify-center relative overflow-hidden anim-red-beacon shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[20px] text-[#ba1a1a]">
                  portable_wifi_off
                </span>
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#1a1c1c]">
                    蓝牙链路失联待唤醒
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a] anim-red-beacon" />
                </div>
                <span className="text-[10px] text-[#444748]">
                  离线超时 14m · 电量84% (约9h)
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end z-10">
              <span className="text-[9px] px-1.5 py-0.5 bg-[#ffdad6] text-[#93000a] rounded-[2px] font-bold border border-[#ba1a1a]/40">
                DISCONNECTED
              </span>
              <span className="text-[9px] text-[#ba1a1a] mt-0.5 font-bold">AUTO WAKEUP</span>
            </div>
          </div>
        )}

        {/* Advanced Telemetry 2x2 Grid */}
        <div
          className={`grid grid-cols-2 gap-1.5 text-[11px] p-2 rounded-[3px] ${
            isLowPaper ? 'bg-[#FFFBEB] border border-[#FDE68A]' : 'bg-[#f3f3f4]/70'
          }`}
        >
          <div className="flex flex-col">
            <span className="text-[#444748] text-[9px]">
              {printer.type === 'kitchen'
                ? '规格 / 切刀模式'
                : printer.type === 'pos'
                ? '协议制式'
                : printer.type === 'drink'
                ? '便携纸宽'
                : printer.type === 'label'
                ? '标签尺寸标准'
                : '锂电池电量'}
            </span>
            <span className="font-semibold text-[#1a1c1c] truncate">{printer.paperSpec}</span>
          </div>

          <div className="flex flex-col">
            <span className="text-[#444748] text-[9px]">
              {printer.type === 'kitchen'
                ? '热敏头工作温度'
                : printer.type === 'pos'
                ? '信号场强 RSSI'
                : printer.type === 'drink'
                ? '机头热敏温度'
                : printer.type === 'label'
                ? '打印浓度校准'
                : '自动休眠保活'}
            </span>
            <span
              className={`font-semibold truncate ${
                isLowPaper ? 'text-[#B45309]' : 'text-[#1a1c1c]'
              }`}
            >
              {printer.tempOrDarkness}
            </span>
          </div>

          <div className="flex flex-col">
            <span className="text-[#444748] text-[9px]">
              {printer.type === 'kitchen'
                ? '切刀累计行程'
                : printer.type === 'pos'
                ? '自动切刀配置'
                : printer.type === 'drink'
                ? '缺纸蜂鸣预警'
                : printer.type === 'label'
                ? '不干胶剩余'
                : '操作模式'}
            </span>
            <span
              className={`font-semibold truncate ${
                isLowPaper ? 'text-[#B45309]' : 'text-[#1a1c1c]'
              }`}
            >
              {printer.strokeOrBattery}
            </span>
          </div>

          <div className="flex flex-col">
            <span className="text-[#444748] text-[9px]">
              {printer.type === 'kitchen'
                ? '纸卷余量 (约310张)'
                : printer.type === 'pos'
                ? '纸卷余量 (约450张)'
                : printer.type === 'drink'
                ? '剩余纸卷米数'
                : printer.type === 'label'
                ? '缝隙传感器标定'
                : '热敏纸仓'}
            </span>
            <span
              className={`font-semibold truncate ${
                isLowPaper ? 'text-[#B45309]' : 'text-[#1a1c1c]'
              }`}
            >
              {printer.rollCountDesc}
            </span>
          </div>
        </div>

        {/* Progress of Consumable / Battery */}
        <div className="space-y-0.5">
          <div
            className={`flex justify-between text-[10px] ${
              isLowPaper ? 'text-[#B45309]' : 'text-[#444748]'
            }`}
          >
            <span>
              {printer.type === 'portable'
                ? '手持内置锂电状态'
                : printer.type === 'label'
                ? '自粘标签盒存量'
                : isLowPaper
                ? '需补充 58mm 热敏卷'
                : '热敏纸卷仓消耗'}
            </span>
            <span className="font-semibold text-[#1a1c1c]">
              {printer.paperRemainingText}
            </span>
          </div>
          <div className="h-1.5 w-full bg-[#eeeeee] rounded-full overflow-hidden relative">
            <div
              className={`h-full rounded-full transition duration-500 ${
                isLowPaper ? 'bg-[#D97706]' : 'bg-[#006494]'
              }`}
              style={{ width: `${printer.paperRemaining}%` }}
            />
          </div>
        </div>

        {/* 出单去向（PRD-PRT-2026-003）：不点也知道会打到哪里 —— 根治账实不符 */}
        {binding && (
          <div className="relative flex items-center justify-between gap-1.5 pt-1">
            <button
              type="button"
              onClick={binding.outbound.tone === 'unbound' ? binding.onOpenDecision : undefined}
              title={binding.outbound.detail}
              className={`min-w-0 flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border text-[10px] font-bold whitespace-nowrap ${
                OUTBOUND_TONE[binding.outbound.tone]
              } ${binding.outbound.tone === 'unbound' ? 'cursor-pointer hover:bg-[#FFFBEB]' : 'cursor-help'}`}
            >
              <span className="material-symbols-outlined text-[12px] shrink-0">
                {OUTBOUND_ICON[binding.outbound.tone]}
              </span>
              <span className="truncate">出单去向：{binding.outbound.label}</span>
            </button>

            <div className="flex items-center gap-1 shrink-0" ref={bindRef}>
              {binding.outbound.canBind && (
                <button
                  type="button"
                  onClick={() => setBindOpen((v) => !v)}
                  title="给这条分单规则指定一台真实打印机（随时可解绑）"
                  className="h-7 px-1.5 rounded-[3px] border bg-white text-[#006494] border-[#006494]/40 hover:bg-[#cbe6ff]/40 text-[10px] font-bold flex items-center gap-0.5 cursor-pointer whitespace-nowrap shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[12px]">link</span>
                  绑定设备
                </button>
              )}
              {binding.outbound.canUnbind && (
                <button
                  type="button"
                  onClick={binding.onUnbind}
                  title="解绑后本条分单规则保留，仅出单去向变为未指定"
                  className="h-7 px-1.5 rounded-[3px] border bg-white text-[#ba1a1a] border-[#ba1a1a]/40 hover:bg-[#FEF2F2] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer whitespace-nowrap shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[12px]">link_off</span>
                  解绑
                </button>
              )}

              {/* 设备选择 Popover：毛玻璃 + 互斥展开（全站口径，禁原生 select）
                  IA-2026-09-28：改走 Portal —— 卡片根节点 overflow-hidden 会把内联
                  absolute 下拉整段裁掉，z-index 救不了祖先层的裁剪 */}
              <PortalPopover open={bindOpen} anchorRef={bindRef} onClose={() => setBindOpen(false)} minWidth={256}>
                  <div className="px-2 py-1 text-[10px] font-bold text-neutral-500">
                    选择出单设备（已链接 {binding.devices.length} 台）
                  </div>
                  <div className="max-h-52 overflow-y-auto pcv2-scroll">
                    {binding.devices.length === 0 && (
                      <div className="px-2.5 py-2 text-[11px] text-neutral-500 leading-relaxed">
                        还没有已链接的设备。先点下方「新链接一台设备」完成握手。
                      </div>
                    )}
                    {binding.devices.map((d: LinkedPrinterDevice) => {
                      const needGrant = requiresUserGrant(d.protocol);
                      const live = !needGrant || isSessionAvailable(d.id);
                      const meta = PROTOCOL_META[d.protocol];
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            binding.onBind(d.id);
                            setBindOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-neutral-900/[0.07] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="min-w-0 flex flex-col">
                            <span className="text-[11.5px] font-bold text-neutral-950 truncate">
                              {deviceLabel(d)}
                            </span>
                            <span className="text-[10px] text-neutral-500 truncate">
                              {deviceAddress(d)}
                            </span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span className={`px-1 py-0.5 rounded-[2px] border text-[9px] font-bold ${meta.tone}`}>
                              {meta.short}
                            </span>
                            <span
                              title={live ? '当前会话可用' : '需重新授权（浏览器授权仅当前页面会话有效）'}
                              className={`w-1.5 h-1.5 rounded-full ${
                                live ? 'bg-[#2C682C]' : 'bg-[#D97706]'
                              }`}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      binding.onNewDevice();
                      setBindOpen(false);
                    }}
                    className="w-full mt-1 px-2.5 py-2 rounded-lg border border-dashed border-neutral-300 hover:bg-neutral-50 text-[11px] font-bold text-[#006494] flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">add_link</span>
                    新链接一台设备…
                  </button>
              </PortalPopover>
            </div>
          </div>
        )}

        {/* Control Action Buttons Strip - React Bits FuseButton Architecture */}
        <div className="flex items-center justify-between pt-1 border-t border-[#c4c7c8]/30 gap-1.5">
          {printer.type === 'kitchen' && (
            <>
              <FuseButton
                className="flex-1"
                label="测试出单"
                icon="receipt_long"
                fusingLabel="出单中 (撤销)"
                doneLabel="已出单 ✓"
                fuseDuration={1500}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onPrintTest(printer)}
              />
              <FuseButton
                className="flex-1"
                label="切刀复位"
                icon="rotate_right"
                fusingLabel="复位中 (中止)"
                doneLabel="已复位 ✓"
                fuseDuration={1500}
                fuseColor="#2C682C"
                commitOn="press"
                onCommit={() => onResetCutter(printer)}
              />
              <FuseButton
                className="flex-1"
                label="进纸5mm"
                icon="arrow_downward"
                fusingLabel="步进中 (停止)"
                doneLabel="进纸完成 ✓"
                fuseDuration={1300}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onFeedPaper(printer)}
              />
            </>
          )}

          {printer.type === 'pos' && (
            <>
              <FuseButton
                className="flex-1"
                label="出单测试"
                icon="receipt_long"
                fusingLabel="出单中 (撤销)"
                doneLabel="已出单 ✓"
                fuseDuration={1500}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onPrintTest(printer)}
              />
              <FuseButton
                className="flex-1"
                label="重新握手"
                icon="bluetooth_searching"
                fusingLabel="握手中 (断开)"
                doneLabel="握手成功 ✓"
                fuseDuration={1600}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onRePairBle(printer)}
              />
              <FuseButton
                className="flex-1"
                label="样票预览"
                icon="visibility"
                fusingLabel="加载中..."
                doneLabel="已预览 ✓"
                fuseDuration={1200}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onPreviewTicket(printer)}
              />
            </>
          )}

          {printer.type === 'drink' && (
            <>
              <FuseButton
                className="flex-1"
                label="换新纸卷"
                icon="inventory_2"
                fusingLabel="装填中 (撤回)"
                doneLabel="纸卷就绪 ✓"
                fuseDuration={1600}
                fuseColor="#D97706"
                commitOn="press"
                onCommit={() => onRefillPaper(printer)}
              />
              <FuseButton
                className="flex-1"
                label="蜂鸣静音"
                icon="notifications_off"
                fusingLabel="静音中..."
                doneLabel="已静音 ✓"
                fuseDuration={1200}
                fuseColor="#D97706"
                commitOn="press"
                onCommit={() => onSilenceBuzzer(printer)}
              />
              <FuseButton
                className="flex-1"
                label="测试出票"
                icon="play_arrow"
                fusingLabel="出票中 (撤销)"
                doneLabel="出票成功 ✓"
                fuseDuration={1500}
                fuseColor="#D97706"
                commitOn="press"
                onCommit={() => onPrintTest(printer)}
              />
            </>
          )}

          {printer.type === 'label' && (
            <>
              <FuseButton
                className="flex-1"
                label="测试打标"
                icon="crop_free"
                fusingLabel="打标中 (撤回)"
                doneLabel="打标完成 ✓"
                fuseDuration={1500}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onPrintTest(printer)}
              />
              <FuseButton
                className="flex-1"
                label="缝隙对齐"
                icon="tune"
                fusingLabel="标定中 (中止)"
                doneLabel="已校准 ✓"
                fuseDuration={1600}
                fuseColor="#2C682C"
                commitOn="press"
                onCommit={() => onCalibrateGap(printer)}
              />
              <FuseButton
                className="flex-1"
                label="进纸对齐"
                icon="arrow_downward"
                fusingLabel="步进中..."
                doneLabel="对齐完成 ✓"
                fuseDuration={1300}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onFeedPaper(printer)}
              />
            </>
          )}

          {printer.type === 'portable' && (
            <>
              <FuseButton
                className="flex-1"
                label="唤醒出纸"
                icon="flash_on"
                fusingLabel="唤醒中 (取消)"
                doneLabel="已唤醒 ✓"
                fuseDuration={1500}
                fuseColor="#ba1a1a"
                commitOn="press"
                onCommit={() => onWakeDevice(printer)}
              />
              <FuseButton
                className="flex-1"
                label="信号寻向"
                icon="cell_tower"
                fusingLabel="寻向中..."
                doneLabel="信号已锁 ✓"
                fuseDuration={1500}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onLocateDevice(printer)}
              />
              <FuseButton
                className="flex-1"
                label="重新配对"
                icon="sync"
                fusingLabel="配对中 (停止)"
                doneLabel="配对成功 ✓"
                fuseDuration={1600}
                fuseColor="#006494"
                commitOn="press"
                onCommit={() => onRePairBle(printer)}
              />
            </>
          )}

          {/* Settings Button using FuseButton icon-only */}
          <FuseButton
            variant="icon-only"
            icon="settings"
            title="更多硬件设置"
            fuseDuration={350}
            fuseColor="#444748"
            doneLabel="✓"
            onCommit={() => onOpenSettings(printer)}
          />
        </div>
      </div>
    );
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      // 单机接管生效时：本卡播放「多米诺退让」（错峰位移 + 降饱和），并以 .takeover-yielded
      // 保留静态终态，保证「减少动态效果」下仍能看出被接管。
      className={`bg-white border rounded-[3px] p-3 flex flex-col justify-between space-y-2.5 shadow-xs relative overflow-hidden group hover:shadow-md transition duration-slow ${cardBorderClass} ${
        takeoverDimmed ? 'anim-takeover-yield takeover-yielded' : ''
      }`}
      style={takeoverDimmed ? { animationDelay: `${takeoverStaggerMs}ms` } : undefined}
    >
      {/* Card Header (Fixed at top for seamless identification) */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          {/* Node Icon */}
          <div
            className={`w-8 h-8 rounded-[3px] flex items-center justify-center relative overflow-hidden border shadow-xs ${
              isLowPaper
                ? 'bg-amber-50 border-[#D97706]/50 text-[#B45309] anim-warning-shake'
                : isOffline
                ? 'bg-[#ffdad6]/60 border-[#ba1a1a]/40 text-[#ba1a1a] anim-warning-shake'
                : isStandby
                ? 'bg-[#cbe6ff]/40 border-[#006494]/20 text-[#006494]'
                : isGapLocked
                ? 'bg-[#eeeeee] border-[#c4c7c8]/50 text-[#006494]'
                : 'bg-[#006494]/10 border-[#006494]/20 text-[#006494]'
            }`}
          >
            {printer.type === 'kitchen' && (
              <>
                <span className="material-symbols-outlined text-[20px] text-[#006494]">print</span>
                <span className="material-symbols-outlined text-[13px] text-[#006494] absolute anim-slide-paper">
                  receipt
                </span>
              </>
            )}
            {printer.type === 'pos' && (
              <>
                <span className="material-symbols-outlined text-[20px] text-[#006494]">point_of_sale</span>
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#006494] opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[#006494]" />
                </span>
              </>
            )}
            {printer.type === 'drink' && (
              <>
                <span className="material-symbols-outlined text-[20px]">local_cafe</span>
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#D97706] opacity-90" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[#D97706]" />
                </span>
              </>
            )}
            {printer.type === 'label' && (
              <>
                <span className="material-symbols-outlined text-[20px]">qr_code_2</span>
                <span className="material-symbols-outlined text-[12px] text-[#006494] absolute -top-0.5 right-1">
                  sticky_note_2
                </span>
              </>
            )}
            {printer.type === 'portable' && (
              <>
                <span className="material-symbols-outlined text-[20px] text-[#ba1a1a]">mobile_off</span>
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="anim-red-beacon absolute inline-flex h-full w-full rounded-full bg-[#ba1a1a] opacity-80" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[#ba1a1a]" />
                </span>
              </>
            )}
          </div>

          {/* Node Name & Address */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-['Space_Grotesk'] text-[15px] font-bold text-[#1a1c1c] truncate max-w-full" title={printer.name}>
                {printer.name}
              </span>
              <span
                className="px-1.5 py-0.5 rounded-[2px] bg-[#e8e8e8] text-[#1a1c1c] text-[10px] font-bold"
                title="本卡是一个虚拟打印接口（订单分配规则），可选择性链接真实打印机"
              >
                {printer.tag}
              </span>
              {/* 虚拟接口层：未绑定真实机是合法状态——它仍是一条有效的分单规则 */}
              {printer.boundToRealDevice === false && (
                <span
                  className="px-1.5 py-0.5 rounded-[2px] bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
                  title="该虚拟接口尚未链接真实打印机；派发给它的订单将在本接口排队"
                >
                  <span className="material-symbols-outlined text-[11px]">link_off</span>
                  未绑定真实机
                </span>
              )}
              {/* 分单规则层：该虚拟接口承接的菜品品类（真实字段 categoriesHandled） */}
              {printer.categoriesLabel && (
                <span
                  className="px-1.5 py-0.5 rounded-[2px] bg-[#cbe6ff] text-[#001e30] text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
                  title={`分单规则：本虚拟接口承接「${printer.categoriesLabel}」品类，该品类订单会被派发到这里`}
                >
                  <span className="material-symbols-outlined text-[11px]">call_split</span>
                  {printer.categoriesLabel}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] flex items-center gap-1 ${
                isLowPaper
                  ? 'text-[#B45309] font-semibold'
                  : isOffline
                  ? 'text-[#ba1a1a] font-semibold'
                  : 'text-[#444748]'
              }`}
            >
              {printer.address}
            </span>
          </div>
        </div>

        {/* Status Pill Badge & Pin Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* 单机接管：本卡出单已被接管（维护按钮保持可用） */}
          {takeoverDimmed && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] shadow-xs whitespace-nowrap"
              title={`本档口出单已暂停，由${takeoverMasterName ? `「${takeoverMasterName}」` : '接管机'}代为出纸；切刀/换纸等维护操作仍可用`}
            >
              <span className="material-symbols-outlined text-[12px]">alt_route</span>
              已被接管
            </span>
          )}
          {isPrinting && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#EEF7EE] text-[#2C682C] border border-[#C6E2C6] shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#2C682C] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#2C682C]" />
              </span>
              工作中
            </span>
          )}
          {isStandby && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#EEF7EE] text-[#2C682C] border border-[#C6E2C6]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]" />
              就绪
            </span>
          )}
          {isLowPaper && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] anim-warning-shake shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] anim-pulse-badge" />
              缺纸
            </span>
          )}
          {isGapLocked && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#EEF7EE] text-[#2C682C] border border-[#C6E2C6] shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]" />
              已标定
            </span>
          )}
          {isOffline && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#ffdad6] text-[#93000a] border border-[#ba1a1a]/40 anim-warning-shake shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a] anim-red-beacon" />
              离线
            </span>
          )}

          {/* Pin toggle button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsPinned(!isPinned);
            }}
            title={isPinned ? '已固定展开控制面板 (点击恢复悬停翻页)' : '固定展开控制面板'}
            className={`w-6 h-6 rounded-[2px] border flex items-center justify-center cursor-pointer transition-colors ${
              isPinned
                ? 'bg-[#006494] text-white border-[#006494]'
                : 'bg-white text-gray-400 hover:text-gray-700 border-gray-200'
            }`}
          >
            <Pin size={11} className={isPinned ? 'rotate-45' : ''} />
          </button>
        </div>
      </div>

      {/* 3D Flip & Page-Turn Container */}
      {/* Normal State: Centered Large Animated Icon // Hovered State: Original elements from screenshot */}
      <div className="relative w-full h-[256px] [perspective:1200px]">
        <div
          style={{
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            transformStyle: 'preserve-3d',
            transition: 'transform 0.55s cubic-bezier(0.16, 1, 0.3, 1)',
            filter: 'none',
            backdropFilter: 'none',
          }}
          className="w-full h-full relative"
        >
          {/* FRONT FACE (Normal state: Large Centered Icon & Hot-updating Live Animation) */}
          {/*
            【2026-09-27 点击穿透修复 · 实测取证】
            缺陷现象：卡片上任一硬件按键「点击不生效」。
            根因：正/背两面都是 `absolute inset-0`（**同一个矩形、共面**），
                  `backface-visibility: hidden` 只影响**绘制**，**不影响命中测试**；
                  浏览器在共面同级元素间按 DOM 顺序裁决 → 命中永远落在**正面**，
                  真人点击被正面图形吞掉：按键文案不变、熔断动效不启动、
                  遥测日志零新增、无任何网络请求（探针实测 elementFromPoint(按键中心) = 正面元素）。
            为什么旧闸门没抓到：`action-audit.mjs` 用 `el.click()` 程序化派发，**绕过命中测试**，
                  属方法论 §3「检测器盲区」类误报——真点击必须用 elementFromPoint 取证。
            修复：仅为「当前背对观众的那一面」关闭命中测试与可聚焦性（inert），
                  不改变任何绘制/过渡，翻面动效与视觉 100% 保真。
          */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              filter: 'none',
              backdropFilter: 'none',
              // 已翻面时正面朝后：交出命中测试权，否则会截走背面按键的点击
              pointerEvents: isFlipped ? 'none' : 'auto',
            }}
            inert={isFlipped}
            aria-hidden={isFlipped}
            className="absolute inset-0 w-full h-full"
          >
            {renderFrontLargeGraphic()}
          </div>

          {/* BACK FACE (Hovered state: Screenshot Original Hardware Control Panel) */}
          <div
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              filter: 'none',
              backdropFilter: 'none',
              // 未翻面时背面朝后（镜像不可见）：同样交出命中测试权与可聚焦性
              pointerEvents: isFlipped ? 'auto' : 'none',
            }}
            inert={!isFlipped}
            aria-hidden={!isFlipped}
            className="absolute inset-0 w-full h-full"
          >
            {renderBackHardwarePanel()}
          </div>
        </div>
      </div>
    </div>
  );
};
