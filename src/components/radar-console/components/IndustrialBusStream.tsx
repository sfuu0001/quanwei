import React from 'react';
import { TelemetryLog } from '../types/radar';

interface IndustrialBusStreamProps {
  logs: TelemetryLog[];
  onClearLogs: () => void;
  isStreaming: boolean;
  onToggleStream: () => void;
  bufferSizeText?: string;
}

export const IndustrialBusStream: React.FC<IndustrialBusStreamProps> = ({
  logs,
  onClearLogs,
  isStreaming,
  onToggleStream,
  bufferSizeText = '2.8KB / 64KB',
}) => {
  return (
    <section className="w-full glass-card rounded-[6px] overflow-hidden mb-6">
      {/* Header (Frosted Glass) */}
      <div className="px-4 py-3 bg-white/70 backdrop-blur-xl border-b border-[#e2e8f0]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="font-bold text-[13.5px] text-[#0f172a]">
            工业总线协议与仲裁指令审计流水
          </h2>
          <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[11.5px] text-[#006494] font-semibold">
            CAN 2.0B · 115200 BAUD
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono tabular-nums text-[11.5px] text-[#475569]">
          <button
            onClick={onToggleStream}
            type="button"
            className="h-7 px-2.5 rounded-[3.5px] bg-white/75 backdrop-blur-md border border-[#cbd5e1]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex items-center gap-1.5 hover:text-[#0f172a] hover:bg-white transition cursor-pointer whitespace-nowrap"
            title="暂停或继续实时总线流"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isStreaming ? 'bg-[#16a34a]' : 'bg-[#d97706]'
              }`}
            ></span>
            <span>缓存区: {bufferSizeText}</span>
          </button>
          <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
          <button
            onClick={onClearLogs}
            className="h-7 glass-btn px-2.5 rounded-[3.5px] text-[11.5px] leading-none inline-flex items-center cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]"
            type="button"
          >
            清空日志流
          </button>
        </div>
      </div>

      {/* Telemetry Log Body (Frosted Glass Container) */}
      <div className="px-4 py-2 bg-[#ffffff] font-mono tabular-nums text-[12px] leading-relaxed flex flex-col divide-y divide-[#e2e8f0]/75 max-h-52 overflow-y-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
        {logs.length === 0 ? (
          <div className="text-[#64748b] py-6 text-center">
            日志缓存已清空，正在监听新的车载总线与仲裁指令帧...
          </div>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className={`flex items-center justify-between py-1.5 px-2 rounded-[3px] hover:bg-white/65 transition-colors ${
                log.isError ? 'text-[#dc2626]' : 'text-[#1e293b]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-3">
                <span className="text-[#64748b] shrink-0">{log.timestamp}</span>
                <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                <span
                  className={`text-[11.5px] shrink-0 font-semibold ${
                    log.isError ? 'text-[#dc2626]' : 'text-[#006494]'
                  }`}
                >
                  {log.tag}
                </span>
                <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                <span
                  className={`truncate ${
                    log.isError ? 'text-[#dc2626] font-semibold' : 'text-[#1e293b]'
                  }`}
                >
                  {log.message}
                </span>
              </div>

              <span
                className={`font-semibold shrink-0 text-[11.5px] ${
                  log.isError ? 'text-[#dc2626]' : 'text-[#006494]'
                }`}
              >
                {log.status}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
};
