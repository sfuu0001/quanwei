import { useEffect, useRef } from 'react';
import { subscribeDomainChange, type RealtimeDomain } from './realtimeSync';
import { applyGenericDomainPayload } from './realtimeMerge';

/**
 * 一行式接入「跨端热更新」的 hook（2026-11-09）
 *
 * 用法（组件内）：
 * ```ts
 * useDomainReload(['members'], () => {
 *   setMembers(safeGetStorage('obsidian_members_crm', INITIAL_MEMBERS));
 * });
 * ```
 *
 * 内部做两件事：
 *   ① 收到远端广播 → 先按通用规则把 payload 写回对应 storage
 *   ② 调用组件的 reload 重新从 storage 读 → setState → 重渲染
 *
 * 注意：reload 必须从 storage 重新读，不能用闭包里的旧 state。
 */
export function useDomainReload(domains: RealtimeDomain[], reload: () => void): void {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    const off = subscribeDomainChange(domains, (e) => {
      if (e.payload) applyGenericDomainPayload(e.domain, e.payload);
      reloadRef.current();
    });
    return off;
    // domains 用 JSON 做依赖，避免调用方每次传新数组导致重复订阅
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(domains)]);
}
