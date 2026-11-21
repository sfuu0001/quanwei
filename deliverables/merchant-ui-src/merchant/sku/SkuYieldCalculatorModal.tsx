import React, { useState } from 'react';
import { Calculator, X, Scale, DollarSign, Sparkles, ArrowRight, Percent } from 'lucide-react';
import { SkuParamItem } from '../../../types';

interface SkuYieldCalculatorModalProps {
  skuList: SkuParamItem[];
  isOpen: boolean;
  onClose: () => void;
  onApplyToSku?: (skuId: string, updatedParams: Partial<SkuParamItem>) => void;
  showToast: (msg: string) => void;
}

export const SkuYieldCalculatorModal: React.FC<SkuYieldCalculatorModalProps> = ({
  skuList,
  isOpen,
  onClose,
  onApplyToSku,
  showToast
}) => {
  const [selectedSkuId, setSelectedSkuId] = useState<string>(skuList[0]?.id || '');
  const selectedSku = skuList.find((s) => s.id === selectedSkuId) || skuList[0];

  const [purchasePrice, setPurchasePrice] = useState<number>(selectedSku?.purchasePrice || 60);
  const [yieldRatePercent, setYieldRatePercent] = useState<number>(
    selectedSku ? selectedSku.standardYieldRate * 100 : 75
  );
  const [skewerGrams, setSkewerGrams] = useState<number>(25); // grams per skewer
  const [menuSellPrice, setMenuSellPrice] = useState<number>(12); // sell price per skewer

  const handleSelectSku = (id: string) => {
    setSelectedSkuId(id);
    const item = skuList.find((s) => s.id === id);
    if (item) {
      setPurchasePrice(item.purchasePrice);
      setYieldRatePercent(item.standardYieldRate * 100);
      if (item.skewersPerKg && item.skewersPerKg > 0) {
        setSkewerGrams(Math.round((item.standardYieldRate * 1000) / item.skewersPerKg));
      }
    }
  };

  if (!isOpen) return null;

  // Calculation math:
  // 1kg raw meat at purchasePrice -> effective clean meat = yieldRate (kg) = yieldRate * 1000 (g)
  // Real clean meat cost per kg = purchasePrice / (yieldRatePercent / 100)
  // Real clean meat cost per gram = realCleanCostPerKg / 1000
  // Single skewer raw cost = (skewerGrams / 1000) * realCleanCostPerKg = (skewerGrams * purchasePrice) / (yieldRatePercent * 10)
  const realCleanMeatCostPerKg = yieldRatePercent > 0 ? purchasePrice / (yieldRatePercent / 100) : 0;
  const singleSkewerCost = (skewerGrams / 1000) * realCleanMeatCostPerKg;
  const skewersPerKgRaw = (yieldRatePercent / 100) * (1000 / (skewerGrams || 1));
  const grossProfitMargin = menuSellPrice > 0 ? ((menuSellPrice - singleSkewerCost) / menuSellPrice) * 100 : 0;

  const handleApply = () => {
    if (!selectedSku || !onApplyToSku) return;
    onApplyToSku(selectedSku.id, {
      purchasePrice,
      standardYieldRate: yieldRatePercent / 100,
      skewersPerKg: Number(skewersPerKgRaw.toFixed(1)),
      meatYieldDesc: `实测出肉率${yieldRatePercent}%，单串${skewerGrams}g，理论每串原料成本¥${singleSkewerCost.toFixed(2)}`
    });
    showToast(`已将测算标准同步至 [${selectedSku.name}]`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
      <div className="bg-card-bg w-full max-w-xl rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm">
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
          <div className="flex items-center gap-space-sm">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <Calculator className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <div>
              <h3 className="font-headline-sm font-bold text-white">出肉率与理论单串成本智能测算工具</h3>
              <p className="font-label-micro text-white/60">根据采购单价、实际出肉率与单串克重自动推导毛利模型</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/60 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-space-md space-y-space-sm max-h-[75vh] overflow-y-auto">
          {/* Sku Selector */}
          <div>
            <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">选择测算比对的 SKU 档案</label>
            <select
              value={selectedSkuId}
              onChange={(e) => handleSelectSku(e.target.value)}
              className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent focus:outline-none focus:border-dark-container"
            >
              {skuList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.sku}) · 单价¥{s.purchasePrice}/{s.unit} · 出肉{(s.standardYieldRate * 100).toFixed(0)}%
                </option>
              ))}
            </select>
          </div>

          {/* Sliders and Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm bg-page-bg p-space-sm rounded-console border border-border-main">
            <div>
              <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                采购单价 (元/kg)
              </label>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-label-sm text-text-muted">¥</span>
                <input
                  type="number"
                  step="0.5"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(Number(e.target.value))}
                  className="w-full h-8 pl-6 pr-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-label-micro uppercase font-bold tracking-wider text-text-muted">实测出肉率 (%)</label>
                <span className="font-code-num font-bold text-signal-live-strong">{yieldRatePercent}%</span>
              </div>
              <input
                type="range"
                min="40"
                max="100"
                step="1"
                value={yieldRatePercent}
                onChange={(e) => setYieldRatePercent(Number(e.target.value))}
                className="w-full accent-dark-container cursor-pointer"
              />
            </div>

            <div>
              <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                单串成品肉净重 (克/串)
              </label>
              <input
                type="number"
                step="1"
                min="5"
                max="200"
                value={skewerGrams}
                onChange={(e) => setSkewerGrams(Number(e.target.value))}
                className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-text-prominent focus:outline-none focus:border-dark-container"
              />
            </div>

            <div>
              <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                前台菜单参考售价 (元/串)
              </label>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-label-sm text-text-muted">¥</span>
                <input
                  type="number"
                  step="0.5"
                  value={menuSellPrice}
                  onChange={(e) => setMenuSellPrice(Number(e.target.value))}
                  className="w-full h-8 pl-6 pr-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>
            </div>
          </div>

          {/* Results Summary Box */}
          <div className="bg-signal-live-surface p-space-sm rounded-console border border-signal-live-border space-y-space-xs">
            <div className="font-label-md font-bold text-signal-live-text flex items-center gap-space-xs">
              <Sparkles className="w-3.5 h-3.5 text-signal-live-strong" />
              <span>测算结果与毛利率模型</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-xs text-center">
              <div className="bg-card-bg p-2 rounded-console border border-border-main">
                <span className="font-label-micro text-text-muted block">净肉折算单价</span>
                <div className="font-code-num font-bold text-text-prominent mt-0.5">
                  ¥{realCleanMeatCostPerKg.toFixed(2)}/kg
                </div>
              </div>

              <div className="bg-card-bg p-2 rounded-console border border-border-main">
                <span className="font-label-micro text-text-muted block">每公斤生料出串</span>
                <div className="font-code-num font-bold text-signal-sky-strong mt-0.5">
                  {skewersPerKgRaw.toFixed(1)} 串/kg
                </div>
              </div>

              <div className="bg-card-bg p-2 rounded-console border border-border-main">
                <span className="font-label-micro text-text-muted block">单串理论原料成本</span>
                <div className="font-code-num font-bold text-signal-critical-text mt-0.5">
                  ¥{singleSkewerCost.toFixed(2)}
                </div>
              </div>

              <div className="bg-card-bg p-2 rounded-console border border-border-main">
                <span className="font-label-micro text-text-muted block">预估原料毛利率</span>
                <div className={`font-code-num font-bold mt-0.5 ${grossProfitMargin >= 65 ? 'text-signal-live-strong' : 'text-signal-amber-strong'}`}>
                  {grossProfitMargin.toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="font-label-micro text-signal-live-text bg-card-bg p-2 rounded-console border border-border-main leading-relaxed flex items-start gap-space-xs">
              <Sparkles className="w-3 h-3 text-signal-live-strong shrink-0 mt-0.5" />
              <span>
                <strong>成本分析结论:</strong> 若采购 1kg 生料 (¥{purchasePrice})，按 {yieldRatePercent}% 出肉率剔除损耗后得到 {(yieldRatePercent * 10).toFixed(0)}g 净肉，按单串 {skewerGrams}g 可切出 <strong>{skewersPerKgRaw.toFixed(1)} 串</strong>。按售价 ¥{menuSellPrice}/串计算，单串毛利空间为 <strong>¥{(menuSellPrice - singleSkewerCost).toFixed(2)}</strong>。
              </span>
            </div>
          </div>
        </div>

        <div className="bg-page-bg px-space-md py-space-sm border-t border-border-main flex items-center justify-end gap-space-sm">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:text-text-prominent flex items-center gap-1 font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            关闭
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1"
          >
            <Percent className="w-3.5 h-3.5 text-accent-orange" />
            <span>应用测算指标到该 SKU</span>
          </button>
        </div>
      </div>
    </div>
  );
};
