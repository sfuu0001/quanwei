import React, { useState, useEffect } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isAudioEnabled, setAudioEnabled } from '../utils/audio';
import { SplitText } from './SplitText';

interface HeaderProps {
  onlineCount: number;
  totalCount: number;
  onRefresh: () => void | Promise<void>;
}

export const Header: React.FC<HeaderProps> = ({
  onlineCount,
  totalCount,
  onRefresh,
}) => {
  // 会话运行时长：原先从写死的 382h 起算并自称「设备系统连续运行时间」，属伪造数值；
  // 现改为真实的本控制台会话时长（挂载起计），标签同步改为如实描述。
  const [uptimeSeconds, setUptimeSeconds] = useState(0);
  const [audioMuted, setAudioMuted] = useState(!isAudioEnabled());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setUptimeSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // 原实现把 onRefresh 声明后直接丢弃，导致「全网测通」在 UI 上完全无入口；
  // 现补上真实的探测按钮。
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const formatUptime = (totalSecs: number) => {
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    return `${hours}h ${mins}m ${secs}s`;
  };

  const toggleSound = () => {
    const nextState = !audioMuted;
    setAudioMuted(nextState);
    setAudioEnabled(!nextState);
  };

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-[#d3d1cb]/40 gap-3">
      {/* Brand & Subtitle */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-[3px] bg-[#3f4a5b] flex items-center justify-center text-white shadow-sm shrink-0">
          <span className="material-symbols-outlined text-[20px]">router</span>
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-['Space_Grotesk'] text-[18px] sm:text-[20px] font-bold text-[#111827] tracking-tight">
              <SplitText
                text="URBAN RADAR 档口打印集群配对连接与硬件管理中枢"
                delay={22}
                initialDelay={60}
              />
            </h1>
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#cbe6ff] text-[#001e30] text-[10px] font-bold">
              V3.4-PROD
            </span>
          </div>
          <p className="text-[12px] text-[#5a5854] mt-0.5">
            <SplitText
              text="CAN-BUS / TCP-IP 9100 / BLE 5.2 低延迟硬件调度中枢 · 实时心跳监控"
              delay={14}
              initialDelay={260}
              splitBy="chars"
            />
          </p>
        </div>
      </div>

      {/* Hardware Health & Telemetry Indicators */}
      <div className="flex items-center gap-3 text-[11px] text-[#5a5854] shrink-0">
        <button
          onClick={toggleSound}
          type="button"
          title={audioMuted ? '点击开启硬件音频提示' : '点击静音硬件提示音'}
          className={`flex items-center gap-1 px-2 py-1 rounded-[2px] border transition-colors ${
            audioMuted
              ? 'border-[#D3D1CB] text-[#8a9096] bg-[#FCFCFB]'
              : 'border-[#3f4a5b]/30 text-[#3f4a5b] bg-[#3f4a5b]/5'
          }`}
        >
          {audioMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          <span>{audioMuted ? '提示静音' : '音频在线'}</span>
        </button>

        <button
          onClick={handleRefresh}
          type="button"
          disabled={refreshing}
          title="对全网档口与本机打印桥执行一次真实可达性探测"
          className={`flex items-center gap-1 px-2 py-1 rounded-[2px] border transition-colors cursor-pointer ${
            refreshing
              ? 'border-[#D3D1CB] text-[#8a9096] bg-[#FCFCFB]'
              : 'border-[#3f4a5b]/30 text-[#3f4a5b] bg-[#3f4a5b]/5 hover:bg-[#3f4a5b]/10'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[13px] ${refreshing ? 'animate-spin' : ''}`}
          >
            refresh
          </span>
          <span>{refreshing ? '探测中' : '测通全网'}</span>
        </button>

        {/* 真实健康度：由真实在线台数派生。原先为写死的 "SYSTEM HEALTHY"，
            与 onlineCount 完全脱钩（0 台在线时也显示健康）。 */}
        {totalCount === 0 ? (
          <span className="flex items-center gap-1.5 font-semibold text-[#5f6368]">
            <span className="w-2 h-2 rounded-full bg-[#d3d1cb]" />
            未配置档口
          </span>
        ) : onlineCount === totalCount ? (
          <span className="flex items-center gap-1.5 font-semibold text-[#2b593f]">
            <span className="relative flex h-2 w-2">
              <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#2b593f] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#2b593f]"></span>
            </span>
            ALL NODES ONLINE
          </span>
        ) : (
          <span className="flex items-center gap-1.5 font-semibold text-[#B45309]">
            <span className="w-2 h-2 rounded-full bg-[#c26d00] anim-pulse-badge" />
            {totalCount - onlineCount} NODE{totalCount - onlineCount > 1 ? 'S' : ''} DOWN
          </span>
        )}

        <span className="text-[#d3d1cb]">|</span>

        <span className="tabular-nums" title="本控制台会话运行时长（从页面挂载起计）">
          SESSION_UPTIME: {formatUptime(uptimeSeconds)}
        </span>

        <span className="text-[#d3d1cb]">|</span>

        <span className="hidden lg:inline text-[#3f4a5b] font-semibold">
          {onlineCount}/{totalCount} ONLINE
        </span>
      </div>
    </div>
  );
};
