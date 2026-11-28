import { useState } from 'react';
import type { DishConfig, CouponItem, PromoActivity, TenantInfo } from '../data';
import { ResilientImage } from './ResilientImage';

export interface CartItem {
  id: string;
  dishId: string;
  dishTitle: string;
  dishImage: string;
  portions: string[];
  specsSummary: string;
  qty: number;
  unitGroupPrice: number;
  origGroupPrice: number;
}

interface PromoModalProps {
  open: boolean;
  onClose: () => void;
  activities: PromoActivity[];
  coupons: CouponItem[];
  claimedCouponIds: string[];
  onClaimCoupon: (id: string) => void;
}

export function PromoModal({
  open,
  onClose,
  activities,
  coupons,
  claimedCouponIds,
  onClaimCoupon,
}: PromoModalProps) {
  const [activeTab, setActiveTab] = useState<'activities' | 'coupons'>(activities.length ? 'activities' : 'coupons');

  // 无任何真实数据时整块不渲染，绝不回落到演示活动
  if (!open || (activities.length === 0 && coupons.length === 0)) return null;

  return (
    <div
      className="fixed inset-0 z-40 bg-obs-ink/50 flex items-end justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-obs-bg rounded-t-3xl p-5 flex flex-col gap-4 border-t border-obs-border animate-sheet-up">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-obs-ink">菜品活动与优惠券</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="w-8 h-8 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {activities.length > 0 && coupons.length > 0 && (
          <div
            role="tablist"
            aria-label="活动与优惠券"
            className="grid grid-cols-2 p-1 rounded-full bg-obs-surface border border-obs-border gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'activities'}
              onClick={() => setActiveTab('activities')}
              className={`py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'activities'
                  ? 'bg-obs-ink text-obs-bg'
                  : 'text-obs-muted hover:text-obs-ink'
              }`}
            >
              相关活动 ({activities.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'coupons'}
              onClick={() => setActiveTab('coupons')}
              className={`py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'coupons'
                  ? 'bg-obs-ink text-obs-bg'
                  : 'text-obs-muted hover:text-obs-ink'
              }`}
            >
              可用优惠券 ({coupons.length})
            </button>
          </div>
        )}

        {activeTab === 'activities' && activities.length > 0 ? (
          <div role="tabpanel" className="flex flex-col gap-2.5">
            {activities.map((act) => {
              const tagBg =
                act.tagStyle === 'amber'
                  ? 'bg-obs-amber text-obs-bg'
                  : act.tagStyle === 'green'
                    ? 'bg-obs-green text-obs-bg'
                    : 'bg-obs-ink text-obs-bg';
              return (
                <div
                  key={act.id}
                  className="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-start gap-2.5"
                >
                  <span className={`px-2 py-0.5 rounded-md text-xs font-semibold shrink-0 ${tagBg}`}>
                    {act.tag}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-obs-ink">{act.title}</p>
                    <p className="text-xs text-obs-muted mt-0.5">{act.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div role="tabpanel" className="flex flex-col gap-2.5">
            {coupons.map((cpn) => {
              const claimed = claimedCouponIds.includes(cpn.id);
              return (
                <div
                  key={cpn.id}
                  className="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="px-2.5 py-1.5 rounded-xl bg-obs-bg border border-obs-border text-center shrink-0">
                      <p className="font-customer-mono text-base font-semibold text-obs-green">{cpn.amountLabel}</p>
                      <p className="text-[10px] text-obs-muted">{cpn.thresholdLabel}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-obs-ink">{cpn.title}</p>
                      <p className="text-xs text-obs-muted mt-0.5">{cpn.validity}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onClaimCoupon(cpn.id)}
                    disabled={claimed}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      claimed
                        ? 'bg-obs-bg border border-obs-border text-obs-muted cursor-default'
                        : 'bg-obs-ink text-obs-bg hover:bg-obs-ink/90'
                    }`}
                  >
                    {claimed ? '已领取' : '立即领取'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface BreakdownSheetProps {
  open: boolean;
  onClose: () => void;
  discountLabel: string;
  qtyLabel: string;
  origTotal: number;
  portionSummary: string;
  totalExtra: number;
  totalSaved: number;
  couponDiscount: number;
  finalTotal: number;
}

export function BreakdownSheet({
  open,
  onClose,
  discountLabel,
  qtyLabel,
  origTotal,
  portionSummary,
  totalExtra,
  totalSaved,
  couponDiscount,
  finalTotal,
}: BreakdownSheetProps) {
  if (!open) return null;

  const extraSign = totalExtra >= 0 ? '+¥' : '-¥';

  return (
    <div
      className="fixed inset-0 z-20 bg-obs-ink/40 flex items-end justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-obs-bg rounded-t-3xl border-t border-obs-border px-5 pt-5 pb-32 flex flex-col gap-3.5 shadow-lg animate-sheet-up">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-obs-ink">折扣合计明细</h2>
            <span className="px-2 py-0.5 rounded-full bg-obs-green/10 text-obs-green text-[11px] font-semibold">
              {discountLabel}折
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="收起明细"
            className="w-7 h-7 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              keyboard_arrow_down
            </span>
          </button>
        </div>

        <div className="rounded-2xl bg-obs-surface border border-obs-border p-3.5 flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between text-obs-ink">
            <span className="text-obs-muted">
              菜品原价 <span className="font-display tabular-nums">{qtyLabel}</span>
            </span>
            <span className="font-customer-mono font-medium tabular-nums">¥{origTotal.toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between text-obs-ink">
            <span className="text-obs-muted">
              份量加价 <span>({portionSummary})</span>
            </span>
            <span className="font-customer-mono font-medium tabular-nums">
              {extraSign}
              {Math.abs(totalExtra).toFixed(2)}
            </span>
          </div>
          <div className="flex items-center justify-between text-obs-green">
            <span>招牌限时折扣立减</span>
            <span className="font-customer-mono font-medium tabular-nums">-¥{totalSaved.toFixed(2)}</span>
          </div>
          {couponDiscount > 0 && (
            <div className="flex items-center justify-between text-obs-green">
              <span>已领优惠券自动抵扣</span>
              <span className="font-customer-mono font-medium tabular-nums">
                -¥{couponDiscount.toFixed(2)}
              </span>
            </div>
          )}
          <div className="border-t border-obs-border pt-2.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-obs-ink">折后合计</span>
            <span className="font-customer-mono text-base font-semibold text-obs-green tabular-nums">
              ¥{finalTotal.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface QrCodeModalProps {
  open: boolean;
  onClose: () => void;
  dishTitle: string;
  portionSummary: string;
}

export function QrCodeModal({ open, onClose, dishTitle, portionSummary }: QrCodeModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const shareCode = `OBS-${dishTitle}-${portionSummary}`;

  const handleCopy = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareCode).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-obs-ink/50 flex items-end justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-obs-bg rounded-t-3xl p-5 flex flex-col gap-4 border-t border-obs-border animate-sheet-up">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-obs-ink">门店桌台专属码</h2>
            <p className="text-xs text-obs-muted mt-0.5">面食工坊 · 桌号 A08 · 扫码同桌加菜</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭专属码"
            className="w-8 h-8 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="rounded-2xl bg-obs-surface border border-obs-border p-5 flex flex-col items-center gap-3">
          <div className="w-40 h-40 rounded-2xl bg-obs-bg border border-obs-border p-3 flex items-center justify-center shadow-sm">
            <svg viewBox="0 0 21 21" className="w-full h-full text-obs-ink" aria-label="专属点餐二维码">
              <rect x="0" y="0" width="7" height="7" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <rect x="2" y="2" width="3" height="3" fill="currentColor" />
              <rect x="14" y="0" width="7" height="7" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <rect x="16" y="2" width="3" height="3" fill="currentColor" />
              <rect x="0" y="14" width="7" height="7" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <rect x="2" y="16" width="3" height="3" fill="currentColor" />
              <rect x="9" y="1" width="2" height="2" fill="currentColor" />
              <rect x="9" y="5" width="3" height="2" fill="currentColor" />
              <rect x="1" y="9" width="2" height="3" fill="currentColor" />
              <rect x="5" y="9" width="2" height="2" fill="currentColor" />
              <rect x="9" y="9" width="3" height="3" fill="currentColor" />
              <rect x="14" y="9" width="2" height="2" fill="currentColor" />
              <rect x="18" y="9" width="2" height="3" fill="currentColor" />
              <rect x="9" y="14" width="2" height="2" fill="currentColor" />
              <rect x="13" y="13" width="3" height="3" fill="currentColor" />
              <rect x="18" y="14" width="2" height="2" fill="currentColor" />
              <rect x="10" y="18" width="4" height="2" fill="currentColor" />
              <rect x="16" y="18" width="4" height="2" fill="currentColor" />
            </svg>
          </div>
          <div className="text-center">
            <p className="text-xs font-semibold text-obs-ink">
              当前配置：{dishTitle} ({portionSummary})
            </p>
            <p className="text-[11px] font-sans tabular-nums text-obs-muted mt-0.5">取餐口令 · A08-8824</p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="w-full py-2.5 rounded-full bg-obs-ink text-obs-bg text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-obs-ink/90 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              {copied ? 'check' : 'content_copy'}
            </span>
            <span>{copied ? '已复制点餐口令' : '复制同桌点餐口令'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface MenuAndCartModalProps {
  open: boolean;
  onClose: () => void;
  activeDishId: string;
  dishes: DishConfig[];
  onSelectDish: (dish: DishConfig) => void;
  cartItems: CartItem[];
  onUpdateCartQty: (id: string, delta: number) => void;
  onClearCart: () => void;
  onSubmitOrder: () => void;
  orderSubmitted: boolean;
  tenant?: TenantInfo;
}

export function MenuAndCartModal({
  open,
  onClose,
  activeDishId,
  dishes,
  onSelectDish,
  cartItems,
  onUpdateCartQty,
  onClearCart,
  onSubmitOrder,
  orderSubmitted,
  tenant,
}: MenuAndCartModalProps) {
  if (!open) return null;

  const cartTotal = cartItems.reduce((sum, item) => sum + item.unitGroupPrice * item.qty, 0);

  return (
    <div
      className="fixed inset-0 z-40 bg-obs-ink/50 flex items-end justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-obs-bg rounded-t-3xl p-5 flex flex-col gap-4 border-t border-obs-border max-h-[85vh] overflow-y-auto animate-sheet-up">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-obs-ink">{tenant?.storeName || '门店'} · 菜单与餐车</h2>
            <p className="text-xs text-obs-muted mt-0.5">切换菜品或查看已定制的餐车明细</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="返回详情"
            className="w-8 h-8 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Dish Switcher */}
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-obs-ink">招牌面食切换</p>
          <div className="grid grid-cols-2 gap-2.5">
            {dishes.map((dish) => {
              const isCurrent = dish.id === activeDishId;
              return (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => {
                    onSelectDish(dish);
                    onClose();
                  }}
                  className={`p-2 rounded-2xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-obs-ink text-obs-bg border-obs-ink'
                      : 'bg-obs-surface text-obs-ink border-obs-border hover:border-obs-ink'
                  }`}
                >
                  <ResilientImage
                    src={dish.slides[0].src}
                    alt={dish.title}
                    className="w-11 h-11 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{dish.title}</p>
                    <p
                      className={`font-display text-xs font-semibold mt-0.5 tabular-nums ${
                        isCurrent ? 'text-emerald-300' : 'text-obs-green'
                      }`}
                    >
                      ¥{dish.basePrice.toFixed(2)}起
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cart List */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-obs-ink">
              已选餐车 ({cartItems.reduce((s, i) => s + i.qty, 0)})
            </p>
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                className="text-[11px] font-medium text-obs-muted hover:text-red-600 cursor-pointer"
              >
                清空餐车
              </button>
            )}
          </div>

          {orderSubmitted ? (
            <div className="p-4 rounded-2xl bg-obs-surface border border-obs-green/40 flex flex-col items-center gap-2 text-center">
              <span className="material-symbols-outlined text-3xl text-obs-green" aria-hidden="true">
                check_circle
              </span>
              <p className="text-sm font-semibold text-obs-ink">下单成功 · 后厨现制中</p>
              <p className="text-xs text-obs-muted">取餐号 A08-12，预计约 8 分钟送达您的餐桌</p>
            </div>
          ) : cartItems.length === 0 ? (
            <div className="p-5 rounded-2xl bg-obs-surface border border-obs-border text-center text-xs text-obs-muted">
              餐车暂无菜品，请在详情页选择份量与佐料后点击「加入购物车」
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {cartItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-center justify-between gap-2.5"
                >
                  <ResilientImage
                    src={item.dishImage}
                    alt={item.dishTitle}
                    className="w-12 h-12 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-obs-ink truncate">
                      {item.dishTitle} · {item.portions.join(' + ')}
                    </p>
                    <p className="text-[11px] text-obs-muted truncate mt-0.5">
                      {item.specsSummary}
                    </p>
                    <p className="font-display text-xs font-semibold text-obs-green mt-1 tabular-nums">
                      ¥{(item.unitGroupPrice * item.qty).toFixed(2)}
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-full border border-obs-border bg-obs-bg px-1 py-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateCartQty(item.id, -1)}
                      aria-label="减少餐车数量"
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-obs-muted hover:text-obs-ink cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        remove
                      </span>
                    </button>
                    <span className="w-6 text-center font-customer-mono text-xs font-semibold tabular-nums">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateCartQty(item.id, 1)}
                      aria-label="增加餐车数量"
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-obs-ink cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        add
                      </span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {cartItems.length > 0 && !orderSubmitted && (
          <button
            type="button"
            onClick={onSubmitOrder}
            className="w-full py-3 rounded-full bg-obs-ink text-obs-bg text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-obs-ink/90 transition-colors cursor-pointer"
          >
            <span>确认下单</span>
            <span className="font-display tabular-nums">¥{cartTotal.toFixed(2)}</span>
          </button>
        )}
      </div>
    </div>
  );
}
