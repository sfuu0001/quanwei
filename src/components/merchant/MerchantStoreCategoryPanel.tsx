/**
 * MerchantStoreCategoryPanel.tsx —— 商家端「门店分类侧边栏」配置面板（2026-11-19 V1）
 * ----------------------------------------------------------------------------
 * 按门店配置顾客端侧边栏：勾选显隐、上下移排序、显示名覆盖。
 * 写入走 storeCategoryEngine.setStoreCategoryConfig（本地 + WB 云 + menu 域跨端广播），
 * 未配置的店回退全局默认（面板内显示"使用全局默认"状态）。
 * createPortal 挂 document.body，规避宿主 3D transform 层叠上下文（铁律）。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Check, RotateCcw, Store, Ticket, X } from 'lucide-react';
import { getAllCategories, getCategorySidebarName } from '../../data/dishCategories';
import { getAllTruckConfigs } from '../../utils/truckLocationEngine';
import {
  getStoreCategoryConfig,
  removeStoreCategoryConfig,
  setStoreCategoryConfig,
  type StoreCategoryItem
} from '../../utils/storeCategoryEngine';
// 【2026-11-20 优惠券包】标签主题色引擎（本地 + menu 域跨端广播，顾客端实时生效）
import {
  COUPON_WALLET_COLOR_PRESETS,
  DEFAULT_COUPON_WALLET_COLOR,
  getCouponWalletColor,
  resetCouponWalletColor,
  setCouponWalletColor
} from '../../utils/couponWalletThemeEngine';

interface Props {
  currentTruckId?: string;
  showToast?: (msg: string, detail?: string) => void;
  onClose?: () => void;
}

interface Row {
  categoryId: string;
  name: string;
  visible: boolean;
  displayName: string;
}

/** 'popular' 固定排最前（顾客端热销位），其余按全局注册表顺序 */
function buildRows(truckId: string): Row[] {
  const cfg = getStoreCategoryConfig(truckId);
  const orderOf = (id: string) => cfg?.items.find((it) => it.categoryId === id)?.order ?? 9999;
  const cats = [
    { id: 'popular', name: '热销推荐' },
    ...getAllCategories().map((c) => ({ id: c.id, name: getCategorySidebarName(c.id, c.name) }))
  ];
  return cats
    .map((c) => {
      const item = cfg?.items.find((it) => it.categoryId === c.id);
      return {
        categoryId: c.id,
        name: c.name,
        visible: item ? item.visible : true,
        displayName: item?.displayName?.trim() || ''
      };
    })
    .sort((a, b) => {
      if (a.categoryId === 'popular') return -1;
      if (b.categoryId === 'popular') return 1;
      return orderOf(a.categoryId) - orderOf(b.categoryId);
    });
}

function toItems(rows: Row[]): StoreCategoryItem[] {
  const visible = rows.filter((r) => r.visible);
  return rows.map((r) => {
    const idx = visible.findIndex((v) => v.categoryId === r.categoryId);
    return {
      categoryId: r.categoryId,
      visible: r.visible,
      // 隐藏项排在已排序可见项之后（order 只在可见集内有意义）
      order: idx >= 0 ? idx : visible.length + rows.indexOf(r),
      displayName: r.displayName.trim() || undefined,
      hideWhenEmpty: true
    };
  });
}

export const MerchantStoreCategoryPanel: React.FC<Props> = ({ currentTruckId, showToast, onClose }) => {
  const trucks = useMemo(() => getAllTruckConfigs().map((t) => ({ id: t.id, name: t.name })), []);
  const [truckId, setTruckId] = useState(currentTruckId || trucks[0]?.id || 'truck-01');
  const [rows, setRows] = useState<Row[]>(() => buildRows(currentTruckId || trucks[0]?.id || 'truck-01'));
  const [saving, setSaving] = useState(false);
  // 【2026-11-19 补充规则】自动分配模式：未配置店默认 true（跟随本店菜品分类自动隔离）
  const [autoAssign, setAutoAssign] = useState<boolean>(() => {
    const cfg = getStoreCategoryConfig(currentTruckId || trucks[0]?.id || 'truck-01');
    return cfg ? cfg.autoAssign !== false : true;
  });
  // 【2026-11-20 优惠券包】标签主题色（跟随所选门店重读；预设色板即点即存）
  const [walletColor, setWalletColor] = useState<string>(
    () => getCouponWalletColor(currentTruckId || trucks[0]?.id || 'truck-01')
  );

  useEffect(() => {
    setRows(buildRows(truckId));
    const cfg = getStoreCategoryConfig(truckId);
    setAutoAssign(cfg ? cfg.autoAssign !== false : true);
    setWalletColor(getCouponWalletColor(truckId));
  }, [truckId]);

  const handlePickWalletColor = (color: string, label: string) => {
    setWalletColor(color);
    setCouponWalletColor(truckId, color); // 本地落盘 + menu 域广播，顾客端实时生效
    showToast?.(`优惠券包标签已改为「${label}」`, '顾客端侧边栏入口已实时生效');
  };

  const handleResetWalletColor = () => {
    resetCouponWalletColor(truckId);
    setWalletColor(DEFAULT_COUPON_WALLET_COLOR);
    showToast?.('优惠券包标签已恢复默认红', '顾客端侧边栏入口已实时生效');
  };

  const hasConfig = !!getStoreCategoryConfig(truckId);

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...rows];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    if (next[idx].categoryId === 'popular' || next[target].categoryId === 'popular') return; // 热销固定首位
    [next[idx], next[target]] = [next[target], next[idx]];
    setRows(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await setStoreCategoryConfig(truckId, toItems(rows), autoAssign);
      showToast?.(
        autoAssign ? '门店分类已保存（自动分配）' : '门店分类已保存（手动清单）',
        '顾客端侧边栏已实时生效'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    await removeStoreCategoryConfig(truckId);
    resetCouponWalletColor(truckId); // 【2026-11-20 优惠券包】恢复全局默认时顺带还原券包标签色
    setWalletColor(DEFAULT_COUPON_WALLET_COLOR);
    setRows(buildRows(truckId));
    setAutoAssign(true);
    showToast?.('已恢复全局默认', '该店侧边栏回到自动分配模式');
  };

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50" onClick={onClose}>
      <div
        className="w-full max-w-[560px] max-h-[86vh] flex flex-col bg-white rounded-lg border border-neutral-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头 */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 bg-neutral-50">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-neutral-700" />
            <span className="text-sm font-bold text-neutral-900">门店分类侧边栏配置</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-neutral-200 cursor-pointer">
            <X className="w-4 h-4 text-neutral-600" />
          </button>
        </div>

        {/* 门店选择 */}
        <div className="px-4 pt-3 pb-2 border-b border-neutral-100">
          <div className="flex flex-wrap gap-1.5">
            {trucks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTruckId(t.id)}
                className={`px-2.5 py-1 text-xs rounded border cursor-pointer transition-colors ${
                  t.id === truckId
                    ? 'bg-neutral-900 border-neutral-900 text-white font-bold'
                    : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
          {!hasConfig && (
            <p className="mt-2 text-[11px] text-neutral-500">该店暂无独立配置，当前使用全局默认分类。</p>
          )}
          {/* 【2026-11-19 补充规则】自动分配开关 */}
          <label className="mt-2 flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoAssign}
              onChange={(e) => setAutoAssign(e.target.checked)}
              className="w-4 h-4 accent-neutral-900 cursor-pointer"
            />
            <span className="text-xs font-bold text-neutral-800">自动分配（推荐）</span>
            <span className="text-[11px] text-neutral-500">
              开启后本店标签自动跟随该店在售菜品分类（自动隔离无货分类）；关闭则按下方清单手动管理。
            </span>
          </label>
        </div>

        {/* 【2026-11-20 优惠券包】标签主题色（即点即存，顾客端实时生效） */}
        <div className="px-4 py-3 border-b border-neutral-100">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Ticket className="w-3.5 h-3.5 shrink-0" style={{ color: walletColor }} />
              <span className="text-xs font-bold text-neutral-800 whitespace-nowrap">「优惠券包」标签颜色</span>
              <span className="text-[11px] text-neutral-500 truncate">顾客端侧边栏入口主题色，点选即实时生效</span>
            </div>
            <button
              type="button"
              onClick={handleResetWalletColor}
              className="text-[11px] text-neutral-500 hover:text-neutral-800 underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              恢复默认红
            </button>
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            {COUPON_WALLET_COLOR_PRESETS.map((c) => {
              const isActive = walletColor.toLowerCase() === c.value.toLowerCase();
              return (
                <button
                  key={c.key}
                  type="button"
                  title={c.label}
                  onClick={() => handlePickWalletColor(c.value, c.label)}
                  className={`w-7 h-7 rounded-full cursor-pointer border-2 transition-transform hover:scale-110 active:scale-95 ${
                    isActive ? 'border-neutral-900 scale-110 shadow-md' : 'border-neutral-200'
                  }`}
                  style={{ backgroundColor: c.value }}
                >
                  {isActive && <Check className="w-3.5 h-3.5 text-white mx-auto drop-shadow" />}
                </button>
              );
            })}
            <span className="text-[11px] text-neutral-400 tabular-nums ml-1">当前 {walletColor.toUpperCase()}</span>
          </div>
        </div>

        {/* 分类列表 */}
        <div className={`flex-1 min-h-0 overflow-y-auto px-4 py-2 ${autoAssign ? 'opacity-50 pointer-events-none' : ''}`}>
          {autoAssign && (
            <p className="py-2 text-[11px] text-neutral-500">自动分配模式：下方清单暂不生效，关闭开关后可手动调整。</p>
          )}
          {rows.map((r, idx) => (
            <div
              key={r.categoryId}
              className="flex items-center gap-2 py-2 border-b border-neutral-100 last:border-b-0"
            >
              <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={r.visible}
                  onChange={(e) => {
                    const next = [...rows];
                    next[idx] = { ...r, visible: e.target.checked };
                    setRows(next);
                  }}
                  className="w-4 h-4 accent-neutral-900 cursor-pointer"
                />
                <span className="text-xs text-neutral-800 truncate">{r.name}</span>
              </label>
              <input
                type="text"
                value={r.displayName}
                placeholder="本店显示名（可选）"
                onChange={(e) => {
                  const next = [...rows];
                  next[idx] = { ...r, displayName: e.target.value };
                  setRows(next);
                }}
                className="w-36 px-2 py-1 text-xs border border-neutral-200 rounded focus:outline-none focus:border-neutral-500"
              />
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0 || r.categoryId === 'popular' || rows[idx - 1]?.categoryId === 'popular'}
                  className="p-1 rounded hover:bg-neutral-100 disabled:opacity-25 disabled:hover:bg-transparent cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-neutral-600" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === rows.length - 1 || r.categoryId === 'popular' || rows[idx + 1]?.categoryId === 'popular'}
                  className="p-1 rounded hover:bg-neutral-100 disabled:opacity-25 disabled:hover:bg-transparent cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-neutral-600" />
                </button>
              </div>
            </div>
          ))}
          <p className="pt-2 text-[11px] text-neutral-500">
            「热销推荐」固定首位。0 款菜品的分类在顾客端自动隐藏；隐藏的分类即使有货也不出现在侧边栏。
          </p>
        </div>

        {/* 底部操作 */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-neutral-200 bg-neutral-50">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-neutral-700 border border-neutral-200 rounded bg-white hover:bg-neutral-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            恢复全局默认
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs text-neutral-700 border border-neutral-200 rounded bg-white hover:bg-neutral-100 cursor-pointer"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-1.5 text-xs font-bold text-white bg-neutral-900 rounded hover:bg-black disabled:opacity-50 cursor-pointer"
            >
              {saving ? '保存中…' : '保存并实时生效'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
