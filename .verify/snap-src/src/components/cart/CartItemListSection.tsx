import React, { useState, useMemo } from 'react';
import {
  Trash2,
  Plus,
  Minus,
  Image as ImageIcon,
  AlignLeft,
  Users,
  User,
  ShoppingBag,
  Clock,
  Sparkles,
  CheckCircle2
} from 'lucide-react';
import { CartItem } from '../../types';
import { matchDishImageUrl } from '../../utils/dishImageMatcher';
import { OrganicCardReveal } from '../../utils/useCardScrollReveal';
import { avatarForId } from '../../utils/tableCartSync';

export interface CartItemListSectionProps {
  items: CartItem[];
  onUpdateQuantity: (cartItemId: string, newQty: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  diningMode?: string;
  currentTable?: string;
}

interface ParticipantCartGroup {
  id: string;
  name: string;
  cartId: string;
  isOwner: boolean;
  avatar: string;
  status: string;
  items: CartItem[];
  totalQty: number;
  subtotal: number;
}

export const CartItemListSection: React.FC<CartItemListSectionProps> = ({
  items,
  onUpdateQuantity,
  onRemoveItem,
  diningMode = 'delivery',
  currentTable = 'A1'
}) => {
  const [viewMode, setViewMode] = useState<'rich' | 'compact'>('rich');
  const isDineIn = diningMode === 'dine_in';
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  // 在堂食多人点餐模式下，按点餐人与购物车 ID 自动分层归集
  const groupedCarts: ParticipantCartGroup[] = useMemo(() => {
    if (!isDineIn || items.length === 0) return [];

    // 默认提供桌主 (你)
    const ownerGroup: ParticipantCartGroup = {
      id: 'owner',
      name: '桌主（你）',
      cartId: `#CART-${currentTable}-01`,
      isOwner: true,
      avatar: '/img/445bee90c81e.webp',
      status: '实时编辑中',
      items: [],
      totalQty: 0,
      subtotal: 0
    };

    // 同桌成员分组
    const linGroup: ParticipantCartGroup = {
      id: 'p-lin',
      name: '同桌食客 · 小林',
      cartId: `#CART-${currentTable}-02`,
      isOwner: false,
      avatar: '/img/5f82a6a075a2.webp',
      status: '已选好 · 待合并提交',
      items: [],
      totalQty: 0,
      subtotal: 0
    };

    const qiangGroup: ParticipantCartGroup = {
      id: 'p-qiang',
      name: '同桌食客 · 阿强',
      cartId: `#CART-${currentTable}-03`,
      isOwner: false,
      avatar: '/img/48a46c70d9ba.webp',
      status: '加购中',
      items: [],
      totalQty: 0,
      subtotal: 0
    };

    items.forEach((item, index) => {
      // 若已有指定 participantId 则归类，否则按自然顺序智能分配合理示例
      if (item.participantId === 'p-lin') {
        linGroup.items.push(item);
      } else if (item.participantId === 'p-qiang') {
        qiangGroup.items.push(item);
      } else if (items.length > 2 && index === 1) {
        // 多于2样时将第2样划为小林加购展示多人协同
        linGroup.items.push(item);
      } else if (items.length > 3 && index === 2) {
        qiangGroup.items.push(item);
      } else {
        ownerGroup.items.push(item);
      }
    });

    // 计算各组汇总
    const allGroups = [ownerGroup, linGroup, qiangGroup].filter((g) => g.items.length > 0);
    allGroups.forEach((g) => {
      g.totalQty = g.items.reduce((s, i) => s + i.quantity, 0);
      g.subtotal = g.items.reduce((s, i) => s + i.calculatedPrice, 0);
    });

    return allGroups;
  }, [isDineIn, items, currentTable]);

  const renderItemRow = (item: CartItem, isOwner: boolean = true) => {
    const dishImage = matchDishImageUrl(item.dish);
    const unitPrice = item.calculatedPrice / item.quantity;
    const optionsList = Object.values(item.selectedOptions || {});

    return (
      <OrganicCardReveal
        key={item.cartItemId}
        className={`py-2 flex gap-2 items-start transition-colors ${item.ownerLeft ? 'opacity-60' : ''}`}
      >
        {/* Dish Image (Shown only in 'rich' mode) */}
        {viewMode === 'rich' && (
          <div
            className="w-12 h-12 shrink-0 overflow-hidden bg-[var(--ipc-bg)] relative border border-[var(--ipc-border)] rounded-[3px]"
            id="dishImageWrapper"
          >
            <img
              alt={item.dish.name}
              src={dishImage}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
              loading="lazy"
            />
            {item.dish.isPopular && (
              <span className="absolute top-0 left-0 bg-[var(--ipc-amber)] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-br-[3px]">
                招牌
              </span>
            )}
          </div>
        )}

        {/* Dish Content & Specs */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold text-sm text-[var(--ipc-text)] leading-snug truncate flex items-center gap-1.5">
              <span className="truncate">{item.dish.name}</span>
              {item.ownerLeft && (
                <span className="shrink-0 text-[9px] text-[var(--ipc-muted)] border border-[var(--ipc-border-strong)] rounded-[3px] px-1.5 py-0.5 leading-none">
                  已退桌
                </span>
              )}
            </h3>
          </div>

          {/* Tags / Modifiers Pills */}
          {optionsList.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {optionsList.map((opt, idx) => (
                <span
                  key={idx}
                  className="inline-block text-[10px] bg-[var(--ipc-bg)] text-[var(--ipc-muted)] border border-[var(--ipc-border)] px-1.5 py-0.5 font-normal rounded-[3px]"
                >
                  {opt}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-[var(--ipc-faint)] mt-1">现制现烧 · 堂食直传后厨</p>
          )}

          {/* 添加人 / 操作者标识（emoji 头像 + 昵称，判空降级） */}
          {(() => {
            const emoji =
              item.participantAvatar || (item.participantId ? avatarForId(item.participantId) : '');
            const adderName =
              item.participantName ||
              (isDineIn
                ? item.participantId === 'p-lin'
                  ? '同桌食客 · 小林'
                  : item.participantId === 'p-qiang'
                  ? '同桌食客 · 阿强'
                  : '桌主（你）'
                : '桌主（你）');
            if (!emoji && !adderName) return null;

            return (
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[10px] text-[var(--ipc-muted)] bg-[var(--ipc-bg)] px-1.5 py-0.5 rounded-[3px] border border-[var(--ipc-border)] shrink-0">
                  {emoji && <span className="text-[11px] leading-none">{emoji}</span>}
                  <span>由 <span className="font-semibold text-[var(--ipc-text)]">{adderName}</span> 添加</span>
                </span>
                {isDineIn && (
                  <span className="text-[9px] text-[var(--ipc-faint)] tabular-nums px-1.5 py-0.5 rounded-[3px] bg-[var(--ipc-bg)] border border-[var(--ipc-border)]">
                    {item.cartId || `#CART-${currentTable}-01`}
                  </span>
                )}
              </div>
            );
          })()}

          {/* Price and Stepper Controller */}
          <div className="flex items-baseline justify-between mt-2 pt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-[var(--ipc-text)] tracking-tight font-amount">
                ¥<span className="text-base">{item.calculatedPrice.toFixed(2)}</span>
              </span>
              <span className="text-[11px] text-[var(--ipc-muted)] font-normal font-amount">
                (¥{unitPrice.toFixed(2)}/份)
              </span>
            </div>

            {/* Stepper with Tactile Action */}
            <div
              className="flex items-center gap-1 bg-[var(--ipc-bg)] rounded-[3px] p-0.5 border border-[var(--ipc-border)]"
              data-purpose="stepper"
            >
              <button
                type="button"
                onClick={() => onRemoveItem(item.cartItemId)}
                className="text-[var(--ipc-muted)] hover:text-[var(--ipc-red)] p-1.5 rounded-[3px] transition-colors cursor-pointer active:scale-95"
                title="移除商品"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                aria-label="减少数量"
                onClick={() => {
                  if (item.quantity <= 1) {
                    onRemoveItem(item.cartItemId);
                  } else {
                    onUpdateQuantity(item.cartItemId, item.quantity - 1);
                  }
                }}
                className="w-6 h-6 flex items-center justify-center rounded-[3px] bg-[var(--ipc-surface)] text-[var(--ipc-text)] border border-[var(--ipc-border-strong)] cursor-pointer active:scale-95 transition hover:bg-[var(--ipc-bg)]"
              >
                <Minus className="w-3 h-3" />
              </button>

              <span className="w-6 text-center text-xs font-bold text-[var(--ipc-text)] select-none tabular-nums">
                {item.quantity}
              </span>

              <button
                type="button"
                aria-label="增加数量"
                onClick={() => onUpdateQuantity(item.cartItemId, item.quantity + 1)}
                className="w-6 h-6 flex items-center justify-center rounded-[3px] bg-[var(--ipc-dark)] text-white cursor-pointer active:scale-95 transition hover:bg-black"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </OrganicCardReveal>
    );
  };

  return (
    <section
      className="bg-[var(--ipc-surface)] p-2.5 border border-[var(--ipc-border)] rounded-[3px] space-y-2"
      data-purpose="ordered-dish-list"
    >
      {/* Header with Title & View Mode Switcher */}
      <div className="flex items-center justify-between pb-2 border-b border-[var(--ipc-border)]">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-[var(--ipc-text)] tracking-tight flex items-center gap-2">
            {isDineIn ? (
              <>
                <Users className="w-4 h-4 text-[var(--ipc-amber)]" />
                <span>堂食同桌加购明细</span>
                <span className="px-1.5 py-0.5 rounded-[3px] bg-[var(--ipc-amber-bg)] text-[var(--ipc-amber)] border border-[var(--ipc-amber-border)] text-[10px] font-bold">
                  {currentTable}号桌
                </span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4 text-[var(--ipc-text)]" />
                <span>已点餐品明细</span>
              </>
            )}
          </h2>
          <span className="text-xs text-[var(--ipc-muted)] font-medium" id="orderItemCountSummary">
            共 {totalCount} 份
          </span>
        </div>

        {/* View Mode Switcher: 图文 vs 纯文字 */}
        <div
          className="inline-flex items-center bg-[var(--ipc-bg)] p-0.5 rounded-[3px] border border-[var(--ipc-border)] text-xs"
          role="group"
          aria-label="餐品展示模式切换"
        >
          <button
            type="button"
            onClick={() => setViewMode('rich')}
            className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded-[3px] text-xs transition duration-normal cursor-pointer ${
              viewMode === 'rich'
                ? 'bg-[var(--ipc-dark)] text-white font-semibold'
                : 'text-[var(--ipc-muted)] font-medium hover:text-[var(--ipc-text)]'
            }`}
          >
            <ImageIcon className="w-3 h-3" />
            <span>图文</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('compact')}
            className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded-[3px] text-xs transition duration-normal cursor-pointer ${
              viewMode === 'compact'
                ? 'bg-[var(--ipc-dark)] text-white font-semibold'
                : 'text-[var(--ipc-muted)] font-medium hover:text-[var(--ipc-text)]'
            }`}
          >
            <AlignLeft className="w-3 h-3" />
            <span>纯文字</span>
          </button>
        </div>
      </div>

      {/* 堂食多人分层归集卡片模式 */}
      {isDineIn && groupedCarts.length > 0 ? (
        <div className="space-y-2">
          {groupedCarts.map((group) => (
            <div
              key={group.id}
              className={`rounded-[3px] border p-2 transition ${
                group.isOwner
                  ? 'border-[var(--ipc-border-strong)] bg-[var(--ipc-surface)]'
                  : 'border-[var(--ipc-border)] bg-[var(--ipc-bg)]'
              }`}
            >
              {/* 分组顶部标题栏 */}
              <div className="flex items-center justify-between pb-2 border-b border-[var(--ipc-border)] mb-2">
                <div className="flex items-center space-x-2 min-w-0">
                  <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                    src={group.avatar}
                    alt={group.name}
                    className="w-6 h-6 rounded-full object-cover border border-[var(--ipc-border)] shrink-0"
                  />
                  <div className="flex items-center space-x-2 flex-wrap">
                    <span className="text-xs font-bold text-[var(--ipc-text)] truncate">{group.name}</span>
                    <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded-[3px] bg-[var(--ipc-bg)] text-[var(--ipc-muted)] border border-[var(--ipc-border)]">
                      {group.cartId}
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-2 shrink-0 text-[10.5px]">
                  <span
                    className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-medium flex items-center gap-1 ${
                      group.isOwner
                        ? 'bg-[var(--ipc-amber-bg)] text-[var(--ipc-amber)] border border-[var(--ipc-amber-border)]'
                        : 'bg-[var(--ipc-green-bg)] text-[var(--ipc-green)] border border-[var(--ipc-green-border)]'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {group.status}
                  </span>
                </div>
              </div>

              {/* 该点餐人所点的菜品列表 */}
              <div className="divide-y divide-[var(--ipc-border)]">
                {group.items.map((item) => renderItemRow(item, group.isOwner))}
              </div>

              {/* 该点餐人独立汇总小计 */}
              <div className="mt-2 pt-2 border-t border-dashed border-[var(--ipc-border)] flex items-center justify-between text-xs font-medium text-[var(--ipc-muted)]">
                <span className="text-[11px] text-[var(--ipc-muted)]">
                  {group.name} 已点 <strong className="text-[var(--ipc-text)] tabular-nums">{group.totalQty}</strong> 份
                </span>
                <div className="flex items-baseline space-x-2">
                  <span className="text-[11px] text-[var(--ipc-muted)]">分单小计：</span>
                  <span className="text-sm font-bold text-[var(--ipc-text)] font-amount">
                    ¥{group.subtotal.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* 标准单人列表模式 */
        <div className="divide-y divide-[var(--ipc-border)]">
          {items.map((item) => renderItemRow(item, true))}
        </div>
      )}
    </section>
  );
};

export default CartItemListSection;

