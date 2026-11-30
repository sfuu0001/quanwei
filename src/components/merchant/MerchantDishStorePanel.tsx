/**
 * MerchantDishStorePanel.tsx —— 商家端「门店下发」面板
 * ----------------------------------------------------------------------------
 * 门店 × 菜品 的运营控制台：批量上架/下架、单店价格/库存/售罄微调、
 * 售罄联动规则维护、以及当前生效状态概览。
 *
 * 全部读写走 dishStoreEngine，组件内不自行计算顾客端状态。
 * 用 createPortal 挂到 document.body，规避宿主 3D transform 造成的层叠上下文裁剪。
 *
 * 风格对齐 MerchantStaffCenter.tsx：白底、细灰边、3px 圆角、12px 字号。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Layers, Plus, Search, Store, Trash2, X } from 'lucide-react';
import type { DishItem } from '../../types';
import {
  batchSetAvailability,
  loadDishLinks,
  loadDishStoreContext,
  removeDishLink,
  setSoldOut,
  upsertDishLink,
  upsertStoreSetting,
  type DishLink
} from '../../utils/dishStoreEngine';
import { getAllTruckConfigs } from '../../utils/truckLocationEngine';

interface Props {
  dishes: DishItem[]; // 全量菜品
  currentTruckId?: string; // 当前门店（默认选中）
  showToast?: (msg: string, detail?: string) => void;
  /** 宿主控制关闭；抽屉右上角 X 与遮罩点击均回调此方法 */
  onClose?: () => void;
  /** 【阶段 B2】非 HQ 账号只可管理本车；传了则限制门店选项 */
  allowedTruckIds?: string[];
  /** 【阶段 B2】权威视角为只读，禁用所有批量写 */
  readOnly?: boolean;
}

type TabKey = 'distribute' | 'links' | 'overview';
type StoreStatus = '上架' | '下架' | '售罄';

/** loadDishStoreContext 的返回结构（直接从函数签名推导，避免重复声明） */
type StoreCtx = Awaited<ReturnType<typeof loadDishStoreContext>>;

/** 门店选项（屏蔽 truckLocationEngine 的实际字段名差异，对外只暴露三字段） */
interface TruckOption {
  truckId: string;
  name: string;
  address: string;
}

const TABS: { key: TabKey; label: string }[] = [
  { key: 'distribute', label: '门店下发' },
  { key: 'links', label: '联动规则' },
  { key: 'overview', label: '概览' }
];

const STATUS_CLASS: Record<StoreStatus, string> = {
  上架: 'bg-[#edf3ec] text-[#244c35] border-[#c4dcbc]',
  下架: 'bg-[#F6F6F4] text-[#5A5854] border-[#E2E2DF]',
  售罄: 'bg-[#fdf0ef] text-[#881313] border-[#f0c9c6]'
};

/** 菜品下拉：输入即筛选，点选项回填（联动规则表单用） */
function DishPicker({
  dishes,
  value,
  onChange,
  placeholder
}: {
  dishes: DishItem[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
}) {
  const [keyword, setKeyword] = useState('');
  const selected = dishes.find((d) => d.id === value);
  const options = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const pool = kw
      ? dishes.filter((d) => d.name.toLowerCase().includes(kw) || d.category.toLowerCase().includes(kw))
      : dishes;
    return pool.slice(0, 100);
  }, [dishes, keyword]);

  return (
    <div className="flex flex-col gap-1">
      <input
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        placeholder={placeholder || '输入菜名搜索…'}
        className="w-full px-2 py-1.5 border border-[#e2e2df] rounded-[3px] text-xs outline-none focus:border-[#8A9096]"
      />
      {selected && <div className="text-[11px] text-[#71767B]">已选：{selected.name}</div>}
      <div className="max-h-32 overflow-auto border border-[#e2e2df] rounded-[3px] bg-white">
        {options.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => {
              onChange(d.id);
              setKeyword('');
            }}
            className={`w-full flex items-center justify-between px-2 py-1 text-left hover:bg-[#FCFCFB] ${
              value === d.id ? 'bg-[#edf3ec] text-[#244c35]' : 'text-[#5A5854]'
            }`}
          >
            <span className="truncate">{d.name}</span>
            <span className="ml-2 shrink-0 text-[10px] text-[#8A9096]">{d.category}</span>
          </button>
        ))}
        {options.length === 0 && <div className="px-2 py-3 text-center text-[#8A9096]">无匹配菜品</div>}
      </div>
    </div>
  );
}

export const MerchantDishStorePanel: React.FC<Props> = ({
  dishes,
  currentTruckId,
  showToast,
  onClose,
  allowedTruckIds,
  readOnly = false
}) => {
  // 门店选项：已配置餐车（2026-11-29 移除 01/02/03 硬编码）
  // 【阶段 B2】按宿主授权范围收窄；未传则保持全量（兼容调用方）
  const trucks = useMemo<TruckOption[]>(
    () =>
      getAllTruckConfigs()
        .filter((t) => !allowedTruckIds || allowedTruckIds.includes(t.id))
        .map((t) => ({ truckId: t.id, name: t.name, address: t.locationName })),
    [allowedTruckIds]
  );
  const activeTruckId =
    currentTruckId && trucks.some((t) => t.truckId === currentTruckId)
      ? currentTruckId
      : trucks[0]?.truckId || '';

  // ---- 页签与通用状态 ----
  const [tab, setTab] = useState<TabKey>('distribute');
  const [busy, setBusy] = useState(false);
  const notify = useCallback(
    (msg: string, detail?: string) => {
      showToast?.(msg, detail);
    },
    [showToast]
  );

  // ---- 门店下发状态 ----
  const [selectedTruckIds, setSelectedTruckIds] = useState<string[]>(() =>
    activeTruckId ? [activeTruckId] : []
  );
  const [selectedDishIds, setSelectedDishIds] = useState<string[]>([]);
  const [dishKeyword, setDishKeyword] = useState('');
  const [singleDishId, setSingleDishId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { price: string; stock: string }>>({});

  // ---- 状态读取：打开面板时拉全部门店 context + 联动规则 ----
  const [ctxMap, setCtxMap] = useState<Record<string, StoreCtx>>({});
  const [links, setLinks] = useState<DishLink[]>([]);

  const refreshContexts = useCallback(async () => {
    const pairs = await Promise.all(
      trucks.map(async (t) => [t.truckId, await loadDishStoreContext(t.truckId)] as const)
    );
    setCtxMap(Object.fromEntries(pairs));
    setLinks(await loadDishLinks());
  }, [trucks]);

  useEffect(() => {
    void refreshContexts();
  }, [refreshContexts]);

  // 打开期间锁定宿主滚动，关闭时恢复
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // ---- 工具函数 ----
  const dishName = useCallback(
    (id: string) => dishes.find((d) => d.id === id)?.name || id.slice(0, 8),
    [dishes]
  );

  /** 某菜在某店的状态徽标：无设置行 = 跟随全局（上架/下架） */
  const statusOf = useCallback(
    (dish: DishItem, truckId: string): StoreStatus => {
      const st = ctxMap[truckId]?.settings.find((s) => s.dish_id === dish.id);
      if (!st) return dish.available === false ? '下架' : '上架';
      if (st.sold_out) return '售罄';
      if (st.available === false) return '下架';
      return '上架';
    },
    [ctxMap]
  );

  const filteredDishes = useMemo(() => {
    const kw = dishKeyword.trim().toLowerCase();
    if (!kw) return dishes;
    return dishes.filter(
      (d) => d.name.toLowerCase().includes(kw) || d.category.toLowerCase().includes(kw)
    );
  }, [dishes, dishKeyword]);

  const toggleIn = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  // ---- 写操作：批量下发 ----
  const doBatch = async (dishIds: string[], truckIds: string[], available: boolean) => {
    /* 【阶段 B2】权威视角只读 */
    if (readOnly) { notify('权威视角为只读，请切换到具体餐车'); return; }
    if (!dishIds.length) {
      notify('请先勾选菜品');
      return;
    }
    if (!truckIds.length) {
      notify('请先选择门店');
      return;
    }
    setBusy(true);
    try {
      const res = await batchSetAvailability(dishIds, truckIds, available);
      if (!res.ok) {
        notify('下发失败', res.error);
        return;
      }
      notify('下发完成', `已更新 ${res.count} 条门店设置`);
      await refreshContexts();
    } finally {
      setBusy(false);
    }
  };

  /** 「全部门店一键上架」：自动全选门店后执行，菜品取勾选项，未勾选则取全量 */
  const handleAllStoresOnline = () => {
    /* 【阶段 B2】权威视角只读 */
    if (readOnly) { notify('权威视角为只读，请切换到具体餐车'); return; }
    const allTruckIds = trucks.map((t) => t.truckId);
    setSelectedTruckIds(allTruckIds);
    const targets = selectedDishIds.length ? selectedDishIds : dishes.map((d) => d.id);
    void doBatch(targets, allTruckIds, true);
  };

  // ---- 写操作：单店微调 ----
  const draftKey = (dishId: string, truckId: string) => `${dishId}::${truckId}`;
  const getDraft = (dishId: string, truckId: string) => {
    const cached = drafts[draftKey(dishId, truckId)];
    if (cached) return cached;
    const st = ctxMap[truckId]?.settings.find((s) => s.dish_id === dishId);
    return {
      price: st?.price == null ? '' : String(st.price),
      stock: st?.stock == null ? '' : String(st.stock)
    };
  };

  /** 失焦提交：空串写 null（价格=用全局价、库存=不限） */
  const commitDraft = async (dishId: string, truckId: string, field: 'price' | 'stock') => {
    /* 【阶段 B2】权威视角只读 */
    if (readOnly) { notify('权威视角为只读，请切换到具体餐车'); return; }
    const raw = getDraft(dishId, truckId)[field].trim();
    const value = raw === '' ? null : Number(raw);
    if (value !== null && !Number.isFinite(value)) {
      notify('请输入有效数字');
      return;
    }
    const patch = field === 'price' ? { price: value } : { stock: value };
    const res = await upsertStoreSetting(dishId, truckId, patch);
    if (!res.ok) {
      notify('保存失败', res.error);
      return;
    }
    await refreshContexts();
  };

  const toggleSoldOut = async (dishId: string, truckId: string, next: boolean) => {
    /* 【阶段 B2】权威视角只读 */
    if (readOnly) { notify('权威视角为只读，请切换到具体餐车'); return; }
    const res = await setSoldOut(dishId, truckId, next);
    if (!res.ok) {
      notify('操作失败', res.error);
      return;
    }
    await refreshContexts();
  };

  // ---- 联动规则表单 ----
  const [linkForm, setLinkForm] = useState({
    triggerDishId: '',
    linkedDishId: '',
    mode: 'disable' as 'disable' | 'hide',
    scope: 'store' as 'store' | 'all',
    note: ''
  });

  const saveLink = async () => {
    /* 【阶段 B2】权威视角只读 */
    if (readOnly) { notify('权威视角为只读，请切换到具体餐车'); return; }
    if (!linkForm.triggerDishId || !linkForm.linkedDishId) {
      notify('请选择触发菜与被联动菜');
      return;
    }
    const res = await upsertDishLink({
      triggerDishId: linkForm.triggerDishId,
      linkedDishId: linkForm.linkedDishId,
      mode: linkForm.mode,
      scope: linkForm.scope,
      note: linkForm.note
    });
    if (!res.ok) {
      notify('保存失败', res.error);
      return;
    }
    notify('联动规则已保存');
    setLinkForm((prev) => ({ ...prev, note: '' }));
    await refreshContexts();
  };

  const deleteLink = async (id: number) => {
    const res = await removeDishLink(id);
    if (!res.ok) {
      notify('删除失败', res.error);
      return;
    }
    notify('已删除联动规则');
    await refreshContexts();
  };

  // ---- 概览统计 ----
  const configuredDishCount = useMemo(() => {
    const ids = new Set<string>();
    Object.values(ctxMap).forEach((ctx) => ctx.settings.forEach((s) => ids.add(s.dish_id)));
    return ids.size;
  }, [ctxMap]);
  const soldOutCount = useMemo(
    () => (ctxMap[activeTruckId]?.settings || []).filter((s) => s.sold_out).length,
    [ctxMap, activeTruckId]
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex justify-end font-sans text-xs text-[#1f2937]">
      {/* 遮罩 */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* 右侧抽屉：宽 720px */}
      <aside className="relative h-full w-[720px] max-w-full bg-white border-l border-[#e2e2df] rounded-[3px] shadow-2xl flex flex-col">
        {/* 页头 */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[#e2e2df] bg-[#fcfcfb] rounded-t-[3px]">
          <div className="flex items-center gap-2">
            <Store size={15} className="text-[#5A5854]" />
            <span className="font-semibold text-sm">门店下发 · 菜品运营</span>
            <span className="text-[11px] text-[#8A9096]">按门店维度管理上架 / 售罄 / 价格 / 联动</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[3px] text-[#71767B] hover:bg-[#E2E2DF] hover:text-[#111827]"
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </div>

        {/* 页签 */}
        <div className="shrink-0 flex gap-1 px-4 pt-2 border-b border-[#e2e2df] bg-white">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 rounded-t-[3px] border-b-2 -mb-px transition-colors ${
                tab === t.key
                  ? 'border-[#2b593f] text-[#244c35] font-semibold'
                  : 'border-transparent text-[#71767B] hover:text-[#111827]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 内容区 */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          {/* ============ A. 门店下发 ============ */}
          {tab === 'distribute' && (
            <>
              {/* 门店多选 */}
              <div className="shrink-0 px-4 py-3 border-b border-[#e2e2df]">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold">目标门店</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[#71767B]">已选 {selectedTruckIds.length} 店</span>
                    <button
                      type="button"
                      className="text-[#244c35] hover:underline"
                      onClick={() =>
                        setSelectedTruckIds(
                          selectedTruckIds.length === trucks.length ? [] : trucks.map((t) => t.truckId)
                        )
                      }
                    >
                      {selectedTruckIds.length === trucks.length ? '取消全选' : '全选'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {trucks.map((t) => {
                    const on = selectedTruckIds.includes(t.truckId);
                    return (
                      <button
                        key={t.truckId}
                        type="button"
                        onClick={() => toggleIn(selectedTruckIds, t.truckId, setSelectedTruckIds)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] border ${
                          on
                            ? 'border-[#2b593f] bg-[#edf3ec] text-[#244c35]'
                            : 'border-[#e2e2df] bg-white text-[#5A5854] hover:border-[#8A9096]'
                        }`}
                      >
                        {on && <Check size={12} />}
                        <Store size={12} />
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 菜品多选 + 单店微调 */}
              <div className="flex-1 min-h-0 flex">
                {/* 菜品列表 */}
                <div className="flex-1 min-w-0 flex flex-col border-r border-[#e2e2df]">
                  <div className="shrink-0 px-4 py-2 border-b border-[#e2e2df]">
                    <div className="relative">
                      <Search size={13} className="absolute left-2 top-2 text-[#8A9096]" />
                      <input
                        value={dishKeyword}
                        onChange={(e) => setDishKeyword(e.target.value)}
                        placeholder="搜索菜名 / 分类…"
                        className="w-full pl-7 pr-2 py-1.5 border border-[#e2e2df] rounded-[3px] text-xs outline-none focus:border-[#8A9096]"
                      />
                    </div>
                    <div className="mt-1 text-[11px] text-[#8A9096]">
                      已勾选 {selectedDishIds.length} 道 · 点击菜名做单店微调
                    </div>
                  </div>
                  <div className="flex-1 min-h-0 overflow-auto">
                    {filteredDishes.map((d) => (
                      <div
                        key={d.id}
                        className={`flex items-start gap-2 px-4 py-2 border-b border-[#f6f6f4] hover:bg-[#fcfcfb] ${
                          singleDishId === d.id ? 'bg-[#edf3ec]/40' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedDishIds.includes(d.id)}
                          onChange={() => toggleIn(selectedDishIds, d.id, setSelectedDishIds)}
                          className="mt-0.5 accent-[#2b593f]"
                        />
                        <button
                          type="button"
                          className="flex-1 min-w-0 text-left"
                          onClick={() => setSingleDishId(d.id)}
                        >
                          <div className="truncate font-medium">{d.name}</div>
                          <div className="text-[11px] text-[#8A9096]">¥{d.price} · {d.category}</div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {trucks.map((t) => {
                              const st = statusOf(d, t.truckId);
                              return (
                                <span
                                  key={t.truckId}
                                  className={`px-1.5 py-0.5 rounded-[3px] border text-[10px] ${STATUS_CLASS[st]}`}
                                >
                                  {t.name.replace(' ', '')}·{st}
                                </span>
                              );
                            })}
                          </div>
                        </button>
                      </div>
                    ))}
                    {filteredDishes.length === 0 && (
                      <div className="px-4 py-10 text-center text-[#8A9096]">无菜品数据</div>
                    )}
                  </div>
                </div>

                {/* 单店微调：价格 / 库存 / 售罄 */}
                <div className="w-[300px] shrink-0 flex flex-col bg-[#fcfcfb]">
                  <div className="shrink-0 px-3 py-2 border-b border-[#e2e2df] font-semibold">
                    {singleDishId ? `单店微调 · ${dishName(singleDishId)}` : '单店微调'}
                  </div>
                  <div className="flex-1 min-h-0 overflow-auto p-3">
                    {!singleDishId ? (
                      <div className="text-[11px] text-[#8A9096] leading-5">
                        点击左侧任意菜名，在此按门店分别设置价格 / 库存 / 售罄。
                        <br />
                        价格留空 = 用全局价；库存留空 = 不限。
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {trucks.map((t) => {
                          const draft = getDraft(singleDishId, t.truckId);
                          const soldOut = Boolean(
                            ctxMap[t.truckId]?.settings.find((s) => s.dish_id === singleDishId)?.sold_out
                          );
                          const st = ctxMap[t.truckId]?.settings.find((s) => s.dish_id === singleDishId);
                          return (
                            <div key={t.truckId} className="p-2 border border-[#e2e2df] rounded-[3px] bg-white">
                              <div className="flex items-center justify-between mb-2">
                                <span className="font-medium">{t.name}</span>
                                <label className="flex items-center gap-1 text-[11px] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={soldOut}
                                    onChange={(e) => void toggleSoldOut(singleDishId, t.truckId, e.target.checked)}
                                    className="accent-[#a01616]"
                                  />
                                  售罄
                                </label>
                              </div>
                              <div className="flex items-center gap-2 mb-1.5">
                                <span className="w-8 shrink-0 text-[#71767B]">价格</span>
                                <input
                                  type="number"
                                  value={draft.price}
                                  placeholder={`全局 ¥${dishes.find((d) => d.id === singleDishId)?.price ?? 0}`}
                                  onChange={(e) =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [draftKey(singleDishId, t.truckId)]: {
                                        ...draft,
                                        price: e.target.value
                                      }
                                    }))
                                  }
                                  onBlur={() => void commitDraft(singleDishId, t.truckId, 'price')}
                                  className="flex-1 min-w-0 px-2 py-1 border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#8A9096]"
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-8 shrink-0 text-[#71767B]">库存</span>
                                <input
                                  type="number"
                                  value={draft.stock}
                                  placeholder="不限"
                                  onChange={(e) =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [draftKey(singleDishId, t.truckId)]: {
                                        ...draft,
                                        stock: e.target.value
                                      }
                                    }))
                                  }
                                  onBlur={() => void commitDraft(singleDishId, t.truckId, 'stock')}
                                  className="flex-1 min-w-0 px-2 py-1 border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#8A9096]"
                                />
                                <span className="w-10 shrink-0 text-right text-[11px] text-[#8A9096]">
                                  {st?.stock == null ? '不限' : `余${st.stock}`}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 底部操作条 */}
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-t border-[#e2e2df] bg-[#fcfcfb]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void doBatch(selectedDishIds, selectedTruckIds, true)
                    }
                    className="px-3 py-1.5 rounded-[3px] border border-[#2b593f] text-[#244c35] hover:bg-[#edf3ec] disabled:opacity-50"
                  >
                    批量上架
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void doBatch(selectedDishIds, selectedTruckIds, false)
                    }
                    className="px-3 py-1.5 rounded-[3px] border border-[#e2e2df] text-[#5A5854] hover:bg-[#F6F6F4] disabled:opacity-50"
                  >
                    批量下架
                  </button>
                  {selectedDishIds.length > 0 && (
                    <button
                      type="button"
                      className="text-[11px] text-[#71767B] hover:underline"
                      onClick={() => setSelectedDishIds([])}
                    >
                      清空勾选
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAllStoresOnline}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[3px] bg-[#2b593f] text-white font-semibold shadow-sm hover:bg-[#244c35] disabled:opacity-50"
                >
                  <Layers size={14} />
                  全部门店一键上架
                </button>
              </div>
            </>
          )}

          {/* ============ B. 联动规则 ============ */}
          {tab === 'links' && (
            <div className="flex-1 min-h-0 overflow-auto p-4">
              <div className="mb-3 px-3 py-2 rounded-[3px] bg-[#fcfcfb] border border-[#e2e2df] text-[#5A5854]">
                触发菜售罄时，被联动菜自动置灰或隐藏。
              </div>

              {/* 新增表单 */}
              <div className="mb-4 p-3 border border-[#e2e2df] rounded-[3px]">
                <div className="flex items-center gap-1.5 mb-2 font-semibold">
                  <Plus size={13} /> 新增联动规则
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 text-[11px] text-[#71767B]">触发菜（售罄时触发）</div>
                    <DishPicker
                      dishes={dishes}
                      value={linkForm.triggerDishId}
                      onChange={(id) => setLinkForm((p) => ({ ...p, triggerDishId: id }))}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-[#71767B]">被联动菜</div>
                    <DishPicker
                      dishes={dishes}
                      value={linkForm.linkedDishId}
                      onChange={(id) => setLinkForm((p) => ({ ...p, linkedDishId: id }))}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-[#71767B]">模式</div>
                    <div className="flex gap-3">
                      {(['disable', 'hide'] as const).map((m) => (
                        <label key={m} className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="link-mode"
                            checked={linkForm.mode === m}
                            onChange={() => setLinkForm((p) => ({ ...p, mode: m }))}
                            className="accent-[#2b593f]"
                          />
                          {m === 'disable' ? '置灰' : '隐藏'}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-[#71767B]">范围</div>
                    <div className="flex gap-3">
                      {(['store', 'all'] as const).map((s) => (
                        <label key={s} className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="link-scope"
                            checked={linkForm.scope === s}
                            onChange={() => setLinkForm((p) => ({ ...p, scope: s }))}
                            className="accent-[#2b593f]"
                          />
                          {s === 'store' ? '同店' : '全部门店'}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-end gap-2">
                  <div className="flex-1">
                    <div className="mb-1 text-[11px] text-[#71767B]">备注（可选）</div>
                    <input
                      value={linkForm.note}
                      onChange={(e) => setLinkForm((p) => ({ ...p, note: e.target.value }))}
                      placeholder="如：套餐主菜售罄则配菜隐藏"
                      className="w-full px-2 py-1.5 border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#8A9096]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void saveLink()}
                    className="px-3 py-1.5 rounded-[3px] bg-[#2b593f] text-white hover:bg-[#244c35]"
                  >
                    保存规则
                  </button>
                </div>
              </div>

              {/* 规则列表 */}
              <div className="border border-[#e2e2df] rounded-[3px] overflow-hidden">
                <div className="grid grid-cols-[1fr_1fr_60px_70px_1fr_40px] gap-2 px-3 py-2 bg-[#fcfcfb] border-b border-[#e2e2df] text-[11px] text-[#71767B]">
                  <span>触发菜</span>
                  <span>被联动菜</span>
                  <span>模式</span>
                  <span>范围</span>
                  <span>备注</span>
                  <span />
                </div>
                {links.map((link) => (
                  <div
                    key={link.id}
                    className="grid grid-cols-[1fr_1fr_60px_70px_1fr_40px] gap-2 px-3 py-2 items-center border-b border-[#f6f6f4] last:border-b-0"
                  >
                    <span className="truncate" title={dishName(link.trigger_dish_id)}>
                      {dishName(link.trigger_dish_id)}
                    </span>
                    <span className="truncate" title={dishName(link.linked_dish_id)}>
                      {dishName(link.linked_dish_id)}
                    </span>
                    <span>{link.mode === 'disable' ? '置灰' : '隐藏'}</span>
                    <span>{link.scope === 'store' ? '同店' : '全部门店'}</span>
                    <span className="truncate text-[#71767B]" title={link.note || ''}>
                      {link.note || '—'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteLink(link.id)}
                      className="p-1 text-[#8A9096] hover:text-[#a01616]"
                      aria-label="删除规则"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {links.length === 0 && (
                  <div className="px-3 py-8 text-center text-[#8A9096]">暂无联动规则</div>
                )}
              </div>
            </div>
          )}

          {/* ============ C. 概览 ============ */}
          {tab === 'overview' && (
            <div className="flex-1 min-h-0 overflow-auto p-4">
              <div className="grid grid-cols-2 gap-3 mb-4">
                {[
                  { label: '本项目菜品', value: dishes.length, unit: '个' },
                  { label: '已配门店设置', value: configuredDishCount, unit: '个' },
                  { label: '当前门店售罄', value: soldOutCount, unit: '个' },
                  { label: '联动规则', value: links.length, unit: '条' }
                ].map((card) => (
                  <div key={card.label} className="p-4 border border-[#e2e2df] rounded-[3px] bg-[#fcfcfb]">
                    <div className="text-[11px] text-[#71767B] mb-1">{card.label}</div>
                    <div className="text-2xl font-semibold">
                      {card.value} <span className="text-xs font-normal text-[#8A9096]">{card.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-3 border border-[#e2e2df] rounded-[3px]">
                <div className="font-semibold mb-2">生效规则</div>
                <p className="text-[#5A5854] leading-6">
                  上架 = 全局上架 且 该店上架；售罄 = 该店售罄 或 联动触发 或 库存≤0；
                  价格 = 该店价（留空则用全局价）；库存为空表示不限量。
                  联动规则中，scope=同店 只影响本店，scope=全部门店 会跨店判断触发菜是否已售罄。
                </p>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
};

export default MerchantDishStorePanel;
