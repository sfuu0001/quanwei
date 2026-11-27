import React, { useState, useRef, useEffect } from 'react';
import { TelemetryLog } from '../types';
import { SplitText } from './SplitText';

interface TelemetryConsoleProps {
  logs: TelemetryLog[];
  onClearLogs: () => void;
  onCopyLogs: () => void;
}

export const TelemetryConsole: React.FC<TelemetryConsoleProps> = ({
  logs,
  onClearLogs,
  onCopyLogs,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll && scrollRef.current && isExpanded) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, autoScroll, isExpanded]);

  return (
    <div className="bg-white border border-[#c4c7c8]/40 rounded-[3px] shadow-sm overflow-hidden text-[11px]">
      {/* Drawer Top Bar */}
      <div className="px-3 py-2 bg-[#f3f3f4] border-b border-[#c4c7c8]/30 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#006494] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#006494]"></span>
          </span>
          <span className="text-[12px] font-bold text-[#1a1c1c] tracking-wider">
            <SplitText
              text="INDUSTRIAL ESC/POS · TSPL BUS STREAM // 工业协议实时探针流水"
              delay={12}
              initialDelay={350}
            />
          </span>
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#e8e8e8] text-[#444748] text-[10px]">
            9600-115200 BAUD AUTO
          </span>
          <span className="text-[10px] text-[#8A9096] hidden md:inline">
            ({logs.length} 条报文)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`h-6 px-2 text-[11px] rounded-[2px] border transition-colors cursor-pointer ${
              autoScroll
                ? 'bg-[#cbe6ff] border-[#006494]/30 text-[#001e30] font-semibold'
                : 'bg-white border-[#c4c7c8]/50 text-[#444748] hover:bg-[#f3f3f4]'
            }`}
            title="新报文自动滚动到底部"
            type="button"
          >
            {autoScroll ? '滚屏锁定' : '自由浏览'}
          </button>

          <button
            className="h-6 px-2 text-[11px] text-[#444748] hover:text-[#1a1c1c] border border-[#c4c7c8]/50 rounded-[2px] hover:bg-white transition-colors cursor-pointer"
            onClick={onCopyLogs}
            type="button"
          >
            复制
          </button>

          <button
            className="h-6 px-2 text-[11px] text-[#444748] hover:text-[#1a1c1c] border border-[#c4c7c8]/50 rounded-[2px] hover:bg-white transition-colors cursor-pointer"
            onClick={onClearLogs}
            type="button"
          >
            清屏
          </button>

          <button
            className="h-6 px-2 text-[11px] text-[#444748] hover:text-[#1a1c1c] border border-[#c4c7c8]/50 rounded-[2px] hover:bg-white flex items-center gap-1 transition-colors cursor-pointer"
            onClick={() => setIsExpanded(!isExpanded)}
            type="button"
          >
            <span className="material-symbols-outlined text-[14px]">
              {isExpanded ? 'expand_less' : 'expand_more'}
            </span>
            {isExpanded ? '收起面板' : '展开面板'}
          </button>
        </div>
      </div>

      {/* Terminal View */}
      {isExpanded && (
        <div
          ref={scrollRef}
          className="p-3 bg-[#1e2022] text-[#d4d4d4] h-36 overflow-y-auto space-y-1 leading-relaxed selection:bg-[#006494] selection:text-white"
        >
          {logs.map((log) => (
            <div key={log.id} className="flex gap-2 items-baseline text-[11px] hover:bg-white/5 py-0.5 px-1 rounded-[1px]">
              <span className="text-[#757a82] shrink-0">{log.timestamp}</span>
              <span className={`font-semibold shrink-0 ${log.tagColor}`}>
                [{log.tag}]
              </span>
              <span className="text-[#E2E2E2] break-all">{log.message}</span>
            </div>
          ))}
          {logs.length === 0 && (
            <div className="text-[#757a82] text-[11px]">
              [SYSTEM] Telemetry buffer initialized. Waiting for printer event frames...
            </div>
          )}
        </div>
      )}
    </div>
  );
};
