import React, { useState } from 'react';
import { Package, Layers, Lock } from 'lucide-react';
import { MaterialView } from './MaterialView';
import { SkuManagementView } from './SkuManagementView';
import { checkStaffPermission } from '../../utils/rbacEngine';
import type { MerchantSession } from '../../utils/staffAndRiderAuthEngine';

/* ============================================================================
 * MaterialSkuHub —— 物料与 SKU 合并壳（2026-11-19 归一批次三）
 * ----------------------------------------------------------------------------
 * 原 materials（原料库存）+ sku_params（参数规范）合并为单一「物料与SKU」入口，
 * 内部双子页签：
 *   · 物料台账与采购 → MaterialView
 *   · SKU 参数规范   → SkuManagementView（店长级敏感权限门：menu:price_edit）
 * 权限语义保留：合并页入口沿用 materials 的 supply:order（收银级）；
 * SKU 子页签单独做 checkStaffPermission('menu:price_edit') 门禁（原 sku_params
 * 条目为 manager 级 isSensitive），越权点击仅提示不进入，权限不降级。
 * 数据集合键（obsidian_truck_materials / obsidian_sku_params 等）一字未改（7.4）。
 * ========================================================================== */

type MaterialSkuView = 'materials' | 'sku';

interface MaterialSkuHubProps {
  showToast: (msg: string) => void;
  merchantSession?: MerchantSession | null;
}

export const MaterialSkuHub: React.FC<MaterialSkuHubProps> = ({ showToast, merchantSession }) => {
  const [subTab, setSubTab] = useState<MaterialSkuView>('materials');
  const skuAllowed = checkStaffPermission(merchantSession, 'menu:price_edit').allowed;

  const handleSelect = (id: MaterialSkuView) => {
    if (id === 'sku' && !skuAllowed) {
      showToast('越权拦截：SKU 参数与加价规则为店长级核心经营参数，收银/后厨账号不可访问。');
      return;
    }
    setSubTab(id);
  };

  const SUBTABS: { id: MaterialSkuView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'materials', label: '物料台账与采购', icon: Package },
    { id: 'sku', label: 'SKU 参数规范', icon: skuAllowed ? Layers : Lock }
  ];

  return (
    <div className="min-h-screen bg-page-bg font-body-md text-text-prominent antialiased">
      <div className="px-space-sm sm:px-space-md lg:px-space-lg pt-space-sm">
        <div className="bg-card-bg rounded-console border border-border-main overflow-hidden flex items-stretch">
          {SUBTABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelect(t.id)}
                className={`flex items-center gap-1.5 px-space-md py-space-sm font-label-sm font-bold uppercase tracking-wider transition-colors cursor-pointer border-r border-border-main ${
                  active ? 'bg-dark-container text-white' : 'text-text-body hover:bg-page-bg'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
                {t.id === 'sku' && !skuAllowed && <span className="font-label-micro text-text-light-mono normal-case">（店长级）</span>}
              </button>
            );
          })}
          <div className="flex-1 flex items-center justify-end px-space-md py-space-sm text-text-light-mono font-label-micro uppercase tracking-wider hidden sm:flex">
            SUPPLY // MATERIALS+SKU
          </div>
        </div>
      </div>

      {subTab === 'materials' && <MaterialView showToast={showToast} />}
      {subTab === 'sku' && skuAllowed && <SkuManagementView showToast={showToast} />}
    </div>
  );
};

export default MaterialSkuHub;
