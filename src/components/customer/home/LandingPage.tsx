import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, QrCode, X } from 'lucide-react';
import { HomeEntrySections, type HomeBusinessStatus, type HomeDiningModeAlias } from './HomeEntrySections';
import { getTruckEntryConfig } from '../../../utils/truckEntryConfig';
import { getEntryTheme, getEntryThemeScopeStyle } from '../../../utils/entryTheme';
import { subscribeDomainChange } from '../../../utils/realtimeSync';
import type { Order } from '../../../types';
import './homeEntry.css';

interface LandingPageProps {
  truckId: string;
  truckName: string;
  locationName?: string;
  heroImage?: string;
  businessStatus: HomeBusinessStatus;
  diningMode: HomeDiningModeAlias;
  onDiningModeChange: (m: HomeDiningModeAlias) => void;
  /** 切换餐车（接 App 端 handleChangeTruck：清购物车 + 切菜单） */
  onChangeTruck: (id: string) => void;
  /** 餐车选项 [{id,name,address}] */
  truckOptions: { id: string; name: string; address?: string }[];
  /** 切车骨架过渡 */
  loading?: boolean;
  showToast?: (msg: string) => void;
  /** 进入点餐界面（CTA / 用餐模式确认） */
  onEnterMenu: () => void;
  /** 真实订单流（队列区块只读展示；App orders state 透传） */
  orders?: Order[];
}

/**
 * 食客端统一入口页（2026-11-29，stitch 首屏设计稿 React 化）。
 * 独立界面：首次加载后用户进入的第一屏；点「立即点餐」CTA 才进入点餐界面。
 * 出摊排期 / 优惠信息均按餐车（truckId）隔离，切车走骨架过渡。
 */
export const LandingPage: React.FC<LandingPageProps> = ({
  truckId, truckName, locationName, heroImage,
  businessStatus, diningMode, onDiningModeChange,
  onChangeTruck, truckOptions, loading, showToast, onEnterMenu, orders
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  useEffect(() => { if (!pickerOpen) return; const close = () => setPickerOpen(false); window.addEventListener('click', close); return () => window.removeEventListener('click', close); }, [pickerOpen]);

  /* 商家端在「餐车配置 → 食客首屏」编辑的卖点/时间/主图/排期，经 truck 域广播实时联动 */
  const [entryTick, setEntryTick] = useState(0);
  useEffect(() => subscribeDomainChange(['truck'], () => setEntryTick((t) => t + 1)), []);
  const entryCfg = useMemo(() => getTruckEntryConfig(truckId), [truckId, entryTick]);
  const heroSrc = entryCfg.heroImage || heroImage;

  /* 【P2】主题作用域：getEntryThemeScopeStyle 只在入口页容器上覆盖 obs-* / radius / 字重变量 ——
     Tailwind v4 工具类引用变量，容器内换肤；容器外（点餐/规格页）不继承，零污染。 */
  const theme = useMemo(() => getEntryTheme(truckId), [truckId, entryTick]);
  const themeStyle = useMemo(() => getEntryThemeScopeStyle(theme), [theme]);

  const currentTruck = useMemo(() => truckOptions.find((t) => t.id === truckId), [truckOptions, truckId]);
  const liveLabel = currentTruck?.name || truckName;
  const locLabel = currentTruck?.address || locationName || '';

  /* 【2026-12-01 重构画布 → P0 恢复真实渲染】入口页可插拔区块层已上线（entrySectionLayout），
     remix 真实现区块（海报/队列/位置）已迁入。本开关保留作为一键回退到空白占位画布的应急通道。 */
  const ENTRY_BLANK_PLACEHOLDER = false as boolean;

  if (ENTRY_BLANK_PLACEHOLDER) {
    return (
      <div className="obs-home-entry w-full min-h-full bg-obs-bg flex flex-col">
        {/* 顶栏占位：餐车切换按钮/会员码/关闭按钮仅保留结构，不渲染真实车名与交互 */}
        <header className="sticky top-0 z-30 bg-obs-bg/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-2 border-b border-obs-border">
          <div className="relative min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 w-full px-2.5 py-1.5 rounded-sm bg-obs-surface border border-obs-border">
              <span className="w-2 h-2 rounded-full shrink-0 bg-obs-muted" />
              <div className="h-3.5 w-44 rounded-sm obs-skeleton" />
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <div className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm bg-obs-bg border border-obs-border">
              <QrCode className="w-3.5 h-3.5 text-obs-muted" aria-hidden />
              <span className="text-[10.5px] font-semibold text-obs-muted">会员码</span>
            </div>
            <div className="w-[30px] h-[30px] rounded-sm bg-obs-chip border border-obs-border flex items-center justify-center">
              <X className="w-4 h-4 text-obs-muted" aria-hidden />
            </div>
          </div>
        </header>
        {/* 设计稿② ~ ⑤：Hero / 三栏模式 / 优惠轮播 / 出摊排期 —— 全部空白占位骨架 */}
        <HomeEntrySections
          loading
          truckId={truckId}
          truckName={truckName}
          businessStatus={businessStatus}
          diningMode={diningMode}
          onDiningModeChange={onDiningModeChange}
          onEnterMenu={onEnterMenu}
          orders={orders}
        />
      </div>
    );
  }

  return (
    <div className="obs-home-entry w-full min-h-full bg-obs-bg flex flex-col" style={themeStyle} data-entry-theme={theme.presetId}>
      {/* Top Utility Bar（设计稿①：餐车切换 + 会员码；加载/闭店为设计稿预览工具，线上闭店态由商家营业状态驱动） */}
      <header className="sticky top-0 z-30 bg-obs-bg/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-2 border-b border-obs-border">
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 overflow-hidden">
          <div className={`w-full h-full bg-gradient-to-r from-obs-green via-obs-amber to-obs-green ${loading ? 'animate-loader-sweep' : ''}`} />
        </div>
        {/* 左侧占满剩余空间（flex-1），按钮 w-full 使 truncate 真正生效——
            否则长车名按钮会溢出容器盖住右侧关闭按钮（实测遮挡） */}
        <div className="relative min-w-0 flex-1">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setPickerOpen((o) => !o); }}
            className="obs-btn-press inline-flex items-center gap-1.5 w-full px-2.5 py-1.5 rounded-sm bg-obs-surface border border-obs-border text-xs font-semibold text-obs-ink hover:border-obs-ink/50 hover:bg-obs-bg min-w-0 cursor-pointer"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${businessStatus.isOpen ? 'bg-obs-green obs-live-dot' : 'bg-obs-muted'}`} />
            <span className="truncate">{liveLabel}{locLabel ? ` · ${locLabel}` : ''}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-obs-muted shrink-0 transition-transform duration-200 ${pickerOpen ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          {pickerOpen && (
            <div className="absolute left-0 top-full mt-1 w-[240px] rounded-sm border border-obs-border bg-obs-bg shadow-lg z-40 overflow-hidden" onClick={(e) => e.stopPropagation()}>
              {truckOptions.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setPickerOpen(false); if (t.id !== truckId) onChangeTruck(t.id); }}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer hover:bg-obs-surface ${t.id === truckId ? 'text-obs-ink bg-obs-surface' : 'text-obs-muted'}`}
                >
                  <span className="truncate">{t.name}</span>
                  <span className="font-customer-mono text-[9.5px] text-obs-muted shrink-0 truncate max-w-[90px]">{t.address || ''}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => showToast?.('会员码功能即将上线，敬请期待')}
            className="obs-btn-press inline-flex items-center gap-1 px-2 py-1.5 rounded-sm bg-obs-bg border border-obs-border text-[10.5px] font-semibold text-obs-ink hover:border-obs-ink/50 hover:bg-obs-surface cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" aria-hidden />
            <span>会员码</span>
          </button>
          {/* 【2026-11-29 界面关闭按钮】关闭入口页 → 直接进入点餐界面 */}
          <button
            type="button"
            onClick={onEnterMenu}
            title="关闭入口页 · 进入点餐"
            className="obs-btn-press w-[30px] h-[30px] rounded-sm bg-obs-ink text-white flex items-center justify-center hover:bg-obs-ink/85 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
      </header>

      {/* 设计稿② ~ ⑤：Hero / 三栏模式（含快速领券） / 优惠轮播 / 出摊排期 */}
      <HomeEntrySections
        truckId={truckId}
        truckName={truckName}
        locationName={locationName}
        heroImage={heroSrc}
        openHours={entryCfg.openHours || '10:30 - 22:30'}
        sellingPoints={entryCfg.sellingPoints?.length ? entryCfg.sellingPoints : ['现熬汤底', '手工碱面']}
        businessStatus={businessStatus}
        diningMode={diningMode}
        onDiningModeChange={onDiningModeChange}
        onEnterMenu={onEnterMenu}
        loading={loading}
        showToast={showToast}
        orders={orders}
      />
    </div>
  );
};
