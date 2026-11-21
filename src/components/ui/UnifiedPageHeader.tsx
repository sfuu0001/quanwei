import React from 'react';
import { ArrowLeft, Bell, BellOff, RefreshCw } from 'lucide-react';

export interface UnifiedPageHeaderProps {
  title: string;
  /** 返回按钮点击回调 */
  onBack?: () => void;
  backLabel?: string;
  /** 标题旁状态圆点：online = 翠绿高亮，offline = 灰色离线 */
  statusTone?: 'online' | 'offline';
  statusTitle?: string;
  /** 右侧工具栏 第 1 颗：主联动/控制台按钮（默认翠绿高亮态） */
  primaryActive?: boolean;
  onPrimaryClick?: () => void;
  primaryTitle?: string;
  /** 右侧工具栏 第 2 颗：刷新/同步按钮 */
  isRefreshing?: boolean;
  onRefreshClick?: () => void;
  refreshTitle?: string;
  /** 右侧工具栏 第 3 颗：通知开关按钮 */
  notificationOn?: boolean;
  onNotificationClick?: () => void;
  notificationTitle?: string;
  /** 可选吸顶定位类名 */
  stickyClassName?: string;
  /** 右侧刷新/保存按钮的未保存提醒角标 */
  refreshBadge?: boolean;
  /** 标题旁交互式等级徽章插槽 */
  titleBadge?: React.ReactNode;
}

/**
 * 顶部状态感知导航栏模板（统一应用于「会员特权与黑卡中心」与「会员资料与参数控制台」）
 * 结构：[ 蓝色返回方块 ]  [ 加粗标题 + 翠绿光晕圆点 + 可选徽章 ]   [ (雷达/联动) | (刷新) | (通知) ]
 */
export const UnifiedPageHeader: React.FC<UnifiedPageHeaderProps> = ({
  title,
  onBack,
  backLabel = '返回',
  statusTone = 'online',
  statusTitle,
  primaryActive = true,
  onPrimaryClick,
  primaryTitle = '实时联动',
  isRefreshing = false,
  onRefreshClick,
  refreshTitle = '刷新同步',
  notificationOn = true,
  onNotificationClick,
  notificationTitle,
  stickyClassName = '',
  refreshBadge = false,
  titleBadge
}) => {
  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    }
  };

  return (
    <header
      data-purpose="page-header"
      className={`header-bar-enter w-full bg-card-bg/95 backdrop-blur-md border-b border-border-main px-3 h-14 ${stickyClassName}`}
    >
      <div className="w-full max-w-5xl mx-auto h-full flex items-center justify-between gap-2">
        {/* 左侧：返回按钮 + 标题 + 状态指示 + 可选等级徽章
            返回键统一采用「消息」页模板：32×32 / 3px 圆角 / 白底 + #D3D1CB 边框 / #006494 图标 */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleBack}
            aria-label={backLabel}
            title={backLabel}
            className="w-8 h-8 rounded-[3px] bg-white border border-[#D3D1CB] text-[#006494] hover:bg-slate-100 active:scale-95 transition-colors shadow-xs flex items-center justify-center shrink-0 cursor-pointer group"
          >
            <ArrowLeft
              className="w-[18px] h-[18px] transition-transform group-hover:-translate-x-0.5"
              strokeWidth={2.1}
            />
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            {/* 【2026-11-21】标题改为可压缩：原先 whitespace-nowrap + shrink-0 会把右侧
                徽章顶到工具栏上（360 宽实测重叠 16px）。现在窄屏优先省略标题。 */}
            <h1 className="text-[16px] font-bold tracking-tight text-text-prominent leading-none whitespace-nowrap truncate min-w-0">
              {title}
            </h1>
            <span
              title={statusTitle || (statusTone === 'online' ? '服务在线' : '离线 / 访客态')}
              aria-label={statusTitle || (statusTone === 'online' ? '服务在线' : '离线 / 访客态')}
              className={`w-2 h-2 rounded-full shrink-0 ${
                statusTone === 'online' ? 'bg-emerald-500' : 'bg-neutral-400'
              }`}
            />
            {titleBadge && <div className="min-w-0 shrink-0">{titleBadge}</div>}
          </div>
        </div>

        {/* 右侧工具栏：与左侧返回键同一套令牌（32×32 / 3px 圆角 / 白底 + #D3D1CB 边框），
            原先是一个圆角药丸容器 + 40px 内嵌按钮，与另外三个页面的方角语言不统一 */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Slot 1: 同心雷达 / 实时联动按钮 */}
          <button
            type="button"
            onClick={onPrimaryClick}
            aria-label={primaryTitle}
            title={primaryTitle}
            aria-pressed={primaryActive}
            className={`w-8 h-8 rounded-[3px] border shadow-xs flex items-center justify-center active:scale-95 transition-colors cursor-pointer ${
              primaryActive
                ? 'bg-dark-container border-dark-container text-white'
                : 'bg-card-bg border-border-main text-text-muted hover:bg-page-bg'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className={`w-[17px] h-[17px] ${primaryActive ? 'radar-sweep-active' : ''}`}
              aria-hidden="true"
            >
              <path
                d="M12 4.2a7.8 7.8 0 0 1 7.62 6.1"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M12 19.8a7.8 7.8 0 0 1-7.62-6.1"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M6.45 6.5A7.8 7.8 0 0 1 12 4.2"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M17.55 17.5A7.8 7.8 0 0 1 12 19.8"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="4.1" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="12" cy="12" r="1.45" fill="currentColor" />
              <circle cx="12" cy="4.2" r="1.65" fill="currentColor" />
              <circle cx="12" cy="19.8" r="1.65" fill="currentColor" />
            </svg>
          </button>

          {/* Slot 2: 刷新 / 同步按钮 */}
          <button
            type="button"
            onClick={onRefreshClick}
            disabled={isRefreshing}
            aria-label={refreshTitle}
            title={refreshTitle}
            className="relative w-8 h-8 rounded-[3px] bg-white border border-[#D3D1CB] text-[#1e293b] hover:bg-gray-50 shadow-xs flex items-center justify-center active:scale-95 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-600' : ''}`}
              strokeWidth={2}
            />
            {refreshBadge && !isRefreshing && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white"
              />
            )}
          </button>

          {/* Slot 3: 通知铃铛按钮 */}
          <button
            type="button"
            onClick={onNotificationClick}
            aria-label={notificationTitle || (notificationOn ? '关闭通知' : '开启通知')}
            title={
              notificationTitle ||
              (notificationOn ? '通知已开启（点击关闭）' : '通知已关闭（点击开启）')
            }
            className="relative w-8 h-8 rounded-[3px] bg-white border border-[#D3D1CB] text-[#1e293b] hover:bg-gray-50 shadow-xs flex items-center justify-center active:scale-95 transition-colors cursor-pointer"
          >
            {notificationOn ? (
              <Bell className="w-4 h-4" strokeWidth={2} />
            ) : (
              <BellOff className="w-4 h-4 text-neutral-400" strokeWidth={2} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
