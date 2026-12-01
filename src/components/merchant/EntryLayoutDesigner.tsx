/**
 * EntryLayoutDesigner —— 食客首屏区块装修面板（2026-12-01 P1）
 * ----------------------------------------------------------------------------
 * remix-untitled WYSIWYG 模式迁移：区块显隐开关 + 拖拽排序 + ↑↓ 微调 + 隐藏占位灰条，
 * 即改即存（独立于弹窗全局保存按钮，保存即 publishDomainChange 实时下发食客端）。
 * 安全（对齐审计 V4/V7）：
 *  - 写路径走 saveEntryLayout（内置 guardTruckWrite：登录 + 车归属校验，拒写审计留痕）；
 *  - truckId 由 props 传入参数化，不闭包捕获"当前车"，防切车异步写错车竞态；
 *  - 总部下发层 '*' 仅 isHqSession() 可写；
 *  - 无写权限时面板只读锁定（可看不可改）。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Reorder } from 'motion/react';
import { Eye, EyeOff, GripVertical, RotateCcw, ShieldAlert } from 'lucide-react';
import {
  ENTRY_SECTIONS,
  getEntryLayout,
  normalizeEntryLayout,
  resetEntryLayout,
  saveEntryLayout,
  type EntryLayout,
  type EntrySectionId
} from '../../utils/entrySectionLayout';
import { canWriteTruck } from '../../utils/truckWriteGuard';

interface EntryLayoutDesignerProps {
  /** 目标餐车（参数化：写路径以此为准，防竞态） */
  truckId: string;
  showToast?: (msg: string) => void;
}

export const EntryLayoutDesigner: React.FC<EntryLayoutDesignerProps> = ({ truckId, showToast }) => {
  const [layout, setLayout] = useState<EntryLayout>(() => getEntryLayout(truckId));
  const [savedTick, setSavedTick] = useState(0);

  /* 切车重读（truckId 参数化重置，不残留上一车的编辑态） */
  useEffect(() => {
    setLayout(getEntryLayout(truckId));
  }, [truckId]);

  /* 渲染期权限闸：无权限 → 面板只读锁定 */
  const gate = useMemo(() => canWriteTruck(truckId), [truckId]);
  const readonly = !gate.allowed;

  /* 即改即存：saveEntryLayout 内置 V4 守卫 + 广播；失败拒改本地态（保证 UI 与存储一致） */
  const persist = (next: EntryLayout, actionLabel: string) => {
    const cleaned = normalizeEntryLayout(next);
    const ok = saveEntryLayout(truckId, cleaned);
    if (ok) {
      setLayout(cleaned);
      setSavedTick((t) => t + 1);
      showToast?.(`${actionLabel}已实时下发食客端`);
    } else {
      showToast?.(`${actionLabel}被拒：无该餐车写权限（已留痕审计）`);
    }
  };

  const toggle = (id: EntrySectionId) => {
    if (readonly) return;
    const sections = layout.sections.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s));
    persist({ version: 1, sections }, sections.find((s) => s.id === id)?.visible ? '区块显示' : '区块隐藏');
  };

  /* 拖拽/步进统一入口：按新数组重写 order（index 即 order），归一化后落盘 */
  const applyOrder = (ordered: typeof layout.sections, actionLabel: string) => {
    if (readonly) return;
    persist(
      { version: 1, sections: ordered.map((s, i) => ({ ...s, order: i })) },
      actionLabel
    );
  };

  const reorder = (nextSorted: typeof layout.sections) => {
    applyOrder(nextSorted, '布局排序');
  };

  const step = (id: EntrySectionId, dir: -1 | 1) => {
    if (readonly) return;
    const sorted = layout.sections.slice().sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((s) => s.id === id);
    const to = idx + dir;
    if (idx < 0 || to < 0 || to >= sorted.length) return;
    const next = sorted.slice();
    const [moved] = next.splice(idx, 1);
    next.splice(to, 0, moved);
    applyOrder(next, dir < 0 ? '区块上移' : '区块下移');
  };

  const reset = () => {
    if (readonly) return;
    const ok = resetEntryLayout(truckId);
    if (ok) {
      setLayout(getEntryLayout(truckId));
      setSavedTick((t) => t + 1);
      showToast?.('布局已恢复默认');
    } else {
      showToast?.('重置被拒：无该餐车写权限（已留痕审计）');
    }
  };

  const sorted = layout.sections.slice().sort((a, b) => a.order - b.order);
  const visibleCount = sorted.filter((s) => s.visible).length;

  return (
    <div className="mt-4 pt-4 border-t border-[#eceae6] space-y-2.5" data-testid="entry-layout-designer">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#244c35]">
          <GripVertical className="w-3.5 h-3.5" />
          区块布局装修
          <span className="font-normal text-[#8A9096]">· 拖拽排序 / 点眼切换显隐 / 即改即存</span>
        </div>
        <button
          type="button"
          onClick={reset}
          disabled={readonly}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-console border text-[10px] font-semibold ${readonly ? 'border-[#e8e6e2] text-[#b6babd] cursor-not-allowed' : 'border-[#d3d1cb] text-[#5b6168] hover:border-[#2b593f] hover:text-[#2b593f] cursor-pointer'}`}
          title="恢复默认布局"
        >
          <RotateCcw className="w-3 h-3" />
          重置
        </button>
      </div>

      {!gate.allowed && (
        <div className="flex items-start gap-1.5 p-2 rounded-console bg-[#fdf3f2] border border-[#f3c8c4] text-[10px] text-[#a94a42]" data-testid="entry-designer-locked">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{gate.reason}——装修面板只读。请用本车归属账号或总部账号（scope=all）登录后操作。</span>
        </div>
      )}

      <Reorder.Group
        axis="y"
        values={sorted}
        onReorder={reorder}
        className="space-y-1"
      >
        {sorted.map((sec) => {
          const meta = ENTRY_SECTIONS.find((s) => s.id === sec.id);
          return (
            <Reorder.Item
              key={sec.id}
              value={sec}
              className={`flex items-center gap-2 px-2 py-1.5 border rounded-console bg-white ${
                sec.visible ? 'border-[#d3d1cb]' : 'border-[#e8e6e2] opacity-55'
              } ${readonly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
              data-entry-design-item={sec.id}
            >
              <GripVertical className={`w-3.5 h-3.5 shrink-0 ${readonly ? 'text-[#c9ccce]' : 'text-[#8A9096]'}`} />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-[#121212] truncate">
                  {meta?.label || sec.id}
                  {sec.id === 'activity' && <span className="ml-1 text-[8.5px] font-semibold text-[#b6babd]">P3</span>}
                </div>
                <div className="text-[9px] text-[#8A9096] truncate">{meta?.desc || ''}</div>
              </div>
              <button
                type="button"
                onClick={() => step(sec.id, -1)}
                disabled={readonly || sorted.findIndex((s) => s.id === sec.id) === 0}
                className="px-1 py-0.5 text-[9px] border border-[#d3d1cb] rounded-console text-[#5b6168] disabled:opacity-40 disabled:cursor-not-allowed enabled:cursor-pointer"
                title="上移"
              >↑</button>
              <button
                type="button"
                onClick={() => step(sec.id, 1)}
                disabled={readonly || sorted.findIndex((s) => s.id === sec.id) === sorted.length - 1}
                className="px-1 py-0.5 text-[9px] border border-[#d3d1cb] rounded-console text-[#5b6168] disabled:opacity-40 disabled:cursor-not-allowed enabled:cursor-pointer"
                title="下移"
              >↓</button>
              <button
                type="button"
                onClick={() => toggle(sec.id)}
                disabled={readonly || sec.id === 'header'}
                className="p-1 text-[#5b6168] hover:text-[#121212] disabled:opacity-40 disabled:cursor-not-allowed enabled:cursor-pointer"
                title={sec.id === 'header' ? '顶栏为功能入口，固定展示' : sec.visible ? '隐藏此区块' : '显示此区块'}
              >
                {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            </Reorder.Item>
          );
        })}
      </Reorder.Group>

      <div className="flex items-center justify-between text-[9.5px] text-[#8A9096]" data-testid="entry-designer-status">
        <span>已显示 {visibleCount}/{sorted.length} 区块 · 顶栏为功能入口固定展示</span>
        <span className="font-customer-mono tabular-nums">
          {savedTick > 0 ? `已下发 ${savedTick} 次 · ${truckId === '*' ? '总部下发层' : truckId}` : `目标车 ${truckId === '*' ? '总部下发层' : truckId}`}
        </span>
      </div>
    </div>
  );
};
