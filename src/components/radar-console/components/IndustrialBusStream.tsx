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
      <div className="px-4 py-3 bg-white/70 backdrop-blur-xl border-b border-[#e2e2df]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="font-bold text-[13.5px] text-[#111827]">
            工业总线协议与仲裁指令审计流水
          </h2>
          <span className="text-[#d3d1cb]" aria-hidden="true">·</span>
          <span className="tabular-nums text-[11.5px] text-[#3f4a5b] font-semibold">
            CAN 2.0B · 115200 BAUD
          </span>
        </div>

        <div className="flex items-center gap-3 tabular-nums text-[11.5px] text-[#5a5854]">
          <button
            onClick={onToggleStream}
            type="button"
            className="h-7 px-2.5 rounded-[3.5px] bg-white/75 backdrop-blur-md border border-[#d3d1cb]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex items-center gap-1.5 hover:text-[#111827] hover:bg-white transition cursor-pointer whitespace-nowrap"
            title="暂停或继续实时总线流"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isStreaming ? 'bg-[#2b593f]' : 'bg-[#c26d00]'
              }`}
            ></span>
            <span>缓存区: {bufferSizeText}</span>
          </button>
          <span className="text-[#d3d1cb]" aria-hidden="true">·</span>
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
      <div className="px-4 py-2 bg-[#ffffff] tabular-nums text-[12px] leading-relaxed flex flex-col divide-y divide-[#e2e2df]/75 max-h-52 overflow-y-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
        {logs.length === 0 ? (
          <div className="text-[#71767b] py-6 text-center">
            日志缓存已清空，正在监听新的车载总线与仲裁指令帧...
          </div>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className={`flex items-center justify-between py-1.5 px-2 rounded-[3px] hover:bg-white/65 transition-colors ${
                log.isError ? 'text-[#a01616]' : 'text-[#1a1a17]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-3">
                <span className="text-[#71767b] shrink-0">{log.timestamp}</span>
                <span className="text-[#d3d1cb]" aria-hidden="true">·</span>
                <span
                  className={`text-[11.5px] shrink-0 font-semibold ${
                    log.isError ? 'text-[#a01616]' : 'text-[#3f4a5b]'
                  }`}
                >
                  {log.tag}
                </span>
                <span className="text-[#d3d1cb]" aria-hidden="true">·</span>
                <span
                  className={`truncate ${
                    log.isError ? 'text-[#a01616] font-semibold' : 'text-[#1a1a17]'
                  }`}
                >
                  {log.message}
                </span>
              </div>

              <span
                className={`font-semibold shrink-0 text-[11.5px] ${
                  log.isError ? 'text-[#a01616]' : 'text-[#3f4a5b]'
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
