import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * SplitText · 逐字入场文本
 * ---------------------------------------------------------------------------
 * 基于 `motion/react` 的逐字符入场动效（透明度淡入 + 轻微 Y 轴位移）：
 *   · 结构契约：外层包裹持 `aria-label={text}` 保持整句可读；每个拆分字符
 *     `aria-hidden="true"`，屏幕阅读器只会朗读一次完整文案，绝不逐字念读；
 *   · 触发契约：字符数组由 `text` 记忆化派生，容器以 `key={text}` 绑定文案身份，
 *     因此**仅在 `text` 变化时重播**；父级无关重渲染不会重置动画（motion 目标值未变）；
 *   · 相位推进：逐字延迟 `index * stagger` ms，单字时长 `duration` ms，弹性缓出曲线；
 *   · 无障碍：命中 `prefers-reduced-motion: reduce` 时跳过入场动画，直接呈现终态；
 *   · 空间保真：空格以 `white-space: pre` 原样保留，避免拆字后词间塌陷。
 * 字体：继承默认比例无衬线字体栈，全站零等宽铁律。
 */

export interface SplitTextProps {
  text: string;
  className?: string;
  /** 逐字入场延迟 ms */
  stagger?: number;
  duration?: number;
}

const ENTER_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const SplitTextBase: React.FC<SplitTextProps> = ({ text, className = '', stagger = 26, duration = 420 }) => {
  const reducedMotion = useReducedMotion() === true;

  // 仅随 text 变化重新拆分，杜绝无关重渲染产生的新数组触发动画重置
  const characters = useMemo(() => Array.from(text), [text]);

  const staggerSeconds = Math.max(0, stagger) / 1000;
  const durationSeconds = Math.max(0, duration) / 1000;

  return (
    <motion.span
      key={text}
      className={`inline-block leading-tight ${className}`}
      aria-label={text}
    >
      {characters.map((character, index) => (
        <motion.span
          key={`${index}-${character}`}
          aria-hidden="true"
          className="inline-block"
          style={{ whiteSpace: 'pre' }}
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: durationSeconds,
            delay: reducedMotion ? 0 : index * staggerSeconds,
            ease: ENTER_EASE
          }}
        >
          {character}
        </motion.span>
      ))}
    </motion.span>
  );
};

/**
 * 记忆化导出：父级无关重渲染连本组件都不进入，
 * 入场动效只可能由 `text` 身份变化（key 重挂载）触发。
 */
export const SplitText: React.FC<SplitTextProps> = React.memo(SplitTextBase);
SplitText.displayName = 'SplitText';

export default SplitText;
