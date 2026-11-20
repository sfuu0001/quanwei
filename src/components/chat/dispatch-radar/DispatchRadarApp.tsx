import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Compass, 
  RefreshCw, 
  Search, 
  ChevronDown, 
  ChevronLeft,
  ChevronRight,
  Radio, 
  MapPin, 
  FileText, 
  ArrowRightLeft, 
  UtensilsCrossed, 
  Check, 
  X, 
  Zap, 
  Droplet, 
  Thermometer, 
  Layers, 
  Plus, 
  Info,
  Activity,
  Clock,
  Truck,
  Minus, 
  ArrowUpDown
} from 'lucide-react';

interface FoodTruck {
  id: string;
  /** 宿主原始配置 id（如 truck-01），用于查询营业时间变更历史 */
  configId?: string;
  name: string;
  location: string;
  /** 营业时段文案（如 10:30 - 22:30），来自宿主 getEffectiveBusinessHours 的生效值 */
  businessHours?: string;
  /** 今日是否有临时调整（顾客端显示橙色徽标） */
  businessIsOverride?: boolean;
  /** 临时调整原因（如「设备检修」） */
  businessOverrideReason?: string;
  remainingHours: number;
  bearingDeg: number;
  distanceKm: number;
  deliveryRadiusKm: number;
  status: 'service' | 'standby' | 'collaborative';
  statusLabel: string;
  isBaseline: boolean;
  queueCount: number;
  minOrderPrice: number;
  communityTag: string;
  shutterType: 'horizontal' | 'vertical' | 'diagonal';
  chefAnnouncement: {
    title: string;
    detail: string;
    timeAgo: string;
    badgeColor: string;
  };
  cellularNeighbor: {
    description: string;
    tag: string;
    tagColor: string;
    canTransfer: boolean;
  };
  specs: {
    batteryPercent: number;
    voltage: string;
    cleanWater: number;
    grayWater: number;
    freezerTemp: string;
    fridgeTemp: string;
    grillTemp: string;
    exhaustAir: string;
    rtkCoord: string;
    satellites: number;
  };
  menu: Array<{ id: string; name: string; price: number; stock: number }>;
  /** 2026-11-19 商家后台配置的站台背景图（白遮罩 + 可选虚化，食客端所有卡片共用） */
  cardBackground?: {
    url: string;
    overlay?: number;
    blur?: number;
  };
}

/** 营业时间流转时间线条目（宿主从 obsidian_truck_config_history 注入） */
export interface TruckHistoryEntry {
  id: string;
  ts: string;
  field: string;
  from: string;
  to: string;
}

/** 历史字段值美化：JSON 形态的今日调整 / 周计划转成可读文案 */
function formatHistoryValue(field: string, raw: string): string {
  if (!raw || raw === 'null' || raw === 'undefined') return '未设置';
  if (field === 'businessHoursOverride') {
    try {
      const o = JSON.parse(raw);
      if (!o) return '未设置';
      return `${o.hours}${o.reason ? `（${o.reason}）` : ''}`;
    } catch {
      return raw;
    }
  }
  if (field === 'weeklyHours') {
    try {
      const o = JSON.parse(raw);
      if (!o) return '未设置';
      const n = Object.keys(o).filter((k) => (o as Record<string, unknown>)[k]).length;
      return n ? `周计划 ${n} 天` : '未设置';
    } catch {
      return raw;
    }
  }
  return raw;
}

const HISTORY_FIELD_LABEL: Record<string, string> = {
  businessHours: '常规时段',
  businessHoursOverride: '今日调整',
  weeklyHours: '周计划',
  chefAnnouncement: '主厨通告'
};

const INITIAL_TRUCKS: FoodTruck[] = [
  {
    id: '01',
    name: '黑曜石 01 号流动餐车',
    location: '大悦城南广场',
    remainingHours: 4.5,
    bearingDeg: 24,
    distanceKm: 0.05,
    deliveryRadiusKm: 2.5,
    status: 'service',
    statusLabel: '服务中',
    isBaseline: true,
    queueCount: 2,
    minOrderPrice: 35,
    communityTag: '社群互动',
    shutterType: 'horizontal',
    chefAnnouncement: {
      title: '主厨出炉通告:',
      detail: '招牌炙烤和牛堡 3份出炉中',
      timeAgo: '1min前',
      badgeColor: 'bg-amber-500'
    },
    cellularNeighbor: {
      description: '邻站 #03 · 0.9km · 负荷 32%',
      tag: '双站联通',
      tagColor: 'text-[#006494]',
      canTransfer: true
    },
    specs: {
      batteryPercent: 88,
      voltage: '48.6V / 200Ah',
      cleanWater: 85,
      grayWater: 24,
      freezerTemp: '-18.4℃',
      fridgeTemp: '3.6℃',
      grillTemp: '242℃',
      exhaustAir: '1250 m³/h',
      rtkCoord: 'E 121°28\'42.1", N 31°14\'18.6"',
      satellites: 32
    },
    menu: [
      { id: 'm1', name: '招牌炙烤和牛堡', price: 48, stock: 12 },
      { id: 'm2', name: '黑椒牛肋条贝果', price: 38, stock: 8 },
      { id: 'm3', name: '现萃冰美式', price: 22, stock: 35 },
      { id: 'm4', name: '芝士黑松露薯角', price: 26, stock: 15 }
    ]
  },
  {
    id: '03',
    name: '黑曜石 03 号流动餐车',
    location: '苏河湾万象天地西',
    remainingHours: 2.0,
    bearingDeg: 142,
    distanceKm: 0.9,
    deliveryRadiusKm: 3.0,
    status: 'collaborative',
    statusLabel: '服务中',
    isBaseline: false,
    queueCount: 3,
    minOrderPrice: 35,
    communityTag: '车友社群',
    shutterType: 'vertical',
    chefAnnouncement: {
      title: '主厨出炉通告:',
      detail: '黑椒牛肋条贝果 刚装箱',
      timeAgo: '4min前',
      badgeColor: 'bg-emerald-500'
    },
    cellularNeighbor: {
      description: '邻站 #01 · 备选 #04',
      tag: '可承载',
      tagColor: 'text-emerald-700',
      canTransfer: true
    },
    specs: {
      batteryPercent: 72,
      voltage: '47.9V / 200Ah',
      cleanWater: 68,
      grayWater: 42,
      freezerTemp: '-19.0℃',
      fridgeTemp: '4.1℃',
      grillTemp: '235℃',
      exhaustAir: '1180 m³/h',
      rtkCoord: 'E 121°29\'15.4", N 31°13\'55.2"',
      satellites: 29
    },
    menu: [
      { id: 'm1', name: '招牌炙烤和牛堡', price: 48, stock: 6 },
      { id: 'm2', name: '黑椒牛肋条贝果', price: 38, stock: 18 },
      { id: 'm5', name: '经典冷萃耶加雪菲', price: 28, stock: 20 },
      { id: 'm4', name: '芝士黑松露薯角', price: 26, stock: 10 }
    ]
  },
  {
    id: '04',
    name: '黑曜石 04 号流动餐车',
    location: '上海火车站南广场东',
    remainingHours: 5.2,
    bearingDeg: 308,
    distanceKm: 1.2,
    deliveryRadiusKm: 2.0,
    status: 'service',
    statusLabel: '服务中',
    isBaseline: false,
    queueCount: 4,
    minOrderPrice: 30,
    communityTag: '专送即达',
    shutterType: 'diagonal',
    chefAnnouncement: {
      title: '主厨出炉通告:',
      detail: '热萃美式与手冲预备中',
      timeAgo: '7min前',
      badgeColor: 'bg-amber-500'
    },
    cellularNeighbor: {
      description: '枢纽站台 · 通道正常',
      tag: '独立负载',
      tagColor: 'text-[#006494]',
      canTransfer: true
    },
    specs: {
      batteryPercent: 94,
      voltage: '49.1V / 200Ah',
      cleanWater: 92,
      grayWater: 15,
      freezerTemp: '-17.8℃',
      fridgeTemp: '3.9℃',
      grillTemp: '250℃',
      exhaustAir: '1300 m³/h',
      rtkCoord: 'E 121°27\'58.8", N 31°15\'02.3"',
      satellites: 34
    },
    menu: [
      { id: 'm3', name: '现萃冰美式', price: 22, stock: 40 },
      { id: 'm5', name: '经典手冲咖啡', price: 28, stock: 25 },
      { id: 'm6', name: '厚切培根蛋牛堡', price: 42, stock: 14 },
      { id: 'm7', name: '香脆盐酥鸡球', price: 24, stock: 22 }
    ]
  },
  {
    id: '02',
    name: '黑曜石 02 号流动餐车',
    location: '静安寺越洋广场北',
    remainingHours: 0.0,
    bearingDeg: 215,
    distanceKm: 2.1,
    deliveryRadiusKm: 3.5,
    status: 'standby',
    statusLabel: '暂停打烊',
    isBaseline: false,
    queueCount: 0,
    minOrderPrice: 40,
    communityTag: '检修休眠',
    shutterType: 'horizontal',
    chefAnnouncement: {
      title: '站台维保通告:',
      detail: '消杀与水箱补给中',
      timeAgo: '28min前',
      badgeColor: 'bg-slate-400'
    },
    cellularNeighbor: {
      description: '跨区断开 · 待机休眠',
      tag: '离线备用',
      tagColor: 'text-slate-500',
      canTransfer: false
    },
    specs: {
      batteryPercent: 55,
      voltage: '46.8V / 200Ah',
      cleanWater: 40,
      grayWater: 80,
      freezerTemp: '-15.1℃',
      fridgeTemp: '5.2℃',
      grillTemp: '32℃',
      exhaustAir: '0 m³/h',
      rtkCoord: 'E 121°26\'33.5", N 31°13\'10.9"',
      satellites: 28
    },
    menu: [
      { id: 'm1', name: '招牌炙烤和牛堡', price: 48, stock: 0 },
      { id: 'm3', name: '现萃冰美式', price: 22, stock: 0 }
    ]
  }
];

// High-precision Tabular Rolling Counter with Visible Odometric Rolling (肉眼清晰可辨的机械翻滚 1.1s)
function TabularRollingCounter({
  value,
  duration = 1.1,
  decimals = 0,
  prefix = '',
  suffix = '',
  padZero = 0,
  className = ''
}: {
  value: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  padZero?: number;
  className?: string;
}) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let startTimestamp: number | null = null;
    const startValue = displayValue;
    const targetValue = value;
    const diff = targetValue - startValue;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / (duration * 1000), 1);
      // Smooth cubic easing so early progress is fast and end settles gently
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = startValue + diff * ease;
      setDisplayValue(current);

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        setDisplayValue(targetValue);
      }
    };

    const animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [value, duration]);

  const formattedNum = decimals > 0 
    ? displayValue.toFixed(decimals) 
    : Math.round(displayValue).toString().padStart(padZero, '0');

  return (
    <span className={`tabular-nums tabular-nums inline-block ${className}`}>
      {prefix}{formattedNum}{suffix}
    </span>
  );
}

/**
 * 真实遥测数字展示：有真实值则带机械翻滚动画，无真实值（navigator.connection 不存在）则显示破折号 —。
 * 任何数字都必须真实，禁止编造/随机游走。
 */
function TelemetryNumber({ value, suffix = '', className = '' }: { value: number | null; suffix?: string; className?: string }) {
  if (value === null || Number.isNaN(value)) {
    return <span className={`tabular-nums tabular-nums ${className}`}>—</span>;
  }
  return <TabularRollingCounter value={value} suffix={suffix} className={className} />;
}

// Interactive Card with 3D Micro-Tilt Shift & Clear Segmented Mechanical Shutter Slit Reveal
/* ============================================================================
 * 2026-11-19 布局重构 · 车队矩阵瓦片
 * ----------------------------------------------------------------------------
 * 旧版：每辆车一张同构长卡（编号/名称/状态/通告/摘要/页脚），四张纵向堆叠，
 *       视觉节奏完全一致，且 80% 字段被折叠收起 —— 用户反馈「排列太单一、信息量太少」。
 * 新版：默认 2 列密度瓦片（距离/排队/余时 三读数 + 负荷条），点击整行展开为
 *       全宽详情卡（营业时段/通告全文/六项读数/四个动作）。
 * 诚实性：只上屏有真实来源的字段；电量·水温·RTK 等演示值仍留在「时空细则」弹窗，
 *         不在列表里冒充实时读数。
 * ==========================================================================*/

const BEARING_LABEL = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

/** 方位角 → 「142° 东南」可读文案 */
function bearingText(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return `${Math.round(norm)}° ${BEARING_LABEL[idx]}`;
}

/**
 * 站台背景图层（2026-11-19，商家后台「卡片背景」上传）
 * ----------------------------------------------------------------------------
 * 做法：整卡铺图 + 一层白色遮罩，遮罩强度由商家在后台调（0.5~0.96）。
 *   为什么不把图做成顶部 banner：车队瓦片只有 133px 高，切一条 banner 会把
 *   名称/读数挤成两行，不如整卡铺图 + 高遮罩，既有质感又不牺牲读数可读性。
 * 实现要点：
 *   · 用 background-image 的 gradient 叠图，避免额外元素参与层叠；
 *   · 放在 -z-10，父级需带 isolate（否则会被父背景盖住）；
 *   · 内层 overflow-hidden 承接 blur 外溢，父卡片不必开 overflow-hidden
 *     —— 全息大卡的 ••• 菜单要溢出显示。
 */
function CardBackdrop({ bg, tone = 'light' }: { bg?: FoodTruck['cardBackground']; tone?: 'light' | 'dark' }) {
  if (!bg || !bg.url) return null;
  const overlay = Math.min(0.96, Math.max(0.5, typeof bg.overlay === 'number' ? bg.overlay : 0.88));
  const blur = Math.min(12, Math.max(0, typeof bg.blur === 'number' ? bg.blur : 0));
  const safeUrl = bg.url.replace(/"/g, '%22');
  // light = 白遮罩（白底卡片，保黑字）；dark = 深青遮罩（基准指挥台，保白字），取同一个强度值
  const scrim =
    tone === 'dark'
      ? `rgba(7,24,38,${Math.min(0.94, overlay + 0.02)})`
      : `rgba(255,255,255,${overlay})`;

  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden rounded-[inherit] pointer-events-none">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(${scrim}, ${scrim}), url("${safeUrl}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          filter: blur > 0 ? `blur(${blur}px)` : undefined,
          transform: blur > 0 ? 'scale(1.12)' : undefined
        }}
      />
    </div>
  );
}

/** 是否有背景图（决定父卡片要不要 isolate 出层叠上下文） */
function hasBackdrop(bg?: FoodTruck['cardBackground']): boolean {
  return Boolean(bg && bg.url);
}

/** 状态 → 语义色（服务中标绿 / 协同中标蓝 / 打烊标灰，三态一眼可分） */
function statusVisual(truck: FoodTruck) {
  if (truck.status === 'service') {
    return {
      dot: 'bg-emerald-500',
      text: 'text-emerald-700',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200'
    };
  }
  if (truck.status === 'collaborative') {
    return {
      dot: 'bg-sky-500',
      text: 'text-sky-700',
      bg: 'bg-sky-50',
      border: 'border-sky-200'
    };
  }
  return {
    dot: 'bg-slate-400',
    text: 'text-slate-600',
    bg: 'bg-slate-100',
    border: 'border-slate-200'
  };
}

/** 排队读数 → 一句人话（避免只给数字，顾客看不出紧张程度） */function queueTone(n: number): string {
  if (n === 0) return '即刻出餐';
  if (n <= 2) return '出餐顺畅';
  if (n <= 4) return '需稍等';
  return '高峰排队';
}

/** 营业余量 → 一句人话 */
function hoursTone(h: number): string {
  if (h <= 0) return '已收档';
  if (h < 1) return '即将打烊';
  if (h < 3) return '尾段营业';
  return '营业充足';
}

/** 紧凑瓦片：2 列网格中的单格 */
function FleetTile({
  truck,
  onToggle
}: {
  truck: FoodTruck;
  onToggle: () => void;
}) {
  const sv = statusVisual(truck);
  const loadWidth = truck.queueCount === 0 ? 0 : Math.max(10, Math.min(100, truck.queueCount * 20));
  const loadColor =
    truck.queueCount >= 5 ? 'bg-rose-400' : truck.queueCount >= 3 ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <motion.button
      type="button"
      onClick={onToggle}
      whileTap={{ scale: 0.985 }}
      whileHover={{ y: -1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={`relative flex flex-col h-full text-left bg-white border rounded-precision shadow-2xs hover:shadow-sm transition-shadow overflow-hidden px-2 pt-1.5 pb-1.5 ${
        hasBackdrop(truck.cardBackground) ? 'isolate' : ''
      } ${truck.isBaseline ? 'border-[#006494]/45 ring-1 ring-[#006494]/15' : 'border-[#D3D1CB]'}`}
    >
      <CardBackdrop bg={truck.cardBackground} />
      {/* 左侧状态色条：一眼分辨这台车在不在出餐 */}
      <span className={`absolute left-0 top-0 bottom-0 w-[2px] ${sv.dot}`} />

      <div className="flex items-center justify-between gap-1 pl-1">
        <span className="tabular-nums text-[10px] font-bold text-[#006494] leading-none">#{truck.id}</span>
        <span
          className={`flex items-center gap-0.5 text-[8.5px] font-bold leading-none px-1 py-[2px] rounded-[2px] border ${sv.text} ${sv.bg} ${sv.border}`}
        >
          <span className={`w-1 h-1 rounded-full ${sv.dot}`} />
          {truck.statusLabel}
        </span>
      </div>

      {/* 两行定高槽位：一行名称 + 一行位置。名称单行截断（全名在详情卡内），
          位置永远有值 —— 两行都填满，不再出现「为长名预留空行」的松散感。 */}
      <div className="pl-1 mt-1 h-[28px] min-w-0">
        <div className="text-[12px] font-bold leading-[15px] text-[#0f172a] truncate">{truck.name}</div>
        <div className="text-[9px] leading-[12px] text-[#64748b] truncate">
          {truck.location || '位置未标注'}
        </div>
      </div>

      {/* 通告摘要：让每张瓦片都带一条「此刻正在发生什么」，而不是只有静态读数 */}
      <div className="pl-1 mt-1 flex items-center gap-1 min-w-0 text-[9px] text-[#475569]">
        <span className={`w-1 h-1 rounded-full shrink-0 ${truck.chefAnnouncement.badgeColor}`} />
        <span className="truncate">{truck.chefAnnouncement.detail || '暂无主厨通告'}</span>
      </div>

      <div className="mt-auto">
        {/* 三读数：距离 / 排队 / 余时 */}
        <div className="mt-1.5 pl-1 grid grid-cols-3 gap-0.5 pt-1 border-t border-dashed border-[#D3D1CB]">
        <div className="min-w-0">
          <div className="tabular-nums text-[11.5px] font-bold text-[#0f172a] leading-none">
            {truck.distanceKm < 0.1 ? '<0.1' : truck.distanceKm.toFixed(1)}
            <span className="text-[8px] font-medium text-[#64748b] ml-0.5">km</span>
          </div>
          <div className="text-[8px] text-[#94a3b8] mt-[2px]">距离</div>
        </div>
        <div className="min-w-0">
          <div className="tabular-nums text-[11.5px] font-bold leading-none text-[#0f172a]">
            {truck.queueCount}
            <span className="text-[8px] font-medium text-[#64748b] ml-0.5">单</span>
          </div>
          <div className="text-[8px] text-[#94a3b8] mt-[2px]">排队</div>
        </div>
        <div className="min-w-0">
          <div className="tabular-nums text-[11.5px] font-bold leading-none text-[#0f172a]">
            {truck.remainingHours.toFixed(1)}
            <span className="text-[8px] font-medium text-[#64748b] ml-0.5">h</span>
          </div>
          <div className="text-[8px] text-[#94a3b8] mt-[2px]">余时</div>
        </div>
      </div>

      {/* 负荷条 + 展开提示（零排队时轨道留空，避免绿色小段被误读成「还有人在等」） */}
      <div className="mt-1.5 pl-1 flex items-center gap-1">
        <div className="flex-1 h-1 bg-[#eef2f6] rounded-full overflow-hidden">
          <div className={`h-full rounded-full ${loadColor}`} style={{ width: `${loadWidth}%` }} />
        </div>
        <span className="text-[8px] tabular-nums text-[#94a3b8] shrink-0">
          {truck.isBaseline ? '基准' : '展开'}
        </span>
      </div>
      </div>
    </motion.button>
  );
}

/** 展开态：全宽详情卡（col-span-2），承接原长卡的全部动作 */
function FleetDetail({
  truck,
  onToggle,
  onOpenSpecs,
  onSetBaseline,
  onTransfer,
  onCallOrder
}: {
  truck: FoodTruck;
  onToggle: () => void;
  onOpenSpecs: () => void;
  onSetBaseline: () => void;
  onTransfer: () => void;
  onCallOrder: () => void;
}) {
  const sv = statusVisual(truck);

  const readouts = [
    {
      label: '距离',
      value: truck.distanceKm < 0.1 ? '<0.1' : truck.distanceKm.toFixed(1),
      unit: 'km',
      note: truck.isBaseline ? '当前基准' : bearingText(truck.bearingDeg)
    },
    { label: '排队', value: String(truck.queueCount), unit: '单', note: queueTone(truck.queueCount) },
    { label: '可营业', value: truck.remainingHours.toFixed(1), unit: 'h', note: hoursTone(truck.remainingHours) },
    { label: '起送', value: `¥${truck.minOrderPrice}`, unit: '', note: '配送门槛' },
    { label: '配送半径', value: truck.deliveryRadiusKm.toFixed(1), unit: 'km', note: '自提同享' },
    { label: '营业时段', value: truck.businessHours || '—', unit: '', note: truck.businessIsOverride ? '今日临时调整' : '常规排期' }
  ];

  return (
    <motion.article
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      className={`col-span-2 relative bg-white border rounded-precision shadow-sm overflow-hidden ${
        hasBackdrop(truck.cardBackground) ? 'isolate' : ''
      } ${truck.isBaseline ? 'border-[#006494]/45' : 'border-[#D3D1CB]'}`}
    >
      <CardBackdrop bg={truck.cardBackground} />
      <span className={`absolute left-0 top-0 bottom-0 w-[3px] ${sv.dot}`} />

      <div className="pl-3 pr-2.5 pt-2 pb-2">
        {/* 头部：身份 + 折叠 */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums text-[10px] font-bold text-[#006494] bg-[#f1f5f9] px-1 py-[1px] rounded-[2px]">
                #{truck.id}
              </span>
              <span className="text-[13.5px] font-bold text-[#0f172a] truncate">{truck.name}</span>
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[9.5px] text-[#64748b] min-w-0">
              <span className="truncate">{truck.location || '位置未标注'}</span>
              {truck.businessHours && (
                <>
                  <span className="text-[#D3D1CB] shrink-0">/</span>
                  <span className="tabular-nums shrink-0">{truck.businessHours}</span>
                </>
              )}
              {truck.businessIsOverride && (
                <span className="shrink-0 text-[8.5px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1 rounded-[2px]">
                  临时调整
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`text-[9px] font-bold px-1 py-[2px] rounded-[2px] border ${sv.text} ${sv.bg} ${sv.border}`}
            >
              {truck.statusLabel}
            </span>
            <button
              type="button"
              onClick={onToggle}
              aria-label="收起详情"
              className="w-6 h-6 border border-[#D3D1CB] rounded-precision flex items-center justify-center text-[#64748b] hover:bg-gray-50 cursor-pointer"
            >
              <ChevronDown className="w-3 h-3 rotate-180" />
            </button>
          </div>
        </div>

        {/* 主厨通告：展开态给全文，不再截成残句 */}
        <div className="mt-2 border-l-2 border-amber-300 bg-amber-50/50 px-2 py-1 rounded-r-[2px]">
          <div className="flex items-center gap-1 text-[9px] font-bold text-amber-700">
            <span className="w-1 h-1 rounded-full bg-amber-500" />
            主厨通告
            <span className="tabular-nums font-medium text-amber-600/70">{truck.chefAnnouncement.timeAgo}</span>
          </div>
          <div className="mt-0.5 text-[10.5px] leading-snug text-[#475569] line-clamp-2">
            {truck.chefAnnouncement.detail || '暂无主厨通告'}
          </div>
        </div>

        {/* 六读数 3×2 网格 */}
        <div className="mt-2 grid grid-cols-3 gap-1">
          {readouts.map(item => (
            <div key={item.label} className="border border-[#D3D1CB]/70 rounded-[2px] bg-[#f8fafc] px-1.5 py-1">
              <div className="text-[8.5px] text-[#94a3b8] leading-none">{item.label}</div>
              <div className="mt-1 tabular-nums text-[11.5px] font-bold text-[#0f172a] leading-none truncate">
                {item.value}
                {item.unit && <span className="text-[8px] font-medium text-[#64748b] ml-0.5">{item.unit}</span>}
              </div>
              <div className="mt-1 text-[8px] text-[#94a3b8] leading-none truncate">{item.note}</div>
            </div>
          ))}
        </div>

        {/* 动作区 */}
        <div className="mt-2 pt-2 border-t border-[#D3D1CB]/70 flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSpecs}
            className="flex items-center gap-1 text-[10px] text-[#64748b] px-1.5 py-1 border border-[#D3D1CB] rounded-precision hover:bg-gray-50 cursor-pointer"
          >
            <FileText className="w-3 h-3" />
            时空细则
          </button>
          <button
            type="button"
            onClick={onTransfer}
            className="flex items-center gap-1 text-[10px] text-[#006494] px-1.5 py-1 border border-[#D3D1CB] rounded-precision hover:bg-sky-50 cursor-pointer"
          >
            <ArrowRightLeft className="w-3 h-3" />
            协同转单
          </button>
          {!truck.isBaseline && (
            <button
              type="button"
              onClick={onSetBaseline}
              className="flex items-center gap-1 text-[10px] text-[#0f172a] px-1.5 py-1 border border-[#D3D1CB] rounded-precision hover:bg-gray-50 cursor-pointer"
            >
              <MapPin className="w-3 h-3" />
              设为基准
            </button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onCallOrder}
            className="ml-auto bg-[#0b4a6f] text-white rounded-precision px-2.5 py-1 text-[10.5px] font-bold shadow-sm whitespace-nowrap cursor-pointer"
          >
            呼叫备餐
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}

/**
 * 全队态势瓦片（2026-11-19）
 * 作用：① 补上奇数车队时网格右下角的空洞；② 用同一套真实计数给出全局视角，
 *      让「哪台在出餐 / 哪台在协同 / 哪台打烊」一眼看完，而不是逐张卡片去数。
 */
function FleetSummary({
  trucks,
  avgDistance,
  avgPrice,
  zeroQueue
}: {
  trucks: FoodTruck[];
  avgDistance: number;
  avgPrice: number;
  zeroQueue: number;
}) {
  const rows = [
    { key: 'service' as const, label: '服务中', dot: 'bg-emerald-500' },
    { key: 'collaborative' as const, label: '协同中', dot: 'bg-sky-500' },
    { key: 'standby' as const, label: '暂停打烊', dot: 'bg-slate-400' }
  ];

  return (
    <div className="relative bg-[#f8fafc] border border-dashed border-[#D3D1CB] rounded-precision px-2 pt-1.5 pb-1.5 flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <span className="tabular-nums text-[8px] uppercase tracking-[0.16em] text-[#94a3b8]">FLEET OPS</span>
        <span className="tabular-nums text-[9px] font-bold text-[#64748b]">
          {String(trucks.length).padStart(2, '0')} 台
        </span>
      </div>

      <div className="mt-1 flex-1 flex flex-col justify-evenly gap-[4px]">
        {rows.map(r => {
          const n = trucks.filter(t => t.status === r.key).length;
          return (
            <div key={r.key} className="flex items-center gap-1 text-[9px] text-[#475569]">
              <span className={`w-1 h-1 rounded-full ${r.dot}`} />
              <span className="flex-1 truncate">{r.label}</span>
              <span className="tabular-nums font-bold text-[#0f172a] tabular-nums">{n}</span>
            </div>
          );
        })}
      </div>

      <div className="pt-1 border-t border-[#D3D1CB]/70 grid grid-cols-3 gap-x-1 text-[8px] text-[#94a3b8]">
        <span className="truncate">
          均距<b className="tabular-nums text-[9px] text-[#334155] ml-0.5">{avgDistance.toFixed(1)}k</b>
        </span>
        <span className="truncate text-center">
          零排队<b className="tabular-nums text-[9px] text-emerald-600 ml-0.5">{zeroQueue}</b>
        </span>
        <span className="truncate text-right">
          均起送<b className="tabular-nums text-[9px] text-[#334155] ml-0.5">¥{Math.round(avgPrice)}</b>
        </span>
      </div>
    </div>
  );
}

/**
 * 竖向卡牌（2026-11-11，全息视图旋转木马专用）
 * 设计重点（按用户指定字段）：营业时间 / 主厨通告 / 是否支持外送 / 当前位置距离 / 排队情况
 * 一次展示一辆车：大标题 + 三段式信息区 + 大数字双列 + 底部操作。
 */
function TruckPosterCard({
  truck,
  hoursHistory,
  onOpenSpecs,
  onSetBaseline,
  onTransfer,
  onCallOrder,
  onMore
}: {
  truck: FoodTruck;
  hoursHistory?: (configId: string) => TruckHistoryEntry[];
  onOpenSpecs: () => void;
  onSetBaseline: () => void;
  onTransfer: () => void;
  onCallOrder: () => void;
  onMore: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [hoursHistoryOpen, setHoursHistoryOpen] = useState(false);
  const isService = truck.status === 'service' || truck.status === 'collaborative';
  const supportsDelivery = (truck.deliveryRadiusKm ?? 0) > 0;
  const queueEta = Math.max(3, truck.queueCount * 3);

  return (
    <article
      className={`relative bg-white border border-[#D3D1CB] rounded-precision shadow-sm flex flex-col overflow-visible ${
        hasBackdrop(truck.cardBackground) ? 'isolate' : ''
      }`}
    >
      <CardBackdrop bg={truck.cardBackground} />
      {/* 顶部强调条（基准蓝 / 服务橙 / 打烊灰） */}
      <div className={`h-1 w-full rounded-t-precision ${truck.isBaseline ? 'bg-[#006494]' : isService ? 'bg-[#e07b22]' : 'bg-[#94a3b8]'}`} />

      {/* 头部：车号 + 名称 + 地址 + 状态 */}
      <div className="px-3 pt-2.5 pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-[4px] bg-[#0f172a] text-white flex items-center justify-center tabular-nums font-bold text-[13px] shrink-0">
              #{truck.id}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[15px] text-[#0f172a] truncate leading-tight">{truck.name}</div>
              <div className="text-[11px] text-[#64748b] truncate mt-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{truck.location}</span>
              </div>
            </div>
          </div>
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
            isService ? 'text-amber-700 bg-amber-50 border border-amber-200' : 'text-slate-600 bg-slate-100 border border-slate-200'
          }`}>
            {truck.statusLabel}
          </span>
        </div>
      </div>

      {/* 营业时间（重点字段 · 大字 · 点击查看流转时间线） */}
      <div className="mx-3 border-t border-[#D3D1CB]/60 pt-2.5">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setHoursHistoryOpen(true); }}
          title="查看营业时间调整流转"
          className="w-full text-left group cursor-pointer"
        >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[#64748b] flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#006494]" />
            营业时间
            <span className="text-[9.5px] font-normal text-[#006494] group-hover:underline flex items-center gap-0.5 ml-0.5">
              流转
              <ChevronRight className="w-2.5 h-2.5" />
            </span>
          </span>
          <span className={`text-[10px] tabular-nums ${truck.status === 'standby' ? 'text-[#94a3b8]' : 'text-[#047857]'}`}>
            {truck.status === 'standby' ? '今日已打烊' : `剩余约 ${truck.remainingHours.toFixed(1)} 小时`}
          </span>
        </div>
        <div className="mt-1 flex items-baseline gap-1.5 min-w-0 flex-wrap">
          <span className="tabular-nums font-bold text-[22px] leading-none text-[#0f172a] tracking-tight whitespace-nowrap">
            {truck.businessHours ? truck.businessHours.split(' (')[0] : '营业中'}
          </span>
          {truck.businessHours && truck.businessHours.includes('(') && (
            <span className="text-[10px] text-[#64748b] truncate">
              {truck.businessHours.slice(truck.businessHours.indexOf('('))}
            </span>
          )}
          {/* 2026-11-11：今日临时调整标记（橙色），次日自动消失 */}
          {truck.businessIsOverride && (
            <span className="text-[9.5px] font-bold text-amber-700 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded-full shrink-0">
              今日调整{truck.businessOverrideReason ? ` · ${truck.businessOverrideReason}` : ''}
            </span>
          )}
        </div>
        </button>
      </div>

      {/* 距离 + 排队（双列大数字） */}
      <div className="mx-3 mt-3 grid grid-cols-2 gap-2">
        <div className="bg-[#f8fafc] border border-[#D3D1CB]/60 rounded-precision p-2.5">
          <div className="text-[10.5px] text-[#64748b] flex items-center gap-1">
            <Compass className="w-3 h-3 shrink-0" />当前位置距离
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="tabular-nums font-bold text-[20px] leading-none text-[#0f172a]">
              {truck.distanceKm < 0.1 ? '<0.1' : truck.distanceKm.toFixed(1)}
            </span>
            <span className="text-[11px] text-[#64748b] font-medium">km</span>
          </div>
          <div className="text-[10px] text-[#94a3b8] mt-1 tabular-nums">专送半径 {truck.deliveryRadiusKm.toFixed(1)}km</div>
        </div>
        <div className="bg-[#f8fafc] border border-[#D3D1CB]/60 rounded-precision p-2.5">
          <div className="text-[10.5px] text-[#64748b] flex items-center gap-1">
            <FileText className="w-3 h-3 shrink-0" />排队情况
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`tabular-nums font-bold text-[20px] leading-none ${truck.queueCount > 3 ? 'text-[#b45309]' : 'text-[#0f172a]'}`}>
              {truck.queueCount}
            </span>
            <span className="text-[11px] text-[#64748b] font-medium">单</span>
          </div>
          <div className="text-[10px] text-[#94a3b8] mt-1 tabular-nums">
            {truck.queueCount === 0 ? '即刻出餐' : `约等待 ${queueEta} 分钟`}
          </div>
        </div>
      </div>

      {/* 是否支持外送（重点徽标） */}
      <div className="mx-3 mt-2 flex items-center justify-between bg-[#f8fafc] border border-[#D3D1CB]/60 rounded-precision px-2.5 py-2">
        <span className="text-[11px] font-semibold text-[#64748b] flex items-center gap-1">
          <Truck className="w-3.5 h-3.5" />外送服务
        </span>
        {supportsDelivery ? (
          <span className="text-[11px] font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
            <Check className="w-3 h-3" />支持 · {truck.deliveryRadiusKm.toFixed(1)}km 内
          </span>
        ) : (
          <span className="text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">暂不支持</span>
        )}
      </div>

      {/* 主厨通告（重点字段 · 两行全文） */}
      <div className="mx-3 mt-2 bg-[#f4f6fa] border border-sky-900/10 rounded-precision px-2.5 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-[#006494] flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded-full ${truck.chefAnnouncement.badgeColor} ${isService ? 'animate-pulse' : ''}`} />
            主厨通告
          </span>
          <span className="text-[10px] tabular-nums text-[#94a3b8]">{truck.chefAnnouncement.timeAgo}</span>
        </div>
        <p className="text-[11.5px] leading-relaxed text-[#334155] mt-1 line-clamp-2">
          {truck.chefAnnouncement.detail}
        </p>
      </div>

      {/* 底部操作：时空细则 + 呼叫备餐 + ••• */}
      <div className="mt-auto p-3 pt-2.5 border-t border-[#D3D1CB]/60 flex items-center justify-between" style={{ marginTop: 'auto' }}>
        <button
          type="button"
          onClick={onOpenSpecs}
          className="flex items-center space-x-1 text-[#64748b] text-[11px] px-1 py-1 rounded cursor-pointer whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>时空细则</span>
          <ChevronDown className="w-3 h-3 text-[#94a3b8]" />
        </button>
        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={onCallOrder}
            className="bg-[#0b4a6f] text-white rounded-precision px-2.5 py-1.5 text-[12px] font-bold shadow-sm cursor-pointer whitespace-nowrap"
          >
            呼叫备餐
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setMoreOpen(v => !v); }}
              aria-label="更多操作"
              aria-expanded={moreOpen}
              className="w-8 h-8 border border-[#D3D1CB] rounded-precision flex items-center justify-center text-[#64748b] cursor-pointer"
            >
              <span className="text-xs tracking-tighter leading-none">•••</span>
            </button>
            <AnimatePresence>
              {moreOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 480, damping: 26 }}
                  className="absolute bottom-full right-0 mb-1 w-32 bg-white border border-[#D3D1CB] rounded-precision shadow-xl py-1 z-40"
                  onClick={(e) => e.stopPropagation()}
                >
                  {truck.isBaseline ? (
                    <div className="px-2.5 py-1.5 text-[11px] text-[#006494] font-bold flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      当前基准
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { onSetBaseline(); setMoreOpen(false); }}
                      className="w-full px-2.5 py-1.5 text-left text-[11px] text-[#0f172a] hover:bg-gray-50 cursor-pointer"
                    >
                      设为基准
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { onTransfer(); setMoreOpen(false); }}
                    className="w-full px-2.5 py-1.5 text-left text-[11px] text-[#006494] font-bold hover:bg-gray-50 flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    协同转单
                  </button>
                  <button
                    type="button"
                    onClick={() => { onMore(); setMoreOpen(false); }}
                    className="w-full px-2.5 py-1.5 text-left text-[11px] text-[#0f172a] hover:bg-gray-50 cursor-pointer"
                  >
                    刷新数据
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* 营业时间流转弹窗（2026-11-11）：展示周期内每次调整的内容与时间线。
          必须 createPortal 挂到 body：卡片 article 带 transform（3D tilt）会创建层叠上下文，
          否则无论 z-index 多高都会被宿主缩放控件（uiZoom.ts z=99998）压住。 */}
      {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {hoursHistoryOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100000] flex items-end justify-center"
            onClick={() => setHoursHistoryOpen(false)}
          >
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" />
            <motion.div
              initial={{ y: 48 }}
              animate={{ y: 0 }}
              exit={{ y: 48 }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md bg-white rounded-t-2xl border-t border-[#D3D1CB] shadow-2xl max-h-[72vh] flex flex-col pb-[env(safe-area-inset-bottom,0px)]"
            >
              <div className="px-4 pt-3 pb-2 border-b border-[#D3D1CB]/60 flex items-center justify-between shrink-0">
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#0f172a]">营业时间流转</div>
                  <div className="text-[10.5px] text-[#64748b] mt-0.5 truncate">
                    #{truck.id} {truck.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHoursHistoryOpen(false)}
                  aria-label="关闭"
                  className="w-7 h-7 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5 text-[#64748b]" />
                </button>
              </div>

              <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#D3D1CB]/60 shrink-0">
                <div className="text-[10px] text-[#64748b]">当前生效</div>
                <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
                  <span className="tabular-nums font-bold text-[20px] text-[#0f172a]">
                    {truck.businessHours ? truck.businessHours.split(' (')[0] : '营业中'}
                  </span>
                  {truck.businessIsOverride && (
                    <span className="text-[9.5px] font-bold text-amber-700 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded-full">
                      今日调整{truck.businessOverrideReason ? ` · ${truck.businessOverrideReason}` : ''}
                    </span>
                  )}
                </div>
              </div>

              <div className="px-4 pt-3 pb-6 overflow-y-auto flex-1">
                {(() => {
                  const list = hoursHistory && truck.configId ? hoursHistory(truck.configId) : [];
                  if (!list.length) {
                    return (
                      <div className="py-6 text-center">
                        <div className="text-[11px] text-[#94a3b8]">暂无调整记录</div>
                        <div className="text-[10px] text-[#cbd5e1] mt-1 leading-relaxed">
                          商家每次修改常规时段 / 今日调整 / 周计划都会在此留痕
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className="relative pl-4">
                      <div className="absolute left-[5px] top-1.5 bottom-1.5 w-px bg-[#D3D1CB]" />
                      {list.map((h, i) => (
                        <div key={h.id} className={`relative ${i === list.length - 1 ? '' : 'pb-3.5'}`}>
                          <span
                            className={`absolute -left-4 top-1 w-2 h-2 rounded-full ${
                              i === 0 ? 'bg-[#006494] ring-2 ring-[#006494]/20' : 'bg-[#94a3b8]'
                            }`}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] tabular-nums text-[#94a3b8]">{h.ts}</span>
                            <span className="text-[9.5px] font-semibold text-[#006494] bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded-full shrink-0">
                              {HISTORY_FIELD_LABEL[h.field] || h.field}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] leading-relaxed break-words">
                            <span className="text-[#94a3b8] line-through">{formatHistoryValue(h.field, h.from)}</span>
                            <span className="mx-1 text-[#94a3b8]">→</span>
                            <span className="font-semibold text-[#0f172a]">{formatHistoryValue(h.field, h.to)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
      )}
    </article>
  );
}

/**
 * 内嵌契约（2026-11-07 移植）：
 * 源码是整页应用（min-h-screen + 自己的底部 fixed 总线条 + 自己的手机框 max-w-md）。
 * 嵌入主工程顾客端手机壳时：
 *   - embedded=true → 根容器由 min-h-screen 改为 h-full，交给宿主的滚动容器滚动
 *   - 底部 CAN-BUS 总线条抬到宿主底部导航之上（--ur-bottom-nav-h）
 */
export interface DispatchRadarAppProps {
  embedded?: boolean;
  /** 宿主注入的真实车队（TruckConfig + 营业状态 + 真实订单统计后映射），不传则回退到源码写死 INITIAL_TRUCKS */
  initialTrucks?: FoodTruck[];
  /** 卡片底部数据来源小字，如实标注哪些来自本机配置、哪些是真实订单 */
  dataSourceNote?: string;
  /** 2026-11-11 营业时间流转：宿主提供按配置 id 查询变更时间线的函数 */
  hoursHistory?: (configId: string) => TruckHistoryEntry[];
  /** 切换基准车：本地 state 更新后追加调用，宿主可借此写入存储并广播 */
  onSetBaseline?: (truckId: string) => void;
  /** 返回上一级（宿主注入：点餐首页） */
  onBack?: () => void;
  /** 协同转单 / 呼叫备餐：本地 state 更新后追加调用（仅记录审计，不改订单状态） */
  onDispatchAction?: (
    action:
      | { type: 'transfer'; fromId: string; toId: string }
      | { type: 'prep'; truckId: string; count: number; items: Record<string, number> }
  ) => void;
}

export default function App({
  embedded = false,
  initialTrucks,
  dataSourceNote,
  hoursHistory,
  onBack,
  onSetBaseline,
  onDispatchAction
}: DispatchRadarAppProps = {}) {
  const [trucks, setTrucks] = useState<FoodTruck[]>(
    initialTrucks && initialTrucks.length ? initialTrucks : INITIAL_TRUCKS
  );
  const [activeTab, setActiveTab] = useState<'all' | 'service' | 'collaborative' | 'standby'>('service');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<'distance' | 'queue' | 'hours' | 'price'>('distance');
  const [viewMode, setViewMode] = useState<'list' | 'radar'>('list');
  const [isScanning, setIsScanning] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [txRate, setTxRate] = useState<number | null>(null);
  const [rxRate, setRxRate] = useState<number | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  // Modals & Drawers state
  const [selectedTruckForSpecs, setSelectedTruckForSpecs] = useState<FoodTruck | null>(null);
  const [transferOrderTruck, setTransferOrderTruck] = useState<FoodTruck | null>(null);
  const [orderModalTruck, setOrderModalTruck] = useState<FoodTruck | null>(null);
  const [showBusDiagnostics, setShowBusDiagnostics] = useState(false);
  const [showBaselinePicker, setShowBaselinePicker] = useState(false);
  const [showSortPicker, setShowSortPicker] = useState(false);

  // 折叠态 state
  //  · expandedId          2026-11-19 布局重构：矩阵中当前展开为全宽详情的瓦片 id（null = 全收起）
  //  · searchExpanded      搜索输入框（默认收起为标题行搜索图标）
  //  · noteExpanded        底部数据来源说明（默认收起为一个「数据说明」小按钮）
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [noteExpanded, setNoteExpanded] = useState(false);

  // 2026-11-11 全息视图旋转木马（carousel）：单张大卡片，左右滑动/箭头/圆点切换
  //  · 用原生 CSS scroll-snap 承载手势与惯性，JS 只负责同步索引与箭头/圆点跳转
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const carouselCardStep = () => {
    const el = carouselRef.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!first) return 360;
    const rect = first.getBoundingClientRect();
    const gap = 12; // 与容器 gap-3 保持一致
    return rect.width + gap;
  };
  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el) return;
    const step = carouselCardStep();
    const idx = Math.round(el.scrollLeft / Math.max(1, step));
    setCarouselIndex((prev) => (prev === idx ? prev : idx));
  };
  const scrollCarouselBy = (dir: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    triggerVibrate();
    el.scrollBy({ left: dir * carouselCardStep(), behavior: 'smooth' });
  };
  const scrollCarouselTo = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    triggerVibrate();
    el.scrollTo({ left: idx * carouselCardStep(), behavior: 'smooth' });
  };

  // 筛选/搜索变化后，木马回到第一张，避免索引越界；展开态同时收起（避免筛掉后残留空位）
  useEffect(() => {
    setCarouselIndex(0);
    setExpandedId(null);
    const el = carouselRef.current;
    if (el) el.scrollTo({ left: 0 });
  }, [activeTab, searchQuery]);

  // Order modal item state
  const [orderCart, setOrderCart] = useState<Record<string, number>>({});
  const [orderNotes, setOrderNotes] = useState('');

  // 真实遥测：优先读 navigator.connection（rtt / downlink），无则显示 —，删掉随机游走
  useEffect(() => {
    const apply = () => {
      const conn =
        (typeof navigator !== 'undefined' && (navigator as unknown as { connection?: { rtt?: number; downlink?: number } }).connection) || null;
      if (conn) {
        const rtt = typeof conn.rtt === 'number' ? Math.round(conn.rtt) : null;
        const downlink = typeof conn.downlink === 'number' ? conn.downlink : null;
        const rateKbps = downlink !== null ? Math.round(downlink * 1000) : null;
        setLatencyMs(rtt);
        setTxRate(rateKbps);
        setRxRate(rateKbps);
      } else {
        setLatencyMs(null);
        setTxRate(null);
        setRxRate(null);
      }
    };
    apply();
    const conn =
      (typeof navigator !== 'undefined' && (navigator as unknown as { connection?: EventTarget & { rtt?: number; downlink?: number } }).connection) || null;
    conn?.addEventListener?.('change', apply as EventListener);
    return () => conn?.removeEventListener?.('change', apply as EventListener);
  }, []);

  // 宿主注入车队变化时同步（后台改营业状态后本页实时跟随）
  useEffect(() => {
    if (initialTrucks && initialTrucks.length) {
      setTrucks(initialTrucks);
    }
  }, [initialTrucks]);

  const triggerVibrate = () => {
    if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
      window.navigator.vibrate(8);
    }
  };

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification(null);
    }, 3200);
  };

  // Re-scan trigger with clearly visible 720deg spin (1200ms)
  const handleScan = () => {
    triggerVibrate();
    setIsScanning(true);
    setTimeout(() => {
      setIsScanning(false);
      // 重新读取真实遥测（不编造数字）
      const conn =
        (typeof navigator !== 'undefined' && (navigator as unknown as { connection?: { rtt?: number } }).connection) || null;
      setLatencyMs(conn && typeof conn.rtt === 'number' ? Math.round(conn.rtt) : null);
      showToast('360° 全息高精巡检完成 · 基站锁相正常：协同基站锁相正常');
    }, 1200);
  };

  // Switch baseline truck
  const handleSetBaseline = (truckId: string) => {
    triggerVibrate();
    setTrucks(prev => {
      const selected = prev.find(t => t.id === truckId);
      if (!selected) return prev;
      return prev.map(t => {
        if (t.id === truckId) {
          return { ...t, isBaseline: true, distanceKm: 0.05, bearingDeg: 24 };
        }
        const diff = Math.abs(parseInt(t.id) - parseInt(truckId));
        return {
          ...t,
          isBaseline: false,
          distanceKm: Number((diff * 0.75 + 0.3).toFixed(1)),
          bearingDeg: (t.bearingDeg + 60) % 360
        };
      });
    });
    setShowBaselinePicker(false);
    // 本地 state 更新后，追加调用宿主回调（写入存储 + 广播）
    if (onSetBaseline) onSetBaseline(truckId);
    showToast(`基准已切换为 #${truckId}`);
  };

  // Filtered & Sorted Trucks
  const filteredTrucks = useMemo(() => {
    return trucks
      .filter(t => {
        if (activeTab === 'service') return t.status === 'service' || t.status === 'collaborative';
        if (activeTab === 'collaborative') return t.status === 'collaborative';
        if (activeTab === 'standby') return t.status === 'standby';
        return true;
      })
      .filter(t => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.id.includes(q) ||
          t.location.toLowerCase().includes(q) ||
          t.chefAnnouncement.detail.toLowerCase().includes(q) ||
          t.cellularNeighbor.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortMode === 'distance') return a.distanceKm - b.distanceKm;
        if (sortMode === 'queue') return a.queueCount - b.queueCount;
        if (sortMode === 'hours') return b.remainingHours - a.remainingHours;
        if (sortMode === 'price') return a.minOrderPrice - b.minOrderPrice;
        return 0;
      });
  }, [trucks, activeTab, searchQuery, sortMode]);

  const baselineTruck = useMemo(() => {
    return trucks.find(t => t.isBaseline) || trucks[0];
  }, [trucks]);

  /**
   * 2026-11-19：展开的详情卡固定排到矩阵首位。
   * 原因：它是 col-span-2，若按原顺序落在某一行中段，浏览器会把它推到下一行，
   * 同排另一格留下一个整列的空白洞（用户反馈「卡片大小不一致」的直接观感来源）。
   * 提到首位后矩阵永远是「详情独占一行 + 瓦片成对排列」，无空洞、每格等高。
   */
  const matrixTrucks = useMemo(() => {
    if (!expandedId) return filteredTrucks;
    const hit = filteredTrucks.find(t => t.id === expandedId);
    if (!hit) return filteredTrucks;
    return [hit, ...filteredTrucks.filter(t => t.id !== expandedId)];
  }, [filteredTrucks, expandedId]);

  // Handle transfer order
  const handleExecuteTransfer = (fromId: string, toId: string) => {
    triggerVibrate();
    setTrucks(prev =>
      prev.map(t => {
        if (t.id === fromId) {
          return { ...t, queueCount: Math.max(0, t.queueCount - 1) };
        }
        if (t.id === toId) {
          return { ...t, queueCount: t.queueCount + 1 };
        }
        return t;
      })
    );
    setTransferOrderTruck(null);
    // 本地预览更新后，追加调用宿主回调（仅记录审计，不改订单状态）
    if (onDispatchAction) onDispatchAction({ type: 'transfer', fromId, toId });
    showToast(`已转单至 #${toId} · 待商家处理`);
  };

  // Handle kitchen order dispatch
  const handleConfirmOrder = () => {
    if (!orderModalTruck) return;
    triggerVibrate();
    const count = Object.values(orderCart).reduce((acc, curr) => acc + curr, 0);
    if (count === 0) {
      showToast('请选择至少一项备餐餐品');
      return;
    }
    setTrucks(prev =>
      prev.map(t => {
        if (t.id === orderModalTruck.id) {
          return { ...t, queueCount: t.queueCount + 1 };
        }
        return t;
      })
    );
    const targetName = orderModalTruck.name;
    setOrderModalTruck(null);
    setOrderCart({});
    setOrderNotes('');
    // 本地预览更新后，追加调用宿主回调（仅记录审计，不改订单状态）
    if (onDispatchAction) onDispatchAction({ type: 'prep', truckId: orderModalTruck.id, count, items: { ...orderCart } });
    showToast(`已备餐 ${count} 份 · 待商家处理`);
  };

  /**
   * 遥测指标（全部由真实数据派生，供 KPI 卡使用）
   * 比例条的分母：
   *   serviceRatio  = 服务中车队 / 车队总数
   *   coverageRatio = 1 - 平均距离 / 平均配送半径（越近越满）
   *   queueFreeRatio= 零排队车队 / 车队总数
   *   latencyRatio  = 1 - 时延/300ms，>200ms 视为告警（转红）
   */
  const telemetry = useMemo(() => {
    const total = trucks.length || 1;
    const inService = trucks.filter(t => t.status === 'service' || t.status === 'collaborative').length;
    const avgDistance = trucks.length ? trucks.reduce((s, t) => s + t.distanceKm, 0) / trucks.length : 0;
    const avgRadius = trucks.length
      ? trucks.reduce((s, t) => s + (t.deliveryRadiusKm || 3), 0) / trucks.length
      : 3;
    const queueFree = trucks.filter(t => t.queueCount === 0).length;
    const minQueue = trucks.length ? Math.min(...trucks.map(t => t.queueCount)) : 0;
    const latency = typeof latencyMs === 'number' ? latencyMs : null;
    return {
      total: trucks.length,
      inService,
      avgDistance,
      queueFree,
      minQueue,
      latency,
      serviceRatio: Math.round((inService / total) * 100),
      coverageRatio: Math.round(Math.max(0, Math.min(1, 1 - avgDistance / (avgRadius || 3))) * 100),
      queueFreeRatio: Math.round((queueFree / total) * 100),
      latencyRatio: latency === null ? 0 : Math.round(Math.max(0, Math.min(1, 1 - latency / 300)) * 100),
      latencyBad: latency !== null && latency > 200
    };
  }, [trucks, latencyMs]);

  /*
   * 内嵌：宿主 main 本身是 flex 容器，任何 min-h-* 都会被 align-items:stretch 压成固定高，
   * 内部 flex-shrink 随之把指标行、筛选标签行挤扁（实测标签行只剩 4px）。
   * 故改为「根容器自己当滚动层」（h-full + overflow-y-auto），内部按内容自然撑开。
   */
  return (
    <div
      className={`dr-scope text-[#0f172a] bg-white ${
        embedded ? 'h-full overflow-y-auto overscroll-contain' : 'min-h-screen'
      } flex justify-center ${embedded ? 'pb-0' : 'pb-20'} select-none relative`}
    >
      {/* Mobile Frame Container */}
      {/* 内嵌时不要给高度：父级是 flex，min-h-full 会被 align-items:stretch 压成固定高，
          内部 flex-shrink 随之把指标行、筛选标签行挤扁（实测标签行只剩 4px）。 */}
      <main
        className={`w-full max-w-md bg-white flex flex-col ${
          embedded ? 'self-start' : 'min-h-screen'
        } shadow-2xl relative `}
      >
        
        {/* Animated Toast Notification */}
        <AnimatePresence>
          {notification && (
            <motion.div 
              initial={{ opacity: 0, y: -20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -15, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 450, damping: 25 }}
              className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-[90%] bg-[#0f172a] text-sky-200 border border-sky-500/40 px-3 py-1.5 rounded-precision shadow-xl text-[11px] tabular-nums flex items-center space-x-2 pointer-events-none"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping"></span>
              <span>{notification}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* BEGIN: TopHeader with Spring Slide Down */}
        <motion.header 
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 22 }}
          className="bg-white/95 backdrop-blur-md border-b border-[#D3D1CB] px-3.5 pt-3 pb-2.5 sticky top-0 z-40"
        >
          <div className="flex items-center justify-between">
            {/* Logo and RTK Meta */}
            <div className="flex items-center space-x-2.5 min-w-0">
              {/* 返回键：样式对齐「消息」页 Header 的返回按钮（tc1xiaoxi/components/Header.tsx:20-30）
                  原雷达 Logo 按钮（含 全息/矩阵 切换）已按需求移除；视图切换仍可用右侧「全息/矩阵」键。 */}
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={onBack}
                aria-label="返回点餐"
                title="返回点餐"
                type="button"
                className="w-8 h-8 flex items-center justify-center text-[#006494] hover:bg-slate-100 transition-colors rounded-[3px] bg-white border border-[#D3D1CB] active:scale-95 cursor-pointer shadow-xs flex-shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              </motion.button>

              <div className="flex flex-col min-w-0">
                <div className="flex items-center space-x-1.5">
                  <h1 className="text-[15px] font-bold tracking-tight text-[#0f172a] truncate">
                    流动餐车调度雷达
                  </h1>
                </div>
              </div>
            </div>

            {/* 5G status and view mode button */}
            <div className="flex items-center space-x-1.5 flex-shrink-0">
              {/* 2026-11-11：原「5G双工」装饰药丸已移除（总线诊断入口保留在右下角 CAN 圆标）；
                  此位改为搜索开关，让搜索框默认收起，减少一层工具条。 */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => { triggerVibrate(); setSearchExpanded(v => !v); }}
                className={`flex items-center justify-center w-7 h-7 rounded-precision border shadow-xs transition-colors cursor-pointer ${
                  searchExpanded
                    ? 'bg-[#006494] text-white border-[#006494]'
                    : 'bg-white border-[#D3D1CB] text-[#0f172a] hover:bg-gray-50'
                }`}
                type="button"
                title="搜索餐车"
              >
                <Search className="w-3.5 h-3.5" />
              </motion.button>
              <motion.button 
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  triggerVibrate();
                  setViewMode(prev => prev === 'radar' ? 'list' : 'radar');
                }}
                title={viewMode === 'radar' ? '切换到列表视图' : '切换到矩阵（全息）视图'}
                aria-label="切换视图模式"
                className={`w-8 h-8 flex items-center justify-center border rounded-precision shadow-xs transition-all cursor-pointer ${
                  viewMode === 'radar' 
                    ? 'bg-[#006494] text-white border-[#006494]' 
                    : 'bg-white border-[#D3D1CB] text-[#0f172a] hover:bg-gray-50'
                }`}
                type="button"
              >
                <Layers className="w-4 h-4" />
              </motion.button>
            </div>
          </div>

          {/* 2026-11-11：副状态行「360° 动态巡检中 / 4 台协同就绪」为装饰性文案且与下方指标摘要重复，已移除 */}
        </motion.header>
        {/* END: TopHeader */}

        {/* BEGIN: CommandDeck —— 2026-11-19 布局重构
            旧版：① 折叠的四卡摘要按钮 ② 基准选择条 ③ 排序/巡检 —— 三行控件各自独立、
                  信息稀薄。新版合并为一块深色「基准指挥台」：身份 / 四项真实读数 /
                  通告 / 主操作 / 全队遥测，顶部一屏即可判断「在哪、多远、排多久、还开多久」。
            数据：全部由 trucks + telemetry 派生，无新增编造字段。 */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="mx-3 mt-2.5"
        >
          <div
            className={`relative overflow-hidden rounded-precision border border-[#123449] bg-[linear-gradient(180deg,#0d2434_0%,#0a1823_100%)] shadow-md ${
              hasBackdrop(baselineTruck.cardBackground) ? 'isolate' : ''
            }`}
          >
            {/* 商家配置的站台背景图（深色遮罩版）：铺在整块指挥台底层，白字读数不受影响 */}
            <CardBackdrop bg={baselineTruck.cardBackground} tone="dark" />
            <div className="absolute inset-0 radar-spatial-grid opacity-70 pointer-events-none" />

            <div className="relative px-3 pt-2.5 pb-2">
              {/* 身份行 */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 tabular-nums text-[8.5px] uppercase tracking-[0.16em] text-sky-300/60">
                    <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
                    BASELINE DECK · 基准指挥台
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 min-w-0">
                    <span className="shrink-0 tabular-nums text-[10px] font-bold text-sky-200 bg-white/10 px-1 py-[1px] rounded-[2px]">
                      #{baselineTruck.id}
                    </span>
                    <h2 className="text-[15px] font-bold text-white leading-tight truncate">
                      {baselineTruck.name}
                    </h2>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400 min-w-0">
                    <MapPin className="w-2.5 h-2.5 shrink-0 text-sky-400/70" />
                    <span className="truncate">{baselineTruck.location || '位置未标注'}</span>
                    <span className="text-slate-600 shrink-0">/</span>
                    <span className="tabular-nums shrink-0 text-slate-300">
                      {baselineTruck.businessHours || '营业中'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className={`text-[9px] font-bold px-1 py-[2px] rounded-[2px] border ${
                      baselineTruck.status === 'standby'
                        ? 'text-slate-300 bg-white/5 border-white/15'
                        : 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30'
                    }`}
                  >
                    {baselineTruck.statusLabel}
                  </span>
                  <button
                    type="button"
                    title="查看基准车时空细则"
                    onClick={() => {
                      triggerVibrate();
                      setSelectedTruckForSpecs(baselineTruck);
                    }}
                    className="w-6 h-6 border border-white/15 rounded-precision text-sky-200 hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <FileText className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* 四项读数（真实派生，无编造） */}
              <div className="mt-2 grid grid-cols-4 border-t border-white/10 divide-x divide-white/10">
                <div className="pt-1.5 pr-2">
                  <div className="tabular-nums text-[7.5px] uppercase tracking-[0.12em] text-slate-400/80">QUEUE</div>
                  <div className="flex items-baseline gap-0.5 leading-none mt-1">
                    <span className="tabular-nums text-[17px] font-bold text-white">{baselineTruck.queueCount}</span>
                    <span className="text-[8px] text-slate-400">单</span>
                  </div>
                  <div className="mt-1 text-[8px] text-slate-400 truncate">{queueTone(baselineTruck.queueCount)}</div>
                </div>
                <div className="pt-1.5 px-2">
                  <div className="tabular-nums text-[7.5px] uppercase tracking-[0.12em] text-slate-400/80">OPEN</div>
                  <div className="flex items-baseline gap-0.5 leading-none mt-1">
                    <span className="tabular-nums text-[17px] font-bold text-white">{baselineTruck.remainingHours.toFixed(1)}</span>
                    <span className="text-[8px] text-slate-400">h</span>
                  </div>
                  <div className="mt-1 text-[8px] text-slate-400 truncate">{hoursTone(baselineTruck.remainingHours)}</div>
                </div>
                <div className="pt-1.5 px-2">
                  <div className="tabular-nums text-[7.5px] uppercase tracking-[0.12em] text-slate-400/80">MIN</div>
                  <div className="flex items-baseline gap-0.5 leading-none mt-1">
                    <span className="tabular-nums text-[17px] font-bold text-white">¥{baselineTruck.minOrderPrice}</span>
                  </div>
                  <div className="mt-1 text-[8px] text-slate-400 truncate">配送门槛</div>
                </div>
                <div className="pt-1.5 pl-2">
                  <div className="tabular-nums text-[7.5px] uppercase tracking-[0.12em] text-slate-400/80">RADIUS</div>
                  <div className="flex items-baseline gap-0.5 leading-none mt-1">
                    <span className="tabular-nums text-[17px] font-bold text-white">{baselineTruck.deliveryRadiusKm.toFixed(1)}</span>
                    <span className="text-[8px] text-slate-400">km</span>
                  </div>
                  <div className="mt-1 text-[8px] text-slate-400 truncate">
                    覆盖 {Math.round(Math.PI * baselineTruck.deliveryRadiusKm ** 2)} km²
                  </div>
                </div>
              </div>

              {/* 通告 + 主操作 */}
              <div className="mt-2 pt-2 border-t border-white/10 flex items-center gap-2">
                <div className="flex items-center gap-1 min-w-0 flex-1">
                  <span className={`w-1 h-1 rounded-full shrink-0 ${baselineTruck.chefAnnouncement.badgeColor}`} />
                  <span className="tabular-nums text-[8px] uppercase tracking-wider text-amber-300/80 shrink-0">通告</span>
                  <span className="text-[10px] text-slate-300 truncate">
                    {baselineTruck.chefAnnouncement.detail || '暂无主厨通告'}
                  </span>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => {
                    triggerVibrate();
                    setOrderModalTruck(baselineTruck);
                    setOrderCart({});
                  }}
                  className="shrink-0 bg-sky-500/90 hover:bg-sky-400 text-[#04222f] rounded-precision px-2.5 py-1 text-[10.5px] font-bold shadow-sm cursor-pointer whitespace-nowrap"
                >
                  呼叫备餐
                </motion.button>
              </div>

              {/* 全队遥测条 */}
              <div className="mt-1.5 flex items-center gap-1 tabular-nums text-[8.5px] text-slate-400 overflow-hidden whitespace-nowrap">
                <span>在网<b className="text-sky-300 font-bold ml-0.5">{String(telemetry.total).padStart(2, '0')}</b></span>
                <span className="text-slate-700">/</span>
                <span>均距<b className="text-slate-300 font-bold ml-0.5">{telemetry.avgDistance.toFixed(1)}km</b></span>
                <span className="text-slate-700">/</span>
                <span>出餐<b className="text-emerald-300 font-bold ml-0.5">{telemetry.minQueue === 0 ? '即刻' : `${telemetry.minQueue}单`}</b></span>
                <span className="text-slate-700">/</span>
                <span className={telemetry.latencyBad ? 'text-rose-300' : ''}>
                  时延<b className={`ml-0.5 font-bold ${telemetry.latencyBad ? 'text-rose-300' : 'text-slate-300'}`}>
                    {telemetry.latency === null ? '—' : telemetry.latency}ms
                  </b>
                </span>
                <span className="text-slate-700">/</span>
                <span>零排队<b className="text-emerald-300 font-bold ml-0.5">{telemetry.queueFree}/{telemetry.total}</b></span>
              </div>
            </div>
          </div>
        </motion.section>
        {/* END: CommandDeck */}

        {/* BEGIN: ControlStrip —— 基准 / 排序 / 巡检（原三条控件合并为一条） */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22, delay: 0.1 }}
          className="mx-3 mt-2 flex items-center space-x-1.5 relative z-30"
        >
          {/* Baseline Truck Selector Button */}
          <div className="relative flex-1 min-w-0">
            <motion.button
              whileHover={{ borderColor: '#006494' }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                triggerVibrate();
                setShowBaselinePicker(prev => !prev);
                setShowSortPicker(false);
              }}
              className="w-full bg-white border border-[#D3D1CB] rounded-precision px-2 py-1.5 flex items-center justify-between text-left shadow-xs active:bg-gray-50 cursor-pointer"
              type="button"
            >
              <div className="flex items-center space-x-1.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-sky-700 flex-shrink-0" />
                <span className="text-[10px] text-[#64748b] flex-shrink-0">基准</span>
                <span className="text-[11.5px] font-bold text-[#0f172a] truncate">{baselineTruck.name}</span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-[#94a3b8] flex-shrink-0 ml-1 transition-transform ${showBaselinePicker ? 'rotate-180' : ''}`} />
            </motion.button>

            {/* Baseline Picker Dropdown */}
            <AnimatePresence>
              {showBaselinePicker && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 25 }}
                  className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#D3D1CB] rounded-precision shadow-xl py-1 z-40"
                >
                  <div className="px-2.5 py-1 text-[10px] tabular-nums text-[#64748b] border-b border-[#D3D1CB]">
                    选择重定位标定基准站：
                  </div>
                  {trucks.map(truck => (
                    <motion.button
                      key={truck.id}
                      whileHover={{ x: 2, backgroundColor: '#f0f9fa' }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => handleSetBaseline(truck.id)}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center space-x-2">
                        <span className="tabular-nums text-[11px] font-bold text-[#006494]">#{truck.id}</span>
                        <span className="text-[12px] text-[#0f172a]">{truck.name}</span>
                      </div>
                      {truck.isBaseline && (
                        <span className="text-[10px] text-sky-700 font-bold bg-sky-50 px-1 rounded-precision border border-sky-200">
                          当前基准
                        </span>
                      )}
                    </motion.button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sort Selector Button（带当前排序文案，避免只显示一个无意义图标） */}
          <div className="relative flex-shrink-0">
            <motion.button
              whileHover={{ borderColor: '#006494' }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                triggerVibrate();
                setShowSortPicker(prev => !prev);
                setShowBaselinePicker(false);
              }}
              title={`排序方式：${sortMode === 'distance' ? '时空近序' : sortMode === 'queue' ? '排队升序' : sortMode === 'hours' ? '余量最长' : '起送最低'}`}
              aria-label="排序方式"
              className="h-[30px] px-1.5 bg-white border border-[#D3D1CB] rounded-precision flex items-center gap-1 shadow-xs active:bg-gray-50 cursor-pointer"
              type="button"
            >
              <ArrowUpDown className="w-3 h-3 text-[#0f172a]" />
              <span className="text-[9.5px] font-bold text-[#334155] whitespace-nowrap">
                {sortMode === 'distance' ? '近序' : sortMode === 'queue' ? '排队' : sortMode === 'hours' ? '余量' : '起送'}
              </span>
            </motion.button>

            {/* Sort Picker Dropdown */}
            <AnimatePresence>
              {showSortPicker && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 25 }}
                  className="absolute top-full right-0 w-32 mt-1 bg-white border border-[#D3D1CB] rounded-precision shadow-xl py-1 z-40"
                >
                  {[
                    { key: 'distance', label: '时空近序' },
                    { key: 'queue', label: '排队升序' },
                    { key: 'hours', label: '余量最长' },
                    { key: 'price', label: '起送最低' },
                  ].map(item => (
                    <motion.button
                      key={item.key}
                      whileHover={{ x: 2, backgroundColor: '#f9fafb' }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        triggerVibrate();
                        setSortMode(item.key as any);
                        setShowSortPicker(false);
                      }}
                      className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between cursor-pointer ${
                        sortMode === item.key ? 'text-[#006494] font-bold bg-sky-50/40' : 'text-[#0f172a]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {sortMode === item.key && <Check className="w-3 h-3 text-[#006494]" />}
                    </motion.button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Re-scan button with 720deg spin */}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.90 }}
            onClick={handleScan}
            aria-label="重新巡检"
            title="重新巡检"
            className="w-[30px] h-[30px] bg-white border border-[#D3D1CB] rounded-precision flex items-center justify-center text-[#0f172a] hover:bg-gray-50 shadow-xs active:bg-gray-100 flex-shrink-0 cursor-pointer"
            type="button"
          >
            <motion.div
              animate={{ rotate: isScanning ? 720 : 0 }}
              transition={{ duration: 1.2, ease: 'easeInOut' }}
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#006494]" />
            </motion.div>
          </motion.button>
        </motion.section>
        {/* END: ControlStrip */}

        {/* BEGIN: SearchInputBar（2026-11-11：默认收起，由标题行搜索图标展开） */}
        <AnimatePresence initial={false}>
          {searchExpanded && (
        <motion.section 
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mx-3 mt-2 overflow-hidden"
        >
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 absolute left-3 text-[#94a3b8] pointer-events-none" />
            <motion.input
              whileFocus={{ scale: 1.01, borderColor: '#006494' }}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-[#D3D1CB] rounded-precision pl-8 pr-8 py-1.5 text-[12px] text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-1 focus:ring-sky-600 focus:border-sky-600 shadow-xs transition-shadow"
              placeholder="搜索编号 / 商圈 / 菜品"
              type="text"
            />
            {searchQuery && (
              <motion.button 
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                whileTap={{ scale: 0.8 }}
                onClick={() => setSearchQuery('')}
                className="absolute right-2 text-[#94a3b8] hover:text-[#0f172a] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </motion.button>
            )}
          </div>
        </motion.section>
          )}
        </AnimatePresence>
        {/* END: SearchInputBar */}

        {/* BEGIN: StatusTabs with Wave Stagger（2026-11-11：chip 紧凑化，4 个在 430 视口内一屏放完，修复第 4 个被裁出屏） */}
        <motion.section 
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22, delay: 0.38 }}
          className="mx-3 mt-2 flex items-center space-x-1 overflow-x-auto custom-scroll-hidden py-0.5"
        >
          {/* 状态筛选胶囊 —— 样式对齐工单页 Tabs（2026-11-07 仿制）：
              全胶囊 rounded-full + 图标 + 文字 + 圆形计数徽章；选中态为彩色描边 + 浅色底 + 深色字，
              非选中为极浅灰底无边框。计数改为真实车队统计，不再写死 (4)(3)(2)(1)。 */}
          {[
            {
              key: 'all' as const,
              label: '全车队',
              icon: Layers,
              count: trucks.length,
              on: 'text-[#0284c7] bg-[#f0f9ff] border-2 border-[#0284c7] shadow-xs',
              off: 'text-[#334155] bg-[#f1f5f9] border border-transparent hover:bg-[#e2e8f0]',
              badgeOn: 'bg-[#0284c7] text-white shadow-2xs',
              badgeOff: 'bg-[#e2e8f0] text-[#334155]'
            },
            {
              key: 'service' as const,
              label: '制作中',
              icon: UtensilsCrossed,
              count: trucks.filter(t => t.status === 'service' || t.status === 'collaborative').length,
              on: 'text-[#b45309] bg-[#fffbeb] border-2 border-[#f59e0b] shadow-xs',
              off: 'text-[#334155] bg-[#fbfbfc] border border-transparent hover:bg-[#e2e8f0]',
              badgeOn: 'bg-[#f59e0b] text-white shadow-2xs',
              badgeOff: 'bg-[#e2e8f0] text-[#334155]'
            },
            {
              key: 'collaborative' as const,
              label: '蜂窝协同',
              icon: Radio,
              count: trucks.filter(t => t.status === 'collaborative').length,
              on: 'text-[#0e7490] bg-sky-50 border-2 border-sky-500 shadow-xs',
              off: 'text-[#334155] bg-[#fbfbfc] border border-transparent hover:bg-[#e2e8f0]',
              badgeOn: 'bg-sky-600 text-white shadow-2xs',
              badgeOff: 'bg-[#e2e8f0] text-[#334155]'
            },
            {
              key: 'standby' as const,
              label: '打烊',
              icon: Thermometer,
              count: trucks.filter(t => t.status === 'standby').length,
              on: 'text-[#be123c] bg-rose-50 border-2 border-rose-400 shadow-xs',
              off: 'text-[#334155] bg-[#fbfbfc] border border-transparent hover:bg-[#e2e8f0]',
              badgeOn: 'bg-rose-500 text-white shadow-2xs',
              badgeOff: 'bg-[#e2e8f0] text-[#334155]'
            }
          ].map((tab, tabIdx) => {
            const TabIcon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <motion.button
                key={tab.key}
                type="button"
                initial={{ opacity: 0, x: -14, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 500,
                  damping: 30,
                  mass: 0.4,
                  delay: tabIdx * 0.035
                }}
                style={{ willChange: 'transform, opacity' }}
                whileHover={{ scale: 1.04, y: -0.5 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  triggerVibrate();
                  setActiveTab(tab.key);
                }}
                className={`relative px-2 py-[3px] rounded-full text-[10.5px] font-bold cursor-pointer flex items-center gap-[3px] shrink-0 whitespace-nowrap transition-all shadow-2xs transform-gpu ${
                  isActive ? tab.on : tab.off
                }`}
              >
                <TabIcon className="w-3 h-3 shrink-0" />
                <span>{tab.label}</span>
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 24, delay: 0.08 + tabIdx * 0.02 }}
                  style={{ willChange: 'transform, opacity' }}
                  className={`w-3.5 h-3.5 rounded-full text-[9px] font-black flex items-center justify-center tabular-nums transition-colors ${
                    isActive ? tab.badgeOn : tab.badgeOff
                  }`}
                >
                  {tab.count}
                </motion.span>
              </motion.button>
            );
          })}
        </motion.section>
        {/* END: StatusTabs */}

        {/* View Mode: Radar View or Card List View */}
        <AnimatePresence mode="wait">
          {viewMode === 'radar' ? (
            /* BEGIN: Radar Carousel（2026-11-11：全息视图 = 旋转木马单张大卡；雷达面板已按用户要求删除） */
            <motion.section
              key="radar-carousel"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ type: 'spring', stiffness: 260, damping: 26, delay: 0.05 }}
              className="mt-2.5"
            >
              <div className="mx-3 flex items-center justify-between text-[10px] tabular-nums text-[#64748b]">
                <span className="font-bold text-[#0f172a] text-[11px]">旋转木马 · 单站大卡</span>
                <span className="tabular-nums">
                  {filteredTrucks.length === 0 ? '0 / 0' : `${Math.min(carouselIndex + 1, filteredTrucks.length)} / ${filteredTrucks.length}`}
                </span>
              </div>

              {filteredTrucks.length === 0 ? (
                <div className="mx-3 mt-2 bg-white border border-[#D3D1CB] rounded-precision p-6 text-center text-[12px] text-[#64748b]">
                  无符合筛选条件的餐车站台
                </div>
              ) : (
              <div className="relative mt-1.5">
                {/* 左箭头 */}
                <button
                  type="button"
                  onClick={() => scrollCarouselBy(-1)}
                  aria-label="上一辆餐车"
                  disabled={carouselIndex <= 0}
                  className="absolute left-0.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 border border-[#D3D1CB] shadow-md flex items-center justify-center text-[#0f172a] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {/* 右箭头 */}
                <button
                  type="button"
                  onClick={() => scrollCarouselBy(1)}
                  aria-label="下一辆餐车"
                  disabled={carouselIndex >= filteredTrucks.length - 1}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 border border-[#D3D1CB] shadow-md flex items-center justify-center text-[#0f172a] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {/* 卡片轨道：CSS scroll-snap 承载触摸滑动与惯性；竖向大卡牌铺满视野，仅露相邻卡窄边 */}
                <div
                  ref={carouselRef}
                  onScroll={handleCarouselScroll}
                  className="flex gap-3 overflow-x-auto snap-x snap-mandatory custom-scroll-hidden px-4 pb-1"
                >
                  {filteredTrucks.map((truck) => (
                    <div key={truck.id} className="snap-center shrink-0 w-[92%]">
                      <TruckPosterCard
                        truck={truck}
                        hoursHistory={hoursHistory}
                        onOpenSpecs={() => { triggerVibrate(); setSelectedTruckForSpecs(truck); }}
                        onSetBaseline={() => handleSetBaseline(truck.id)}
                        onTransfer={() => { triggerVibrate(); setTransferOrderTruck(truck); }}
                        onCallOrder={() => { triggerVibrate(); setOrderModalTruck(truck); setOrderCart({}); }}
                        onMore={() => { triggerVibrate(); showToast(`已刷新 #${truck.id} 车数据`); }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              )}

              {/* 指示点（点击直达） */}
              {filteredTrucks.length > 0 && (
                <div className="flex items-center justify-center gap-1.5 mt-2">
                  {filteredTrucks.map((truck, i) => (
                    <button
                      key={truck.id}
                      type="button"
                      onClick={() => scrollCarouselTo(i)}
                      aria-label={`切换到 #${truck.id} 餐车`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${i === carouselIndex ? 'w-4 bg-[#006494]' : 'w-1.5 bg-[#D3D1CB]'}`}
                    />
                  ))}
                </div>
              )}
            </motion.section>
          ) : (
            /* BEGIN: FleetMatrix —— 2026-11-19 布局重构（单列长卡 → 双列密度矩阵 + 选中展开） */
            <motion.section
              key="card-view"
              className="mx-3 mt-2.5"
            >
              {/* 矩阵标题 + 排序口径 */}
              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="tabular-nums text-[8px] uppercase tracking-[0.18em] text-[#94a3b8]">FLEET MATRIX</div>
                  <div className="flex items-baseline gap-1 min-w-0">
                    <span className="text-[12.5px] font-bold text-[#0f172a]">车队矩阵</span>
                    <span className="tabular-nums text-[10px] font-bold text-[#006494]">
                      {String(filteredTrucks.length).padStart(2, '0')}
                    </span>
                    <span className="text-[9px] text-[#94a3b8] truncate">
                      站 / 按{sortMode === 'distance' ? '距离' : sortMode === 'queue' ? '排队' : sortMode === 'hours' ? '余时' : '起送'}
                    </span>
                  </div>
                </div>
                <div className="text-[8px] tabular-nums text-[#94a3b8] text-right leading-tight shrink-0">
                  <div>点击瓦片展开细则</div>
                  <div className="text-[#cbd5e1]">TAP TO EXPAND</div>
                </div>
              </div>

              {/* 全队状态分布条（真实计数，宽度按占比） */}
              <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full border border-[#D3D1CB] bg-[#f1f5f9]">
                {[
                  { key: 'service' as const, color: 'bg-emerald-500' },
                  { key: 'collaborative' as const, color: 'bg-sky-500' },
                  { key: 'standby' as const, color: 'bg-slate-300' }
                ].map(seg => {
                  const n = trucks.filter(t => t.status === seg.key).length;
                  if (!n) return null;
                  return (
                    <div
                      key={seg.key}
                      className={seg.color}
                      style={{ width: `${(n / Math.max(1, trucks.length)) * 100}%` }}
                      title={`${seg.key} ${n} 台`}
                    />
                  );
                })}
              </div>

              <AnimatePresence>
                {filteredTrucks.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="mt-2 bg-white border border-[#D3D1CB] rounded-precision p-8 text-center text-[#64748b]"
                  >
                    <p className="text-sm font-medium">无符合筛选条件的餐车站台</p>
                    <motion.button
                      whileTap={{ scale: 0.92 }}
                      onClick={() => { setSearchQuery(''); setActiveTab('all'); }}
                      className="mt-2 text-xs text-[#006494] font-bold underline cursor-pointer"
                    >
                      重置筛选条件
                    </motion.button>
                  </motion.div>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {matrixTrucks.map(truck => (
                      expandedId === truck.id ? (
                        <FleetDetail
                          key={truck.id}
                          truck={truck}
                          onToggle={() => { triggerVibrate(); setExpandedId(null); }}
                          onOpenSpecs={() => {
                            triggerVibrate();
                            setSelectedTruckForSpecs(truck);
                          }}
                          onSetBaseline={() => handleSetBaseline(truck.id)}
                          onTransfer={() => {
                            triggerVibrate();
                            setTransferOrderTruck(truck);
                          }}
                          onCallOrder={() => {
                            triggerVibrate();
                            setOrderModalTruck(truck);
                            setOrderCart({});
                          }}
                        />
                      ) : (
                        <FleetTile
                          key={truck.id}
                          truck={truck}
                          onToggle={() => { triggerVibrate(); setExpandedId(truck.id); }}
                        />
                      )
                    ))}
                    {/* 奇数瓦片时补一块「全队态势」，避免右下角空洞 + 顺手给出全局读数 */}
                    {matrixTrucks.filter(t => t.id !== expandedId).length % 2 === 1 && (
                      <FleetSummary
                        trucks={trucks}
                        avgDistance={telemetry.avgDistance}
                        avgPrice={
                          trucks.length
                            ? trucks.reduce((sum, t) => sum + t.minOrderPrice, 0) / trucks.length
                            : 0
                        }
                        zeroQueue={telemetry.queueFree}
                      />
                    )}
                  </div>
                )}
              </AnimatePresence>
            </motion.section>
          )}
        </AnimatePresence>
        {/* END: FoodTruckCardList */}

        {/* BEGIN: HardwareBusBar（2026-11-11 收拢：原长条遥测条 → 右下角 28px 圆标，点击进已有的总线诊断弹窗） */}
        <motion.button
          type="button"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 22, delay: 0.35 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            triggerVibrate();
            setShowBusDiagnostics(true);
          }}
          title="CAN-BUS 2.0B 工控总线监视器"
          style={{ touchAction: 'manipulation' }}
          className={`fixed left-3 z-40 w-8 h-8 rounded-full bg-[#0f172a]/90 backdrop-blur-md border border-[#1e3a5f] shadow-md flex items-center justify-center cursor-pointer ${
            embedded ? 'bottom-[calc(var(--ur-bottom-nav-h,0px)+10px)]' : 'bottom-3'
          }`}
        >
          <Activity className="w-4 h-4 text-sky-300" />
          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        </motion.button>
        {/* END: HardwareBusBar */}

        {/* MODAL: 时空细则 */}
        <AnimatePresence>
          {selectedTruckForSpecs && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            >
              <motion.div 
                initial={{ y: '100%', opacity: 0.5 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '100%', opacity: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className="w-full max-w-md bg-white rounded-t-lg sm:rounded-precision border border-[#D3D1CB] shadow-2xl p-4 max-h-[85vh] overflow-y-auto"
              >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[#D3D1CB] pb-3 mb-3">
                  <div className="flex items-center space-x-2">
                    <motion.div 
                      whileHover={{ rotate: 10 }}
                      className="w-8 h-8 rounded-precision bg-[#0f172a] text-sky-300 flex items-center justify-center tabular-nums font-bold text-xs"
                    >
                      #{selectedTruckForSpecs.id}
                    </motion.div>
                    <div>
                      <h3 className="font-bold text-[14px] text-[#0f172a]">{selectedTruckForSpecs.name}</h3>
                      <p className="text-[10px] tabular-nums text-[#64748b]">{selectedTruckForSpecs.specs.rtkCoord}</p>
                    </div>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.15, rotate: 90 }}
                    whileTap={{ scale: 0.85 }}
                    onClick={() => setSelectedTruckForSpecs(null)}
                    className="p-1 rounded hover:bg-gray-100 text-[#64748b] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>

                {/* Specs Grid */}
                <div className="space-y-3 text-[11px]">
                  {/* Power & Energy */}
                  <motion.div 
                    whileHover={{ scale: 1.01 }}
                    className="bg-gray-50 border border-[#D3D1CB] p-2.5 rounded-precision"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-[#0f172a] flex items-center">
                        <Zap className="w-3.5 h-3.5 text-amber-500 mr-1" /> 车载储能电网 (磷酸铁锂)
                      </span>
                      <TabularRollingCounter value={selectedTruckForSpecs.specs.batteryPercent} suffix="%" className="font-bold text-[#006494]" />
                    </div>
                    <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${selectedTruckForSpecs.specs.batteryPercent}%` }}
                        transition={{ duration: 0.8, ease: 'easeOut' }}
                        className="bg-emerald-500 h-full rounded-full" 
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] tabular-nums text-[#64748b]">
                      <span>总线电压: {selectedTruckForSpecs.specs.voltage}</span>
                      <span>预计可用: <TabularRollingCounter value={selectedTruckForSpecs.remainingHours} decimals={1} suffix=" 小时" /></span>
                    </div>
                  </motion.div>

                  {/* Water Systems */}
                  <motion.div 
                    whileHover={{ scale: 1.01 }}
                    className="bg-gray-50 border border-[#D3D1CB] p-2.5 rounded-precision"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-[#0f172a] flex items-center">
                        <Droplet className="w-3.5 h-3.5 text-sky-600 mr-1" /> 食品级水箱与循环
                        <span className="ml-2 text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-0.5">
                          演示数据
                        </span>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <div>
                        <div className="flex justify-between text-[#64748b]">
                          <span>净水储存</span>
                          <TabularRollingCounter value={selectedTruckForSpecs.specs.cleanWater} suffix="%" className="font-bold text-[#0f172a]" />
                        </div>
                        <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden mt-0.5">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${selectedTruckForSpecs.specs.cleanWater}%` }}
                            transition={{ duration: 0.8 }}
                            className="bg-sky-500 h-full" 
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[#64748b]">
                          <span>灰水负荷</span>
                          <TabularRollingCounter value={selectedTruckForSpecs.specs.grayWater} suffix="%" className="font-bold text-[#0f172a]" />
                        </div>
                        <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden mt-0.5">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${selectedTruckForSpecs.specs.grayWater}%` }}
                            transition={{ duration: 0.8 }}
                            className="bg-amber-500 h-full" 
                          />
                        </div>
                      </div>
                    </div>
                  </motion.div>

                  {/* Temperature HUD */}
                  <div className="bg-gray-50 border border-[#D3D1CB] p-2.5 rounded-precision">
                    <span className="font-bold text-[#0f172a] flex items-center mb-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-rose-500 mr-1" /> 厨房设备温控遥测
                      <span className="ml-2 text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-0.5">
                        演示数据 · 未接入真实传感器
                      </span>
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                      {[
                        { label: '冷冻温控', val: selectedTruckForSpecs.specs.freezerTemp, col: 'text-sky-700' },
                        { label: '恒温保鲜', val: selectedTruckForSpecs.specs.fridgeTemp, col: 'text-emerald-700' },
                        { label: '炙烤中心', val: selectedTruckForSpecs.specs.grillTemp, col: 'text-amber-600' }
                      ].map((item, i) => (
                        <motion.div 
                          key={i}
                          whileHover={{ y: -2 }}
                          className="bg-white border border-[#D3D1CB] p-1.5 rounded-precision"
                        >
                          <span className="text-[9px] text-[#64748b] block">{item.label}</span>
                          <span className={`font-bold ${item.col}`}>{item.val}</span>
                        </motion.div>
                      ))}
                    </div>
                    <div className="mt-1 text-[10px] text-[#64748b] flex justify-between">
                      <span>抽风风量: {selectedTruckForSpecs.specs.exhaustAir}</span>
                      <span>
                        差分北斗卫星: <TabularRollingCounter value={selectedTruckForSpecs.specs.satellites} suffix=" 颗锁定" />
                      </span>
                    </div>
                  </div>

                  {/* Quick actions inside specs */}
                  <div className="pt-2 flex space-x-2">
                    {!selectedTruckForSpecs.isBaseline && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => {
                          handleSetBaseline(selectedTruckForSpecs.id);
                          setSelectedTruckForSpecs(null);
                        }}
                        className="flex-1 bg-white border border-[#006494] text-[#006494] py-2 rounded-precision font-bold hover:bg-sky-50 text-[11px] cursor-pointer"
                      >
                        设为当前调度基准
                      </motion.button>
                    )}
                    <motion.button
                      whileHover={{ scale: 1.02, backgroundColor: '#0a2a44' }}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => {
                        setSelectedTruckForSpecs(null);
                        setOrderModalTruck(selectedTruckForSpecs);
                      }}
                      className="flex-1 bg-[#0b4a6f] text-white py-2 rounded-precision font-bold text-[11px] cursor-pointer"
                    >
                      呼叫厨房备餐
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MODAL: 协同转单 */}
        <AnimatePresence>
          {transferOrderTruck && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3"
            >
              <motion.div 
                initial={{ scale: 0.88, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.88, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 25 }}
                className="w-full max-w-sm bg-white rounded-precision border border-[#D3D1CB] shadow-2xl p-4"
              >
                <div className="flex items-center justify-between border-b border-[#D3D1CB] pb-2 mb-3">
                  <div className="flex items-center space-x-1.5">
                    <ArrowRightLeft className="w-4 h-4 text-[#006494]" />
                    <h3 className="font-bold text-[13px] text-[#0f172a]">跨站蜂窝协同转单</h3>
                  </div>
                  <motion.button 
                    whileHover={{ scale: 1.15 }}
                    whileTap={{ scale: 0.85 }}
                    onClick={() => setTransferOrderTruck(null)} 
                    className="text-[#64748b] hover:text-[#0f172a] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>

                <p className="text-[11px] text-[#64748b] mb-3">
                  <span className="font-bold text-[#0f172a]">#{transferOrderTruck.id} {transferOrderTruck.name}</span> 排队
                  <span className="tabular-nums font-bold text-amber-700"> {transferOrderTruck.queueCount} </span>单 · 选择目标车分流：
                </p>

                <div className="space-y-2 mb-4">
                  {trucks
                    .filter(t => t.id !== transferOrderTruck.id && t.status !== 'standby')
                    .map(target => (
                      <motion.button
                        key={target.id}
                        whileHover={{ scale: 1.02, x: 2, borderColor: '#006494' }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleExecuteTransfer(transferOrderTruck.id, target.id)}
                        className="w-full p-2 border border-[#D3D1CB] rounded-precision hover:bg-sky-50/40 text-left transition-colors flex items-center justify-between group cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="tabular-nums text-xs font-bold text-[#006494]">#{target.id}</span>
                            <span className="text-[12px] font-semibold text-[#0f172a]">{target.name}</span>
                          </div>
                          <div className="text-[10px] text-[#64748b] mt-0.5">
                            相对间距: {target.distanceKm}km · 现存排队: {target.queueCount}单
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-[#006494] group-hover:underline">
                          导流转入 →
                        </span>
                      </motion.button>
                    ))}
                </div>

                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setTransferOrderTruck(null)}
                  className="w-full bg-gray-100 text-[#64748b] py-2 rounded-precision text-xs font-medium hover:bg-gray-200 cursor-pointer"
                >
                  取消转单
                </motion.button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MODAL: 呼叫备餐 */}
        <AnimatePresence>
          {orderModalTruck && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            >
              <motion.div 
                initial={{ y: '100%', opacity: 0.5 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '100%', opacity: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className="w-full max-w-md bg-white rounded-t-lg sm:rounded-precision border border-[#D3D1CB] shadow-2xl p-4 max-h-[85vh] overflow-y-auto"
              >
                <div className="flex items-center justify-between border-b border-[#D3D1CB] pb-2.5 mb-3">
                  <div className="flex items-center space-x-2">
                    <UtensilsCrossed className="w-4 h-4 text-[#006494]" />
                    <div>
                      <h3 className="font-bold text-[14px] text-[#0f172a]">呼叫主厨备餐通道</h3>
                      <span className="text-[10px] tabular-nums text-[#64748b]">目标站台: #{orderModalTruck.id} {orderModalTruck.name}</span>
                    </div>
                  </div>
                  <motion.button 
                    whileHover={{ scale: 1.15, rotate: 90 }}
                    whileTap={{ scale: 0.85 }}
                    onClick={() => setOrderModalTruck(null)} 
                    className="text-[#64748b] hover:text-[#0f172a] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>

                <div className="space-y-2 mb-3">
                  {orderModalTruck.menu.map(item => {
                    const qty = orderCart[item.id] || 0;
                    return (
                      <motion.div
                        key={item.id}
                        whileHover={{ scale: 1.01 }}
                        className="flex items-center justify-between p-2 border border-[#D3D1CB] rounded-precision bg-gray-50/60"
                      >
                        <div>
                          <div className="text-[12px] font-bold text-[#0f172a]">{item.name}</div>
                          <div className="text-[10px] text-[#64748b] tabular-nums">
                            <span className="font-amount">¥{item.price}</span> · 库存: {item.stock > 0 ? `${item.stock}份` : '售罄'}
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <motion.button
                            whileTap={{ scale: 0.85 }}
                            disabled={qty <= 0}
                            onClick={() => {
                              triggerVibrate();
                              setOrderCart(prev => ({
                                ...prev,
                                [item.id]: Math.max(0, (prev[item.id] || 0) - 1)
                              }));
                            }}
                            className="w-6 h-6 border border-[#D3D1CB] rounded-precision flex items-center justify-center text-[#0f172a] disabled:opacity-30 bg-white cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </motion.button>
                          <span className="w-5 text-center tabular-nums font-bold text-[12px]">{qty}</span>
                          <motion.button
                            whileTap={{ scale: 0.85 }}
                            disabled={item.stock <= 0}
                            onClick={() => {
                              triggerVibrate();
                              setOrderCart(prev => ({
                                ...prev,
                                [item.id]: (prev[item.id] || 0) + 1
                              }));
                            }}
                            className="w-6 h-6 border border-[#D3D1CB] rounded-precision flex items-center justify-center text-white bg-[#006494] disabled:opacity-30 shadow-xs cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </motion.button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Notes Input */}
                <div className="mb-3">
                  <input
                    type="text"
                    placeholder="备注（如：少冰、外带）"
                    value={orderNotes}
                    onChange={e => setOrderNotes(e.target.value)}
                    className="w-full bg-white border border-[#D3D1CB] rounded-precision px-2.5 py-1.5 text-[11px] placeholder:text-[#94a3b8] focus:outline-none focus:ring-1 focus:ring-sky-600"
                  />
                </div>

                {/* Submit Button */}
                <div className="flex items-center justify-between pt-2 border-t border-[#D3D1CB]">
                  <div className="text-[12px] tabular-nums">
                    <span className="text-[#64748b]">合计: </span>
                    <span className="font-bold text-[#006494] text-base font-amount">
                      ¥{Object.entries(orderCart).reduce((sum, [id, count]) => {
                        const item = orderModalTruck.menu.find(m => m.id === id);
                        return sum + (item ? item.price * count : 0);
                      }, 0)}
                    </span>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.04, backgroundColor: '#0a2a44' }}
                    whileTap={{ scale: 0.92 }}
                    onClick={handleConfirmOrder}
                    className="bg-[#0b4a6f] text-white px-4 py-2 rounded-precision text-xs font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    确认即刻呼叫
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MODAL: CAN-BUS 2.0B Hardware Diagnostics */}
        <AnimatePresence>
          {showBusDiagnostics && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3"
            >
              <motion.div 
                initial={{ scale: 0.88, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.88, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 25 }}
                className="w-full max-w-sm bg-[#0e171b] border border-[#1e3a5f] text-sky-300 rounded-precision shadow-2xl p-4 tabular-nums text-[11px]"
              >
                <div className="flex items-center justify-between border-b border-[#1e3a5f] pb-2 mb-3">
                  <div className="flex items-center space-x-2 text-white">
                    <Radio className="w-4 h-4 text-sky-400 animate-pulse" />
                    <span className="font-bold text-[13px]">CAN-BUS 2.0B 工控总线监视器</span>
                  </div>
                  <motion.button 
                    whileHover={{ scale: 1.15 }}
                    whileTap={{ scale: 0.85 }}
                    onClick={() => setShowBusDiagnostics(false)} 
                    className="text-sky-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>

                <div className="space-y-2 text-[10px]">
                  <div className="flex justify-between border-b border-sky-900/40 pb-1">
                    <span className="text-slate-400">通信波特率:</span>
                    <span className="text-white font-bold">500 kbps (ISO 11898)</span>
                  </div>
                  <div className="flex justify-between border-b border-sky-900/40 pb-1">
                    <span className="text-slate-400">总线负载率:</span>
                    <span className="text-emerald-400 font-bold">28.4% (极低碰撞)</span>
                  </div>
                  <div className="flex justify-between border-b border-sky-900/40 pb-1">
                    <span className="text-slate-400">错误帧计数 (TEC/REC):</span>
                    <span className="text-white">0 / 0 (健康)</span>
                  </div>
                  <div className="flex justify-between border-b border-sky-900/40 pb-1">
                    <span className="text-slate-400">5G双工遥测时延:</span>
                    <span className="text-sky-300 font-bold"><TelemetryNumber value={latencyMs} suffix=" ms" /></span>
                  </div>
                  <div className="flex justify-between pb-1">
                    <span className="text-slate-400">RTK 载波差分解:</span>
                    <span className="text-emerald-400 font-bold">FIXED (32 Sats)</span>
                  </div>
                </div>

                {/* Simulated hex stream */}
                <div className="mt-3 bg-[#080d10] p-2 border border-sky-900/60 rounded text-[9px] text-sky-400/90 leading-tight">
                  <div>[0x07E8] 08 04 41 0C 1A F8 00 00 | RPM:OK</div>
                  <div>[0x07E9] 08 03 41 05 5B 00 00 00 | TEMP:240C</div>
                  <div>[0x018F] 08 82 12 F0 11 00 00 00 | RTK:LOCK</div>
                  <div className="text-emerald-400">[0x00F4] 08 00 00 00 00 00 00 00 | 5G:SYNCED</div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setShowBusDiagnostics(false)}
                  className="mt-3 w-full bg-[#163640] hover:bg-[#1f4c5a] text-sky-200 py-1.5 rounded-precision text-xs font-bold cursor-pointer"
                >
                  关闭监视台
                </motion.button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 数据来源诚实标注（2026-11-11 折叠：默认仅「数据说明」小按钮，点击展开完整说明，保留诚实标注不删除） */}
        {dataSourceNote && (
          <div className="border-t border-[#e6e5e1] bg-[#ecebe8]">
            <button
              type="button"
              onClick={() => setNoteExpanded(v => !v)}
              className="w-full flex items-center justify-center gap-1 py-1.5 text-[10px] text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <Info className="w-3 h-3" />
              <span>数据说明</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${noteExpanded ? 'rotate-180' : ''}`} />
            </button>
            {noteExpanded && (
              <p className="px-3 pb-2 text-[10px] leading-relaxed text-slate-400">{dataSourceNote}</p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
