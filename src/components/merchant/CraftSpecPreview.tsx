/**
 * CraftSpecPreview —— 工艺中台「真实规格页」预览容器（2026-12-01）
 * 用真实食客端规格页组件 NativeSheet + 可插拔 layout 渲染，
 * 与顾客端同源，实现所见即所得。
 * 不传 dish 时显示空态。
 */
import React, { useMemo, useState } from 'react';
import type { DishItem } from '../../types';
import { buildSpecSheetModel } from '../customer/dishSpecSheet/model';
import { buildDishConfig } from '../customer/dishSpecSheetV2/adapter';
import NativeSheet, { type NativeAddLine } from '../customer/dishSpecSheetV2/NativeSheet';
import { CustomerPhoneFrame } from '../customer/CustomerPhoneFrame';
import type { SpecLayout } from '../../utils/specLayout';

interface Props {
  dish: DishItem | null;
  layout?: SpecLayout;
  diningMode?: 'delivery' | 'dine_in' | 'pickup';
  onToast?: (title: string, desc?: string) => void;
}

export const CraftSpecPreview: React.FC<Props> = ({ dish, layout, diningMode = 'delivery', onToast }) => {
  const [closed, setClosed] = useState(false);

  const model = useMemo(() => {
    if (!dish) return null;
    return buildSpecSheetModel(dish, { diningMode });
  }, [dish, diningMode]);

  const dishConfig = useMemo(() => {
    if (!model) return null;
    return buildDishConfig(model, { storeName: '预览门店' });
  }, [model]);

  if (!dish || !dishConfig || closed) {
    return (
      <div className="h-full min-h-[520px] flex items-center justify-center text-xs text-[#8A9096] border border-dashed border-[#e2e2df] rounded-console bg-white">
        {closed ? '预览已关闭，点击上方「重新预览」恢复' : '暂无菜品，选择一道菜品后显示真实规格页预览'}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[520px] flex items-start justify-center bg-[#f6f6f4] rounded-console border border-[#e2e2df] overflow-hidden">
      <div className="w-[375px] max-w-full">
      <CustomerPhoneFrame embedded>
        <NativeSheet
          dishConfig={dishConfig}
          coupons={[]}
          activities={[]}
          layout={layout}
          onClose={() => setClosed(true)}
          onAddToCart={(lines: NativeAddLine[]) => {
            onToast?.('预览加购', `${lines.length} 行 · 仅预览不会真实下单`);
          }}
          onToast={onToast}
        />
      </CustomerPhoneFrame>
      </div>
    </div>
  );
};
