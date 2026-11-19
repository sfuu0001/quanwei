/**
 * CCTV 机位抬头 HUD (Chrome HUD) — 2026-10-01 自 TablePlaybackSimulator 拆分
 * ---------------------------------------------------------------------------
 * 拆分理由（P3）：原 TablePlaybackSimulator 单文件 880 行，HUD/手机舱/屏幕页面全挤在一处。
 * 先把**自包含的顶部 HUD 层**独立出来（依赖仅 8 个 props），并顺手完成令牌化
 * （该文件此前被排除在命名色迁移之外，因为其内部大量浅色属于"顾客端镜面"）。
 * 注意：手机屏内部的浅色界面属刻意还原顾客端外观，**不在拆分范围内**。
 */
import { Sparkles, Radio, Handshake } from 'lucide-react';

export interface CctvChromeHudProps {
  isAssisting: boolean;
  isRequesting: boolean;
  assistCountdown: number;
  frameIndex: number;
  totalFrames: number;
  onStartAssist: () => void;
  onCancelAssist: () => void;
  onHandOffAndFinish: () => void;
}

export function CctvChromeHud({
  isAssisting,
  isRequesting,
  assistCountdown,
  frameIndex,
  totalFrames,
  onStartAssist,
  onCancelAssist,
  onHandOffAndFinish
}: CctvChromeHudProps) {
  return (
    <div className="shrink-0 h-10 px-2 sm:px-4 bg-cctv-surface-1 border-b border-cctv-line-3 flex items-center justify-between gap-2 text-xs text-cctv-ink-2 z-10">
      {/* 左：机位标识 —— 窄屏下允许收缩截断（原实现无 min-w-0，长标题把右侧按键挤出可视区） */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2 h-2 rounded-full bg-cctv-ok animate-pulse shrink-0" aria-hidden="true" />
        <span className="font-bold text-cctv-ink-1 truncate">2. CCTV 用户端前置操作镜面监视台</span>
        <span className="hidden lg:inline text-[10px] px-1.5 py-0.2 rounded bg-cctv-surface-5 text-cctv-ink-3 border border-cctv-line-2 shrink-0">
          iPhone 15 Pro Max · 430×932 视口沙盒
        </span>
      </div>

      {/* 右：协助主控按键群 —— 永不收缩（操作确认性的关键按钮必须始终可点） */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* 远程协助主控按键群 */}
        {isAssisting ? (
          <div className="flex items-center gap-2">
            <span className="h-7 px-2 sm:px-2.5 rounded-full bg-cctv-ok/20 text-cctv-ok border border-cctv-ok/50 text-xs font-bold flex items-center gap-1.5 animate-pulse shrink-0">
              <span className="w-2 h-2 rounded-full bg-cctv-ok" aria-hidden="true" />
              <span className="hidden sm:inline">远程协助中 (食客已授权)</span>
              <span className="sm:hidden">协助中</span>
            </span>
            <button
              type="button"
              onClick={onHandOffAndFinish}
              aria-label="菜品已配齐，提醒食客付款"
              className="h-7 px-2 sm:px-2.5 rounded-lg bg-cctv-ok hover:bg-cctv-ok/85 text-cctv-ink-max text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-xs shrink-0"
              title="已协助配齐菜品，交还客户手机端进行最终支付"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">菜品已配齐 · 提醒付款</span>
              <span className="md:hidden">提醒付款</span>
            </button>
            <button
              type="button"
              onClick={onCancelAssist}
              aria-label="结束远程协助"
              className="h-7 px-2 rounded-lg bg-cctv-surface-5 hover:bg-cctv-surface-4 text-cctv-ink-2 hover:text-cctv-ink-max text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              结束协助
            </button>
          </div>
        ) : isRequesting ? (
          <div className="flex items-center gap-2">
            <span className="h-7 px-2 sm:px-2.5 rounded-full bg-cctv-warn/20 text-cctv-warn border border-cctv-warn/50 text-xs font-bold flex items-center gap-1.5 shrink-0">
              <Radio className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
              <span>等待授权 ({assistCountdown}s)</span>
            </span>
            <button
              type="button"
              onClick={onCancelAssist}
              aria-label="取消远程协助呼叫"
              className="h-7 px-2 rounded-lg bg-cctv-surface-5 hover:bg-cctv-surface-4 text-cctv-ink-2 text-xs font-semibold cursor-pointer shrink-0"
            >
              取消呼叫
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartAssist}
            aria-label="向在座食客发起远程协助点餐申请"
            className="h-7 px-2 sm:px-2.5 bg-cctv-surface-1 hover:bg-cctv-surface-5 text-cctv-ink-1 hover:text-cctv-ink-max border border-cctv-line-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs shrink-0"
            title="向当前在座食客手机发起远程协助点餐申请"
          >
            <Handshake className="w-3.5 h-3.5 text-cctv-ok" aria-hidden="true" />
            <span className="hidden sm:inline">申请远程协助点餐</span>
            <span className="sm:hidden">协助点餐</span>
          </button>
        )}

        <div className="hidden xl:flex text-[11px] text-cctv-ink-3 items-center gap-1.5">
          <span className="text-cctv-ink-4">机位:</span>
          <span className="text-cctv-ink-1 font-bold">CLIENT_FRONT_MIRROR</span>
        </div>
        <div className="text-[11px] px-1.5 sm:px-2 py-0.5 rounded bg-cctv-surface-1 border border-cctv-line-2/80 font-bold text-cctv-signal shrink-0 tabular-nums whitespace-nowrap">
          FRAME {String(frameIndex + 1).padStart(2, '0')} / {String(totalFrames).padStart(2, '0')}
        </div>
      </div>
    </div>
  );
}
