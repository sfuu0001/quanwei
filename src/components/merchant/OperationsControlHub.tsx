import React, { useState } from 'react';
import { LayoutDashboard, Activity, Radar, ExternalLink } from 'lucide-react';
import { OpsDeckV2 } from './opsDeck/OpsDeckV2';
import { MerchantMasterControlCenter } from './MerchantMasterControlCenter';
import type { Order, TableItem, DishItem } from '../../types';

/* ============================================================================
 * OperationsControlHub —— 运营总控合并壳（2026-11-19 归一批次三）
 * ----------------------------------------------------------------------------
 * 原 operations_deck（运营总控）+ master_control（实时漏斗）两个独立 tab 合并为
 * 单一「运营总控」入口，内部双子页签：
 *   · 总览台      → OpsDeckV2（动态数据大屏，见 deliverables/ops-deck-redesign/DESIGN.md）
 *   · 漏斗与容灾  → MerchantMasterControlCenter（实时漏斗 + 快照恢复入口）
 * 仅收敛 UI 入口，两组件数据通道一字未改（方案 7.4 铁律）。
 * ========================================================================== */

export type OperationsControlView = 'deck' | 'funnel';

interface OperationsControlHubProps {
  orders: Order[];
  tables: TableItem[];
  dishes: DishItem[];
  selectedTruckId: string;
  onSelectTruckId: (tid: string) => void;
  onDataRestored: () => void;
  showToast: (msg: string) => void;
  /** 外部跳转初始视图（如 analytics 页「实时漏斗」按钮） */
  initialView?: OperationsControlView;
  /** 大屏内指标/异常点击后跳转到对应页签 */
  onNavigate?: (tab: string) => void;
}

export const OperationsControlHub: React.FC<OperationsControlHubProps> = ({
  orders,
  tables,
  dishes,
  selectedTruckId,
  onSelectTruckId,
  onDataRestored,
  showToast,
  initialView = 'deck',
  onNavigate
}) => {
  const [subTab, setSubTab] = useState<OperationsControlView>(initialView);
  // 外部跳转（initialView 变化）时跟随切换
  const [lastInitial, setLastInitial] = useState<OperationsControlView>(initialView);
  if (initialView !== lastInitial) {
    setLastInitial(initialView);
    setSubTab(initialView);
  }

  const SUBTABS: { id: OperationsControlView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'deck', label: '总览台', icon: LayoutDashboard },
    { id: 'funnel', label: '漏斗与容灾', icon: Activity }
  ];

  return (
    <div className="min-h-screen bg-page-bg font-body-md text-text-prominent antialiased">
      {/* 子页签条（母版风格：白卡 + 浅灰描边 + 方正几何） */}
      <div className="px-space-sm sm:px-space-md lg:px-space-lg pt-space-sm">
        <div className="bg-card-bg rounded-console border border-border-main overflow-hidden flex items-stretch">
          {SUBTABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`flex items-center gap-1.5 px-space-md py-space-sm font-label-sm font-bold uppercase tracking-wider transition-colors cursor-pointer border-r border-border-main ${
                  active ? 'bg-dark-container text-white' : 'text-text-body hover:bg-page-bg'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
          <div className="flex-1 flex items-center justify-end gap-2 px-space-md py-space-sm">
            <span className="text-text-light-mono font-label-micro uppercase tracking-wider hidden sm:inline">
              OPERATIONS // DECK+FUNNEL
            </span>
            {/* 【2026-11-19 归一批次四】调度中枢从侧边栏降级为入口按钮：
                新窗口打开独立预览路由 ?preview=radar-console（App.tsx 已保留该路由） */}
            <button
              type="button"
              onClick={() => {
                const base = `${window.location.origin}${window.location.pathname}`;
                window.open(`${base}?preview=radar-console`, '_blank', 'noopener');
                showToast('已在新窗口打开应急调度中枢（独立预览路由）');
              }}
              className="h-8 px-2.5 rounded-console text-label-micro font-bold uppercase border border-border-main bg-card-bg text-text-body hover:bg-page-bg transition-colors cursor-pointer inline-flex items-center gap-1.5"
              title="新窗口打开应急调度中枢（?preview=radar-console）"
            >
              <Radar className="w-3.5 h-3.5" />
              应急调度
              <ExternalLink className="w-3 h-3 opacity-60" />
            </button>
          </div>
        </div>
      </div>

      {subTab === 'deck' && (
        <OpsDeckV2
          orders={orders}
          tables={tables}
          dishes={dishes}
          selectedTruckId={selectedTruckId}
          onSelectTruckId={onSelectTruckId}
          showToast={showToast}
          onNavigate={onNavigate}
        />
      )}
      {subTab === 'funnel' && (
        <MerchantMasterControlCenter
          orders={orders}
          dishes={dishes}
          showToast={showToast}
          selectedTruckId={selectedTruckId}
          onSelectTruckId={onSelectTruckId}
          onDataRestored={onDataRestored}
        />
      )}
    </div>
  );
};

export default OperationsControlHub;
