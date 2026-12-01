import React from 'react';

interface SpinnerIconProps {
  className?: string;
}

export const SpinnerIcon: React.FC<SpinnerIconProps> = ({ className = 'text-sm' }) => (
  <span
    className={`material-symbols-outlined anim-spin-smooth inline-block ${className}`}
    aria-hidden="true"
  >
    progress_activity
  </span>
);

interface CollapsePanelProps {
  open: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}

export const CollapsePanel: React.FC<CollapsePanelProps> = ({
  open,
  id,
  className = '',
  children,
}) => (
  <div id={id} data-open={open} aria-hidden={!open} className={`collapse-grid ${className}`}>
    <div className="collapse-inner">{children}</div>
  </div>
);

export const SubpageSkeleton: React.FC = () => (
  <div className="anim-enter flex flex-col gap-sm" aria-busy="true" aria-label="页面加载中">
    <div className="bg-obsidian-dark rounded-md p-md flex flex-col gap-sm">
      <div className="flex items-center justify-between">
        <div className="anim-skeleton-dark h-3 w-20 rounded-xs" />
        <div className="anim-skeleton-dark h-4 w-14 rounded-full" />
      </div>
      <div className="anim-skeleton-dark h-7 w-36 rounded-xs" />
      <div className="anim-skeleton-dark h-3 w-48 rounded-xs" />
    </div>

    <div className="bg-card border border-line rounded-md p-md flex flex-col gap-sm">
      <div className="flex items-center justify-between">
        <div className="anim-skeleton h-4 w-28 rounded-xs" />
        <div className="anim-skeleton h-4 w-16 rounded-xs" />
      </div>
      <div className="anim-skeleton h-9 w-full rounded-xs" />
      <div className="anim-skeleton h-9 w-full rounded-xs" />
    </div>

    <div className="bg-card border border-line rounded-md p-md flex flex-col gap-sm">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-md py-xs border-b border-line-subtle last:border-b-0"
        >
          <div className="flex items-center gap-sm flex-1">
            <div className="anim-skeleton w-8 h-8 rounded shrink-0" />
            <div className="flex flex-col gap-xs flex-1">
              <div className="anim-skeleton h-3.5 w-24 rounded-xs" />
              <div className="anim-skeleton h-3 w-36 rounded-xs" />
            </div>
          </div>
          <div className="anim-skeleton h-5 w-12 rounded-xs shrink-0" />
        </div>
      ))}
    </div>
  </div>
);
