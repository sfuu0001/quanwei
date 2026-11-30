/**
 * useScopeData —— 权威/单车视角的数据派生 hook（2026-11-30 阶段 C）
 * ----------------------------------------------------------------------------
 * 统一封装「当前视角可见的数据范围」：
 *   - single    → selector([selectedTruckId])
 *   - authority → selector(scopeTruckIds)（管辖全部车）
 *
 * 注意（V4 明确要求）：selector 必须是**稳定引用**（模块顶层函数或 useCallback），
 * 否则每次渲染都是新函数 → useMemo 每次重算（不是 bug，但写明避免误用）。
 * selector 内部若抛错，回退单车视角并 console.warn（兜底，不白屏）。
 */
import { useMemo } from 'react';
import { useViewScope } from '../contexts/ViewScopeContext';

export function useScopeData<T>(
  selector: (truckIds: string[]) => T,
  singleFallback?: T
): T {
  const { mode, scopeTruckIds, selectedTruckId } = useViewScope();
  return useMemo(() => {
    const ids = mode === 'authority' ? scopeTruckIds : [selectedTruckId];
    try {
      return selector(ids);
    } catch (e) {
      console.warn('[useScopeData] selector 异常，回退单车视角', e);
      return singleFallback !== undefined ? singleFallback : selector([selectedTruckId]);
    }
  }, [mode, scopeTruckIds, selectedTruckId, selector, singleFallback]);
}
