import React, { memo, useState, useEffect, useRef } from 'react';

interface CashRegisterTickerProps {
  value: string | number;
  className?: string;
}

/**
 * 0-9 垂直数字色带静态常量
 */
const DIGIT_REEL = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * 高性能 GPU 合成机械收银机 / 状态机滚轮数字翻牌组件
 * (High-Performance GPU-Composited Cash Register Odometer & State Machine Ticker)
 *
 * 舒缓节奏与两段式前奏设计：
 * 1. 切换界面 / 展开卡片时（前奏阶段 Prelude）：先停留约 180ms 蓄势前奏，让页面容器先舒缓浮现，
 *    随后每一位数字以 1380ms 的 ease-in-out 先慢后稳曲线、配合 75ms 逐位错峰延迟缓缓滚动对位。
 * 2. 界面内数值实时变更时：采用 1150ms 的舒缓机械滚轮阻尼曲线（cubic-bezier(0.22, 0.08, 0.16, 1)），
 *    清晰展现每一个中间数字的翻滚轨迹。
 * 3. 垂直/水平居中对齐：采用 `inline-flex items-center justify-center align-middle` 搭配 `1.15em` 等高单元色带，
 *    确保每个滚轮字符与同行中英文字符在垂直与水平方向 100% 居中对齐。
 */
export const CashRegisterTicker: React.FC<CashRegisterTickerProps> = memo(
  ({ value, className = '' }) => {
    const [isReady, setIsReady] = useState(false);
    const [hasCompletedPrelude, setHasCompletedPrelude] = useState(false);
    const str = String(value);
    const prevStrRef = useRef<string>(str);
    const [flippingIndices, setFlippingIndices] = useState<Record<number, boolean>>({});

    // 切换界面 / 首次挂载时：设置 180ms 前奏留白（Prelude），待视图容器慢速展开后再启动滚轮缓慢渲染
    useEffect(() => {
      const preludeTimer = setTimeout(() => {
        setIsReady(true);
      }, 180);

      const settleTimer = setTimeout(() => {
        setHasCompletedPrelude(true);
      }, 1850);

      return () => {
        clearTimeout(preludeTimer);
        clearTimeout(settleTimer);
      };
    }, []);

    // 当非数字字符（符号/状态字）发生变化时，触发舒缓 CSS 翻牌类名
    useEffect(() => {
      if (prevStrRef.current !== str) {
        const prevChars = prevStrRef.current.split('');
        const nextChars = str.split('');
        const changed: Record<number, boolean> = {};
        let hasSymChange = false;

        nextChars.forEach((ch, idx) => {
          if (!/^[0-9]$/.test(ch) && prevChars[idx] !== ch) {
            changed[idx] = true;
            hasSymChange = true;
          }
        });

        prevStrRef.current = str;

        if (hasSymChange) {
          setFlippingIndices(changed);
          const timer = setTimeout(() => setFlippingIndices({}), 980);
          return () => clearTimeout(timer);
        }
      }
    }, [str]);

    const chars = str.split('');

    return (
      <span
        className={`inline-flex items-center justify-center tabular-nums leading-none select-none align-middle ${className}`}
      >
        {chars.map((char, index) => {
          const code = char.charCodeAt(0);
          const isDigit = code >= 48 && code <= 57; // '0' ~ '9'

          if (isDigit) {
            const digit = code - 48;
            const offsetPercent = isReady ? -(digit * 10) : 0;
            // 首次切换界面前奏时：前奏舒缓蓄势 + 逐位 120ms 慢速递进展开；后续更新时：60ms 柔和递进
            const staggerDelayMs = !isReady
              ? 0
              : !hasCompletedPrelude
              ? Math.min(index * 120, 720)
              : Math.min(index * 60, 300);

            const rollDurationMs = !hasCompletedPrelude ? 1380 : 1120;
            // cubic-bezier(0.32, 0.04, 0.14, 1) 实现「起手前奏缓慢蓄势 -> 中段匀速 -> 尾段柔和落锁」
            const rollEasing = !hasCompletedPrelude
              ? 'cubic-bezier(0.32, 0.04, 0.14, 1)'
              : 'cubic-bezier(0.22, 0.08, 0.16, 1)';

            return (
              <span
                key={`d-${index}`}
                className="relative inline-flex items-center justify-center overflow-hidden h-[1.15em] leading-[1.15em]"
              >
                {/* 占位隐形字符，确保水平宽度与当前字号完全一致且居中 */}
                <span className="invisible inline-flex items-center justify-center h-[1.15em] leading-[1.15em]">
                  {char}
                </span>
                <span
                  style={{
                    transform: `translate3d(0, ${offsetPercent}%, 0)`,
                    transitionProperty: 'transform',
                    transitionDuration: `${rollDurationMs}ms`,
                    transitionTimingFunction: rollEasing,
                    transitionDelay: `${staggerDelayMs}ms`,
                    willChange: 'transform',
                  }}
                  className="absolute left-0 top-0 flex flex-col w-full items-center justify-start"
                >
                  {DIGIT_REEL.map((num) => (
                    <span
                      key={num}
                      className="h-[1.15em] leading-[1.15em] w-full flex items-center justify-center text-center shrink-0"
                    >
                      {num}
                    </span>
                  ))}
                </span>
              </span>
            );
          }

          // 非数字字符（如 ¥ . % °C / + - 文本等）：与数字槽位保持完全一致的 h-[1.15em] 垂直水平居中盒子
          const isFlipping = !isReady || flippingIndices[index];
          return (
            <span
              key={`s-${index}-${char}`}
              className="relative inline-flex overflow-hidden h-[1.15em] leading-[1.15em] items-center justify-center"
            >
              <span
                className={`inline-flex items-center justify-center h-full leading-[1.15em] ${
                  isFlipping ? 'animate-ticker-sym-flip' : ''
                }`}
                style={{
                  animationDelay: !isReady ? `${140 + Math.min(index * 55, 330)}ms` : '0ms',
                }}
              >
                {char === ' ' ? '\u00A0' : char}
              </span>
            </span>
          );
        })}
      </span>
    );
  }
);

CashRegisterTicker.displayName = 'CashRegisterTicker';

interface StateMachineTextProps {
  text: string | number;
  className?: string;
}

/**
 * 整词级状态机翻牌动画组件 (GPU-Accelerated Whole-Phrase State Machine Flip)
 * 切换界面与状态变更时采用慢速前奏蓄势 + 舒缓翻转落位
 */
export const StateMachineText: React.FC<StateMachineTextProps> = memo(
  ({ text, className = '' }) => {
    return (
      <span
        className={`relative inline-flex overflow-hidden items-center justify-center align-middle leading-none ${className}`}
      >
        <span
          key={String(text)}
          className="inline-flex items-center justify-center whitespace-nowrap animate-ticker-phrase-flip leading-tight"
        >
          {text}
        </span>
      </span>
    );
  }
);

StateMachineText.displayName = 'StateMachineText';
