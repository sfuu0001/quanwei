import React from 'react';
import { PrinterNode } from '../types';

interface PrinterTableViewProps {
  printers: PrinterNode[];
  onPrintTest: (printer: PrinterNode) => void;
  onResetCutter: (printer: PrinterNode) => void;
  onRePairBle: (printer: PrinterNode) => void;
  onRefillPaper: (printer: PrinterNode) => void;
  onSilenceBuzzer: (printer: PrinterNode) => void;
  onCalibrateGap: (printer: PrinterNode) => void;
  onWakeDevice: (printer: PrinterNode) => void;
  onLocateDevice: (printer: PrinterNode) => void;
  onOpenPairModal: () => void;
}

export const PrinterTableView: React.FC<PrinterTableViewProps> = ({
  printers,
  onPrintTest,
  onResetCutter,
  onRePairBle,
  onRefillPaper,
  onSilenceBuzzer,
  onCalibrateGap,
  onWakeDevice,
  onLocateDevice,
  onOpenPairModal,
}) => {
  return (
    <div className="bg-white border border-[#c4c7c8]/40 rounded-[3px] shadow-sm overflow-hidden text-[12px]">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#f3f3f4] border-b border-[#c4c7c8]/40 text-[11px] text-[#444748] uppercase tracking-wider">
            <tr>
              <th className="py-2.5 px-3 font-semibold">节点 / 档口名称</th>
              <th className="py-2.5 px-3 font-semibold">通信协议与地址</th>
              <th className="py-2.5 px-3 font-semibold">规格 / 参数</th>
              <th className="py-2.5 px-3 font-semibold w-48">耗材余量 / 状态</th>
              <th className="py-2.5 px-3 font-semibold text-center">集群状态</th>
              <th className="py-2.5 px-3 font-semibold text-right pr-4">快捷控制</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#c4c7c8]/30">
            {printers.map((printer) => {
              if (printer.status === 'IDLE_SLOT') {
                return (
                  <tr
                    key={printer.id}
                    className="bg-[#f3f3f4]/40 hover:bg-[#f3f3f4] border-dashed transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-[2px] border border-dashed border-[#c4c7c8]/60 flex items-center justify-center text-[#006494]">
                          <span className="material-symbols-outlined text-[16px]">add</span>
                        </div>
                        <span
                          className="font-bold text-[#006494] cursor-pointer hover:underline"
                          onClick={onOpenPairModal}
                        >
                          {printer.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#444748]">-- 未绑定硬件地址 --</td>
                    <td className="py-2.5 px-3 text-[#444748]">支持 BLE 5.2 / Wi-Fi 6 / LAN</td>
                    <td className="py-2.5 px-3">
                      <div className="text-[11px] text-[#444748]">就绪等待接入</div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] text-[#444748] bg-[#eeeeee] border border-[#c4c7c8]/40">
                        IDLE 闲置
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right pr-4">
                      <button
                        className="h-6 px-2.5 bg-[#006494] text-white rounded-[2px] text-[11px] font-semibold hover:bg-[#006494]/90 cursor-pointer active:translate-y-px"
                        onClick={onOpenPairModal}
                      >
                        配对添加
                      </button>
                    </td>
                  </tr>
                );
              }

              const isLowPaper = printer.status === 'LOW_PAPER';
              const isOffline = printer.status === 'OFFLINE';

              return (
                <tr
                  key={printer.id}
                  className={`transition-colors ${
                    isLowPaper
                      ? 'bg-[#FFFBEB]/40 hover:bg-[#FFFBEB]/80'
                      : isOffline
                      ? 'bg-[#ffdad6]/20 hover:bg-[#ffdad6]/40'
                      : 'hover:bg-[#f3f3f4]/50'
                  }`}
                >
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-6 h-6 rounded-[2px] flex items-center justify-center ${
                          isLowPaper
                            ? 'bg-[#fdf6e3] text-[#B45309] anim-warning-shake'
                            : isOffline
                            ? 'bg-[#ffdad6] text-[#ba1a1a]'
                            : 'bg-[#006494]/10 text-[#006494]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {printer.type === 'kitchen'
                            ? 'soup_kitchen'
                            : printer.type === 'pos'
                            ? 'point_of_sale'
                            : printer.type === 'drink'
                            ? 'local_cafe'
                            : printer.type === 'label'
                            ? 'qr_code_2'
                            : 'mobile_off'}
                        </span>
                      </div>
                      <span
                        className={`font-bold ${
                          isLowPaper
                            ? 'text-[#92400E]'
                            : isOffline
                            ? 'text-[#ba1a1a]'
                            : 'text-[#1a1c1c]'
                        }`}
                      >
                        {printer.name}
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-[#444748]">
                    <span className="px-1.5 py-0.5 rounded-[2px] bg-[#e8e8e8] text-[#1a1c1c] text-[10px] font-bold mr-1.5">
                      {printer.tag}
                    </span>
                    {printer.address}
                    {/* 拆单语义：真实字段 categoriesHandled */}
                    {printer.categoriesLabel && (
                      <span
                        className="ml-1.5 px-1.5 py-0.5 rounded-[2px] bg-[#cbe6ff] text-[#001e30] text-[10px] font-bold whitespace-nowrap"
                        title={`拆单分流：承接「${printer.categoriesLabel}」`}
                      >
                        {printer.categoriesLabel}
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-[#1a1c1c]">
                    {printer.paperSpec} · {printer.tempOrDarkness}
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className={isLowPaper ? 'text-[#B45309] font-semibold' : 'text-[#444748]'}>
                        {isLowPaper ? '急需换卷 (<25张)' : printer.rollCountDesc}
                      </span>
                      <span className={`font-bold ${isLowPaper ? 'text-[#B45309]' : 'text-[#1a1c1c]'}`}>
                        {printer.paperRemaining}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#eeeeee] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          isLowPaper
                            ? 'bg-[#D97706]'
                            : isOffline
                            ? 'bg-[#ba1a1a]'
                            : 'bg-[#006494]'
                        }`}
                        style={{ width: `${printer.paperRemaining}%` }}
                      ></div>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-center">
                    {printer.status === 'PRINTING' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#EEF7EE] text-[#2C682C] border border-[#C6E2C6] anim-pulse-badge">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]"></span>PRINTING
                      </span>
                    )}
                    {printer.status === 'STANDBY' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#EEF7EE] text-[#2C682C] border border-[#C6E2C6]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]"></span>STANDBY
                      </span>
                    )}
                    {printer.status === 'LOW_PAPER' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] anim-warning-shake">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] anim-pulse-badge"></span>
                        LOW PAPER
                      </span>
                    )}
                    {printer.status === 'GAP_LOCKED' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#EEF7EE] text-[#2C682C] border border-[#C6E2C6]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]"></span>GAP LOCKED
                      </span>
                    )}
                    {printer.status === 'OFFLINE' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#ffdad6] text-[#93000a] border border-[#ba1a1a]/40">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a] anim-red-beacon"></span>
                        OFFLINE
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-right pr-4">
                    <div className="inline-flex items-center gap-1">
                      {printer.type === 'kitchen' && (
                        <>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onPrintTest(printer)}
                          >
                            出单
                          </button>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onResetCutter(printer)}
                          >
                            复位
                          </button>
                        </>
                      )}
                      {printer.type === 'pos' && (
                        <>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onPrintTest(printer)}
                          >
                            出单
                          </button>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onRePairBle(printer)}
                          >
                            握手
                          </button>
                        </>
                      )}
                      {printer.type === 'drink' && (
                        <>
                          <button
                            className="h-6 px-2 bg-white border border-[#D97706] text-[#92400E] font-bold hover:bg-[#fdf6e3] rounded-[2px] text-[11px] cursor-pointer"
                            onClick={() => onRefillPaper(printer)}
                          >
                            换卷
                          </button>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onSilenceBuzzer(printer)}
                          >
                            静音
                          </button>
                        </>
                      )}
                      {printer.type === 'label' && (
                        <>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onPrintTest(printer)}
                          >
                            打标
                          </button>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onCalibrateGap(printer)}
                          >
                            标定
                          </button>
                        </>
                      )}
                      {printer.type === 'portable' && (
                        <>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onWakeDevice(printer)}
                          >
                            唤醒重试
                          </button>
                          <button
                            className="h-6 px-2 bg-white border border-[#c4c7c8]/50 hover:bg-[#f3f3f4] rounded-[2px] text-[11px] text-[#1a1c1c] cursor-pointer"
                            onClick={() => onLocateDevice(printer)}
                          >
                            寻向
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
