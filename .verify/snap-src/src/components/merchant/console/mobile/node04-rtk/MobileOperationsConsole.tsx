import React, { useMemo } from 'react';
import { RtkHubApp } from './RtkHubApp';
import { mapHostOrders, mapHostTables } from './hostOrderAdapter';
import type { RtkHostBridge, RtkHubDomains } from './hostOrderAdapter';
import type { Order as HostOrder, TableItem } from '../../../../../types';

/**
 * MobileOperationsConsole —— NODE-04·RTK 手机端全渠道中枢（宿主接入层）
 * ============================================================================
 * 职责：把宿主契约（Order / TableItem）显式映射为中枢契约后挂载 RtkHubApp。
 *
 * 沿革：旧版手机端副本 mobile/node04（「手机端 2.0」）已整块删除；
 *      本文件沿用同一 props 契约，生产接线点唯一且不变：
 *      MerchantOperationsConsoleReplica.tsx（<768px 或强制手机端时渲染）。
 *
 * 设计约束（2026-10-15 实机核对教训）：**手机壳内不允许出现源码之外的浮动元素**——
 *      此前的「切回经典版」浮标（absolute left-3 top-14）恰好盖住中枢子标头的
 *      「● 堂食台位」台区切换器，造成与源码的视觉不匹配；现改挂到副本控制台
 *      顶栏（MerchantOperationsConsoleReplica 的端口切换条）。
 */
export interface MobileOperationsConsoleProps {
  /** 宿主真实订单（主工程 Order 契约）——传入则接管列表数据，不传则回退内置演示数据 */
  orders?: HostOrder[];
  /** 宿主真实桌台（主工程 TableItem 契约）——传入则接管台位矩阵，不传则回退内置演示数据 */
  tables?: TableItem[];
  /** 宿主 Toast 总线：透传本端所有操作提示 */
  showToast?: (msg: string, isSuccess?: boolean) => void;
  /** 切回经典版入口（渲染于副本控制台顶栏，不在手机壳内） */
  onSwitchToClassic?: () => void;
  /** 档1 接线：宿主订单回写桥（透传至 RtkHubApp；缺省=独立演示形态） */
  hostBridge?: RtkHostBridge;
  /** 档3-lite：宿主演示域状态（等位/恒温柜/告警/审计日志），透传至 RtkHubApp */
  hubDomains?: RtkHubDomains;
}

export const MobileOperationsConsole: React.FC<MobileOperationsConsoleProps> = ({
  orders,
  tables,
  showToast,
  onSwitchToClassic,
  hostBridge,
  hubDomains,
}) => {
  // 宿主数据接管（映射为中枢契约；无宿主数据时置 undefined，由 RtkHubApp 回退演示数据）
  const mappedOrders = useMemo(
    () => (orders && orders.length > 0 ? mapHostOrders(orders) : undefined),
    [orders]
  );
  const mappedTables = useMemo(
    () => (tables && tables.length > 0 ? mapHostTables(tables) : undefined),
    [tables]
  );

  // 宿主内嵌标志：附加 .rtk-embed（fixed→sticky 修正，见 rtkConsole.embed.css）
  const isEmbeddedInHost = Boolean(
    (mappedOrders && mappedOrders.length > 0) ||
      (mappedTables && mappedTables.length > 0) ||
      onSwitchToClassic
  );

  return (
    <RtkHubApp
      initialOrders={mappedOrders}
      initialTables={mappedTables}
      embedded={isEmbeddedInHost}
      hostToast={showToast}
      hostBridge={hostBridge}
      hubDomains={hubDomains}
    />
  );
};

