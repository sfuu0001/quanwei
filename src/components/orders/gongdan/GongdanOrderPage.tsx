import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  RefreshCw,
  Bell,
  User,
  Search,
  Cloud,
  ChevronRight,
  Clock,
  CheckCircle2,
  UtensilsCrossed,
  ChevronDown,
  SlidersHorizontal,
  Check,
  Layers,
  X,
  ShoppingBag,
  Zap,
  Orbit,
  Sparkles,
  Tag,
  CornerDownLeft
} from 'lucide-react';
import { useToast } from '../../ui/ToastContext';
import { HorizontalStepsScroller } from './HorizontalStepsScroller';
import { CarouselStepsScroller } from './CarouselStepsScroller';
import { RealTimeOrderCard } from './RealTimeOrderCard';
import { AnimatedNumber } from './AnimatedNumber';
import { StateMachineDynamicIcon } from './StateMachineDynamicIcon';
import { getOrderStatusConfig } from '../../../utils/orderFlowEngine';
import type { Order, UserProfile } from '../../../types';

/** 页面内三个分段（主工程 types 未导出该枚举，包内自带同名类型） */
type TabType = 'in_progress' | 'recently_delivered' | 'history';

export interface WorkOrderPageProps {
  /**
   * 宿主权威订单数组。
   * 源包（AI Studio 导出）没有这个 prop，它内部用 `useState(MOCK_ORDERS)` 自持假数据；
   * 移植进主工程后必须由宿主注入真实订单，否则线上会渲染一批假单。
   */
  orders?: Order[];
  userProfile?: UserProfile;
  onGoToMenu?: () => void;
  onOpenVIP?: () => void;
  onOpenMessageCenter?: (orderNo: string) => void;
  onTrackRadar?: (orderNo: string) => void;
  /**
   * 宿主真实刷新（主工程走云函数 fetchOrdersFromCloudFunction）。
   * 源包的同名能力是假实现（setTimeout 600ms 后返回同一批 mock），移植时已剥除。
   */
  onRefreshOrders?: () => void | Promise<void>;
  /** 宿主退款入口。源包内联的 onOpenRefund 只有三段 toast，无真实表单。 */
  onApplyRefund?: (order: any) => void;
  /** 宿主刷新成功后自增，用于触发全页动效重放 */
  refreshToken?: number;
}

/**
 * 经典餐盖/备餐锅矢量图标 (Cloche Pot)
 * 严格还原 media_1793980659248_a4abd969.png 基准中「进行中」Tab 图标
 */
export function ClochePotIcon({ className = 'w-3.5 h-3.5', size = 14 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-label="进行中餐盘图标"
    >
      <path d="M6.5 4C6.5 2.6 9.5 2.6 9.5 4" />
      <line x1="2.2" y1="5.2" x2="13.8" y2="5.2" />
      <path d="M3.2 6.5L4.1 11.6C4.2 12.3 4.8 12.8 5.5 12.8H10.5C11.2 12.8 11.8 12.3 11.9 11.6L12.8 6.5" />
    </svg>
  );
}

const DEFAULT_USER_PROFILE = {
  uid: '',
  nickname: '食客',
  phone: ''
} as unknown as UserProfile;

interface AutoSuggestItem {
  id: string;
  type: 'order' | 'dish' | 'customer' | 'code' | 'tag';
  title: string;
  subtitle?: string;
  badge?: {
    text: string;
    className: string;
  };
  fillValue: string;
  order?: Order;
}

const renderHighlighted = (text: string, query: string) => {
  if (!query || !query.trim()) return text;
  const q = query.trim();
  const index = text.toLowerCase().indexOf(q.toLowerCase());
  if (index === -1) return text;
  const before = text.slice(0, index);
  const match = text.slice(index, index + q.length);
  const after = text.slice(index + q.length);
  return (
    <>
      {before}
      <span className="text-[#3F0EE6] bg-indigo-50 font-bold px-0.5 rounded">
        {match}
      </span>
      {after}
    </>
  );
};

export const WorkOrderPage: React.FC<WorkOrderPageProps> = ({
  orders: hostOrders,
  userProfile = DEFAULT_USER_PROFILE,
  onGoToMenu,
  onOpenVIP,
  onOpenMessageCenter,
  onTrackRadar,
  onRefreshOrders,
  onApplyRefund,
  refreshToken = 0
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<TabType>('in_progress');
  const [isPullingCloud, setIsPullingCloud] = useState(false);
  /**
   * 宿主权威订单（只读镜像）。
   * 源包此处为 `useState<Order[]>(MOCK_ORDERS)`，自持一批假单；
   * 移植后订单唯一真源是宿主的 orders state，本组件不再持有可写副本，
   * 以免宿主推送与本地 setState 双写产生漂移。
   */
  const orders: Order[] = hostOrders ?? [];
  // Collapsible Dropdown state for Dish Preparation & Order Status Details (设计成下拉菜单)
  const [expandedProgressIds, setExpandedProgressIds] = useState<Record<string, boolean>>({});

  // 出餐进度抽屉展开模式 (全部自动展开 / 仅首单展开 / 全部保持折叠)
  const [drawerExpandMode, setDrawerExpandMode] = useState<'all' | 'first' | 'none'>(() => {
    try {
      const saved = localStorage.getItem('urban_radar_drawer_mode');
      if (saved === 'all' || saved === 'first' || saved === 'none') return saved;
      const legacy = localStorage.getItem('urban_radar_auto_open_drawer');
      if (legacy !== null) return legacy === 'true' ? 'all' : 'none';
      return 'none';
    } catch {
      return 'none';
    }
  });

  // 履约时序流转视图模式 (旋转木马 / 经典横滑，对应截图切换需求)
  const [timelineMode, setTimelineMode] = useState<'carousel' | 'horizontal'>(() => {
    try {
      const saved = localStorage.getItem('urban_radar_timeline_mode');
      if (saved === 'carousel' || saved === 'horizontal') return saved;
      return 'carousel';
    } catch {
      return 'carousel';
    }
  });

  const handleToggleTimelineMode = () => {
    setTimelineMode((prev) => {
      const next = prev === 'carousel' ? 'horizontal' : 'carousel';
      try {
        localStorage.setItem('urban_radar_timeline_mode', next);
      } catch (e) {
        console.warn(e);
      }
      toast.success(
        next === 'carousel'
          ? '已切换为「旋转木马」履约时序视图'
          : '已切换为「经典横滑」履约时序视图'
      );
      return next;
    });
  };

  const [isDrawerDropdownOpen, setIsDrawerDropdownOpen] = useState<boolean>(false);
  const drawerDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDrawerDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (drawerDropdownRef.current && !drawerDropdownRef.current.contains(e.target as Node)) {
        setIsDrawerDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDrawerDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerDropdownOpen]);

  const handleSelectDrawerMode = (mode: 'all' | 'first' | 'none') => {
    setDrawerExpandMode(mode);
    try {
      localStorage.setItem('urban_radar_drawer_mode', mode);
      localStorage.setItem('urban_radar_auto_open_drawer', mode === 'none' ? 'false' : 'true');
    } catch (e) {
      console.warn(e);
    }
    setExpandedProgressIds({});
    setIsDrawerDropdownOpen(false);
    if (mode === 'all') {
      toast.success('已切换为「全部自动展开」出餐抽屉');
    } else if (mode === 'first') {
      toast.info('已切换为「仅首单展开」模式 (其余紧凑折叠)');
    } else {
      toast.info('已切换为「全部保持折叠」紧凑模式');
    }
  };

  const handleExpandAllDrawers = () => {
    const nextMap: Record<string, boolean> = {};
    currentDisplayList.forEach((o, i) => {
      nextMap[String(o.id || o.orderNo || i)] = true;
    });
    setExpandedProgressIds(nextMap);
    setIsDrawerDropdownOpen(false);
    toast.success(`已展开当前全部 ${currentDisplayList.length} 笔订单制作抽屉`);
  };

  const handleCollapseAllDrawers = () => {
    const nextMap: Record<string, boolean> = {};
    currentDisplayList.forEach((o, i) => {
      nextMap[String(o.id || o.orderNo || i)] = false;
    });
    setExpandedProgressIds(nextMap);
    setIsDrawerDropdownOpen(false);
    toast.info('已收起当前所有订单制作抽屉');
  };

  const toggleProgressDropdown = (id: string) => {
    setExpandedProgressIds((prev) => {
      let isCurrentlyExpanded = false;
      if (prev[id] !== undefined) {
        isCurrentlyExpanded = prev[id];
      } else {
        if (drawerExpandMode === 'all') isCurrentlyExpanded = true;
        else if (drawerExpandMode === 'first') {
          const firstKey = currentDisplayList[0] ? String(currentDisplayList[0].id || currentDisplayList[0].orderNo || '0') : '';
          isCurrentlyExpanded = id === firstKey;
        } else {
          isCurrentlyExpanded = false;
        }
      }
      return {
        ...prev,
        [id]: !isCurrentlyExpanded
      };
    });
  };

  // UID-based filtering and prefix judgment
  // 【2026-11-18】不再兜底演示 uid：无 uid 时改用手机号匹配，避免「人人都是 88201948」
  const currentUid = userProfile?.uid || '';
  const currentPhone = (userProfile?.phone || '').replace(/\D/g, '');
  const [uidScope, setUidScope] = useState<'my_uid' | 'all'>('my_uid');
  const [uidSearchPrefix, setUidSearchPrefix] = useState<string>('');

  // 联想输入交互状态
  const [isSuggestOpen, setIsSuggestOpen] = useState(false);
  const [selectedSuggestIndex, setSelectedSuggestIndex] = useState(-1);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // 点击外部区域自动收起联想建议浮层
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 联想搜索建议结果计算
  const suggestItems = useMemo<AutoSuggestItem[]>(() => {
    const query = uidSearchPrefix.trim().toLowerCase();

    // 当搜索框为空且获得焦点时，推荐当前活跃订单快速直达
    if (!query) {
      return orders.slice(0, 3).map((o) => {
        const cfg = getOrderStatusConfig(o.status);
        const dishes = o.items.map((i) => i.name).join('、');
        return {
          id: `recent-${o.id || o.orderNo}`,
          type: 'order',
          title: o.orderNo,
          subtitle: `${dishes.slice(0, 20)}${dishes.length > 20 ? '...' : ''} · ¥${o.totalAmount}`,
          badge: {
            text: cfg.label,
            className: cfg.stageGroup === 'completed' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-sky-50 text-sky-700 border-sky-200'
          },
          fillValue: o.orderNo,
          order: o
        };
      });
    }

    const results: AutoSuggestItem[] = [];

    // 1. 匹配单号、取餐码、台号
    orders.forEach((o) => {
      const cfg = getOrderStatusConfig(o.status);
      if (o.orderNo.toLowerCase().includes(query)) {
        results.push({
          id: `ord-${o.id || o.orderNo}`,
          type: 'order',
          title: o.orderNo,
          subtitle: `${o.truckName} · ¥${o.totalAmount} · ${o.items.length} 件菜品`,
          badge: {
            text: cfg.label,
            className: 'bg-indigo-50 text-indigo-700 border-indigo-200'
          },
          fillValue: o.orderNo,
          order: o
        });
      }
      if (o.pickupCode && o.pickupCode.toLowerCase().includes(query)) {
        results.push({
          id: `code-${o.id || o.orderNo}`,
          type: 'code',
          title: `取餐码: ${o.pickupCode}`,
          subtitle: `对应单号: ${o.orderNo} · ${o.truckName}`,
          badge: {
            text: '取餐凭证',
            className: 'bg-amber-50 text-amber-700 border-amber-200'
          },
          fillValue: o.pickupCode,
          order: o
        });
      }
      if (o.tableCode && o.tableCode.toLowerCase().includes(query)) {
        results.push({
          id: `tbl-${o.id || o.orderNo}`,
          type: 'code',
          title: `桌号: ${o.tableCode}`,
          subtitle: `对应单号: ${o.orderNo} (${o.tableZone || '堂食区'})`,
          badge: {
            text: '堂食台号',
            className: 'bg-emerald-50 text-emerald-700 border-emerald-200'
          },
          fillValue: o.tableCode,
          order: o
        });
      }
    });

    // 2. 匹配菜品名称
    const seenDishes = new Set<string>();
    orders.forEach((o) => {
      o.items.forEach((item) => {
        if (item.name.toLowerCase().includes(query) && !seenDishes.has(item.name)) {
          seenDishes.add(item.name);
          results.push({
            id: `dish-${item.dishId || item.name}`,
            type: 'dish',
            title: item.name,
            subtitle: `在订单 ${o.orderNo} 中 · ¥${item.price} · ${item.station || '后厨出品'}`,
            badge: {
              text: '菜品明细',
              className: 'bg-rose-50 text-rose-700 border-rose-200'
            },
            fillValue: item.name,
            order: o
          });
        }
      });
    });

    // 3. 匹配食客与联系方式
    orders.forEach((o) => {
      if (o.customerName && o.customerName.toLowerCase().includes(query)) {
        results.push({
          id: `cust-${o.id}`,
          type: 'customer',
          title: o.customerName,
          subtitle: `手机号: ${o.userPhone || '未填写'} · UID: ${o.userId?.slice(0, 10)}...`,
          badge: {
            text: '食客档案',
            className: 'bg-purple-50 text-purple-700 border-purple-200'
          },
          fillValue: o.customerName,
          order: o
        });
      } else if (o.userId && o.userId.toLowerCase().includes(query)) {
        results.push({
          id: `uid-${o.id}`,
          type: 'customer',
          title: o.userId,
          subtitle: `食客: ${o.customerName || ''} · 单号 ${o.orderNo}`,
          badge: {
            text: '用户 UID',
            className: 'bg-blue-50 text-blue-700 border-blue-200'
          },
          fillValue: o.userId,
          order: o
        });
      } else if (o.userPhone && o.userPhone.includes(query)) {
        results.push({
          id: `phone-${o.id}`,
          type: 'customer',
          title: o.userPhone,
          subtitle: `绑定食客: ${o.customerName || ''} · 单号 ${o.orderNo}`,
          badge: {
            text: '联系手机',
            className: 'bg-teal-50 text-teal-700 border-teal-200'
          },
          fillValue: o.userPhone,
          order: o
        });
      }
    });

    return results.slice(0, 6);
  }, [orders, uidSearchPrefix]);

  const handleSelectSuggest = (item: AutoSuggestItem) => {
    setUidSearchPrefix(item.fillValue);
    setIsSuggestOpen(false);
    toast.success(`已应用联想筛选: ${item.title}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isSuggestOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setIsSuggestOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedSuggestIndex((prev) => (prev < suggestItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedSuggestIndex((prev) => (prev > 0 ? prev - 1 : suggestItems.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedSuggestIndex >= 0 && selectedSuggestIndex < suggestItems.length) {
        handleSelectSuggest(suggestItems[selectedSuggestIndex]);
      } else {
        setIsSuggestOpen(false);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsSuggestOpen(false);
    }
  };

  // 【2026-11-18 数据接线审计】「本店」视图（原「全网」）：
  // 原实现 uidScope==='all' 时直接返回整份 orders —— 那是 App 全局 state，
  // 含所有门店所有顾客的单，顾客点一下就能看到别人家别的店的订单、姓名与手机号（越权读取）。
  // 现在「本店」只放开「同一餐车」维度，绝不跨店；个人订单仍以「专属」为准。
  const storeWideOrders = useMemo(() => {
    // 与当前用户订单同餐车的集合：以本人订单里出现过的 truckId/truckName 为准；
    // 没有本人订单时退化为「没有任何可跨人展示的订单」= 空，避免再次泄露。
    const myTrucks = new Set<string>();
    orders.forEach((o) => {
      const byUid = Boolean(currentUid) && Boolean(o.userId) && o.userId === currentUid;
      const orderPhone = String((o as { userPhone?: string }).userPhone || '').replace(/\D/g, '');
      const byPhone = Boolean(currentPhone) && orderPhone.length >= 7 && orderPhone === currentPhone;
      if (!byUid && !byPhone) return;
      if (o.truckId) myTrucks.add(String(o.truckId));
      if (o.truckName) myTrucks.add(`name:${String(o.truckName)}`);
    });
    if (myTrucks.size === 0) return [] as Order[];
    return orders.filter((o) => {
      const byTruckId = o.truckId && myTrucks.has(String(o.truckId));
      const byTruckName = o.truckName && myTrucks.has(`name:${String(o.truckName)}`);
      return Boolean(byTruckId || byTruckName);
    });
  }, [orders, currentUid, currentPhone]);

  /**
   * 「热门推荐」快捷搜索词。
   * 【2026-11-18 数据接线审计】原实现写死 5 条与任何门店都无关的假词
   * （和牛小汉堡 / 提拉米苏 / 8806 取餐码 / 01号餐车），点下去大多搜不到东西，
   * 等于给用户一堆假入口。现在全部来自「本店」视图里的真实订单：
   *   - 真实取餐码（优先未完成的单）
   *   - 真实在售菜品名（按出现次数取 Top）
   *   - 真实餐车名
   * 一个真实数据都没有时不渲染该区块，绝不用假词占位。
   */
  const quickPresetTags = useMemo(() => {
    const tags: { label: string; value: string; icon: typeof User }[] = [];

    // 1) 「我的订单」：只在确实有本人订单时给入口（原实现 currentUid 为空时给 '') 
    const myOrders = orders.filter((o) => {
      const byUid = Boolean(currentUid) && Boolean(o.userId) && o.userId === currentUid;
      const orderPhone = String((o as { userPhone?: string }).userPhone || '').replace(/\D/g, '');
      const byPhone = Boolean(currentPhone) && orderPhone.length >= 7 && orderPhone === currentPhone;
      return byUid || byPhone;
    });
    if (myOrders.length > 0) {
      tags.push({ label: '我的订单', value: myOrders[0].orderNo || '', icon: User });
    }

    // 2) 真实取餐码：进行中优先，其次近期
    const codeSource = [...myOrders, ...storeWideOrders];
    const seenCodes = new Set<string>();
    for (const o of codeSource) {
      const code = String(o.pickupCode || '').trim();
      if (!code || seenCodes.has(code) || tags.length >= 2) continue;
      seenCodes.add(code);
      tags.push({ label: `${code} 取餐码`, value: code, icon: Tag });
      break;
    }

    // 3) 真实菜品名 Top 2（来自本店订单里的 items，即当前门店真实在售品）
    const dishCount = new Map<string, number>();
    storeWideOrders.forEach((o) => {
      (o.items || []).forEach((item) => {
        const name = String(item.name || '').trim();
        if (name.length >= 2) dishCount.set(name, (dishCount.get(name) || 0) + 1);
      });
    });
    const topDishes = [...dishCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
    topDishes.forEach(([name]) => {
      if (tags.length >= 4) return;
      tags.push({ label: name, value: name, icon: UtensilsCrossed });
    });

    // 4) 真实餐车名（取本店视图里出现的第一个）
    const truckName = storeWideOrders.find((o) => o.truckName)?.truckName;
    if (truckName && tags.length < 5) {
      tags.push({ label: String(truckName), value: String(truckName), icon: ShoppingBag });
    }

    return tags;
  }, [orders, storeWideOrders, currentUid, currentPhone]);

  // Filter orders according to UID scope and search prefix
  const scopedOrders = useMemo(() => {
    let list = orders;
    if (uidScope === 'my_uid') {
      list = list.filter((o) => {
        // 【2026-11-18 修复】原逻辑：无 uid 一律可见 + 写死演示 uid 人人可见 + 单号末四位模糊匹配
        // → 换号/换设备后别人的订单会出现在自己列表里。改为「uid 或 手机号」严格匹配。
        const byUid = Boolean(currentUid) && Boolean(o.userId) && o.userId === currentUid;
        const orderPhone = String((o as { userPhone?: string }).userPhone || '').replace(/\D/g, '');
        const byPhone = Boolean(currentPhone) && orderPhone.length >= 7 && orderPhone === currentPhone;
        return byUid || byPhone;
      });
    } else {
      // 【2026-11-18】「本店」= 同餐车维度（不跨店、不跨人以外的越权）
      list = storeWideOrders;
    }

    if (uidSearchPrefix.trim()) {
      const prefix = uidSearchPrefix.trim().toLowerCase();
      list = list.filter(
        (o) =>
          (o.userId && o.userId.toLowerCase().includes(prefix)) ||
          o.orderNo.toLowerCase().includes(prefix) ||
          (o.customerName && o.customerName.toLowerCase().includes(prefix)) ||
          (o.userPhone && o.userPhone.includes(prefix)) ||
          (o.pickupCode && o.pickupCode.toLowerCase().includes(prefix)) ||
          (o.tableCode && o.tableCode.toLowerCase().includes(prefix)) ||
          (o.truckName && o.truckName.toLowerCase().includes(prefix)) ||
          (o.statusText && o.statusText.toLowerCase().includes(prefix)) ||
          (o.items && o.items.some((item) => item.name.toLowerCase().includes(prefix)))
      );
    }

    // 【2026-11-18 移除】原来零结果会兜底返回全部订单（等于任何顾客都能看到别人的单）。
    // 现在严格返回筛选结果，空就是空。

    return list;
  }, [orders, uidScope, currentUid, uidSearchPrefix, storeWideOrders]);

  const [refreshPulseKey, setRefreshPulseKey] = useState(0);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('');
  const [showSyncSuccess, setShowSyncSuccess] = useState(false);

  // 宿主刷新令牌变化 → 触发全页动效重放（源包只在内部点击刷新时自增）
  useEffect(() => {
    if (refreshToken > 0) setRefreshPulseKey((k) => k + 1);
  }, [refreshToken]);

  // 刷新同步：走宿主真实云端通道（App.pullTruckOrders → truck_orders）
  // 【2026-11-18】提示文案改为如实反映「本次看到的列表条数」，不再宣称「已同步 N 笔」——
  // 那个 N 来自闭包里的旧 orders，与实际拉取结果无关。
  const handlePullFromCloudFunction = async () => {
    if (!onRefreshOrders) {
      toast.info('刷新入口未接线', '当前视图未提供云端刷新通道');
      return;
    }
    setIsPullingCloud(true);
    setRefreshPulseKey((k) => k + 1);
    toast.info('正在同步最新订单...');
    try {
      await onRefreshOrders();
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      setLastSyncedTime(timeStr);
      setShowSyncSuccess(true);
      setTimeout(() => setShowSyncSuccess(false), 2400);
      toast.success('同步完成', `当前展示 ${orders.length} 笔订单`);
    } catch (err: any) {
      toast.error('拉取异常', err?.message);
    } finally {
      setIsPullingCloud(false);
    }
  };

  const dynamicInProgress = scopedOrders
    .filter((o) => {
      const s = (o.status || '') as string;
      return s !== 'completed' && s !== 'delivered' && s !== 'refunded' && s !== 'cancelled' && o.stepIndex !== 7;
    })
    .map((o) => {
      const cfg = getOrderStatusConfig(o.status);
      const isDelivering = o.status === 'delivering';
      const isRefundPending = o.status === 'refund_pending' || o.refundStatus === 'pending' || o.status === 'cancel_requested';

      // 5-stage progress indicator index
      let displayStepIndex = 0;
      if (typeof o.stepIndex === 'number') {
        if (o.stepIndex >= 7) displayStepIndex = 4;
        else if (o.stepIndex >= 6) displayStepIndex = 3;
        else if (o.stepIndex >= 4) displayStepIndex = 2;
        else if (o.stepIndex >= 1) displayStepIndex = 1;
        else displayStepIndex = 0;
      } else if (isDelivering) {
        displayStepIndex = 3;
      } else if (cfg.key === 'ready' || cfg.key === 'waiting_pickup' || cfg.key === 'picked_up') {
        displayStepIndex = 2;
      } else if (cfg.key === 'cooking' || cfg.key === 'rider_heading') {
        displayStepIndex = 1;
      }

      const isJustUpdated = Boolean(
        (o as any).isRecentlyUpdated ||
        (o as any)._justUpdated ||
        ((o as any).statusUpdatedAt && Date.now() - new Date((o as any).statusUpdatedAt).getTime() < 45000)
      );

      return {
        id: o.id,
        title: o.truckName || '流动餐车',
        orderNo: o.orderNo,
        userId: o.userId || currentUid,
        userPhone: o.userPhone || userProfile?.phone || '',
        customerName: o.customerName || userProfile?.nickname || '',
        channelType: o.channelType || o.channel || 'delivery',
        channel: o.channelType || o.channel || 'delivery',
        tableCode: o.tableCode,
        tableZone: o.tableZone,
        serverName: o.serverName,
        pickupCode: o.pickupCode,
        pickupShelfCode: o.pickupShelfCode,
        items: o.items || [],
        rawOrder: o,
        rawStatus: o.status,
        statusConfig: cfg,
        status: cfg.badgeText || cfg.label,
        statusType: o.status,
        estArrival: o.estimatedDeliveryTime?.replace('约', '')?.replace('后', '')?.trim() || '—',
        distance: o.channelType === 'dine_in' ? '堂食台位' : o.channelType === 'pickup' ? '智能取餐柜' : '',
        itemsCount: o.items.reduce((s, i) => s + i.quantity, 0),
        itemsSummary: o.items.map((i) => `${i.name} x ${i.quantity}`).join(', '),
        totalAmount: o.totalAmount,
        hasTopAccent: cfg.key === 'delivering' || cfg.key === 'picked_up' || isDelivering,
        stepIndex: displayStepIndex,
        isRecentlyUpdated: isJustUpdated,
        courierName: o.courierName || (isDelivering ? '专线骑手' : '餐车吧台'),
        courierPhone: o.courierPhone || '',
        createdTime: o.createdTime || '',
        nonRefundable: o.nonRefundable,
        refundStatus: o.refundStatus,
        refundReason: o.refundReason,
        refundFeedback: o.refundFeedback,
        refundPassedStep: o.refundPassedStep,
        refundRejectReason: o.refundRejectReason
      };
    });

  const dynamicDelivered = scopedOrders
    .filter((o) => o.status === 'completed' || (o.status as string) === 'delivered' || o.status === 'refunded' || o.stepIndex === 7 || o.stepIndex === 4)
    .map((o) => {
      const cfg = getOrderStatusConfig(o.status || 'completed');
      const isJustUpdated = Boolean(
        (o as any).isRecentlyUpdated ||
        (o as any)._justUpdated ||
        ((o as any).statusUpdatedAt && Date.now() - new Date((o as any).statusUpdatedAt).getTime() < 45000)
      );
      return {
        id: o.id,
        title: o.truckName || '流动餐车',
        orderNo: o.orderNo,
        userId: o.userId || currentUid,
        userPhone: o.userPhone || userProfile?.phone || '',
        customerName: o.customerName || userProfile?.nickname || '',
        channelType: o.channelType || 'delivery',
        rawStatus: o.status,
        statusConfig: cfg,
        status: cfg.badgeText || (o.status === 'refunded' ? '已退款' : '已送达'),
        statusType: o.status === 'refunded' ? 'refunded' : 'delivered',
        estArrival: o.status === 'refunded' ? '已全额退款' : (o.estimatedDeliveryTime || o.createdTime || '已送达'),
        distance: '',
        itemsCount: o.items.reduce((s, i) => s + i.quantity, 0),
        itemsSummary: o.items.map((i) => `${i.name} x ${i.quantity}`).join(', '),
        totalAmount: o.totalAmount,
        hasTopAccent: false,
        stepIndex: 4,
        isRecentlyUpdated: isJustUpdated,
        courierName: o.courierName || '专线骑手',
        courierPhone: o.courierPhone || '',
        createdTime: o.createdTime || '已送达',
        nonRefundable: o.nonRefundable,
        refundStatus: o.refundStatus,
        refundReason: o.refundReason,
        refundFeedback: o.refundFeedback,
        refundPassedStep: o.refundPassedStep,
        refundRejectReason: o.refundRejectReason
      };
    });

  /**
   * 历史订单：源包此处硬绑 `MOCK_HISTORY_ORDERS`，既永远渲染假单，也绕过 UID/搜索过滤。
   * 移植后与实时单同源同过滤，只取「已终止」类状态（取消 / 拒单 / 退款）。
   */
  const dynamicHistory = scopedOrders
    .filter((o) =>
      ['cancelled', 'merchant_rejected', 'rider_rejected', 'refund_pending', 'refunded', 'cancel_requested'].includes(
        String(o.status)
      )
    )
    .map((o) => {
      const cfg = getOrderStatusConfig(o.status);
      return {
        id: o.id,
        title: o.truckName || '流动餐车',
        orderNo: o.orderNo,
        userId: o.userId || currentUid,
        userPhone: o.userPhone || userProfile?.phone || '',
        customerName: o.customerName || userProfile?.nickname || '',
        channelType: o.channelType || o.channel || 'delivery',
        channel: o.channelType || o.channel || 'delivery',
        tableCode: o.tableCode,
        tableZone: o.tableZone,
        serverName: o.serverName,
        pickupCode: o.pickupCode,
        items: o.items || [],
        rawOrder: o,
        rawStatus: o.status,
        statusConfig: cfg,
        status: cfg.badgeText || cfg.label,
        statusType: o.status,
        estArrival: o.estimatedDeliveryTime || o.createdTime || '—',
        distance: '',
        itemsCount: (o.items || []).reduce((s, i) => s + i.quantity, 0),
        itemsSummary: (o.items || []).map((i) => `${i.name} x ${i.quantity}`).join(', '),
        totalAmount: o.totalAmount,
        stepIndex: 0,
        isRecentlyUpdated: false,
        courierName: o.courierName || '',
        courierPhone: o.courierPhone || '',
        createdTime: o.createdTime || '',
        nonRefundable: o.nonRefundable,
        refundStatus: o.refundStatus,
        refundReason: o.refundReason,
        refundFeedback: o.refundFeedback,
        refundPassedStep: o.refundPassedStep,
        refundRejectReason: o.refundRejectReason
      };
    });

  /*
   * 源包在这里回落到 defaultInProgressOrders / MOCK_DELIVERED_ORDERS / MOCK_HISTORY_ORDERS
   * 三批假单（共 179 行硬编码）。移植后宿主 orders 是唯一真源：没有单就渲染空态，
   * 绝不用假单把「空」伪装成「满」。
   */
  const inProgressList = dynamicInProgress;
  const recentlyDeliveredList = dynamicDelivered;
  const historyList = dynamicHistory;

  const currentDisplayList: any[] =
    activeTab === 'in_progress'
      ? inProgressList
      : activeTab === 'recently_delivered'
      ? recentlyDeliveredList
      : historyList;

  const handleTrackRadar = (order: any) => {
    onTrackRadar?.(order.orderNo || order.id);
  };

  /**
   * 通知铃铛。
   * 【2026-11-18 数据接线审计】原实现只有一句 toast.success('订单实时状态推送已开启')，
   * 页面其实什么都没订阅——点了以后既不申请浏览器通知权限，也不注册任何监听，
   * 是纯假的「已开启」。现在改为真实动作：
   *   - 申请 Notification 权限（浏览器真实弹窗授权）；
   *   - 权限授予后才渲染实心铃铛，否则如实提示「未开启」而不是假装开启；
   *   - 不支持 Notification 的环境（部分 iOS Safari、非 https）坦诚告知。
   * 状态落 localStorage，刷新后保持。
   */
  const [notifyEnabled, setNotifyEnabled] = useState<boolean>(() => {
    try {
      if (typeof Notification === 'undefined') return false;
      return Notification.permission === 'granted' && localStorage.getItem('urban_radar_order_notify') === '1';
    } catch {
      return false;
    }
  });

  const handleBellClick = async () => {
    if (typeof Notification === 'undefined') {
      toast.info('当前环境不支持系统通知', '浏览器未提供通知能力，订单状态仍会在本页实时刷新');
      return;
    }
    // 已开启 → 关闭（只关本应用开关，不撤销浏览器授权）
    if (notifyEnabled) {
      setNotifyEnabled(false);
      try {
        localStorage.setItem('urban_radar_order_notify', '0');
      } catch {
        /* localStorage 不可写时忽略 */
      }
      toast.info('已关闭订单通知', '订单状态仍会在本页实时刷新');
      return;
    }
    // 浏览器已明确拒绝过 → 只能引导去设置，不能反复弹窗
    if (Notification.permission === 'denied') {
      toast.warning('通知权限被浏览器拒绝', '请到浏览器站点设置中允许「通知」后再试');
      return;
    }
    try {
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') {
        toast.warning('未获得通知权限', '授权后才能在下单状态变化时提醒你');
        return;
      }
      setNotifyEnabled(true);
      try {
        localStorage.setItem('urban_radar_order_notify', '1');
      } catch {
        /* localStorage 不可写时忽略 */
      }
      toast.success('订单通知已开启', '订单状态变化时会通过系统通知提醒你');
    } catch {
      toast.error('开启失败', '浏览器拒绝了通知授权请求');
    }
  };

  // 履约时序流转组件：支持旋转木马设计与经典横滑双布局
  const renderHorizontalSteps = (order: any, stepIndex: number) => {
    if (timelineMode === 'carousel') {
      return (
        <CarouselStepsScroller
          order={order}
          stepIndex={stepIndex}
          onToggleViewMode={handleToggleTimelineMode}
        />
      );
    }
    return (
      <HorizontalStepsScroller
        order={order}
        stepIndex={stepIndex}
        onToggleViewMode={handleToggleTimelineMode}
      />
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="w-full max-w-5xl mx-auto min-h-full flex-1 bg-[#ffffff] text-[#1a1c1b] px-2.5 sm:px-4 pt-1.5 pb-20 sm:pb-24 flex flex-col font-sans select-none"
    >
      {/* Header Bar —— 【2026-11-21】与「消息 / 餐车 / 我的」统一：整宽 430、高 56、左右 12px、底部 1px 细线。
          原实现被父级 px-2.5 挤到 410 宽、靠 pt-2 pb-2.5 撑高，与其它三个页头对不齐，故用 -mx 归位并定高。 */}
      <div className="-mx-2.5 sm:-mx-4 -mt-1.5 px-3 h-14 flex items-center justify-between gap-2 sticky top-0 z-20 bg-[#ffffff]/95 backdrop-blur-xs border-b border-black/[0.06] relative">
        {/* 顶部云端同步进度光束 (刷新时高保真动态光带) */}
        {isPullingCloud && (
          <div className="absolute bottom-0 left-0 right-0 h-[2.5px] overflow-hidden pointer-events-none z-30">
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: '100%' }}
              transition={{ repeat: Infinity, duration: 1.0, ease: 'easeInOut' }}
              className="w-full h-full bg-gradient-to-r from-transparent via-[#10b981] via-[#34d399] to-transparent shadow-[0_0_8px_#10b981]"
            />
          </div>
        )}
        <div className="flex items-center gap-2">
          {onGoToMenu && (
            <button
              type="button"
              id="orders-header-back-btn"
              onClick={onGoToMenu}
              className="w-8 h-8 rounded-[3px] bg-white border border-[#e2e3df] hover:bg-neutral-50 hover:border-neutral-300 active:scale-95 transition shadow-2xs flex items-center justify-center cursor-pointer group shrink-0"
              title="返回点餐"
              aria-label="返回点餐"
            >
              <ArrowLeft className="w-4 h-4 text-[#0284c7] stroke-[2.2] transition-transform group-hover:-translate-x-0.5" />
            </button>
          )}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <h2 className="text-base sm:text-lg font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <span className="text-[17px] font-bold text-[#0f172a] tracking-tight">实时订单</span>
              <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${isPullingCloud ? 'bg-amber-400' : 'bg-[#10b981]'} opacity-75`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${isPullingCloud ? 'bg-amber-500' : 'bg-[#10b981]'}`} />
              </span>
            </h2>
            <AnimatePresence mode="wait">
              {isPullingCloud && (
                <motion.span
                  key="syncing"
                  initial={{ opacity: 0, x: -6, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 4, scale: 0.9 }}
                  transition={{ duration: 0.18 }}
                  className="hidden xs:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200/80"
                >
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                  <span>同步中</span>
                </motion.span>
              )}
              {showSyncSuccess && !isPullingCloud && (
                <motion.span
                  key="synced"
                  initial={{ opacity: 0, x: -6, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 4, scale: 0.9 }}
                  transition={{ duration: 0.18 }}
                  className="hidden xs:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs"
                >
                  <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                  <span>已更新 {lastSyncedTime}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* 顶部右侧：从左往右罗列堆砌动画工具组 (时序视图 / 云端刷新 / 消息通知) */}
        <div className="flex items-center gap-1.5 p-0.5 rounded-[8px] bg-[#fbfbfb] border border-[#e8e8e5]/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)]">
          {/* 按钮 1: 履约时序流转切换按钮 (从左往右罗列堆砌: 丝滑高频渐显，delay 0s) */}
          <motion.button
            key={`brick-1-timeline-${refreshPulseKey}`}
            type="button"
            initial={{ opacity: 0, x: -14, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 30,
              mass: 0.4,
              delay: 0,
            }}
            style={{ willChange: 'transform, opacity' }}
            whileHover={{ scale: 1.05, y: -0.5 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleToggleTimelineMode}
            className={`w-[34px] h-[34px] rounded-[6px] border transition-colors cursor-pointer flex items-center justify-center shadow-2xs shrink-0 relative overflow-hidden transform-gpu ${
              timelineMode === 'carousel'
                ? 'bg-[#ecfdf5] text-[#059669] border-[#10b981] ring-1 ring-[#10b981]/25'
                : 'bg-white text-[#334155] border-[#e2e3df] hover:bg-neutral-50 hover:border-neutral-300'
            }`}
            title={timelineMode === 'carousel' ? '当前：木马时序（点击切换经典横滑）' : '当前：横滑时序（点击切换旋转木马）'}
            aria-label="切换履约时序流转视图样式"
          >
            <Orbit
              className={`w-4 h-4 stroke-[2.2] transition-transform duration-300 ${
                timelineMode === 'carousel' ? 'text-[#059669] animate-spin' : 'text-[#334155]'
              }`}
              style={{ animationDuration: '8s' }}
            />
          </motion.button>

          {/* 按钮 2: 云端刷新同步按钮 (从左往右罗列堆砌: 丝滑高频渐显，delay 0.035s) */}
          <motion.button
            key={`brick-2-refresh-${refreshPulseKey}`}
            type="button"
            initial={{ opacity: 0, x: -14, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 30,
              mass: 0.4,
              delay: 0.035,
            }}
            style={{ willChange: 'transform, opacity' }}
            whileHover={{ scale: 1.05, y: -0.5 }}
            whileTap={{ scale: 0.95 }}
            onClick={handlePullFromCloudFunction}
            disabled={isPullingCloud}
            className={`w-[34px] h-[34px] rounded-[6px] border transition-colors cursor-pointer flex items-center justify-center shadow-2xs shrink-0 relative overflow-hidden disabled:opacity-75 transform-gpu ${
              isPullingCloud
                ? 'bg-[#ecfdf5] border-[#10b981] text-[#059669] ring-2 ring-[#10b981]/20 shadow-xs'
                : 'bg-white border-[#e2e3df] text-[#1e293b] hover:bg-neutral-50 hover:border-neutral-300'
            }`}
            title={isPullingCloud ? '正在同步最新订单...' : '手动刷新同步最新订单'}
            aria-label="手动刷新同步最新订单"
          >
            <RefreshCw
              className={`w-4 h-4 stroke-[2.2] transition-transform duration-300 ${
                isPullingCloud ? 'text-[#059669] animate-spin' : 'text-[#1e293b]'
              }`}
            />
          </motion.button>

          {/* 按钮 3: 通知铃铛按钮 (从左往右罗列堆砌: 丝滑高频渐显，delay 0.07s) */}
          <motion.button
            key={`brick-3-bell-${refreshPulseKey}`}
            type="button"
            initial={{ opacity: 0, x: -14, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 30,
              mass: 0.4,
              delay: 0.07,
            }}
            style={{ willChange: 'transform, opacity' }}
            whileHover={{ scale: 1.05, y: -0.5 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleBellClick}
            className={`w-[34px] h-[34px] rounded-[6px] border transition-colors cursor-pointer relative flex items-center justify-center shadow-2xs shrink-0 transform-gpu ${
              notifyEnabled
                ? 'bg-[#ecfdf5] border-[#10b981] text-[#059669] hover:bg-[#dcfce7]'
                : 'bg-white border-[#e2e3df] text-[#1e293b] hover:bg-neutral-50 hover:border-neutral-300'
            }`}
            title={notifyEnabled ? '订单通知已开启（点击关闭）' : '开启订单通知'}
            aria-label={notifyEnabled ? '订单通知已开启，点击关闭' : '开启订单通知'}
            aria-pressed={notifyEnabled}
          >
            <Bell className="w-4 h-4 stroke-[2.2]" />
            {/* 圆点只在真实订阅时出现：原来无条件渲染，等于给用户一个假的「有推送」信号 */}
            {notifyEnabled && (
              <motion.span
                key={`bell-badge-${refreshPulseKey}`}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 600, damping: 24, delay: 0.10 }}
                style={{ willChange: 'transform, opacity' }}
                className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#10b981] ring-1.5 ring-white shadow-2xs"
              />
            )}
          </motion.button>
        </div>
      </div>

      {/* UID First Judgment & Account Binding Filter Bar with Animation */}
      <motion.div
        layout
        className="my-1 p-2 bg-white border border-[#e2e3e1] rounded-none shadow-2xs space-y-1.5 transition-shadow hover:shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-full bg-neutral-900 text-white flex items-center justify-center shrink-0">
              <User className="w-3 h-3 text-emerald-400" />
            </div>
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="text-xs font-bold text-[#141413] truncate max-w-[80px] sm:max-w-[120px]">
                {userProfile?.nickname || ''}
              </span>
              <span className="text-[9.5px] px-1 py-0.2 rounded bg-[#f4f4f2] text-[#55544d] tabular-nums font-semibold border border-[#e2e3df] shrink-0">
                UID: {currentUid.slice(0, 8)}...
              </span>
            </div>
          </div>

          {/* Segmented Switcher with Clean Tactile Animated Slider (分段设计动画滑块) */}
          <div className="relative inline-flex items-center p-0.5 bg-[#f9f9f9] rounded-[6px] border border-[#e5e5e0] gap-0.5 shrink-0 select-none">
            <button
              type="button"
              onClick={() => setUidScope('my_uid')}
              className={`relative z-10 px-2 py-1 rounded-[5px] text-[10.5px] font-bold transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1 ${
                uidScope === 'my_uid'
                  ? 'text-black font-bold'
                  : 'text-[#6e6d66] hover:text-black'
              }`}
            >
              {uidScope === 'my_uid' && (
                <motion.div
                  layoutId="segmented-scope-slider"
                  transition={{
                    type: 'spring',
                    stiffness: 480,
                    damping: 32,
                    mass: 0.45,
                  }}
                  className="absolute inset-0 bg-white rounded-[5px] shadow-[0_1px_3px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.04)] border border-black/5 -z-10"
                />
              )}
              <span>专属</span>
              <span
                className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold transition-colors ${
                  uidScope === 'my_uid'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-[#e2e2de] text-[#666]'
                }`}
              >
                <AnimatedNumber value={scopedOrders.length} triggerKey={refreshPulseKey} />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setUidScope('all')}
              className={`relative z-10 px-2 py-1 rounded-[5px] text-[10.5px] font-bold transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1 ${
                uidScope === 'all'
                  ? 'text-black font-bold'
                  : 'text-[#6e6d66] hover:text-black'
              }`}
            >
              {uidScope === 'all' && (
                <motion.div
                  layoutId="segmented-scope-slider"
                  transition={{
                    type: 'spring',
                    stiffness: 480,
                    damping: 32,
                    mass: 0.45,
                  }}
                  className="absolute inset-0 bg-white rounded-[5px] shadow-[0_1px_3px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.04)] border border-black/5 -z-10"
                />
              )}
              <span>本店</span>
              <span
                className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold transition-colors ${
                  uidScope === 'all'
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-[#e2e2de] text-[#666]'
                }`}
              >
                <AnimatedNumber value={storeWideOrders.length} triggerKey={refreshPulseKey} />
              </span>
            </button>
          </div>
        </div>

        {/* UID Prefix / Order Search Input with Predictive Autocomplete Dropdown */}
        <div ref={searchContainerRef} className="relative flex items-center">
          <Search className="w-3 h-3 text-[#999990] absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={uidSearchPrefix}
            onChange={(e) => {
              setUidSearchPrefix(e.target.value);
              setIsSuggestOpen(true);
              setSelectedSuggestIndex(-1);
            }}
            onFocus={() => setIsSuggestOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="输入 UID / 订单号 / 菜品 / 取餐码联想..."
            className="w-full pl-6.5 pr-6 py-1 text-[11px] bg-[#fbfbfb] border border-[#e5e5e0] rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-black focus:border-black transition placeholder:text-[#999990] text-[#141413] font-medium"
          />
          <AnimatePresence>
            {uidSearchPrefix && (
              <motion.button
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                type="button"
                onClick={() => {
                  setUidSearchPrefix('');
                  setSelectedSuggestIndex(-1);
                }}
                className="absolute right-1.5 text-[10px] text-neutral-400 hover:text-black p-0.5 rounded cursor-pointer"
                title="清空输入"
              >
                ✕
              </motion.button>
            )}
          </AnimatePresence>

          {/* 联想输入下拉浮层 */}
          <AnimatePresence>
            {isSuggestOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.99 }}
                transition={{ duration: 0.15 }}
                className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#e2e2dd] rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-[#f0f0eb]"
              >
                {/* 顶栏：联想说明与状态 */}
                <div className="px-2.5 py-1.5 bg-[#FAF9F7] flex items-center justify-between text-[10px] text-[#787770]">
                  <div className="flex items-center gap-1 font-semibold text-[#3F0EE6]">
                    <Sparkles className="w-3 h-3 text-[#3F0EE6]" />
                    <span>智能联想推荐</span>
                  </div>
                  {uidSearchPrefix.trim() ? (
                    <span className="tabular-nums text-[#888880]">
                      找到 {suggestItems.length} 条建议
                    </span>
                  ) : (
                    <span className="text-[#888880]">常用快捷词</span>
                  )}
                </div>

                {/* 快捷推荐词胶囊 (输入为空时展示)。无真实数据则整块不渲染，不用假词占位。 */}
                {!uidSearchPrefix.trim() && quickPresetTags.length > 0 && (
                  <div className="p-2 bg-white">
                    <div className="text-[9.5px] font-bold text-[#888880] mb-1.5 px-0.5">
                      热门推荐
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {quickPresetTags.map((tag) => {
                        const TagIcon = tag.icon;
                        return (
                          <button
                            key={tag.label}
                            type="button"
                            onClick={() => {
                              setUidSearchPrefix(tag.value);
                              setIsSuggestOpen(false);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] bg-[#F4F4F0] hover:bg-[#e8e8e2] text-[#44443e] rounded-full font-medium transition cursor-pointer border border-[#e5e5de]"
                          >
                            <TagIcon className="w-2.5 h-2.5 text-[#666660]" />
                            <span>{tag.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 联想匹配建议列表 */}
                <div className="max-h-60 overflow-y-auto divide-y divide-[#f5f5f0] p-1">
                  {suggestItems.length > 0 ? (
                    suggestItems.map((item, index) => {
                      const isSelected = selectedSuggestIndex === index;
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleSelectSuggest(item)}
                          onMouseEnter={() => setSelectedSuggestIndex(index)}
                          className={`w-full px-2 py-1.5 rounded-lg text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                            isSelected ? 'bg-indigo-50/80 border border-indigo-200/60' : 'hover:bg-[#FAF9F7]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11.5px] font-bold text-[#141413] truncate">
                                {renderHighlighted(item.title, uidSearchPrefix)}
                              </span>
                              {item.badge && (
                                <span
                                  className={`text-[9px] px-1 py-0.2 rounded font-semibold border shrink-0 ${item.badge.className}`}
                                >
                                  {item.badge.text}
                                </span>
                              )}
                            </div>
                            {item.subtitle && (
                              <p className="text-[10px] text-[#787770] truncate mt-0.5">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 flex items-center text-[#999990]">
                            <CornerDownLeft className="w-3 h-3 opacity-60" />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-4 text-center text-[10.5px] text-[#999990]">
                      未匹配到相关订单或菜品，回车可按全文检索
                    </div>
                  )}
                </div>

                {/* 底栏快捷操作提示 */}
                <div className="px-2.5 py-1 bg-[#FAF9F7] flex items-center justify-between text-[9.5px] text-[#8e8d85]">
                  <span>按 ↑↓ 切换 · 回车确认</span>
                  <button
                    type="button"
                    onClick={() => setIsSuggestOpen(false)}
                    className="hover:text-black cursor-pointer"
                  >
                    收起
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>


      {/* Tabs Row with Unified Selection State & Drawer Auto-Open Switch */}
      <div className="pt-0.5 pb-1 flex items-center justify-between gap-1.5">
        <div
          key={`tabs-brick-row-${refreshPulseKey}`}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
        >
          {/* 进行中 Tab (从左往右罗列堆砌: 丝滑高频渐显，delay 0s) */}
          <motion.button
            key={`brick-tab-in-progress-${refreshPulseKey}`}
            type="button"
            initial={{ opacity: 0, x: -14, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 30,
              mass: 0.4,
              delay: 0,
            }}
            style={{ willChange: 'transform, opacity' }}
            whileHover={{ scale: 1.04, y: -0.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setActiveTab('in_progress')}
            className={`relative px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0 transition-all shadow-2xs transform-gpu ${
              activeTab === 'in_progress'
                ? 'text-[#0284c7] bg-[#f0f9ff] border-2 border-[#0284c7] shadow-xs'
                : 'text-[#334155] bg-[#f1f5f9] border border-transparent hover:bg-[#e2e8f0]'
            }`}
          >
            <ClochePotIcon className="w-3.5 h-3.5 shrink-0" />
            <span>进行中</span>
            <motion.span
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 600, damping: 24, delay: 0.08 }}
              style={{ willChange: 'transform, opacity' }}
              className={`w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums transition-colors ${
                activeTab === 'in_progress' ? 'bg-[#0284c7] text-white shadow-2xs' : 'bg-[#e2e8f0] text-[#334155]'
              }`}
            >
              <AnimatedNumber value={inProgressList.length} triggerKey={refreshPulseKey} />
            </motion.span>
          </motion.button>

          {/* 近期送达 Tab (从左往右罗列堆砌: 丝滑高频渐显，delay 0.035s) */}
          <motion.button
            key={`brick-tab-delivered-${refreshPulseKey}`}
            type="button"
            initial={{ opacity: 0, x: -14, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 30,
              mass: 0.4,
              delay: 0.035,
            }}
            style={{ willChange: 'transform, opacity' }}
            whileHover={{ scale: 1.04, y: -0.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setActiveTab('recently_delivered')}
            className={`relative px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0 transition-all shadow-2xs transform-gpu ${
              activeTab === 'recently_delivered'
                ? 'text-[#059669] bg-[#ecfdf5] border-2 border-[#10b981] shadow-xs'
                : 'text-[#334155] bg-[#fbfbfb] border border-transparent hover:bg-[#e2e8f0]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 stroke-[1.8]" />
            <span>近期送达</span>
            <motion.span
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 600, damping: 24, delay: 0.10 }}
              style={{ willChange: 'transform, opacity' }}
              className={`w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums transition-colors ${
                activeTab === 'recently_delivered' ? 'bg-[#10b981] text-white shadow-2xs' : 'bg-[#e2e8f0] text-[#334155]'
              }`}
            >
              <AnimatedNumber value={recentlyDeliveredList.length} triggerKey={refreshPulseKey} />
            </motion.span>
          </motion.button>

          {/* 历史订单 Tab (从左往右罗列堆砌: 丝滑高频渐显，delay 0.07s) */}
          <motion.button
            key={`brick-tab-history-${refreshPulseKey}`}
            type="button"
            initial={{ opacity: 0, x: -14, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 30,
              mass: 0.4,
              delay: 0.07,
            }}
            style={{ willChange: 'transform, opacity' }}
            whileHover={{ scale: 1.04, y: -0.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setActiveTab('history')}
            className={`relative px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0 transition-all shadow-2xs transform-gpu ${
              activeTab === 'history'
                ? 'text-[#d97706] bg-[#fffbeb] border-2 border-[#f59e0b] shadow-xs'
                : 'text-[#334155] bg-[#fbfbfb] border border-transparent hover:bg-[#e2e8f0]'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0 stroke-[1.8]" />
            <span>历史订单</span>
          </motion.button>
        </div>

        {/* 出餐进度抽屉下拉菜单 (设计为下拉菜单，对应选中的元素) */}
        <div ref={drawerDropdownRef} className="shrink-0 relative flex items-center pl-1">
          <button
            type="button"
            onClick={() => setIsDrawerDropdownOpen((prev) => !prev)}
            aria-haspopup="true"
            aria-expanded={isDrawerDropdownOpen}
            aria-label="出餐制作抽屉视图配置"
            className={`w-7 h-7 rounded-[1.68435px] border transition cursor-pointer flex items-center justify-center shadow-2xs select-none shrink-0 group ${
              isDrawerDropdownOpen
                ? 'bg-black text-white border-black ring-2 ring-black/10'
                : drawerExpandMode === 'all'
                ? 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c] hover:bg-[#ffedd5]'
                : drawerExpandMode === 'first'
                ? 'bg-[#eff6ff] border-[#bfdbfe] text-[#1d4ed8] hover:bg-[#dbeafe]'
                : 'bg-white border-[#e5e5e0] text-[#55554f] hover:bg-[#f6f6f4] hover:text-black'
            }`}
            title={
              drawerExpandMode === 'all'
                ? '抽屉模式: 全部自动展开'
                : drawerExpandMode === 'first'
                ? '抽屉模式: 仅首单展开'
                : '抽屉模式: 全部折叠'
            }
          >
            <SlidersHorizontal
              className={`w-3.5 h-3.5 shrink-0 ${
                isDrawerDropdownOpen
                  ? 'text-white'
                  : drawerExpandMode === 'all'
                  ? 'text-[#ea580c]'
                  : drawerExpandMode === 'first'
                  ? 'text-[#2563eb]'
                  : 'text-[#787770] group-hover:text-black'
              }`}
            />
          </button>

          {/* 出餐进度抽屉下拉菜单 (Dropdown Menu) */}
          <AnimatePresence>
            {isDrawerDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="absolute top-full right-0 mt-1.5 z-50 w-72 bg-white rounded-xl shadow-xl border border-[#e5e5e0] p-2.5 text-left divide-y divide-[#f2f2ee]"
                onClick={(e) => e.stopPropagation()}
              >
                {/* 顶部指示小三角 */}
                <div className="absolute -top-1.5 right-6 w-3 h-3 bg-white border-t border-l border-[#e5e5e0] rotate-45 pointer-events-none" />

                {/* 菜单标题与说明 */}
                <div className="pb-2 px-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-obsidian tracking-tight flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-obsidian" />
                      出餐制作抽屉视图
                    </span>
                    <span className="text-[10px] text-[#787770] tabular-nums">下拉菜单</span>
                  </div>
                  <p className="text-[10.5px] text-[#787770] mt-0.5 leading-snug">
                    设置订单卡片制作进度与配料明细的默认展开状态
                  </p>
                </div>

                {/* 选项列表 */}
                <div className="py-2 space-y-1">
                  {/* 全部自动展开 */}
                  <button
                    type="button"
                    onClick={() => handleSelectDrawerMode('all')}
                    className={`w-full px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      drawerExpandMode === 'all' ? 'bg-[#fff7ed] text-[#9a3412]' : 'hover:bg-[#f6f6f4] text-[#333330]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-obsidian">全部自动展开</span>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#ea580c]/10 text-[#c2410c]">
                          默认推荐
                        </span>
                      </div>
                      <p className="text-[10.5px] text-[#787770] mt-0.5 leading-tight">
                        所有进行中订单自动拉开做餐抽屉，实时掌握火候与出餐耗时
                      </p>
                    </div>
                    {drawerExpandMode === 'all' && <Check className="w-4 h-4 text-[#ea580c] shrink-0 mt-0.5" />}
                  </button>

                  {/* 仅首单展开 */}
                  <button
                    type="button"
                    onClick={() => handleSelectDrawerMode('first')}
                    className={`w-full px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      drawerExpandMode === 'first' ? 'bg-[#eff6ff] text-[#1e40af]' : 'hover:bg-[#f6f6f4] text-[#333330]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-obsidian">仅首单展开</span>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-blue-50 text-blue-700">
                          聚焦最新
                        </span>
                      </div>
                      <p className="text-[10.5px] text-[#787770] mt-0.5 leading-tight">
                        仅置顶第一笔订单展示做餐细节，后续单据紧凑折叠保持清爽
                      </p>
                    </div>
                    {drawerExpandMode === 'first' && <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
                  </button>

                  {/* 全部折叠 */}
                  <button
                    type="button"
                    onClick={() => handleSelectDrawerMode('none')}
                    className={`w-full px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      drawerExpandMode === 'none' ? 'bg-[#f4f4f2] text-obsidian' : 'hover:bg-[#f6f6f4] text-[#333330]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-obsidian">全部默认折叠</span>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-neutral-100 text-[#60605a]">
                          紧凑模式
                        </span>
                      </div>
                      <p className="text-[10.5px] text-[#787770] mt-0.5 leading-tight">
                        以极简卡片排布节省高度，点击任意订单抽屉时再展开查看
                      </p>
                    </div>
                    {drawerExpandMode === 'none' && <Check className="w-4 h-4 text-black shrink-0 mt-0.5" />}
                  </button>
                </div>

                {/* 快捷批处理操作 */}
                <div className="pt-2 px-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleExpandAllDrawers}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-[#fafaf8] hover:bg-[#f0f0ed] text-[#40403c] text-[10.5px] font-bold border border-[#e5e5e0] transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                  >
                    <Layers className="w-3 h-3 text-[#707068]" />
                    <span>一键全开</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCollapseAllDrawers}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-[#fafaf8] hover:bg-[#f0f0ed] text-[#40403c] text-[10.5px] font-bold border border-[#e5e5e0] transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                  >
                    <X className="w-3 h-3 text-[#707068]" />
                    <span>一键收起</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Orders List Content with Staggered Motion Cards */}
      <div className="space-y-2 pt-0.5 pb-3">
        {currentDisplayList.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-none border border-[#e2e3e1] p-6 text-center space-y-2"
          >
            <ShoppingBag className="w-8 h-8 mx-auto text-[#8c8b84]" />
            <p className="text-xs font-bold text-black">暂无制作中或配送中的进行中订单</p>
            {activeTab === 'in_progress' && recentlyDeliveredList.length > 0 ? (
              <div className="pt-2 pb-1 space-y-2">
                <p className="text-[11px] text-emerald-800 font-bold bg-emerald-50 py-1.5 px-3 rounded-lg border border-emerald-200 inline-block">
                  订单已妥投送达！已实时同步归档至「近期送达」
                </p>
                <div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('recently_delivered')}
                    className="px-4 py-2 bg-[#15803d] hover:bg-[#166534] text-white text-xs font-black rounded-lg cursor-pointer transition shadow-xs inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>查看近期已送达订单 ({recentlyDeliveredList.length}) →</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#787770]">随时可以通过上方「云端拉取」同步最新记录</p>
            )}
            {onGoToMenu && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onGoToMenu}
                className="mt-1 px-4 py-1.5 bg-black text-white text-xs font-bold rounded-lg cursor-pointer hover:bg-neutral-800"
              >
                浏览流动餐车菜单
              </motion.button>
            )}
          </motion.div>
        ) : (
          <AnimatePresence mode="popLayout">
            {(() => {
              /*
               * 源包此处会「只要当前 Tab 里有任意一张卡片展开，就把其余卡片整体从 DOM 移除」，
               * 线上表现为「点开一张单，其它单全部消失」。移植后收紧为恒定渲染全量列表，
               * 展开状态只作用于该卡片自身的出餐抽屉。
               */
              return currentDisplayList.map((order, idx) => {
                const orderKey = String(order.id || order.orderNo || idx);
                const defaultExpanded = drawerExpandMode === 'all' ? true : drawerExpandMode === 'first' ? idx === 0 : false;
                const isExpanded = expandedProgressIds[orderKey] !== undefined ? expandedProgressIds[orderKey] : defaultExpanded;

                return (
                  <RealTimeOrderCard
                    refreshPulseKey={refreshPulseKey}
                    key={`cust-ord-${order.id || order.orderNo || idx}-${idx}-${activeTab}-${refreshPulseKey}`}
                    order={order}
                    idx={idx}
                    isExpanded={isExpanded}
                    onToggleExpand={toggleProgressDropdown}
                    onTrackRadar={handleTrackRadar}
                    onOpenRefund={(ord) => {
                      // 源包这里只有三段 toast（无真实表单）；主工程有完整退单模态，优先交给宿主
                      if (ord.statusType === 'refund_pending') {
                        toast.info('退单审核进行中', ord.refundReason || '临时有事 / 行程变更');
                      } else if (ord.nonRefundable) {
                        toast.warning('该订单不可自助退单', '餐品已进入后厨制作流程，需联系餐车主理人申诉');
                      } else if (onApplyRefund) {
                        onApplyRefund(ord);
                      } else {
                        toast.info('退单入口', '当前环境未提供退单申请表单');
                      }
                    }}
                    onOpenChat={(ord) => onOpenMessageCenter?.(ord.orderNo || ord.id)}
                    renderHorizontalSteps={renderHorizontalSteps}
                  />
                );
              });
            })()}
          </AnimatePresence>
        )}

        {/* Bottom Promo Banner: Need it faster? */}
        <motion.div
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onClick={onOpenVIP}
          className="bg-black text-white rounded-none p-3 sm:p-3.5 shadow-sm flex items-center justify-between cursor-pointer hover:bg-neutral-900 transition-colors mt-1.5"
        >
          <div className="space-y-0.5 pr-2">
            <h4 className="text-xs sm:text-sm font-black text-white tracking-tight">
              需要更快送达？
            </h4>
            <p className="text-[10px] sm:text-[11px] text-neutral-400 font-medium">
              下次下单开启极速专送与流动餐车站台优先排期
            </p>
          </div>

          <div className="w-8 h-8 rounded-none bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5 text-[#22c55e] fill-[#22c55e]" />
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};

export default WorkOrderPage;
