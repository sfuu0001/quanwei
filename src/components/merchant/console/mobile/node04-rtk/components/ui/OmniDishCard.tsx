import React, { useRef, useState, useEffect, useMemo } from 'react';
import { OrderItem, Order } from '../../types';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from './CashRegisterTicker';

export type SqueezeTier = 'regular' | 'compact' | 'dense';

interface OmniDishCardProps {
  item: OrderItem;
  order: Order;
  index: number;
  isGridTwoCol?: boolean;
  onStrikeDish: (order: Order, item: OrderItem) => void;
  onRollbackDish: (orderId: string, item: OrderItem) => void;
  onExpediteDish?: (orderId: string, itemId: string, dishName: string) => void;
  onServeDish?: (orderId: string, itemId: string, dishName: string) => void;
}

const ACTION_DRAWER_WIDTH = 138; // 划菜上桌 + 催单 抽屉总宽度 (px)

export const OmniDishCard: React.FC<OmniDishCardProps> = ({
  item,
  order,
  index,
  isGridTwoCol = false,
  onStrikeDish,
  onRollbackDish,
  onExpediteDish,
  onServeDish,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(360);
  const [isShaking, setIsShaking] = useState(false);
  const [recentlyStruck, setRecentlyStruck] = useState(false);

  // 微信消息式手指向左滑动手势状态 (WeChat-style Swipe-Left Gesture)
  const [dragOffset, setDragOffset] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const startCoordRef = useRef<{ x: number; y: number } | null>(null);
  const currentDragRef = useRef<number>(0);
  const isHorizontalSwipeRef = useRef<boolean | null>(null);

  // 本地催单计数与上桌状态缓存
  const [localRushCount, setLocalRushCount] = useState<number>(item.rushCount || 0);

  useEffect(() => {
    if (typeof item.rushCount === 'number') {
      setLocalRushCount(item.rushCount);
    }
  }, [item.rushCount]);

  // ResizeObserver 自适应容器宽度监听，精准防挤压计算
  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };
    updateWidth();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentRect.width;
          if (w > 0) setContainerWidth(w);
        }
      });
      ro.observe(containerRef.current);
    }

    return () => {
      if (ro) ro.disconnect();
    };
  }, []);

  // 计算当前文字层级阶梯 (Squeeze Tier)
  const squeezeTier: SqueezeTier = useMemo(() => {
    if (isGridTwoCol || containerWidth < 275) return 'dense';
    if (containerWidth < 360) return 'compact';
    return 'regular';
  }, [isGridTwoCol, containerWidth]);

  // 序号格式化 (01, 02...)
  const indexLabel = String(index + 1).padStart(2, '0');

  // 状态判定
  const isStruck = Boolean(item.struck);
  const isDone = order.status === 'done';
  const isKitchen = order.status === 'kitchen';
  const isPending = order.status === 'pending';
  const isRefundAudit = order.status === 'refund_audit';
  const isServed = Boolean(item.isServed) || (isStruck && !item.strikeOffInfo);

  // 档口映射
  const stationInfo = useMemo(() => {
    const station = item.station || 'grill';
    switch (station) {
      case 'bar':
        return {
          regular: '水吧冷饮',
          compact: '水吧',
          dense: '吧',
          tone: 'emerald' as const,
          defaultStatus: '冷萃现制 · 待出吧',
          icon: 'local_cafe',
        };
      case 'dessert':
        return {
          regular: '西点烘焙',
          compact: '烘焙',
          dense: '焙',
          tone: 'orange' as const,
          defaultStatus: '烘焙候炉 18m',
          icon: 'cake',
        };
      case 'grill':
      default:
        return {
          regular: '现炙烤台',
          compact: '炙烤',
          dense: '烤',
          tone: 'blue' as const,
          defaultStatus: '炙烤制作 · 盘温 55°C',
          icon: 'outdoor_grill',
        };
    }
  }, [item.station]);

  // 档口徽标样式
  const stationBadgeClass = useMemo(() => {
    if (stationInfo.tone === 'blue') {
      return 'bg-[#eef3fa] text-[#35404e] border border-[#c9d8ec]';
    }
    if (stationInfo.tone === 'orange') {
      return 'bg-[#fdf6e3] text-[#8f4d00] border border-[#f7e9c9]';
    }
    return 'bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc]';
  }, [stationInfo.tone]);

  // 第二行状态描述文本 (严格不折行)
  const statusLineText = useMemo(() => {
    if (isServed) {
      return item.servedTime
        ? `已送达 (${item.servedTime.slice(0, 5)} 签收)`
        : '已划齐送达 (餐前即享)';
    }
    if (isStruck && item.strikeOffInfo?.reason) {
      return `已作废: ${item.strikeOffInfo.reason}`;
    }
    if (isDone) {
      return '已送达 (餐前即享)';
    }
    if (isKitchen) {
      if (localRushCount > 0) {
        return `后厨加急出单中 (客催 ${localRushCount} 次)`;
      }
      return item.spec ? `现制: ${item.spec}` : stationInfo.defaultStatus;
    }
    if (isPending) {
      return '排单候锅 · 待接单确认';
    }
    if (isRefundAudit) {
      return '食客退单审核 · 暂停制作';
    }
    return item.spec || '现制制作中';
  }, [isServed, isStruck, item.strikeOffInfo, item.servedTime, isDone, isKitchen, localRushCount, isPending, isRefundAudit, item.spec, stationInfo.defaultStatus]);

  // 菜名自适应字号
  const dishNameClass = useMemo(() => {
    const len = item.name.length;
    if (squeezeTier === 'dense') {
      if (len > 8) return 'text-[10px]';
      return 'text-[11px]';
    }
    if (squeezeTier === 'compact') {
      if (len > 10) return 'text-[11.5px]';
      return 'text-[12px]';
    }
    if (len > 12) return 'text-[12px]';
    return 'text-[13px]';
  }, [squeezeTier, item.name]);

  // ==================== 类似微信消息：手指向左滑动手势引擎 ====================
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    startCoordRef.current = { x: t.clientX, y: t.clientY };
    currentDragRef.current = isOpen ? ACTION_DRAWER_WIDTH : 0;
    isHorizontalSwipeRef.current = null;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!startCoordRef.current) return;
    const t = e.touches[0];
    const deltaX = t.clientX - startCoordRef.current.x;
    const deltaY = t.clientY - startCoordRef.current.y;

    if (isHorizontalSwipeRef.current === null) {
      if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
        isHorizontalSwipeRef.current = Math.abs(deltaX) > Math.abs(deltaY);
      }
    }

    if (!isHorizontalSwipeRef.current) return;

    // deltaX < 0 表示手指向左滑 (拉出右侧操作条)
    let newOffset = (isOpen ? ACTION_DRAWER_WIDTH : 0) - deltaX;
    if (newOffset < 0) {
      newOffset = newOffset * 0.2; // 向右过度滑动时的阻尼
    } else if (newOffset > ACTION_DRAWER_WIDTH) {
      newOffset = ACTION_DRAWER_WIDTH + (newOffset - ACTION_DRAWER_WIDTH) * 0.25; // 超过右侧抽屉时的阻尼
    }

    currentDragRef.current = newOffset;
    setDragOffset(Math.max(0, newOffset));
  };

  const handleTouchEnd = () => {
    if (!startCoordRef.current) return;
    setIsDragging(false);

    // 吸附判断逻辑 (类似微信)：滑过 38px 阈值即完全吸附展开抽屉，否则回弹关闭
    if (currentDragRef.current > (isOpen ? ACTION_DRAWER_WIDTH - 25 : 38)) {
      setDragOffset(ACTION_DRAWER_WIDTH);
      setIsOpen(true);
    } else {
      setDragOffset(0);
      setIsOpen(false);
    }

    startCoordRef.current = null;
    isHorizontalSwipeRef.current = null;
  };

  // 支持电脑端鼠标左键拖拽 (方便预览与测试)
  const isMouseDownRef = useRef<boolean>(false);
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    isMouseDownRef.current = true;
    startCoordRef.current = { x: e.clientX, y: e.clientY };
    currentDragRef.current = isOpen ? ACTION_DRAWER_WIDTH : 0;
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDownRef.current || !startCoordRef.current) return;
    const deltaX = e.clientX - startCoordRef.current.x;
    let newOffset = (isOpen ? ACTION_DRAWER_WIDTH : 0) - deltaX;
    if (newOffset < 0) {
      newOffset = 0;
    } else if (newOffset > ACTION_DRAWER_WIDTH) {
      newOffset = ACTION_DRAWER_WIDTH + (newOffset - ACTION_DRAWER_WIDTH) * 0.2;
    }
    currentDragRef.current = newOffset;
    setDragOffset(newOffset);
  };

  const handleMouseUp = () => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;
    setIsDragging(false);

    if (currentDragRef.current > (isOpen ? ACTION_DRAWER_WIDTH - 25 : 38)) {
      setDragOffset(ACTION_DRAWER_WIDTH);
      setIsOpen(true);
    } else {
      setDragOffset(0);
      setIsOpen(false);
    }
    startCoordRef.current = null;
  };

  // 划菜上桌动作 (点击右侧抽屉中的划菜上桌)
  const handleServeAction = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.playCompleteChime();
    setRecentlyStruck(true);
    setTimeout(() => setRecentlyStruck(false), 900);

    if (onServeDish) {
      onServeDish(order.id, item.id, item.name);
    } else if (isServed) {
      onRollbackDish(order.id, item);
    } else {
      onStrikeDish(order, item);
    }

    // 动作完成后平滑合上抽屉
    setDragOffset(0);
    setIsOpen(false);
  };

  // 催单动作 (点击右侧抽屉中的催单，带震颤动效与实时计数累加)
  const handleExpediteAction = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.playCompleteChime();

    // 触发整行行内物理震颤
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 450);

    const nextCount = localRushCount + 1;
    setLocalRushCount(nextCount);

    if (onExpediteDish) {
      onExpediteDish(order.id, item.id, item.name);
    }
  };

  // 顶层内容点击处理：如果当前抽屉已展开，点击任意位置则快速收回抽屉；未展开时触发原本的点击交互
  const handleContentClick = () => {
    if (isOpen || dragOffset > 0) {
      setDragOffset(0);
      setIsOpen(false);
      return;
    }
    if (isStruck) {
      sound.playTick();
      onRollbackDish(order.id, item);
    } else if (isKitchen || isPending) {
      sound.playTick();
      onStrikeDish(order, item);
    }
  };

  const effectiveOffset = isDragging ? dragOffset : isOpen ? ACTION_DRAWER_WIDTH : 0;

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      className={`relative w-full overflow-hidden rounded-[5px] select-none shadow-2xs card-interactive ${
        isShaking ? 'animate-shake' : ''
      } ${recentlyStruck ? 'animate-row-emerald-sweep' : ''}`}
    >
      {/* ==================== 底层：右侧微信式平铺操作栏 (手指向左滑动时从右侧展露) ==================== */}
      <div
        className={`absolute right-0 top-0 bottom-0 z-0 flex items-stretch divide-x divide-white/20 transition-opacity duration-200 ${
          effectiveOffset === 0 ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
        }`}
        style={{ width: `${ACTION_DRAWER_WIDTH}px` }}
      >
        {/* 1. 划菜上桌按钮 */}
        <button
          type="button"
          onClick={handleServeAction}
          className={`flex-1 flex flex-col items-center justify-center font-bold text-white transition-all cursor-pointer active:brightness-90 ${
            isServed
              ? 'bg-[#2b593f] hover:bg-[#244c35]'
              : 'bg-[#3f4a5b] hover:bg-[#005580]'
          }`}
          title={isServed ? '点击撤销已就席' : '划齐上桌并标记送达'}
        >
          <span className="material-symbols-outlined text-[17px] animate-done-burst">
            {isServed ? 'check_circle' : 'done_all'}
          </span>
          <span className="text-[10.5px] leading-tight whitespace-nowrap mt-0.5">
            {isServed ? '已上桌·撤' : '划菜上桌'}
          </span>
        </button>

        {/* 2. 催单按钮 (包含实时催单次数) */}
        <button
          type="button"
          onClick={handleExpediteAction}
          className="flex-1 bg-[#a85b00] hover:bg-[#8f4d00] text-white flex flex-col items-center justify-center font-bold transition-all cursor-pointer active:brightness-90 px-1"
          title="向后厨档口发送加急催单"
        >
          <div className="flex items-center gap-0.5">
            <span className="material-symbols-outlined text-[16px] animate-flame-flicker">
              local_fire_department
            </span>
            <span className="tabular-nums text-[9px] bg-[#881313]/90 px-1 rounded-full leading-none font-bold">
              <CashRegisterTicker value={localRushCount} />
            </span>
          </div>
          <span className="text-[10.5px] leading-tight whitespace-nowrap mt-0.5">
            催单{localRushCount > 0 ? `(${localRushCount})` : ''}
          </span>
        </button>
      </div>

      {/* ==================== 表层：菜品卡片主体 (随手指左滑移动，平滑吸附与回弹) ==================== */}
      <div
        onClick={handleContentClick}
        style={{
          transform: `translateX(-${effectiveOffset}px)`,
          transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className={`relative z-10 w-full border border-[#E2E2DF]/90 rounded-[6px] px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
          isServed
            ? 'bg-[#edf3ec]'
            : isStruck
            ? 'bg-[#fcfcfb]'
            : isDone
            ? 'bg-white'
            : isKitchen
            ? 'bg-white'
            : 'bg-[#fcfcfb]'
        }`}
      >
        {/* 左侧菜品核心信息（严格禁止任何折行） */}
        <div className="flex flex-col gap-1 min-w-0 flex-1 overflow-hidden">
          {/* 第一行：序号 + 状态圆点 + 档口标签 + 菜品名称 + 数量 + 催单微标 + 补偿微标 */}
          <div className="flex items-center gap-1.5 flex-nowrap whitespace-nowrap min-w-0 overflow-hidden text-ellipsis">
            {/* 1. 序号 */}
            <span
              className={`tabular-nums font-bold tabular-nums shrink-0 ${
                squeezeTier === 'dense'
                  ? 'text-[10px] text-[#8a9096]'
                  : squeezeTier === 'compact'
                  ? 'text-[11px] text-[#71767b]'
                  : 'text-[12px] text-[#71767b]'
              }`}
            >
              <CashRegisterTicker value={indexLabel} />
            </span>

            {/* 2. 状态呼吸光圈圆点 */}
            <span
              className={`rounded-full shrink-0 ${
                squeezeTier === 'dense' ? 'w-1.5 h-1.5' : 'w-2 h-2'
              } ${
                isServed
                  ? 'bg-[#2b593f] animate-idle-halo'
                  : isStruck
                  ? 'bg-[#8a9096]'
                  : isDone
                  ? 'bg-[#2b593f] animate-idle-halo'
                  : localRushCount > 0
                  ? 'bg-[#a85b00] animate-ready-ring'
                  : isKitchen
                  ? 'bg-[#3f4a5b] animate-making-halo'
                  : isPending
                  ? 'bg-[#c26d00] animate-pulse'
                  : 'bg-[#a85b00] animate-ready-ring'
              }`}
            />

            {/* 3. 档口标签 */}
            <span
              className={`font-bold shrink-0 whitespace-nowrap transition-transform duration-200 ${stationBadgeClass} ${
                squeezeTier === 'dense'
                  ? 'text-[8.5px] px-1 py-0.2 rounded-[2px] leading-tight'
                  : squeezeTier === 'compact'
                  ? 'text-[9.5px] px-1 py-0.2 rounded-[2px] leading-none'
                  : 'text-[10px] px-1.5 py-0.5 rounded-[3px] leading-none'
              }`}
            >
              {squeezeTier === 'dense'
                ? stationInfo.dense
                : squeezeTier === 'compact'
                ? stationInfo.compact
                : stationInfo.regular}
            </span>

            {/* 4. 菜品名称 */}
            <strong
              className={`font-bold tracking-tight truncate whitespace-nowrap min-w-0 transition-colors duration-300 ${dishNameClass} ${
                isServed
                  ? 'text-[#1f4230] kds-strike-line'
                  : isStruck
                  ? 'text-[#8a9096] line-through kds-strike-line'
                  : 'text-[#111827] group-hover:text-[#3f4a5b]'
              }`}
            >
              {item.name}
            </strong>

            {/* 5. 数量倍率 */}
            <span
              className={`tabular-nums font-bold shrink-0 whitespace-nowrap ${
                squeezeTier === 'dense'
                  ? 'text-[10.5px] text-[#8A9096]'
                  : squeezeTier === 'compact'
                  ? 'text-[11px] text-[#71767B]'
                  : 'text-[12px] text-[#5a5854]'
              }`}
            >
              <CashRegisterTicker value={`x${item.quantity}`} />
            </span>

            {/* 6. 核心：常驻催单次数徽标 (客催 N 次，水平端正无倾斜) */}
            {localRushCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#a85b00] text-white text-[9px] font-bold leading-none shrink-0 inline-flex items-center gap-0.5 transform-none rotate-0">
                <span className="material-symbols-outlined text-[11px] animate-flame-flicker">
                  local_fire_department
                </span>
                <CashRegisterTicker value={`客催 ${localRushCount} 次`} />
              </span>
            )}

            {/* 7. 作废赠送补偿微标 (若存在) */}
            {item.strikeOffInfo && (
              <span
                className={`rounded font-bold shrink-0 whitespace-nowrap bg-[#fdf0ef] border border-[#f0c9c6] text-[#881313] animate-stamp-pop ${
                  squeezeTier === 'dense'
                    ? 'text-[8.5px] px-1 py-0.2'
                    : 'text-[9.5px] px-1.5 py-0.2'
                }`}
              >
                {squeezeTier === 'dense'
                  ? `补¥${item.strikeOffInfo.compensationAmount}`
                  : `已作废·补¥${item.strikeOffInfo.compensationAmount}`}
              </span>
            )}
          </div>

          {/* 第二行：实时状态与出炉/签收信息 */}
          <div
            className={`flex items-center gap-1.5 flex-nowrap whitespace-nowrap min-w-0 overflow-hidden text-ellipsis ${
              squeezeTier === 'dense'
                ? 'text-[9.5px]'
                : squeezeTier === 'compact'
                ? 'text-[10.5px]'
                : 'text-[11px]'
            }`}
          >
            {isServed ? (
              <span className="text-[#2b593f] font-bold flex items-center gap-1 truncate whitespace-nowrap min-w-0">
                <span className="material-symbols-outlined text-[12px] shrink-0 animate-done-burst">
                  done_all
                </span>
                <span className="truncate whitespace-nowrap">{statusLineText}</span>
              </span>
            ) : isStruck ? (
              <span className="text-[#8a9096] flex items-center gap-1 truncate whitespace-nowrap min-w-0">
                <span className="material-symbols-outlined text-[12px] shrink-0">cancel</span>
                <span className="truncate whitespace-nowrap">{statusLineText}</span>
              </span>
            ) : isDone ? (
              <span className="text-[#2b593f] font-semibold flex items-center gap-1 truncate whitespace-nowrap min-w-0">
                <span className="material-symbols-outlined text-[12px] shrink-0 animate-done-burst">
                  done_all
                </span>
                <span className="truncate whitespace-nowrap">{statusLineText}</span>
              </span>
            ) : isKitchen ? (
              <span
                className={`font-semibold flex items-center gap-1 truncate whitespace-nowrap min-w-0 ${
                  localRushCount > 0 ? 'text-[#a85b00]' : 'text-[#35404e]'
                }`}
              >
                <span className="material-symbols-outlined text-[12px] shrink-0">
                  {localRushCount > 0 ? 'local_fire_department' : stationInfo.icon}
                </span>
                <span className="truncate whitespace-nowrap">{statusLineText}</span>
              </span>
            ) : isPending ? (
              <span className="text-[#b45309] font-medium flex items-center gap-1 truncate whitespace-nowrap min-w-0">
                <span className="material-symbols-outlined text-[12px] shrink-0">schedule</span>
                <span className="truncate whitespace-nowrap">{statusLineText}</span>
              </span>
            ) : (
              <span className="text-[#8A9096] font-medium flex items-center gap-1 truncate whitespace-nowrap min-w-0">
                <span className="material-symbols-outlined text-[12px] shrink-0">info</span>
                <span className="truncate whitespace-nowrap">{statusLineText}</span>
              </span>
            )}

            {/* 温控标签 */}
            {squeezeTier !== 'dense' && !isStruck && !isServed && isKitchen && (
              <span className="tabular-nums text-[9.5px] text-[#3f4a5b] bg-[#eef3fa] px-1 py-0.2 rounded shrink-0 whitespace-nowrap">
                温控 55°C
              </span>
            )}
          </div>
        </div>

        {/* 右侧：单项就席/状态指示器 (完全移除右滑按钮，极简自然) */}
        <div className="shrink-0 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {isServed ? (
            <span className="h-6 px-2 rounded-full bg-[#edf3ec] border border-[#c4dcbc] text-[#2b593f] text-[10.5px] font-bold flex items-center gap-0.5 whitespace-nowrap shadow-2xs">
              <span className="material-symbols-outlined text-[12px] animate-done-burst">
                check_circle
              </span>
              <span>已就席</span>
            </span>
          ) : isStruck ? (
            <span className="h-6 px-2 rounded-full bg-[#F6F6F4] border border-[#E2E2DF] text-[#8A9096] text-[10.5px] font-bold flex items-center gap-0.5 whitespace-nowrap">
              <span className="material-symbols-outlined text-[12px]">block</span>
              <span>已作废</span>
            </span>
          ) : (
            <span
              className={`tabular-nums font-bold text-[11px] ${
                item.price ? 'text-[#111827]' : 'text-[#8a9096]'
              }`}
            >
              {item.price ? `¥${item.price}` : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
