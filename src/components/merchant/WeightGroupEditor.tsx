import React, { useRef, useState } from 'react';
import { Plus, Trash2, Copy, Image as ImageIcon } from 'lucide-react';
import { DishWeightGroup } from '../../types';
import { compressImageFile } from '../../utils/imageCompress';

/**
 * 佐料克重编辑器（2026-11-28）—— 商家端配置每种佐料的可调克重区间。
 *
 * 写入 dish.weightGroups，食客端规格详情页据此渲染「佐料克重规格」区
 * （卡片 + 波形克重滑块）；未配置时食客端该区块整体隐藏（缺失即隐藏）。
 * 样式语言与 DishParameterRulesModal / IngredientTraceSopSection 保持一致。
 */
interface WeightGroupEditorProps {
  dishId: string;
  weightGroups: DishWeightGroup[];
  onChange: (groups: DishWeightGroup[]) => void;
  showToast?: (msg: string) => void;
}

export const WeightGroupEditor: React.FC<WeightGroupEditorProps> = ({
  dishId,
  weightGroups,
  onChange,
  showToast
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadingForIdRef = useRef<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const update = (id: string, patch: Partial<DishWeightGroup>) => {
    onChange(weightGroups.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const handleAdd = () => {
    const next: DishWeightGroup = {
      id: `wg-${dishId}-${Date.now()}`,
      name: '',
      min: 0,
      max: 30,
      step: 5,
      grams: 10,
      spiceMode: weightGroups.length === 0, // 第一条默认作为辣度项（与食客端三态切换对齐）
      zeroLabel: '不加'
    };
    onChange([...weightGroups, next]);
    showToast?.('已新增佐料条目，请填写名称与克重区间');
  };

  const handleDuplicate = (g: DishWeightGroup) => {
    const clone: DishWeightGroup = {
      ...g,
      id: `wg-${dishId}-${Date.now()}`,
      name: `${g.name || '佐料'} (副本)`
    };
    onChange([...weightGroups, clone]);
  };

  const handleDelete = (id: string) => {
    onChange(weightGroups.filter((g) => g.id !== id));
  };

  const handlePickImage = (id: string) => {
    uploadingForIdRef.current = id;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = uploadingForIdRef.current;
    e.target.value = ''; // 允许连续选择同一文件
    if (!file || !targetId) return;
    if (!/^image\//.test(file.type)) {
      showToast?.('请选择图片文件 (JPG / PNG / WEBP)');
      return;
    }
    setUploadingId(targetId);
    try {
      const result = await compressImageFile(file, { maxEdge: 320 });
      update(targetId, { imageUrl: result.dataUrl });
      showToast?.('佐料图片已更新');
    } catch {
      showToast?.('图片处理失败，请重试');
    } finally {
      setUploadingId(null);
      uploadingForIdRef.current = null;
    }
  };

  const numCell =
    'w-14 px-1 py-1 text-[11px] tabular-nums text-center bg-white border border-[#d3d1cb] outline-none focus:border-[#000000] touch-manipulation';

  return (
    <div className="p-3 bg-[#fcfcfb] border border-[#e2e2df] space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-label-micro text-[8.5px] text-[#71767b]">佐料克重规格</span>
          <span className="font-label-micro text-[8.5px] text-[#a8a6a0]">
            顾客端可滑动调节每种佐料的克重；未配置时顾客端不显示该区块
          </span>
        </div>
        <span className="font-label-micro text-[8.5px] text-[#71767b] shrink-0 tabular-nums">
          {weightGroups.length} 项
        </span>
      </div>

      {weightGroups.length === 0 ? (
        <p className="text-[11px] text-[#a8a6a0] py-2">
          尚未配置佐料克重。点击下方「新增佐料」为该菜品添加辣椒 / 葱花 / 香菜等可调克重项。
        </p>
      ) : (
        <div className="space-y-1.5">
          {/* 表头 */}
          <div className="hidden md:grid md:grid-cols-[48px_1fr_56px_56px_48px_56px_72px_72px_32px] gap-1.5 px-1">
            {['图', '佐料名称', '最小g', '最大g', '步长', '默认g', '辣度模式', '0g 文案', ''].map((h, i) => (
              <span key={i} className="font-label-micro text-[8.5px] text-[#71767b] text-center leading-tight">
                {h}
              </span>
            ))}
          </div>

          {weightGroups.map((g) => (
            <div
              key={g.id}
              className="grid grid-cols-2 md:grid-cols-[48px_1fr_56px_56px_48px_56px_72px_72px_32px] gap-1.5 items-center p-1.5 bg-white border border-[#e2e2df] hover:border-[#c8c7be] transition-colors"
            >
              {/* 图片 */}
              <button
                type="button"
                onClick={() => handlePickImage(g.id)}
                title="上传佐料实物图"
                className="w-12 h-12 border border-[#d3d1cb] bg-[#f6f6f4] overflow-hidden relative cursor-pointer hover:border-[#000000] transition-colors"
              >
                {g.imageUrl ? (
                  <img loading="lazy" decoding="async" src={g.imageUrl} alt={g.name} className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-[#a8a6a0] mx-auto" />
                )}
                {uploadingId === g.id && (
                  <span className="absolute inset-0 bg-black/50 text-white text-[9px] flex items-center justify-center">
                    处理中
                  </span>
                )}
              </button>

              {/* 名称 */}
              <input
                type="text"
                value={g.name}
                onChange={(e) => update(g.id, { name: e.target.value })}
                placeholder="佐料名称（如：辣椒 / 葱花 / 香菜）"
                className="min-w-0 px-1.5 py-1 text-[11px] font-bold text-[#111827] bg-transparent border-b border-dashed border-[#c8c7be] focus:border-[#000000] outline-none touch-manipulation"
              />

              {/* min / max / step / grams */}
              <input
                type="number" min={0} value={g.min} title="最小克重"
                onChange={(e) => update(g.id, { min: Math.max(0, parseInt(e.target.value) || 0) })}
                className={numCell}
              />
              <input
                type="number" min={1} value={g.max} title="最大克重"
                onChange={(e) => update(g.id, { max: Math.max(1, parseInt(e.target.value) || 1) })}
                className={numCell}
              />
              <input
                type="number" min={1} value={g.step ?? 5} title="步长（滑动间隔）"
                onChange={(e) => update(g.id, { step: Math.max(1, parseInt(e.target.value) || 5) })}
                className={numCell}
              />
              <input
                type="number" min={0} value={g.grams ?? 10} title="顾客端默认克重"
                onChange={(e) => update(g.id, { grams: Math.max(0, parseInt(e.target.value) || 0) })}
                className={numCell}
              />

              {/* 辣度模式 */}
              <button
                type="button"
                aria-pressed={Boolean(g.spiceMode)}
                onClick={() => update(g.id, { spiceMode: !g.spiceMode })}
                title="开启后顾客端由「统一不辣 / 默认辣 / 用户自加辣」三态托管"
                className={`px-1 py-1 text-[10px] font-bold border cursor-pointer transition-colors ${
                  g.spiceMode
                    ? 'bg-[#e6f4ea] text-[#2b593f] border-[#2b593f]'
                    : 'bg-white text-[#71767b] border-[#d3d1cb] hover:border-[#000000]'
                }`}
              >
                {g.spiceMode ? '辣度' : '常规'}
              </button>

              {/* zeroLabel */}
              <input
                type="text"
                value={g.zeroLabel ?? '不加'}
                onChange={(e) => update(g.id, { zeroLabel: e.target.value })}
                placeholder="不加"
                title="0 克时的文案"
                className="w-full px-1 py-1 text-[11px] text-center bg-white border border-[#d3d1cb] outline-none focus:border-[#000000] touch-manipulation"
              />

              {/* 操作 */}
              <div className="flex items-center justify-end gap-0.5">
                <button
                  type="button"
                  onClick={() => handleDuplicate(g)}
                  title="复制此佐料"
                  className="p-1 text-[#2b593f] hover:bg-[#e6f4ea] cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(g.id)}
                  title="删除此佐料"
                  className="p-1 text-[#ba1a1a] hover:bg-[#fdf0ef] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={handleAdd}
        className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold text-[#111827] bg-white border border-[#d3d1cb] hover:border-[#000000] transition-colors cursor-pointer touch-manipulation"
      >
        <Plus className="w-3 h-3" />
        新增佐料
      </button>
    </div>
  );
};

export default WeightGroupEditor;
