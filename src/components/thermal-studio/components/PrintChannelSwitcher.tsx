/**
 * 出单通道手动切换器 (Print Channel Switcher) — 2026-10-01
 * ---------------------------------------------------------------------------
 * 设计器工具条上的显式通道选择器：
 *   · 四档：自动 / RAW 点阵 / GDI 图片 / 文字排版
 *   · 全局生效：设计器出票 + 客户点单自动出单共用同一偏好（localStorage 持久化）
 *   · 实时桥端能力：在线状态、桥版本、是否支持 image-raw（旧桥会自动降级提示）
 * 零影响：仅新增控件与偏好读写，不改动任何既有通道逻辑。
 */
import { useEffect, useState } from 'react';
import {
  PRINT_CHANNEL_META,
  getPrintChannelPref,
  setPrintChannelPref,
  onPrintChannelChanged,
  type PrintChannelPref,
} from '../../../utils/printChannelPreference';
import { probeBridgeCapabilities } from '../../../utils/localPrintBridge';

interface BridgeCapState {
  online: boolean;
  version?: string;
  supportsRaw: boolean;
  probing: boolean;
}

const BRIDGE_URL = 'http://127.0.0.1:17778';

export function PrintChannelSwitcher() {
  const [pref, setPref] = useState<PrintChannelPref>(() => getPrintChannelPref());
  const [cap, setCap] = useState<BridgeCapState>({ online: false, supportsRaw: false, probing: true });

  useEffect(() => onPrintChannelChanged((p) => setPref(p)), []);

  const probe = async () => {
    setCap((c) => ({ ...c, probing: true }));
    try {
      const res = await fetch(`${BRIDGE_URL}/api/status`);
      const data = await res.json();
      const caps: string[] = Array.isArray(data?.capabilities) ? data.capabilities : [];
      setCap({
        online: !!data?.online,
        version: data?.version,
        supportsRaw: caps.includes('image-raw'),
        probing: false,
      });
    } catch {
      setCap({ online: false, supportsRaw: false, probing: false });
    }
  };

  useEffect(() => {
    probe();
    const t = setInterval(probe, 20000);
    return () => clearInterval(t);
  }, []);

  const active = PRINT_CHANNEL_META.find((m) => m.id === pref) || PRINT_CHANNEL_META[0];
  const rawBlocked = (pref === 'raw' || pref === 'auto') && cap.online && !cap.supportsRaw;

  return (
    <div className="inline-flex items-center gap-2 flex-wrap">
      <span className="inline-flex items-center gap-1 shrink-0">
        <span className="material-symbols-outlined text-[14px] text-[#3f4a5b]">alt_route</span>
        <span className="font-semibold text-[#5a5854]">出单通道</span>
      </span>

      {/* 分档切换 */}
      <div className="inline-flex p-[3px] bg-[#e3e0d6] rounded-[4px] shrink-0" role="group" aria-label="出单通道选择">
        {PRINT_CHANNEL_META.map((m) => {
          const isActive = pref === m.id;
          return (
            <button
              key={m.id}
              type="button"
              title={m.desc}
              aria-pressed={isActive}
              onClick={() => setPrintChannelPref(m.id)}
              className={`h-[22px] px-2.5 rounded-[3px] text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isActive
                  ? 'bg-[#3f4a5b] text-white'
                  : 'text-[#5c5f5f] hover:bg-[#f2f0e9]'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* 桥端能力状态 */}
      <span
        className={`inline-flex items-center gap-1 px-1.5 h-[22px] rounded-[4px] text-[10px] tabular-nums whitespace-nowrap border shrink-0 ${
          cap.probing
            ? 'bg-white border-[#d5d0c3] text-[#747878]'
            : cap.online
            ? cap.supportsRaw
              ? 'bg-[#e7f2ea] border-[#b9d8c4] text-[#2b593f]'
              : 'bg-[#fdf3e3] border-[#e8d3ac] text-[#8a5a00]'
            : 'bg-[#fbeaea] border-[#e8b9b9] text-[#ba1a1a]'
        }`}
        title={
          cap.probing
            ? '正在探测打印桥能力…'
            : cap.online
            ? `打印桥在线 v${cap.version || '?'} · ${cap.supportsRaw ? '支持 RAW 点阵直发' : '不支持 image-raw（需 v1.1.0+，将自动降级）'}`
            : '打印桥离线：出单将静默降级，请启动 PrintBridge'
        }
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            cap.probing ? 'bg-[#b9b3a5]' : cap.online ? (cap.supportsRaw ? 'bg-[#2b593f]' : 'bg-[#d9730d]') : 'bg-[#ba1a1a]'
          }`}
        />
        {cap.probing
          ? '探测中…'
          : cap.online
          ? `桥 v${cap.version || '?'}${cap.supportsRaw ? ' · RAW 可用' : ' · 无 RAW'}`
          : '桥离线'}
      </span>

      {/* 预警提示（仅在需要时出现） */}
      {rawBlocked && (
        <span className="text-[10px] font-semibold text-[#8a5a00] whitespace-nowrap">
          ⚠ 当前桥不支持 RAW，出单将自动降级为文字通道
        </span>
      )}
      {pref === 'gdi' && (
        <span className="text-[10px] font-semibold text-[#8a5a00] whitespace-nowrap">
          ⚠ 本机驱动在 GDI 图片通道存在缩放缺陷，仅建议排障对比时使用
        </span>
      )}
      <span className="text-[10px] text-[#9a9c9c] whitespace-nowrap">当前：{active.label}</span>
    </div>
  );
}
