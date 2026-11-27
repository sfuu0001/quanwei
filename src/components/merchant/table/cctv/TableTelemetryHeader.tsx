import React, { useState, useEffect, useRef } from 'react';
import {
  Maximize2,
  Minimize2,
  X,
  Radio,
  Clock,
  Sparkles,
  ChevronDown,
  Activity,
  Layers,
  Check,
  RotateCcw
} from 'lucide-react';
import { TableItem } from '../../../../types';
import { CCTV_THEMES, applyCctvTheme, readCctvTheme, type CctvTheme } from '../../../../utils/cctvTheme';

interface TableTelemetryHeaderProps {
  currentTable: TableItem;
  tables: TableItem[];
  onSelectTable: (table: TableItem) => void;
  orderNo: string;
  isLiveMode: boolean;
  onToggleLiveMode: (live: boolean) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onClose: () => void;
  activeFrameTimeStr?: string;
  currentElapsedFormatted: string;
  selectedBatch?: 'main' | 'addon' | 'history';
  onChangeBatch?: (batch: 'main' | 'addon' | 'history') => void;
  /** 当前回放内容是否为演示合成数据（P3：向使用者明示，避免误当真实审计） */
  isDemoData?: boolean;
}

export function TableTelemetryHeader({
  currentTable,
  tables,
  onSelectTable,
  orderNo,
  isLiveMode,
  onToggleLiveMode,
  isFullscreen,
  onToggleFullscreen,
  onClose,
  activeFrameTimeStr,
  currentElapsedFormatted,
  selectedBatch = 'main',
  onChangeBatch,
  isDemoData = false
}: TableTelemetryHeaderProps) {
  const [isTableDropdownOpen, setIsTableDropdownOpen] = useState(false);
  const [isBatchDropdownOpen, setIsBatchDropdownOpen] = useState(false);
  /** 毫秒位 DOM 直改引用（P1：此前用 setState 每 60ms 触发一次 Header 重渲染 ≈17 次/秒） */
  const recMsRef = useRef<HTMLSpanElement>(null);
  /** CCTV 深色主题（steel/night/contrast），令牌取值见 cctvDarkTokens.css */
  const [theme, setTheme] = useState<CctvTheme>(() => readCctvTheme());

  useEffect(() => {
    applyCctvTheme(theme);
  }, [theme]);

  const BATCH_OPTIONS: Array<{ id: 'main' | 'addon' | 'history'; label: string; tag: string; amount: number; time: string; badge: string }> = [
    { id: 'main', label: '首轮主单', tag: `#${orderNo}`, amount: 128.0, time: '12:05', badge: '已出餐' },
    { id: 'addon', label: '加单批次', tag: `#${orderNo}-加1`, amount: 42.0, time: '12:35', badge: '烤制中' },
    { id: 'history', label: '历史翻台归档', tag: '#UR-DIN-7062', amount: 320.0, time: '10:15', badge: '已翻台' }
  ];

  const currentBatchInfo = BATCH_OPTIONS.find((b) => b.id === selectedBatch) || BATCH_OPTIONS[0];

  // 毫秒级录制微秒滴答（P1 性能：直接改 DOM 文本，不进 React 状态 → 零重渲染）
  useEffect(() => {
    let ms = 180;
    const timer = setInterval(() => {
      ms = (ms + 33) % 1000;
      if (recMsRef.current) recMsRef.current.textContent = String(ms).padStart(3, '0');
    }, 60);
    return () => clearInterval(timer);
  }, []);

  const diningTables = tables.filter((t) => t.status === 'dining' || t.orderNo);
  const displayTables = diningTables.length > 0 ? diningTables : tables;

  return (
    <header className="shrink-0 h-13 px-2 sm:px-4 bg-cctv-surface-1 border-b border-cctv-line-shell flex items-center justify-between gap-2 sm:gap-3 select-none text-cctv-ink-max z-20">
      {/* 左侧：REC 录制状态与大屏机位标识（窄屏允许收缩截断，右侧操作区不挤掉） */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <div className="flex items-center gap-2 px-2.5 py-1 bg-cctv-surface-1/90 rounded-md border border-cctv-line-2/80">
          <div className="relative flex items-center justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ba1a1a] animate-pulse" />
            <span className="absolute w-4 h-4 rounded-full bg-[#ba1a1a]/30 animate-ping" />
          </div>
          <span className="text-xs font-bold tracking-wider text-[#d4736d]">REC</span>
          <span className="text-xs font-semibold text-cctv-ink-2">
            {currentElapsedFormatted}.<span ref={recMsRef}>180</span>
          </span>
        </div>

        <div className="h-4 w-px bg-cctv-surface-5" />

        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-cctv-brand/30 border border-cctv-signal/40 flex items-center justify-center text-cctv-signal">
            <Radio className="w-3.5 h-3.5" />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="text-xs font-bold text-cctv-ink-max tracking-tight truncate">
                桌台全景全链路点餐监控与时序回放系统
              </h1>
              <span className="hidden md:inline text-[10px] px-1.5 py-0.2 rounded bg-cctv-surface-5 text-cctv-ink-3 border border-cctv-line-2 font-medium shrink-0">
                CCTV CAM-01
              </span>
              {isDemoData && (
                <span
                  className="text-[10px] px-1.5 py-0.2 rounded bg-cctv-warn/15 text-cctv-warn border border-cctv-warn/40 font-bold tracking-wide"
                  title="当前回放时序为演示合成数据（非真实订单事件轨迹）；接真实数据后此标识自动消失"
                  role="note"
                >
                  演示数据
                </span>
              )}
            </div>
            <span className="text-[10px] text-cctv-ink-3">
              PANORAMIC COMMAND & TELEMETRY HUB · 工业工控数字化复盘大屏
            </span>
          </div>
        </div>

        {/* 当前桌号与订单选择胶囊 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsTableDropdownOpen((prev) => !prev)}
            className="h-8 px-2.5 bg-cctv-surface-1/90 hover:bg-cctv-surface-5 border border-cctv-line-2/90 rounded-lg flex items-center gap-1.5 text-xs font-bold text-cctv-ink-1 transition-colors cursor-pointer shadow-xs"
            title="点击切换监视桌台"
          >
            <span className="w-2 h-2 rounded-full bg-cctv-ok" />
            <span className="text-cctv-ok">{currentTable.code} 桌</span>
            <span className="text-cctv-ink-4">·</span>
            <span className="text-cctv-ink-2">#{orderNo}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-cctv-ink-3 transition-transform ${isTableDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {isTableDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsTableDropdownOpen(false)}
              />
              <div className="absolute left-0 top-full mt-1.5 w-64 bg-cctv-surface-2 border border-cctv-line-3 rounded-xl shadow-2xl p-1.5 z-50 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-bold text-cctv-ink-3 uppercase tracking-wider border-b border-cctv-line-1 flex items-center justify-between">
                  <span>切换监视台位 ({displayTables.length})</span>
                  <span className="text-cctv-ink-4">当前: {currentTable.code}</span>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-0.5 scrollbar-none">
                  {displayTables.map((t) => {
                    const isSelected = t.id === currentTable.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onSelectTable(t);
                          setIsTableDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-cctv-brand/30 text-cctv-signal border border-cctv-brand/50'
                            : 'text-cctv-ink-2 hover:bg-cctv-surface-5'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-cctv-ink-max">{t.code} 桌</span>
                          <span className="text-[11px] text-cctv-ink-3">({t.currentGuests || t.capacity}人)</span>
                          {t.orderNo && (
                            <span className="text-[10px] text-cctv-ink-3">#{t.orderNo}</span>
                          )}
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-cctv-signal" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* 订单层级与加单/翻台批次级联选择器 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsBatchDropdownOpen((prev) => !prev)}
            className="h-8 px-2.5 bg-cctv-surface-1/90 hover:bg-cctv-surface-5 border border-cctv-line-2/90 rounded-lg flex items-center gap-1.5 text-xs font-bold text-cctv-ink-1 transition-colors cursor-pointer shadow-xs"
            title="切换订单与加单/历史批次"
          >
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-[#4a5568]/20 text-[#adc4dd] border border-[#4a5568]/40">
              {currentBatchInfo.label}
            </span>
            <span className="text-cctv-ink-3 font-semibold">{currentBatchInfo.tag}</span>
            <span className="text-cctv-ok font-bold">¥{currentBatchInfo.amount.toFixed(2)}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-cctv-ink-3 transition-transform ${isBatchDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {isBatchDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsBatchDropdownOpen(false)}
              />
              <div className="absolute left-0 top-full mt-1.5 w-72 bg-cctv-surface-2 border border-cctv-line-3 rounded-xl shadow-2xl p-1.5 z-50 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-bold text-cctv-ink-3 uppercase tracking-wider border-b border-cctv-line-1 flex items-center justify-between">
                  <span>多订单与加单批次级联</span>
                  <span className="text-cctv-ink-4">{currentTable.code} 桌历史</span>
                </div>
                <div className="space-y-1">
                  {BATCH_OPTIONS.map((batch) => {
                    const isSelected = batch.id === selectedBatch;
                    return (
                      <button
                        key={batch.id}
                        type="button"
                        onClick={() => {
                          onChangeBatch?.(batch.id);
                          setIsBatchDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-cctv-brand/30 text-cctv-signal border border-cctv-brand/50'
                            : 'text-cctv-ink-2 hover:bg-cctv-surface-5'
                        }`}
                      >
                        <div className="flex flex-col text-left">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-cctv-ink-max">{batch.label}</span>
                            <span className="text-[10px] px-1 py-0.2 rounded bg-cctv-surface-5 text-cctv-ink-3">
                              {batch.time}
                            </span>
                            <span className="text-[10px] px-1 py-0.2 rounded bg-cctv-ok/15 text-cctv-ok">
                              {batch.badge}
                            </span>
                          </div>
                          <span className="text-[11px] text-cctv-ink-3 font-semibold">{batch.tag}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-cctv-ok">¥{batch.amount.toFixed(2)}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-cctv-signal" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* 中部：双模监视切换胶囊 (Live Watch vs DVR Replay) */}
      <div className="flex items-center bg-cctv-surface-1/90 border border-cctv-line-2/80 p-0.5 rounded-lg">
        <button
          type="button"
          onClick={() => onToggleLiveMode(true)}
          className={`h-7 px-3 rounded-md text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
            isLiveMode
              ? 'bg-[#2b593f] text-cctv-ink-max shadow-xs'
              : 'text-cctv-ink-3 hover:text-cctv-ink-1'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${isLiveMode ? 'bg-white animate-pulse' : 'bg-cctv-ok'}`} />
          <span>实时监视 (LIVE)</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleLiveMode(false)}
          className={`h-7 px-3 rounded-md text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
            !isLiveMode
              ? 'bg-cctv-brand text-cctv-ink-max shadow-xs'
              : 'text-cctv-ink-3 hover:text-cctv-ink-1'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>时间轴回放 (DVR)</span>
        </button>
      </div>

      {/* 右侧：遥测工况、主题、全屏与关闭按钮 */}
      <div className="flex items-center gap-2 shrink-0">
        {/* CCTV 深色主题切换（令牌驱动的整套换肤） */}
        <div
          className="hidden lg:inline-flex items-center gap-1 p-0.5 bg-cctv-surface-2 rounded-[4px] border border-cctv-line-2"
          role="group"
          aria-label="监控台深色主题"
        >
          {CCTV_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              aria-pressed={theme === t.id}
              title={t.desc}
              className={`h-[22px] px-2 rounded-[3px] text-[10px] font-semibold cursor-pointer transition-colors ${
                theme === t.id ? 'bg-cctv-brand text-cctv-ink-max' : 'text-cctv-ink-2 hover:bg-cctv-surface-4'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 bg-cctv-surface-1/90 rounded-md border border-cctv-line-1 text-[11px] text-cctv-ink-3">
          <span className="flex items-center gap-1 text-cctv-ok font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-cctv-ok" />
            18ms
          </span>
          <span className="text-cctv-ink-5">|</span>
          <span className="text-cctv-ink-2 font-semibold">60 FPS</span>
          <span className="text-cctv-ink-5">|</span>
          <span className="text-cctv-ink-1 font-bold px-1 py-0.2 bg-cctv-surface-5 rounded text-[10px]">
            1080P
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? '退出全屏监视' : '进入全屏监视'}
          aria-pressed={isFullscreen}
          className="h-8 px-2.5 bg-cctv-surface-1/90 hover:bg-cctv-surface-5 text-cctv-ink-2 hover:text-cctv-ink-max border border-cctv-line-2/80 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
          title={isFullscreen ? '退出全屏' : '大屏全屏监视'}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{isFullscreen ? '还原' : '全屏'}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="关闭监控大屏"
          className="h-8 w-8 bg-cctv-surface-1/90 hover:bg-[#570c0a]/60 hover:text-[#d4736d] hover:border-[#881313]/80 text-cctv-ink-3 border border-cctv-line-2/80 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
          title="关闭监控大屏 (Esc)"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
