/**
 * ViewScopeContext —— 权威餐车（00 号）视图模式（2026-11-30 阶段 A）
 * ----------------------------------------------------------------------------
 * 设计铁律：
 * 1) 00 号是「视图模式」，不是 truckId —— `obsidian_merchant_selected_truck` 永远是真实车；
 * 2) 权威模式只读，scopeTruckIds 从宿主的 franchiseContext.accessibleTruckIds 派生，
 *    UI 与数据同一口径；
 * 3) 任何身份/角色变化强制回 single（初始化校验 + 订阅 truck 域事件）；
 * 4) 跨端同步复用现成的 subscribeDomainChange('truck')，不发明新订阅机制。
 */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage';
import { publishDomainChange, subscribeDomainChange } from '../utils/realtimeSync';
import { getActiveTruckId } from '../utils/businessStatusEngine';

const VIEW_MODE_KEY = 'obsidian_merchant_view_mode';

export type ViewMode = 'single' | 'authority';

export interface ViewScopeValue {
  mode: ViewMode;
  /** 真实车 ID（永不返回虚拟标识） */
  selectedTruckId: string;
  /** 当前视角下可访问的车：single=[本车]，authority=管辖全部 */
  scopeTruckIds: string[];
  /** 是否有资格使用权威视角 */
  canUseAuthority: boolean;
  enterAuthority: () => void;
  exitAuthority: () => void;
}

const SAFE_DEFAULT: ViewScopeValue = {
  mode: 'single',
  selectedTruckId: 'truck-01',
  scopeTruckIds: ['truck-01'],
  canUseAuthority: false,
  enterAuthority: () => {},
  exitAuthority: () => {}
};

const ViewScopeCtx = createContext<ViewScopeValue | null>(null);

/** Provider 外调用时返回安全默认（不抛错，保证未接入模块零影响） */
export function useViewScope(): ViewScopeValue {
  return useContext(ViewScopeCtx) || SAFE_DEFAULT;
}

interface ViewScopeProviderProps {
  children: React.ReactNode;
  /** 宿主的 franchiseContext.accessibleTruckIds（唯一口径） */
  accessibleTruckIds: string[];
  /** session.scope==='all' || truckId==='*' */
  isHqScope: boolean;
  /** 当前选中真实车（宿主 selectedTruckId，优先于 storage） */
  activeTruckId: string;
}

export const ViewScopeProvider: React.FC<ViewScopeProviderProps> = ({
  children,
  accessibleTruckIds,
  isHqScope,
  activeTruckId
}) => {
  /* 初始化：storage 残留 authority 但账号非 HQ → 强制 single **并清理 storage**
     （防越权残留：光改 state 不清 storage，下个页面/刷新仍会读到 authority） */
  const [mode, setModeState] = useState<ViewMode>(() => {
    const stored = safeGetStorage<ViewMode>(VIEW_MODE_KEY, 'single');
    if (stored === 'authority' && !isHqScope) {
      safeSetStorage(VIEW_MODE_KEY, 'single');
      return 'single';
    }
    return stored === 'authority' ? 'authority' : 'single';
  });

  /* 订阅 truck 域：跨标签/跨端 viewMode 变化 + 身份变化强制重置 */
  useEffect(() => {
    const off = subscribeDomainChange(['truck'], (e) => {
      const p = e.payload as { viewMode?: ViewMode; forceSingle?: boolean } | undefined;
      if (!p) return;
      if (p.forceSingle || (p.viewMode === 'authority' && !isHqScope)) {
        setModeState('single');
        safeSetStorage(VIEW_MODE_KEY, 'single');
      } else if (p.viewMode === 'single' || p.viewMode === 'authority') {
        setModeState(p.viewMode);
        safeSetStorage(VIEW_MODE_KEY, p.viewMode);
      }
    });
    return off;
  }, [isHqScope]);

  /* 账号失去 HQ 资格 → 立即回 single（覆盖角色切换、session 变化等所有路径） */
  useEffect(() => {
    if (!isHqScope && mode === 'authority') {
      setModeState('single');
      safeSetStorage(VIEW_MODE_KEY, 'single');
    }
  }, [isHqScope, mode]);

  const enterAuthority = () => {
    if (!isHqScope) return;
    setModeState('authority');
    safeSetStorage(VIEW_MODE_KEY, 'authority');
    publishDomainChange('truck', { viewMode: 'authority' });
  };

  const exitAuthority = () => {
    setModeState('single');
    safeSetStorage(VIEW_MODE_KEY, 'single');
    publishDomainChange('truck', { viewMode: 'single' });
  };

  const value = useMemo<ViewScopeValue>(() => ({
    mode,
    selectedTruckId: activeTruckId,
    /* 权威：管辖全部（排除可能的虚拟标识）；单车：仅当前真实车 */
    scopeTruckIds: mode === 'authority'
      ? accessibleTruckIds.filter((id) => id !== 'truck-00' && id !== '__authority__')
      : [activeTruckId],
    canUseAuthority: isHqScope,
    enterAuthority,
    exitAuthority
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [mode, activeTruckId, accessibleTruckIds, isHqScope]);

  return <ViewScopeCtx.Provider value={value}>{children}</ViewScopeCtx.Provider>;
};
