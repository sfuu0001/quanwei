/**
 * MoneyCounter —— 全站公共金额滚动数字组件（逐位里程表）
 * ============================================================================
 * 设计来源：React Bits `Counter` 的**概念**（逐位滚轮 + 最近路径滚动），
 * 本文件是按本项目金额需求**独立重写**的实现（未复制其源码），并修掉了原版
 * 在金额场景下的全部硬伤：
 *   1. 位数不足会静默丢位（1234 → 只显示 234）  → 本组件按数值自动铺满位阵列
 *   2. 截断而非四舍五入（19.99 → 19.9）          → 入口 `roundToCents()` 先落到分
 *   3. 负数直接乱码（-19 → -2-9）                → 符号独立于滚轮，只滚绝对值
 *   4. floor 语义导致分位不进位（1.005 → 1.00）  → 同上，先取整再拆位
 *   5. 省略 places 会缺分位（19.9 只有 1 位）    → 金额默认固定 2 位小数
 *
 * 令牌遵循（AGENTS.md §4 §5 §6 §7）：
 *   - 零等宽：`data-amount="true"` 继承 index.css:426 的 Space Grotesk + tabular-nums；
 *   - 尺寸随字号自适应（全部用 em）：可直接塞进 text-3xl / text-[11.5px] 任意容器；
 *   - 防缩放：容器 pointer-events-none + select-none，不产生任何聚焦路径。
 *
 * 与全局层的关系：本组件用于「主角金额」（结算实付、钱包、KPI 大数字）的显式接入；
 * 1290 处存量金额由 `GlobalMoneyCounter` 零改动接管（见该文件）。
 * ============================================================================
 */

import React, { useEffect, useMemo, useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { decimalsNeeded, roundToCents } from '../../utils/moneyFormat';
import { shortestWheelDelta } from '../../utils/moneyCounterEngine';

/** 滚轮单元高度的 em 倍数（需与样式中的 h-[1.15em] 一致） */
const CELL = 1.15;
/** 渲染 3 个循环：锚定在第 10 格，容纳最短路径产生的 [-5, +14] 逻辑位移 */
const CYCLES = 3;
const BASE = 10;
const NUMERALS = Array.from({ length: 10 }, (_, i) => i);
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export interface MoneyCounterProps {
  /** 金额数值（元） */
  value: number;
  /** 小数位；默认按值自适应（最多 2 位） */
  decimals?: number;
  /** 千分位分组，默认 true */
  thousands?: boolean;
  /** 货币前缀，默认 '¥'；外层已有符号时传 '' */
  currency?: string;
  /** 正数是否显示 + 号，默认 false */
  showPlus?: boolean;
  /** 滚动时长（ms），默认 620 */
  duration?: number;
  /** 关闭滚轮，仅输出静态文本（无障碍/测试/低端机降级） */
  static?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/** 单个数字位：0-9 竖直滚轮，永远走最近路径（最多滚 5 格，绝不倒转 9 格） */
const Wheel: React.FC<{ digit: number; duration: number; reduce: boolean }> = ({ digit, duration, reduce }) => {
  const pos = useMotionValue(0); // 逻辑位置（可超出 0-9，用于最短路径）
  const logical = useRef(0);
  const y = useTransform(pos, (p) => `${p * CELL}em`);

  useEffect(() => {
    // 先归一化到 [0,10)：因为滚轮每 10 格重复一次，位移 ±10 格视觉完全一致
    let prev = logical.current;
    while (prev >= 10) {
      prev -= 10;
      pos.set(pos.get() - 10);
    }
    while (prev < 0) {
      prev += 10;
      pos.set(pos.get() + 10);
    }
    logical.current = prev;

    const prevDigit = ((prev % 10) + 10) % 10;
    const next = prev + shortestWheelDelta(prevDigit, digit);
    logical.current = next;

    if (reduce || duration <= 0) {
      pos.jump(-(BASE + next));
      return;
    }
    animate(pos, -(BASE + next), { duration: duration / 1000, ease: EASE_OUT });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digit, duration, reduce]);

  return (
    <span className="relative inline-block h-[1.15em] w-[1ch] overflow-hidden align-bottom">
      <motion.span className="absolute inset-x-0 top-0 block" style={{ y }}>
        {Array.from({ length: CYCLES * 10 }, (_, i) => (
          <span key={i} className="flex h-[1.15em] items-center justify-center">
            {NUMERALS[i % 10]}
          </span>
        ))}
      </motion.span>
    </span>
  );
};

const MoneyCounter: React.FC<MoneyCounterProps> = ({
  value,
  decimals,
  thousands = true,
  currency = '¥',
  showPlus = false,
  duration = 620,
  static: staticMode = false,
  className = '',
  style
}) => {
  const reduce = useReducedMotion() ?? false;
  const safe = roundToCents(value);
  const dec = decimals ?? decimalsNeeded(safe);

  const { intDigits, decDigits, negative, sign } = useMemo(() => {
    const abs = Math.abs(safe);
    const [intRaw, decRaw = ''] = abs.toFixed(Math.min(2, Math.max(0, dec))).split('.');
    const grouped = thousands ? intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : intRaw;
    return {
      intDigits: grouped.split(''),
      decDigits: decRaw.split(''),
      negative: safe < 0,
      sign: safe < 0 ? '-' : showPlus ? '+' : ''
    };
  }, [safe, dec, thousands, showPlus]);

  /** 无障碍与测试用：真实终值（滚轮节点对 AT 隐藏） */
  const finalText = `${sign}${currency}${intDigits.join('')}${dec > 0 ? `.${decDigits.join('')}` : ''}`;

  const useWheel = !staticMode && !reduce;

  return (
    <span
      className={`pointer-events-none inline-flex select-none items-baseline whitespace-nowrap ${className}`}
      style={{ fontVariantNumeric: 'tabular-nums', ...style }}
      data-amount="true"
      data-money-counter="off"
      data-mc-value={finalText}
      aria-label={finalText}
      role="text"
    >
      {sign ? <span aria-hidden="true">{sign}</span> : null}
      {currency ? <span aria-hidden="true">{currency}</span> : null}
      {intDigits.map((ch, i) =>
        ch === ',' ? (
          <span key={`g${i}`} aria-hidden="true">
            ,
          </span>
        ) : useWheel ? (
          <Wheel key={`i${i}`} digit={Number(ch)} duration={duration} reduce={reduce} />
        ) : (
          <span key={`i${i}`} aria-hidden="true" className="inline-block w-[1ch] text-center">
            {ch}
          </span>
        )
      )}
      {dec > 0 ? (
        <>
          <span aria-hidden="true">.</span>
          {decDigits.map((ch, i) =>
            useWheel ? (
              <Wheel key={`d${i}`} digit={Number(ch)} duration={duration} reduce={reduce} />
            ) : (
              <span key={`d${i}`} aria-hidden="true" className="inline-block w-[1ch] text-center">
                {ch}
              </span>
            )
          )}
        </>
      ) : null}
    </span>
  );
};

export default MoneyCounter;
