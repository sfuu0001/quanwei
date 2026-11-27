import { useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({ src, alt, className = '', fallbackLabel }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    // 占位图：只保留尺寸类，过滤 img 专属样式（mix-blend/brightness 会洗淡占位）
    const sizeClasses = className
      .split(/\s+/)
      .filter((c) => /^(w-|h-|min-|max-|rounded-|shrink|grow|basis)/.test(c))
      .join(' ');
    return (
      <div
        role="img"
        aria-label={alt || '暂无图片'}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-obs-surface to-obs-chip text-obs-muted select-none ${sizeClasses}`}
      >
        <span className="material-symbols-outlined text-xl opacity-70" aria-hidden="true">
          image
        </span>
        {fallbackLabel && (
          <span className="text-[10px] font-medium mt-0.5 px-1 truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
