import React from 'react';

export type PullRefreshStatus = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done';

interface PullToRefreshTrayProps {
  pullY: number;
  threshold: number;
  status: PullRefreshStatus;
  lastSyncedLabel?: string;
}

export const PullToRefreshTray: React.FC<PullToRefreshTrayProps> = ({
  pullY,
  threshold,
  status,
  lastSyncedLabel,
}) => {
  const active = status !== 'idle' || pullY > 2;
  const ratio = Math.min(1, Math.max(0, pullY / threshold));
  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    status === 'refreshing' || status === 'done'
      ? 0
      : circumference * (1 - ratio * 0.92);

  const label =
    status === 'done'
      ? '已同步最新会员档案'
      : status === 'refreshing'
        ? '正在刷新云端数据...'
        : status === 'ready'
          ? '松手立即刷新'
          : '继续下拉刷新';

  const subHint =
    status === 'done'
      ? '数据已校验'
      : status === 'refreshing'
        ? '同步中'
        : status === 'ready'
          ? '已就绪'
          : `${Math.round(ratio * 100)}%`;

  const trayOpacity =
    status === 'refreshing' || status === 'done'
      ? 1
      : Math.min(1, Math.max(0, (pullY - 4) / 30));

  const trayTranslateY =
    status === 'refreshing' || status === 'done'
      ? 0
      : Math.min(0, -14 + ratio * 14);

  const trayScale =
    status === 'refreshing' || status === 'done'
      ? 1
      : 0.92 + ratio * 0.08;

  return (
    <div
      id="pull-refresh-tray"
      aria-live="polite"
      aria-hidden={!active}
      style={{
        height: `${Math.max(0, Math.round(pullY))}px`,
        opacity: trayOpacity,
      }}
      className={`pointer-events-none absolute top-0 inset-x-0 z-10 flex items-center justify-center overflow-hidden ${
        status === 'idle' || status === 'refreshing' || status === 'done'
          ? 'transition-[height,opacity] duration-240 ease-[var(--ease-spring)]'
          : ''
      }`}
    >
      <div
        style={{
          transform: `translate3d(0, ${trayTranslateY.toFixed(1)}px, 0) scale(${trayScale.toFixed(3)})`,
        }}
        className={`flex items-center gap-sm px-md py-1.5 rounded-full border shadow-xs transition-colors duration-150 ${
          status === 'ready' || status === 'done'
            ? 'bg-verified-green-bg/95 border-verified-green-line text-verified-green backdrop-blur-md'
            : status === 'refreshing'
              ? 'bg-card/95 border-line text-ink backdrop-blur-md'
              : 'bg-card/85 border-line/80 text-ink-secondary backdrop-blur-md'
        }`}
      >
        <div className="relative w-6 h-6 flex items-center justify-center shrink-0">
          {status === 'refreshing' ? (
            <svg
              className="w-6 h-6 anim-spin-smooth text-verified-green"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="12"
                cy="12"
                r={radius}
                stroke="currentColor"
                strokeOpacity="0.18"
                strokeWidth="2.2"
              />
              <path
                d="M12 2a10 10 0 0 1 9.66 7.41"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          ) : status === 'done' ? (
            <div className="anim-pop-feedback w-5 h-5 rounded-full bg-verified-green text-light-on-secondary flex items-center justify-center">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                check
              </span>
            </div>
          ) : (
            <>
              <svg
                className="w-6 h-6 -rotate-90"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r={radius}
                  stroke="currentColor"
                  strokeOpacity="0.16"
                  strokeWidth="2"
                />
                <circle
                  cx="12"
                  cy="12"
                  r={radius}
                  stroke={status === 'ready' ? 'var(--color-live-dot, #12a35f)' : 'currentColor'}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke] duration-150"
                />
              </svg>
              <span
                aria-hidden="true"
                style={{
                  transform: `rotate(${status === 'ready' ? 180 : Math.round(ratio * 150)}deg)`,
                }}
                className={`material-symbols-outlined absolute text-[13px] transition-transform duration-150 ${
                  status === 'ready' ? 'text-verified-green' : 'text-ink-secondary'
                }`}
              >
                arrow_downward
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-xs whitespace-nowrap">
          <span className="font-body text-label-md font-semibold">{label}</span>
          <span aria-hidden="true" className="text-muted/60 text-[10px]">
            ·
          </span>
          <span className="font-body text-mono-xs tabular-nums opacity-80">
            {status === 'pulling' && lastSyncedLabel && ratio < 0.2 ? lastSyncedLabel : subHint}
          </span>
        </div>
      </div>
    </div>
  );
};
