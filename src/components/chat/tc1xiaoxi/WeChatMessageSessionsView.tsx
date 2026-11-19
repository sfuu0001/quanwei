/**
 * WeChatMessageSessionsView —— 宿主契约入口（替换食客端「消息」界面）
 * ============================================================================
 * 本文件是「同契约换线」的入口：导出名与 props 接口与原版
 * src/components/chat/WeChatMessageSessionsView.tsx 完全一致，挂载点只需改
 * import 路径一行即可换线。内部完成：
 *   1) 宿主 Order[] → 中枢 Order[] 的显式字段映射（hostOrderAdapter，禁 any 直转）
 *   2) 渲染 TcPipelineApp 并接宿主回调：
 *        - 卡片点击        → onOpenOrderChat（打开订单会话）
 *        - 工况徽标点击    → onTrackOrder（宿主追踪该订单）
 *        - 页头返回        → onBackToMenu
 *        - 内部 Toast      → 双通道（内部 ToastContainer + 宿主 showToast 总线）
 *   3) 恒为宿主内嵌：根节点加 .tcms-scope（作用域隔离）+ .tcms-embed（内嵌修正）
 */
import React, { useMemo } from 'react';
import { TcPipelineApp } from './TcPipelineApp';
import { mapHostOrderToPipelineOrder } from './hostOrderAdapter';
import { Order as HostOrder, TableDishItem, DishItem as HostDishItem } from '../../../types';
import { TruckLocationConfig } from '../../../utils/truckLocationEngine';
import type { Order as PipelineOrder } from './utils/order-pipeline';
import './tcms.css';
import './tcms.embed.css';

export interface WeChatMessageSessionsViewProps {
  orders: HostOrder[];
  allTrucks: TruckLocationConfig[];
  activeTruck: TruckLocationConfig;
  viewerRole?: string;
  onOpenOrderChat: (orderNo: string) => void;
  onOpenCommunityChat: (truckId: string) => void;
  onOpenFleetChat: () => void;
  onTrackOrder?: (orderId: string) => void;
  onBackToMenu?: () => void;
  showToast?: (title: string, desc?: string) => void;
  /** 档1 接线：宿主菜品进度回流（划齐出餐/批量划齐 → 宿主真源） */
  onSyncOrderItems?: (orderNo: string, items: TableDishItem[]) => void;
  /** 档1 接线：宿主状态机推进（FSM 流转 → 宿主真源） */
  onAdvanceOrderStatus?: (
    orderId: string,
    targetStatus?: HostOrder['status'],
    extraDetails?: Partial<HostOrder>
  ) => void;
  /** 档2 接线：宿主菜品域（菜品图链兜底用） */
  dishes?: HostDishItem[];
}

export function WeChatMessageSessionsView(props: WeChatMessageSessionsViewProps) {
  // 宿主订单 → 中枢订单（显式字段映射；宿主数据为权威源）
  // 卡片头像图链：订单首个菜品图 → 宿主菜品图（按菜名）→ 宿主餐车图 → 包内兜底
  const pipelineOrders = useMemo<PipelineOrder[]>(() => {
    const truckImg = new Map<string, string>(
      (props.allTrucks || [])
        .map((t) => [String(t.id), t.image || t.logo || ''] as [string, string])
        .filter(([, v]) => Boolean(v))
    );
    const dishImg = new Map<string, string>(
      (props.dishes || [])
        .map((d) => [String(d.name), String(d.imageUrl || '')] as [string, string])
        .filter(([, v]) => Boolean(v))
    );
    return (props.orders || []).map((o) => mapHostOrderToPipelineOrder(o, truckImg, dishImg));
  }, [props.orders, props.allTrucks, props.dishes]);

  // 档2 数据域对齐：车筛选列表用宿主真实餐车（组件内无则回退源码 TRUCKS）
  const trucks = useMemo(
    () =>
      (props.allTrucks || []).map((t) => {
        const m = String(t.name || '').match(/(\d{1,2})\s*号/);
        return {
          id: String(t.id),
          shortName: m ? `${m[1].padStart(2, '0')}号车` : String(t.name || '').slice(0, 4),
          name: String(t.name || ''),
        };
      }),
    [props.allTrucks]
  );

  return (
    <div className="tcms-scope tcms-embed">
      <TcPipelineApp
        orders={pipelineOrders}
        onOpenOrderChat={props.onOpenOrderChat}
        onTrackOrder={props.onTrackOrder}
        onBackToMenu={props.onBackToMenu}
        showToast={props.showToast}
        onSyncOrderItems={props.onSyncOrderItems}
        onAdvanceOrderStatus={props.onAdvanceOrderStatus}
        trucks={trucks}
        currentTruck={props.activeTruck?.name}
        viewerRole={props.viewerRole}
      />
    </div>
  );
}
