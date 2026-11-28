import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { SpecOption } from '../data';

const BAR_COUNT = 31;

interface WaveTreeSliderProps {
  spec: SpecOption;
  grams: number;
  onChangeGrams: (grams: number) => void;
  onClose: () => void;
}

function createRandomOffsets(): number[] {
  return Array.from({ length: BAR_COUNT }, () => Math.random() * 7);
}

export function WaveTreeSlider({ spec, grams, onChangeGrams, onClose }: WaveTreeSliderProps) {
  const { min, max, step, name } = spec;
  const selected = grams > 0;
  const targetDefaultRatio = max > min ? (grams - min) / (max - min) : 0;

  const [displayRatio, setDisplayRatio] = useState<number>(targetDefaultRatio);
  const [barOffsets, setBarOffsets] = useState<number[]>(() => createRandomOffsets());
  const [thumbLeftStyle, setThumbLeftStyle] = useState<string>(`${targetDefaultRatio * 100}%`);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const currentRatioRef = useRef<number>(targetDefaultRatio);
  const targetRatioRef = useRef<number>(targetDefaultRatio);
  const isDraggingRef = useRef<boolean>(false);
  const dampFrameRef = useRef<number | null>(null);

  // Sync when spec changes or external grams change while not dragging
  useEffect(() => {
    if (!isDraggingRef.current) {
      const nextRatio = max > min ? (grams - min) / (max - min) : 0;
      currentRatioRef.current = nextRatio;
      targetRatioRef.current = nextRatio;
      setDisplayRatio(nextRatio);
    }
  }, [spec.key, grams, min, max]);

  useEffect(() => {
    setBarOffsets(createRandomOffsets());
  }, [spec.key]);

  // Compute exact pixel center between first and last bar
  useEffect(() => {
    const firstBar = barRefs.current[0];
    const lastBar = barRefs.current[BAR_COUNT - 1];
    const clamped = Math.max(0, Math.min(1, displayRatio));
    if (firstBar && lastBar) {
      const firstCenter = firstBar.offsetLeft + firstBar.offsetWidth / 2;
      const lastCenter = lastBar.offsetLeft + lastBar.offsetWidth / 2;
      if (lastCenter > firstCenter) {
        setThumbLeftStyle(`${(firstCenter + clamped * (lastCenter - firstCenter)).toFixed(2)}px`);
        return;
      }
    }
    setThumbLeftStyle(`${clamped * 100}%`);
  }, [displayRatio, spec.key]);

  const stopDampLoop = useCallback(() => {
    if (dampFrameRef.current !== null) {
      cancelAnimationFrame(dampFrameRef.current);
      dampFrameRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopDampLoop();
  }, [stopDampLoop]);

  const runDampedLoop = useCallback(() => {
    const diff = targetRatioRef.current - currentRatioRef.current;
    const damping = isDraggingRef.current ? 0.34 : 0.2;

    if (Math.abs(diff) < 0.001) {
      currentRatioRef.current = targetRatioRef.current;
      const nextGrams = Math.round(min + currentRatioRef.current * (max - min));
      setDisplayRatio(currentRatioRef.current);
      onChangeGrams(nextGrams);
      dampFrameRef.current = null;
      return;
    }

    currentRatioRef.current += diff * damping;
    const nextGrams = Math.round(min + currentRatioRef.current * (max - min));
    setDisplayRatio(currentRatioRef.current);
    onChangeGrams(nextGrams);
    dampFrameRef.current = requestAnimationFrame(runDampedLoop);
  }, [min, max, onChangeGrams]);

  const setTargetFromPointer = useCallback(
    (clientX: number, snapToDetent: boolean) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const rawRatio = rect.width > 0 ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0;
      const rawGrams = min + rawRatio * (max - min);
      const snappedGrams = Math.round(rawGrams / step) * step;
      const snappedRatio = max > min ? (snappedGrams - min) / (max - min) : 0;

      if (snapToDetent) {
        targetRatioRef.current = snappedRatio;
        setBarOffsets(createRandomOffsets());
      } else {
        const distToDetent = Math.abs(rawRatio - snappedRatio);
        const pull = distToDetent < 0.04 ? 0.45 : 0;
        targetRatioRef.current = rawRatio + (snappedRatio - rawRatio) * pull;
      }

      if (dampFrameRef.current === null) {
        dampFrameRef.current = requestAnimationFrame(runDampedLoop);
      }
    },
    [min, max, step, runDampedLoop]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    currentRatioRef.current = max > min ? (grams - min) / (max - min) : 0;
    isDraggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setTargetFromPointer(e.clientX, false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    setTargetFromPointer(e.clientX, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setTargetFromPointer(e.clientX, true);
  };

  const clampedRatio = Math.max(0, Math.min(1, displayRatio));

  return (
    <div className="px-4">
      <div
        id="spec-dropdown"
        className="relative overflow-hidden rounded-2xl border border-white/90 ring-1 ring-obs-ink/10 shadow-[0_14px_30px_-10px_rgba(15,19,26,0.14),inset_0_1px_0_rgba(255,255,255,0.95)] p-3.5 flex flex-col gap-3 backdrop-blur-md backdrop-saturate-150 animate-sheet-up"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.88) 0%, rgba(247,248,250,0.72) 55%, rgba(255,255,255,0.82) 100%), radial-gradient(circle at 15% 20%, rgba(21,128,61,0.10), transparent 55%), radial-gradient(circle at 88% 85%, rgba(180,83,9,0.08), transparent 55%)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-obs-ink">{name}克重调节</span>
            <span
              className={`px-2 py-0.5 rounded-full font-display tracking-tight tabular-nums text-xs font-semibold shadow-sm transition-colors ${
                selected ? 'bg-obs-green text-obs-bg' : 'bg-red-50 text-red-700'
              }`}
            >
              {selected ? `${grams}g` : '0g (未选)'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopDampLoop();
                currentRatioRef.current = 0;
                targetRatioRef.current = 0;
                setDisplayRatio(0);
                onChangeGrams(0);
              }}
              className="px-2.5 py-1 rounded-full bg-white/80 border border-obs-border/80 text-[11px] font-medium text-red-700 hover:border-red-400 transition-colors shadow-sm cursor-pointer"
            >
              不加 (0g)
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="收起调节菜单"
              className="w-6 h-6 rounded-full bg-white/80 border border-obs-border/80 inline-flex items-center justify-center text-obs-muted hover:text-obs-ink shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                expand_less
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <div
            ref={trackRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative h-12 px-2 rounded-xl bg-white/60 border border-white/90 ring-1 ring-obs-ink/5 shadow-[inset_0_1px_2px_rgba(15,19,26,0.05)] flex items-center select-none touch-none cursor-ew-resize"
          >
            {/* Wave-Tree Vertical Bars */}
            <div className="w-full h-9 flex items-center justify-between px-1 pointer-events-none">
              {Array.from({ length: BAR_COUNT }).map((_, idx) => {
                const base = 9 + (barOffsets[idx] || 0);
                const pos = BAR_COUNT > 1 ? idx / (BAR_COUNT - 1) : 0;
                const dist = Math.abs(pos - clampedRatio);
                const rippleLift = Math.exp(-(dist * dist) / 0.01);
                const heightPx = (base + rippleLift * 18).toFixed(1);

                let barStyle = 'bg-obs-border w-1';
                if (!selected && idx === 0) {
                  barStyle = 'bg-red-600 w-1.5';
                } else if (selected && pos <= clampedRatio + 0.015) {
                  barStyle = 'bg-obs-green w-1.5';
                }

                return (
                  <span
                    key={idx}
                    ref={(el) => {
                      barRefs.current[idx] = el;
                    }}
                    className={`rounded-full transition-colors duration-150 ${barStyle}`}
                    style={{ height: `${heightPx}px` }}
                  />
                );
              })}
            </div>

            {/* Ripple Thumb Indicator */}
            <div
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-[5] will-change-transform"
              style={{ left: thumbLeftStyle }}
            >
              <span
                className={`absolute top-1/2 left-1/2 w-6 h-6 rounded-full animate-ripple-ring ${
                  selected ? 'bg-obs-green/35' : 'bg-red-500/35'
                }`}
              />
              <span
                className={`relative block w-4 h-4 rounded-full border-2 border-obs-bg shadow-md ${
                  selected ? 'bg-obs-green' : 'bg-red-600'
                }`}
              />
            </div>

            {/* Accessible Hidden Range Input */}
            <input
              type="range"
              min={min}
              max={max}
              step={1}
              value={grams}
              aria-label={`${name}克重滑块`}
              onChange={(e) => {
                const next = Number(e.target.value);
                const ratio = max > min ? (next - min) / (max - min) : 0;
                currentRatioRef.current = ratio;
                targetRatioRef.current = ratio;
                setDisplayRatio(ratio);
                onChangeGrams(next);
              }}
              className="sr-only"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-customer-mono text-obs-muted px-0.5 tabular-nums">
            <span>{min}g</span>
            <span>{Math.round((min + max) / 2)}g</span>
            <span>{max}g</span>
          </div>
        </div>
      </div>
    </div>
  );
}
