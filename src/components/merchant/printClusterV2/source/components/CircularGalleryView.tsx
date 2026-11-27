import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';
import { PrinterNode } from '../types';
import { PrinterCard } from './PrinterCard';
import { PrinterSlotCard } from './PrinterSlotCard';
import { GalleryConfig } from './GalleryCustomizer';

interface CircularGalleryViewProps {
  printers: PrinterNode[];
  config: GalleryConfig;
  onPrintTest: (printer: PrinterNode) => void;
  onResetCutter: (printer: PrinterNode) => void;
  onFeedPaper: (printer: PrinterNode) => void;
  onRePairBle: (printer: PrinterNode) => void;
  onPreviewTicket: (printer: PrinterNode) => void;
  onRefillPaper: (printer: PrinterNode) => void;
  onSilenceBuzzer: (printer: PrinterNode) => void;
  onCalibrateGap: (printer: PrinterNode) => void;
  onWakeDevice: (printer: PrinterNode) => void;
  onLocateDevice: (printer: PrinterNode) => void;
  onOpenSettings: (printer: PrinterNode) => void;
  onOpenPairModal: (tab?: 'ble' | 'ip' | 'serial') => void;
}

export const CircularGalleryView: React.FC<CircularGalleryViewProps> = ({
  printers,
  config,
  onPrintTest,
  onResetCutter,
  onFeedPaper,
  onRePairBle,
  onPreviewTicket,
  onRefillPaper,
  onSilenceBuzzer,
  onCalibrateGap,
  onWakeDevice,
  onLocateDevice,
  onOpenSettings,
  onOpenPairModal,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [autoPlayEnabled, setAutoPlayEnabled] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const wheelAccumulator = useRef(0);
  const isWheelingRef = useRef(false);
  const interactionCooldownRef = useRef<number | null>(null);

  const total = printers.length;

  // Interaction pause cooldown helper: pause auto-play for 4s after user operation
  const pauseOnInteraction = useCallback((cooldownMs = 4000) => {
    setIsInteracting(true);
    if (interactionCooldownRef.current) {
      window.clearTimeout(interactionCooldownRef.current);
    }
    interactionCooldownRef.current = window.setTimeout(() => {
      setIsInteracting(false);
    }, cooldownMs);
  }, []);

  const goToPrev = useCallback(() => {
    pauseOnInteraction();
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : total - 1));
  }, [total, pauseOnInteraction]);

  const goToNext = useCallback(() => {
    pauseOnInteraction();
    setActiveIndex((prev) => (prev < total - 1 ? prev + 1 : 0));
  }, [total, pauseOnInteraction]);

  // Infinite Auto-switch towards the right (向右无限切换)
  // Pauses on hover or after operation, resumes automatically when exiting hover area
  useEffect(() => {
    if (!autoPlayEnabled || isHovered || isInteracting || total <= 1) {
      return;
    }

    const interval = setInterval(() => {
      // Step infinitely towards right
      setActiveIndex((prev) => (prev < total - 1 ? prev + 1 : 0));
    }, 3200);

    return () => clearInterval(interval);
  }, [autoPlayEnabled, isHovered, isInteracting, total]);

  // Cleanup interaction timeout on unmount
  useEffect(() => {
    return () => {
      if (interactionCooldownRef.current) {
        window.clearTimeout(interactionCooldownRef.current);
      }
    };
  }, []);

  // Handle mouse wheel converting to horizontal gallery scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      pauseOnInteraction();

      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const speedMultiplier = config.scrollSpeed || 3.1;
      wheelAccumulator.current += delta * (speedMultiplier / 3.0);

      const threshold = 65; // Sensitivity threshold for stepping cards

      if (!isWheelingRef.current) {
        if (wheelAccumulator.current > threshold) {
          isWheelingRef.current = true;
          goToNext();
          wheelAccumulator.current = 0;
          setTimeout(() => {
            isWheelingRef.current = false;
          }, Math.max(80, (1.0 - config.scrollEase) * 250));
        } else if (wheelAccumulator.current < -threshold) {
          isWheelingRef.current = true;
          goToPrev();
          wheelAccumulator.current = 0;
          setTimeout(() => {
            isWheelingRef.current = false;
          }, Math.max(80, (1.0 - config.scrollEase) * 250));
        }
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [goToNext, goToPrev, config.scrollSpeed, config.scrollEase, pauseOnInteraction]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        pauseOnInteraction();
        goToPrev();
      } else if (e.key === 'ArrowRight') {
        pauseOnInteraction();
        goToNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToPrev, goToNext, pauseOnInteraction]);

  // Border radius dynamic style calculation
  const computedRadiusPx = Math.max(3, Math.round(config.borderRadius * 320));

  // Determine font family
  const getFontFamily = () => {
    if (config.font.includes('Space')) return "'Space Grotesk', sans-serif";
    if (config.font.includes('Hanken')) return "'Hanken Grotesk', sans-serif";
    return "'Figtree', 'Hanken Grotesk', system-ui, sans-serif";
  };

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ fontFamily: getFontFamily() }}
      className="relative w-full overflow-hidden select-none py-6 px-2 sm:px-4 bg-[#f3f3f4]/50 border border-[#c4c7c8]/30 rounded-lg shadow-inner min-h-[580px] flex flex-col justify-center items-center"
    >
      {/* Top Status Bar: Auto-Play Indicator & Toggle Switch */}
      <div className="absolute top-3 left-4 z-40 flex items-center gap-2 text-[11px]">
        {/* Dynamic Status Pill */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] border shadow-xs transition-colors duration-normal ${
            !autoPlayEnabled
              ? 'bg-[#F6F6F4] border-[#D3D1CB] text-[#71767B]'
              : isHovered
              ? 'bg-[#fdf6e3] border-[#dcbd7e]/80 text-[#7a4200]'
              : isInteracting
              ? 'bg-[#eef3fa] border-[#adc4dd]/80 text-[#143c68]'
              : 'bg-[#edf3ec] border-[#a3c79a]/80 text-[#1f4230]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              !autoPlayEnabled
                ? 'bg-[#A8A6A1]'
                : isHovered
                ? 'bg-[#c26d00]'
                : isInteracting
                ? 'bg-[#1c5598]'
                : 'bg-[#4d7a45] animate-pulse'
            }`}
          />
          <span className="font-bold">
            {!autoPlayEnabled
              ? '自动巡航已关闭'
              : isHovered
              ? '悬停中 · 自动切换暂停'
              : isInteracting
              ? '操作后保持 · 倒计时待机'
              : '向右自动巡航中 (3.2s)'}
          </span>
        </div>

        {/* Play/Pause Button */}
        <button
          type="button"
          onClick={() => setAutoPlayEnabled(!autoPlayEnabled)}
          title={autoPlayEnabled ? '暂停自动无限向右滚动' : '开启自动无限向右滚动'}
          className="flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#FCFCFB] border border-[#c4c7c8]/60 text-[#1a1c1c] rounded-[3px] shadow-xs cursor-pointer transition-colors"
        >
          {autoPlayEnabled ? <Pause size={12} /> : <Play size={12} />}
          <span>{autoPlayEnabled ? '暂停' : '继续'}</span>
        </button>
      </div>

      {/* 3D Perspective Gallery Viewport */}
      <div
        className="relative w-full max-w-[1300px] h-[520px] flex items-center justify-center"
        style={{ perspective: '1100px' }}
      >
        {printers.map((printer, index) => {
          // Calculate relative distance from the active center index
          let diff = index - activeIndex;

          // Wrap-around offset for smooth looping
          if (diff > total / 2) diff -= total;
          if (diff < -total / 2) diff += total;

          // Strictly allow only 3 visible items on screen (-1, 0, 1)
          const isCenter = diff === 0;
          const isLeft = diff === -1;
          const isRight = diff === 1;
          const isVisible = isCenter || isLeft || isRight;

          if (!isVisible) {
            return null; // Cull remaining cards so exactly max 3 are rendered in the visible viewport
          }

          // Positioning math
          // Center: strictly scale = 1.0 (eliminates 1.05 raster bilinear blur), transform = translate3d(0,0,0), willChange = 'auto', filter = 'none'
          // Left & Right: scale = 0.85, opacity = 0.65, blur = 5px, zIndex = 15, bend rotate
          let translateX = '0%';
          let scale = 1.0;
          let opacity = 1.0;
          let zIndex = 30;
          let rotateY = 0;

          if (isLeft) {
            translateX = '-88%';
            scale = 0.85;
            opacity = 0.65;
            zIndex = 15;
            rotateY = config.bend * 4.5; // Curvature based on bend
          } else if (isRight) {
            translateX = '88%';
            scale = 0.85;
            opacity = 0.65;
            zIndex = 15;
            rotateY = -config.bend * 4.5; // Curvature based on bend
          }

          return (
            <div
              key={printer.id}
              onClick={() => {
                pauseOnInteraction();
                if (!isCenter) {
                  setActiveIndex(index);
                }
              }}
              style={{
                transform: isCenter
                  ? 'translate3d(0, 0, 0)'
                  : `translateX(${translateX}) scale(${scale}) rotateY(${rotateY}deg)`,
                opacity,
                // STRICT ZERO-BLUR FOR CENTER CARD:
                filter: isCenter ? 'none' : 'blur(5px)',
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
                zIndex,
                borderRadius: `${computedRadiusPx}px`,
                transition: `all ${(0.38 + config.scrollEase * 0.4).toFixed(
                  2
                )}s cubic-bezier(0.16, 1, 0.3, 1)`,
                WebkitFontSmoothing: 'antialiased',
                MozOsxFontSmoothing: 'grayscale',
                textRendering: 'geometricPrecision',
                transformStyle: 'flat',
                willChange: isCenter ? 'auto' : 'transform',
              }}
              className={`absolute top-2 w-[92%] sm:w-[420px] md:w-[440px] ${
                isCenter
                  ? 'cursor-default ring-2 ring-[#006494]/30 shadow-2xl pointer-events-auto'
                  : 'cursor-pointer hover:opacity-90 shadow-md transform-gpu will-change-transform'
              }`}
            >
              {/* Card wrapper applying the dynamic borderRadius - strictly zero-blur on center */}
              <div
                style={{
                  borderRadius: `${computedRadiusPx}px`,
                  filter: 'none',
                  backdropFilter: 'none',
                  transform: 'none',
                }}
                className="overflow-hidden bg-white shadow-sm"
              >
                {printer.status === 'IDLE_SLOT' ? (
                  <PrinterSlotCard
                    onOpenPairModal={(tab) => {
                      pauseOnInteraction(6000);
                      onOpenPairModal(tab);
                    }}
                  />
                ) : (
                  <PrinterCard
                    printer={printer}
                    onPrintTest={(p) => {
                      pauseOnInteraction(6000);
                      onPrintTest(p);
                    }}
                    onResetCutter={(p) => {
                      pauseOnInteraction(6000);
                      onResetCutter(p);
                    }}
                    onFeedPaper={(p) => {
                      pauseOnInteraction(6000);
                      onFeedPaper(p);
                    }}
                    onRePairBle={(p) => {
                      pauseOnInteraction(6000);
                      onRePairBle(p);
                    }}
                    onPreviewTicket={(p) => {
                      pauseOnInteraction(6000);
                      onPreviewTicket(p);
                    }}
                    onRefillPaper={(p) => {
                      pauseOnInteraction(6000);
                      onRefillPaper(p);
                    }}
                    onSilenceBuzzer={(p) => {
                      pauseOnInteraction(6000);
                      onSilenceBuzzer(p);
                    }}
                    onCalibrateGap={(p) => {
                      pauseOnInteraction(6000);
                      onCalibrateGap(p);
                    }}
                    onWakeDevice={(p) => {
                      pauseOnInteraction(6000);
                      onWakeDevice(p);
                    }}
                    onLocateDevice={(p) => {
                      pauseOnInteraction(6000);
                      onLocateDevice(p);
                    }}
                    onOpenSettings={(p) => {
                      pauseOnInteraction(6000);
                      onOpenSettings(p);
                    }}
                  />
                )}
              </div>

              {/* Focus Badge for Active Center Card */}
              {isCenter && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#006494] text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1.5 z-40 border border-white/20 select-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                  <span>焦点调度中枢 · NODE FOCUS</span>
                </div>
              )}

              {/* Side click hint (Only for left/right non-center cards, never on center) */}
              {!isCenter && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/5 hover:bg-transparent rounded-lg transition-colors">
                  <span className="px-2 py-1 bg-white/90 text-[#1a1c1c] text-[11px] rounded shadow-xs opacity-0 group-hover:opacity-100 transition-opacity">
                    点击聚焦此档口
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Navigation Controls Overlay */}
      <button
        onClick={goToPrev}
        type="button"
        className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/90 hover:bg-white text-[#1a1c1c] border border-[#c4c7c8]/50 shadow-md flex items-center justify-center z-40 transition hover:scale-105 active:scale-95 cursor-pointer"
        title="切换到上一档口 (或按键盘 ← 键)"
      >
        <ChevronLeft size={22} className="text-[#1a1c1c]" />
      </button>

      <button
        onClick={goToNext}
        type="button"
        className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/90 hover:bg-white text-[#1a1c1c] border border-[#c4c7c8]/50 shadow-md flex items-center justify-center z-40 transition hover:scale-105 active:scale-95 cursor-pointer"
        title="切换到下一档口 (或按键盘 → 键)"
      >
        <ChevronRight size={22} className="text-[#1a1c1c]" />
      </button>

      {/* Bottom Node Pagination Indicator */}
      <div className="mt-4 flex items-center gap-2 z-30 text-[11px]">
        {printers.map((p, idx) => (
          <button
            key={p.id}
            onClick={() => {
              pauseOnInteraction();
              setActiveIndex(idx);
            }}
            className={`transition duration-slow rounded-full cursor-pointer ${
              idx === activeIndex
                ? 'w-7 h-2.5 bg-[#006494] shadow-xs'
                : 'w-2.5 h-2.5 bg-[#c4c7c8] hover:bg-[#747878]'
            }`}
            title={`聚焦到 ${p.name}`}
          />
        ))}
        <span className="text-[#444748] ml-2 text-[11px]">
          {activeIndex + 1} / {total} · 可通过滚轮水平滚动
        </span>
      </div>
    </div>
  );
};
