/**
 * GlobalMoneyCounter —— 全局金额滚动动效层（React 挂载壳）
 * ============================================================================
 * 引擎实现在 `src/utils/moneyCounterEngine.ts`（纯 TS，可单测）；
 * 本文件只负责在应用根部挂载一次、卸载时清理。
 *
 * 效果：全站「满足金额字段条件」的金额，在
 *   ① 首次加载界面 ② 页面刷新 ③ 金额数值变化 时自动滚动。
 * 存量 1290 处金额**无需任何改动**。
 *
 * 关闭方式（三选一）：
 *   - 单个字段：给该元素或其祖先加 `data-money-counter="off"`
 *   - 全局临时：`window.__DISABLE_MONEY_COUNTER__ = true`
 *   - 无障碍：系统「减少动态效果」自动生效（prefers-reduced-motion: reduce）
 * 手动重扫：`window.refreshMoneyCounters?.()`（整批数据刷新后可调用）
 * ============================================================================
 */

import { useEffect, type FC } from 'react';
import { installMoneyCounter, refreshMoneyCounters } from '../../utils/moneyCounterEngine';

export { refreshMoneyCounters };

export interface GlobalMoneyCounterProps {
  /** 挂载时是否立即全量扫描一次，默认 true */
  scanOnMount?: boolean;
}

const GlobalMoneyCounter: FC<GlobalMoneyCounterProps> = ({ scanOnMount = true }) => {
  useEffect(() => {
    const handle = installMoneyCounter({ scanOnMount });
    return () => handle.disconnect();
  }, [scanOnMount]);

  return null;
};

export default GlobalMoneyCounter;
