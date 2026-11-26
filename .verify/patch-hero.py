import io

p = 'src/components/DishMediaCarousel.tsx'
s = io.open(p, encoding='utf-8').read()
log = []


def rep(a, b, label):
    global s
    if a in s:
        s = s.replace(a, b, 1)
        log.append('OK  ' + label)
    else:
        log.append('MISS ' + label)


# 1) 引入 portal / X 图标 / useState 已有
rep(
    "import React, { useEffect, useRef, useState } from 'react';",
    "import React, { useEffect, useRef, useState } from 'react';\nimport { createPortal } from 'react-dom';",
    'import createPortal',
)
rep(
    "import { ChevronLeft, ChevronRight, Play } from 'lucide-react';",
    "import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';",
    'import X',
)

# 2) 新增：放大查看 state + 图片加载失败态
rep(
    "  const [index, setIndex] = useState(0);\n  const [dragX, setDragX] = useState(0);",
    """  const [index, setIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  /* 2026-11-27：点击大图进入全屏查看（stack 模式专用） */
  const [zoomOpen, setZoomOpen] = useState(false);
  /* 记录加载失败的索引，失败时显示占位而不是白块 */
  const [failed, setFailed] = useState<Record<number, boolean>>({});""",
    'zoom/failed state',
)

# 3) 舞台：固定 192/224 → 按视口高度自适应；加浅底画框 + 圆角
rep(
    """            className={
              isStack
                ? 'h-48 sm:h-56 w-full shrink-0 relative flex items-center justify-center'
                : 'h-full w-full shrink-0 relative bg-black'
            }""",
    """            className={
              isStack
                ? /* 【2026-11-27】原 h-48 sm:h-56（192/224px）太矮：388px 宽的容器里竖图只能显示成
                     192×192，两侧各空 98px。改为随视口高度自适应，并铺浅画布底 + 圆角，
                     让必要的留白读作「画框」而不是空白。 */
                  'h-[min(52vh,420px)] sm:h-[min(46vh,340px)] w-full shrink-0 relative flex items-center justify-center bg-[#f6f6f4] rounded-2xl overflow-hidden'
                : 'h-full w-full shrink-0 relative bg-black'
            }""",
    'stage height + frame',
)

# 4) 图片：contain 撑满 + 可点击放大 + 失败兜底
rep(
    """              <img
                src={it.url}
                alt={it.label || alt || '菜品图'}
                className={
                  isStack
                    ? 'max-h-full w-auto object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.1)]'
                    : 'h-full w-full object-cover'
                }
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
                draggable={false}
                referrerPolicy="no-referrer"
              />""",
    """              failed[i] ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-neutral-300">
                  <ImageOff className="h-6 w-6" />
                  <span className="text-[10px]">图片加载失败</span>
                </div>
              ) : (
                <img
                  src={it.url}
                  alt={it.label || alt || '菜品图'}
                  className={
                    isStack
                      ? 'max-h-full max-w-full object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.1)] cursor-zoom-in'
                      : 'h-full w-full object-cover'
                  }
                  loading={i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onClick={() => {
                    if (!isStack) return;
                    if (draggedRef.current) return;
                    setZoomOpen(true);
                  }}
                  onError={() => setFailed((prev) => ({ ...prev, [i]: true }))}
                  title={isStack ? '点击查看大图' : undefined}
                />
              )""",
    'img zoom + fallback',
)

# 5) 计数徽标：去掉 font-mono（项目规范禁 mono），改 tabular-nums
rep(
    'className="pointer-events-none absolute right-1.5 top-1.5 z-[5] rounded-[2px] bg-black/50 px-1.5 py-0.5 text-[9px] font-mono font-bold tabular-nums text-white backdrop-blur"',
    'className="pointer-events-none absolute right-1.5 top-1.5 z-[5] rounded-[2px] bg-black/50 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur"',
    'counter no mono',
)

# 6) 全屏查看层（stack 模式）
rep(
    """      {/* 计数徽标 */}
      {count > 1 && (
        <span className="pointer-events-none absolute right-1.5 top-1.5 z-[5] rounded-[2px] bg-black/50 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur">
          {clamp(index) + 1}/{count}
        </span>
      )}
    </div>
  );
};""",
    """      {/* 计数徽标 */}
      {count > 1 && (
        <span className="pointer-events-none absolute right-1.5 top-1.5 z-[5] rounded-[2px] bg-black/50 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur">
          {clamp(index) + 1}/{count}
        </span>
      )}

      {/* 点击大图后的全屏查看层 */}
      {isStack &&
        zoomOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${alt || '菜品'}大图查看`}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/92 p-4"
            onClick={() => setZoomOpen(false)}
          >
            <button
              type="button"
              aria-label="关闭大图"
              onClick={() => setZoomOpen(false)}
              className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {count > 1 && (
              <>
                <button
                  type="button"
                  aria-label="上一张"
                  onClick={(e) => { e.stopPropagation(); go(index - 1); }}
                  className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="下一张"
                  onClick={(e) => { e.stopPropagation(); go(index + 1); }}
                  className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
            {items[clamp(index)]?.type === 'video' ? (
              <video
                src={items[clamp(index)].url}
                poster={items[clamp(index)].posterUrl}
                controls
                autoPlay
                playsInline
                className="max-h-full max-w-full"
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <img
                src={items[clamp(index)]?.url}
                alt={items[clamp(index)]?.label || alt || '菜品大图'}
                className="max-h-full max-w-full object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            )}
            {count > 1 && (
              <span className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-[2px] bg-white/15 px-2 py-1 text-[11px] font-bold tabular-nums text-white backdrop-blur">
                {clamp(index) + 1}/{count}
              </span>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};""",
    'lightbox',
)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('\n'.join(log))
