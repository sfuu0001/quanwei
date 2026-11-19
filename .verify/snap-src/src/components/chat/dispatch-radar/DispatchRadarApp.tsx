import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Compass, 
  RefreshCw, 
  Search, 
  ChevronDown, 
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
  Minus, 
  ArrowUpDown
} from 'lucide-react';

interface FoodTruck {
  id: string;
  name: string;
  location: string;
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
}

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
    <span className={`font-mono tabular-nums inline-block ${className}`}>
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
    return <span className={`font-mono tabular-nums ${className}`}>—</span>;
  }
  return <TabularRollingCounter value={value} suffix={suffix} className={className} />;
}

// Interactive Card with 3D Micro-Tilt Shift & Clear Segmented Mechanical Shutter Slit Reveal
function InteractiveTruckCard({
  truck,
  index,
  onOpenSpecs,
  onSetBaseline,
  onTransfer,
  onCallOrder,
  onMore
}: {
  truck: FoodTruck;
  index: number;
  onOpenSpecs: () => void;
  onSetBaseline: () => void;
  onTransfer: () => void;
  onCallOrder: () => void;
  onMore: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isPressed, setIsPressed] = useState(false);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    
    // Subtle tilt: max 2.8 degrees
    const rotateY = ((x - centerX) / centerX) * 2.8;
    const rotateX = -((y - centerY) / centerY) * 2.8;
    setTilt({ x: rotateX, y: rotateY });
  };

  const handlePointerLeave = () => {
    setTilt({ x: 0, y: 0 });
    setIsPressed(false);
  };

  const isService = truck.status === 'service' || truck.status === 'collaborative';
  const borderColor = truck.isBaseline 
    ? 'border-l-[#006494]' 
    : isService 
      ? 'border-l-[#e07b22]' 
      : 'border-l-[#94a3b8]';

  // Shutter animation class per card
  const shutterClass = truck.shutterType === 'horizontal' 
    ? 'animate-shutter-horizontal'
    : truck.shutterType === 'vertical'
      ? 'animate-shutter-vertical'
      : 'animate-shutter-diagonal';

  const cardDelay = 0.2 + index * 0.16;

  return (
    <motion.article
      ref={cardRef}
      initial={{ opacity: 0, y: 35, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ 
        type: 'spring', 
        stiffness: 180, 
        damping: 20, 
        delay: cardDelay 
      }}
      onPointerMove={handlePointerMove}
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: `perspective(700px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${isPressed ? 0.985 : 1})`,
        transition: isPressed ? 'none' : 'transform 0.2s cubic-bezier(0.2, 0, 0, 1)'
      }}
      className={`bg-white border border-[#D3D1CB] rounded-precision shadow-xs relative overflow-hidden border-l-[3px] ${borderColor} ${shutterClass} group select-none`}
    >
      {/* Mechanical Laser Sweep Line (清晰发光的激光扫描光带，肉眼清晰可见) */}
      <div 
        className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-sky-400/35 to-transparent pointer-events-none animate-laser-sweep"
        style={{ animationDelay: `${cardDelay}s` }}
      />

      {/* Precision Corner Pulses (发丝级微光角标) */}
      <span className="absolute top-1 left-1.5 w-1 h-1 rounded-full bg-sky-700/60 animate-corner-pulse pointer-events-none"></span>
      <span className="absolute bottom-1 right-1.5 w-1 h-1 rounded-full bg-sky-700/60 animate-corner-pulse pointer-events-none" style={{ animationDelay: '0.9s' }}></span>

      <div className="p-3">
        {/* Card Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 min-w-0">
            {/* Unit ID Badge Box with Spring Hover */}
            <motion.div 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.92 }}
              className="w-10 h-10 border border-[#D3D1CB] rounded-precision bg-gray-50 flex items-center justify-center font-mono font-bold text-[13px] text-[#0f172a] flex-shrink-0 relative shadow-xs"
            >
              <span className={`w-1.5 h-1.5 rounded-full absolute -top-0.5 -right-0.5 ${isService ? 'bg-emerald-500 radar-indicator' : 'bg-slate-400'}`}></span>
              #{truck.id}
            </motion.div>

            {/* Truck Name & Coordinates */}
            <div className="flex flex-col min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-[14px] text-[#0f172a] truncate">{truck.name}</span>
                {truck.isBaseline && (
                  <motion.span 
                    initial={{ scale: 0.8 }}
                    animate={{ scale: 1 }}
                    className="text-[10px] font-mono px-1 py-[0.5px] bg-[#006494] text-white rounded-precision font-semibold flex-shrink-0"
                  >
                    基准
                  </motion.span>
                )}
              </div>
              <div className="text-[11px] text-[#64748b] truncate mt-0.5 flex items-center space-x-1.5">
                <span className="truncate">{truck.location}</span>
              </div>
            </div>
          </div>

          {/* Status capsule & Queue ring indicator */}
          <div className="flex items-center space-x-2 flex-shrink-0">
            <motion.span 
              whileHover={{ scale: 1.04 }}
              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-precision ${
                isService 
                  ? 'text-amber-700 bg-amber-50 border border-amber-200' 
                  : 'text-slate-600 bg-slate-100 border border-slate-200'
              }`}
            >
              {truck.statusLabel}
            </motion.span>
            <motion.div 
              whileHover={{ rotate: 15, scale: 1.1 }}
              className="w-6 h-6 rounded-full border-2 border-sky-800 flex items-center justify-center font-mono text-[11px] font-black text-sky-900 bg-sky-50/40"
            >
              <TabularRollingCounter value={truck.queueCount} />
            </motion.div>
            <div className="text-right">
              <div className="font-mono text-[12px] font-bold text-[#0f172a] leading-none">
                {truck.distanceKm < 0.1 ? (
                  '<0.1k'
                ) : (
                  <TabularRollingCounter value={truck.distanceKm} decimals={1} suffix="k" />
                )}
              </div>
              <div className="font-mono text-[10px] text-[#64748b] leading-none mt-0.5">
                <TabularRollingCounter value={truck.queueCount} suffix="单" />
              </div>
            </div>
          </div>
        </div>

        {/* Chef / Bakery Announcement bar with gentle marquee pulse */}
        <motion.div 
          whileHover={{ x: 2 }}
          className="mt-2 bg-[#f4f6fa] border border-sky-900/10 rounded-precision px-2 py-1 flex items-center justify-between text-[11px] transition-colors hover:bg-sky-50/30"
        >
          <div className="flex items-center space-x-1 text-[#006494] truncate">
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${truck.chefAnnouncement.badgeColor} ${isService ? 'animate-ping' : ''}`}></span>
            <span className="font-bold truncate">{truck.chefAnnouncement.title}</span>
            <span className="text-[#0f172a] truncate">{truck.chefAnnouncement.detail}</span>
          </div>
          <span className="font-mono text-[10px] text-[#94a3b8] flex-shrink-0 ml-1">
            {truck.chefAnnouncement.timeAgo}
          </span>
        </motion.div>

        {/* 4-Grid Compact Telemetry Metrics with Rolling Counters & Tap Tilt */}
        <div className="mt-2 grid grid-cols-4 gap-1">
          {/* 起送门槛 */}
          <motion.div
            whileHover={{ y: -1.5, borderColor: '#006494' }}
            whileTap={{ scale: 0.94 }}
            className="border border-[#D3D1CB]/60 rounded-precision py-1 px-1.5 text-center bg-gray-50/80 hover:bg-white cursor-pointer transition-colors"
          >
            <span className="text-[10px] text-[#64748b] block">起送门槛</span>
            <TabularRollingCounter value={truck.minOrderPrice} prefix="¥" className="text-[12px] font-bold text-[#0f172a] font-amount" />
          </motion.div>

          {/* 测距/专送 */}
          <motion.div
            whileHover={{ y: -1.5, borderColor: '#006494' }}
            whileTap={{ scale: 0.94 }}
            className="border border-[#D3D1CB]/60 rounded-precision py-1 px-1.5 text-center bg-gray-50/80 hover:bg-white cursor-pointer transition-colors"
          >
            <span className="text-[10px] text-[#64748b] block">测距/专送</span>
            <span className="font-mono text-[12px] font-bold text-[#0f172a]">
              {truck.distanceKm < 0.1 ? '<0.1k' : <TabularRollingCounter value={truck.distanceKm} decimals={1} suffix="k" />}
              /{truck.deliveryRadiusKm.toFixed(1)}k
            </span>
          </motion.div>

          {/* 排队队列 */}
          <motion.div
            whileHover={{ y: -1.5, borderColor: '#006494' }}
            whileTap={{ scale: 0.94 }}
            className="border border-[#D3D1CB]/60 rounded-precision py-1 px-1.5 text-center bg-gray-50/80 hover:bg-white cursor-pointer transition-colors"
          >
            <span className="text-[10px] text-[#64748b] block">排队队列</span>
            <span className="font-mono text-[12px] font-bold text-[#0f172a]">
              <TabularRollingCounter value={truck.queueCount} suffix=" 单" />
            </span>
          </motion.div>

          {/* 社群通道 */}
          <motion.div
            whileHover={{ y: -1.5, borderColor: '#006494' }}
            whileTap={{ scale: 0.94 }}
            className="border border-[#D3D1CB]/60 rounded-precision py-1 px-1.5 text-center bg-sky-50/40 hover:bg-sky-50/80 flex items-center justify-center cursor-pointer transition-colors"
          >
            <span className="text-[11px] font-bold text-[#006494]">{truck.communityTag}</span>
          </motion.div>
        </div>

        {/* Cellular Neighbor Coordination Indicator */}
        <motion.div 
          whileHover={{ scale: 1.008 }}
          className="mt-2 flex items-center justify-between text-[10px] bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-precision"
        >
          <span className="text-slate-600 flex items-center truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-700 mr-1 flex-shrink-0"></span>
            <span className="truncate">{truck.cellularNeighbor.description}</span>
          </span>
          <span className={`font-mono font-bold flex-shrink-0 ml-1 ${truck.cellularNeighbor.tagColor}`}>
            {truck.cellularNeighbor.tag}
          </span>
        </motion.div>

        {/* Card Action Controls Footer with spring tactile feedback */}
        <div className="mt-2.5 pt-2 border-t border-[#D3D1CB]/70 flex items-center justify-between">
          {/* 时空细则 */}
          <motion.button
            whileHover={{ x: 1.5, color: '#006494' }}
            whileTap={{ scale: 0.92 }}
            onClick={onOpenSpecs}
            className="flex items-center space-x-1 text-[#64748b] text-[11px] px-1 py-1 rounded cursor-pointer whitespace-nowrap"
            type="button"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>时空细则</span>
            <ChevronDown className="w-3 h-3 text-[#94a3b8]" />
          </motion.button>

          {/* Action buttons */}
          <div className="flex items-center space-x-1.5">
            {truck.isBaseline ? (
              <button
                disabled
                className="bg-sky-50 text-[#006494] border border-sky-300 rounded-precision px-1.5 py-1 text-[11px] font-bold flex items-center shadow-xs cursor-default whitespace-nowrap"
                type="button"
              >
                <Check className="w-3 h-3 mr-0.5" />
                当前基准
              </button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.04, borderColor: '#006494' }}
                whileTap={{ scale: 0.92 }}
                onClick={onSetBaseline}
                className="bg-white text-[#0f172a] border border-[#D3D1CB] rounded-precision px-1.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer whitespace-nowrap"
                type="button"
              >
                设为基准
              </motion.button>
            )}

            {/* 协同转单 */}
            <motion.button
              whileHover={{ scale: 1.04, borderColor: '#006494' }}
              whileTap={{ scale: 0.92 }}
              onClick={onTransfer}
              className="bg-white text-[#006494] border border-sky-700/40 rounded-precision px-1.5 py-1 text-[11px] font-bold shadow-xs flex items-center cursor-pointer whitespace-nowrap"
              type="button"
            >
              <ArrowRightLeft className="w-2.5 h-2.5 mr-0.5" />
              协同转单
            </motion.button>

            {/* 呼叫备餐 */}
            <motion.button
              whileHover={{ scale: 1.04, backgroundColor: '#093a4a' }}
              whileTap={{ scale: 0.90 }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              onClick={onCallOrder}
              className="bg-[#0b4a6f] text-white rounded-precision px-2 py-1 text-[11px] font-bold shadow-sm relative overflow-hidden cursor-pointer whitespace-nowrap"
              type="button"
            >
              呼叫备餐
            </motion.button>

            {/* More Options */}
            <motion.button
              whileHover={{ scale: 1.1, backgroundColor: '#f4f5f7' }}
              whileTap={{ scale: 0.88 }}
              onClick={onMore}
              aria-label="更多操作"
              className="w-7 h-6 border border-[#D3D1CB] rounded-precision flex items-center justify-center text-[#64748b] cursor-pointer"
              type="button"
            >
              <span className="text-xs tracking-tighter leading-none">•••</span>
            </motion.button>
          </div>
        </div>
      </div>
    </motion.article>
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
              className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-[90%] bg-[#0f172a] text-sky-200 border border-sky-500/40 px-3 py-1.5 rounded-precision shadow-xl text-[11px] font-mono flex items-center space-x-2 pointer-events-none"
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
                  <motion.span 
                    whileHover={{ scale: 1.05 }}
                    className="text-[9px] font-mono font-bold px-1 py-[0.5px] bg-sky-50 text-sky-800 border border-sky-300 rounded-precision whitespace-nowrap"
                  >
                    RTK FIXED
                  </motion.span>
                </div>
              </div>
            </div>

            {/* 5G status and view mode button */}
            <div className="flex items-center space-x-1.5 flex-shrink-0">
              <motion.div 
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => setShowBusDiagnostics(true)}
                className="flex items-center bg-sky-50/80 border border-sky-200 rounded-precision px-1.5 py-1 text-[10px] font-mono text-sky-900 shadow-xs cursor-pointer hover:bg-sky-100 transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1 animate-pulse"></span>
                <span className="font-bold">5G双工</span>
              </motion.div>
              <motion.button 
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  triggerVibrate();
                  setViewMode(prev => prev === 'radar' ? 'list' : 'radar');
                }}
                className={`flex items-center border rounded-precision px-2 py-1 text-[11px] shadow-xs transition-all cursor-pointer ${
                  viewMode === 'radar' 
                    ? 'bg-[#006494] text-white border-[#006494]' 
                    : 'bg-white border-[#D3D1CB] text-[#0f172a] hover:bg-gray-50'
                }`}
                type="button"
              >
                <Layers className="w-3.5 h-3.5 mr-0.5" />
                <span className="font-medium">{viewMode === 'radar' ? '矩阵' : '全息'}</span>
              </motion.button>
            </div>
          </div>

          {/* Sub-status bar */}
          <div className="mt-2 pt-1.5 border-t border-[#D3D1CB]/70 flex items-center justify-between text-[10px] font-mono text-[#64748b]">
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center text-sky-800 font-semibold">
                <span className="w-1 h-1 rounded-full bg-sky-600 mr-1 animate-ping"></span>
                360° 动态巡检中
              </span>
            </div>
            <div className="text-[#006494] font-bold">4 台协同就绪</div>
          </div>
        </motion.header>
        {/* END: TopHeader */}

        {/* BEGIN: TelemetryMetrics —— 皮肤重构：仿「消息」页 KPI 卡（2026-11-07）
            模板来源：src/components/chat/tc1xiaoxi/components/OrderPipelineView.tsx:229-300
              · 四张独立白卡：label 居左 / 数值居右 / 底部 h-1 比例条
              · 卡壳 bg-white + border-[#D3D1CB] + rounded-[3px] + shadow-2xs，hover 抬阴影
              · 数值 font-mono font-bold text-[13px]；比例条轨道 bg-slate-100 + 语义色填充
              · 第四张为「告警变体」：红描边 + 红点 + 红字，仅当真超阈值时启用（不假装告警）
            数据全部真实派生，比例条的分母写在下方注释里，不编造。 */}
        <motion.section
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22, delay: 0.08 }}
          className="mx-3 mt-2.5 grid grid-cols-4 gap-1.5"
        >
          {/* 1. 在网车队 —— 比例条 = 服务中车队 / 车队总数 */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            className="bg-white p-1.5 rounded-[3px] flex flex-col items-center border border-[#D3D1CB] shadow-2xs hover:shadow-xs transition-all duration-300 cursor-pointer"
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[9px] leading-tight whitespace-nowrap text-slate-500 font-medium">在网车队</span>
              <span className="font-mono font-bold text-[13px] text-[#006494] leading-none">
                {String(telemetry.total).padStart(2, '0')}
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                className="bg-[#006494] h-full rounded-[3px] transition-all duration-700 ease-out"
                style={{ width: `${telemetry.serviceRatio}%` }}
              />
            </div>
          </motion.div>

          {/* 2. 平均距离 —— 比例条 = 1 - 平均距离/平均配送半径（越近越满） */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            className="bg-white p-1.5 rounded-[3px] flex flex-col items-center border border-[#D3D1CB] shadow-2xs hover:shadow-xs transition-all duration-300 cursor-pointer"
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[9px] leading-tight whitespace-nowrap text-slate-500 font-medium">平均距离</span>
              <span className="font-mono font-bold text-[13px] text-slate-800 leading-none">
                {telemetry.avgDistance.toFixed(1)}
                <span className="text-[9px] font-medium text-slate-500 ml-0.5">km</span>
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                className="bg-slate-600 h-full rounded-[3px] transition-all duration-700 ease-out"
                style={{ width: `${telemetry.coverageRatio}%` }}
              />
            </div>
          </motion.div>

          {/* 3. 最快出餐 —— 比例条 = 零排队车队 / 车队总数 */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.24 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            className="bg-white p-1.5 rounded-[3px] flex flex-col items-center border border-[#D3D1CB] shadow-2xs hover:shadow-xs transition-all duration-300 cursor-pointer"
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[9px] leading-tight whitespace-nowrap text-slate-500 font-medium">最快出餐</span>
              <span className="font-mono font-bold text-[13px] text-emerald-600 leading-none">
                {telemetry.minQueue === 0 ? '即刻' : `${telemetry.minQueue}单`}
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                className="bg-emerald-500 h-full rounded-[3px] transition-all duration-700 ease-out"
                style={{ width: `${telemetry.queueFreeRatio}%` }}
              />
            </div>
          </motion.div>

          {/* 4. 5G遥测 —— 告警变体：时延 > 200ms 才转红，否则中性蓝 */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.30 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            className={`bg-white p-1.5 rounded-[3px] flex flex-col items-center border shadow-2xs hover:shadow-xs transition-all duration-300 cursor-pointer ${
              telemetry.latencyBad ? 'border-rose-300 bg-rose-50/40' : 'border-[#D3D1CB]'
            }`}
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className={`text-[9px] leading-tight whitespace-nowrap font-medium flex items-center gap-0.5 ${telemetry.latencyBad ? 'text-rose-600' : 'text-slate-500'}`}>
                {telemetry.latencyBad && <span className="w-1 h-1 rounded-full bg-rose-500" />}
                5G遥测
              </span>
              <span className={`font-mono font-bold text-[13px] leading-none ${telemetry.latencyBad ? 'text-rose-600' : 'text-[#006494]'}`}>
                {telemetry.latency === null ? '—' : telemetry.latency}
                <span className="text-[9px] font-medium text-slate-500 ml-0.5">ms</span>
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                className={`h-full rounded-[3px] transition-all duration-700 ease-out ${telemetry.latencyBad ? 'bg-rose-400' : 'bg-sky-500'}`}
                style={{ width: `${telemetry.latencyRatio}%` }}
              />
            </div>
          </motion.div>
        </motion.section>
        {/* END: TelemetryMetrics */}

        {/* BEGIN: BenchmarkAndFilterControls */}
        <motion.section 
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22, delay: 0.22 }}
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
              className="w-full bg-white border border-[#D3D1CB] rounded-precision px-2.5 py-1.5 flex items-center justify-between text-left shadow-xs active:bg-gray-50 cursor-pointer"
              type="button"
            >
              <div className="flex items-center space-x-1.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-sky-700 flex-shrink-0" />
                <span className="text-[11px] text-[#64748b] flex-shrink-0">基准</span>
                <span className="text-[12px] font-bold text-[#0f172a] truncate">{baselineTruck.name}</span>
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
                  <div className="px-2.5 py-1 text-[10px] font-mono text-[#64748b] border-b border-[#D3D1CB]">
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
                        <span className="font-mono text-[11px] font-bold text-[#006494]">#{truck.id}</span>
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

          {/* Sort Selector Button */}
          <div className="relative w-28 flex-shrink-0">
            <motion.button
              whileHover={{ borderColor: '#006494' }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                triggerVibrate();
                setShowSortPicker(prev => !prev);
                setShowBaselinePicker(false);
              }}
              className="w-full bg-white border border-[#D3D1CB] rounded-precision px-2 py-1.5 flex items-center justify-between text-left shadow-xs active:bg-gray-50 cursor-pointer"
              type="button"
            >
              <div className="flex items-center space-x-1 min-w-0">
                <ArrowUpDown className="w-3 h-3 text-[#64748b] flex-shrink-0" />
                <span className="text-[11px] text-[#64748b] truncate">
                  {sortMode === 'distance' && '时空近序'}
                  {sortMode === 'queue' && '排队升序'}
                  {sortMode === 'hours' && '余量最长'}
                  {sortMode === 'price' && '起送最低'}
                </span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-[#94a3b8] flex-shrink-0 transition-transform ${showSortPicker ? 'rotate-180' : ''}`} />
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
            className="bg-white border border-[#D3D1CB] rounded-precision px-2 py-1.5 flex items-center space-x-1 text-[#0f172a] hover:bg-gray-50 shadow-xs active:bg-gray-100 flex-shrink-0 cursor-pointer"
            type="button"
          >
            <motion.div
              animate={{ rotate: isScanning ? 720 : 0 }}
              transition={{ duration: 1.2, ease: 'easeInOut' }}
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#006494]" />
            </motion.div>
            <span className="text-[11px] font-bold text-[#0f172a] whitespace-nowrap">巡检(4)</span>
          </motion.button>
        </motion.section>
        {/* END: BenchmarkAndFilterControls */}

        {/* BEGIN: SearchInputBar */}
        <motion.section 
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22, delay: 0.3 }}
          className="mx-3 mt-2"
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
        {/* END: SearchInputBar */}

        {/* BEGIN: StatusTabs with Wave Stagger */}
        <motion.section 
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22, delay: 0.38 }}
          className="mx-3 mt-2 flex items-center space-x-1.5 overflow-x-auto custom-scroll-hidden py-0.5"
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
              label: '制作服务中',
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
              label: '暂停打烊',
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
                className={`relative px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all shadow-2xs transform-gpu ${
                  isActive ? tab.on : tab.off
                }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 24, delay: 0.08 + tabIdx * 0.02 }}
                  style={{ willChange: 'transform, opacity' }}
                  className={`w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums transition-colors ${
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
            /* BEGIN: Holographic Spatial Radar View with Sonar Sweep */
            <motion.section 
              key="radar-view"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              className="mx-3 mt-2.5 bg-[#0f172a] border border-[#1e3a5f] rounded-precision p-3 text-sky-300 shadow-md relative"
            >
              <div className="flex items-center justify-between border-b border-sky-900/60 pb-2 mb-2">
                <div className="flex items-center space-x-1.5">
                  <Compass className="w-4 h-4 text-sky-400 animate-spin" style={{ animationDuration: '24s' }} />
                  <span className="font-mono text-[12px] font-bold text-white tracking-wide">360° 极坐标时空全息测绘</span>
                </div>
                <motion.span 
                  whileHover={{ scale: 1.05 }}
                  className="text-[10px] font-mono text-sky-400 bg-sky-950/80 px-1.5 py-0.5 rounded border border-sky-800"
                >
                  基准: #{baselineTruck.id}
                </motion.span>
              </div>

              {/* Radar Canvas / SVG Display */}
              <div className="relative w-full aspect-square max-h-[340px] flex items-center justify-center overflow-hidden my-1">
                <svg className="w-full h-full" viewBox="-120 -120 240 240">
                  {/* Expanding Polar Circles */}
                  <motion.circle 
                    initial={{ r: 0 }}
                    animate={{ r: 30 }}
                    transition={{ duration: 0.6 }}
                    cx="0" cy="0" fill="none" stroke="rgba(34, 211, 238, 0.2)" strokeWidth="0.8" strokeDasharray="2 2" 
                  />
                  <motion.circle 
                    initial={{ r: 0 }}
                    animate={{ r: 60 }}
                    transition={{ duration: 0.8, delay: 0.1 }}
                    cx="0" cy="0" fill="none" stroke="rgba(34, 211, 238, 0.25)" strokeWidth="0.8" strokeDasharray="3 3" 
                  />
                  <motion.circle 
                    initial={{ r: 0 }}
                    animate={{ r: 90 }}
                    transition={{ duration: 1.0, delay: 0.2 }}
                    cx="0" cy="0" fill="none" stroke="rgba(34, 211, 238, 0.3)" strokeWidth="0.8" 
                  />
                  <circle cx="0" cy="0" r="115" fill="none" stroke="rgba(34, 211, 238, 0.15)" strokeWidth="0.5" />

                  {/* Crosshairs */}
                  <line x1="-115" y1="0" x2="115" y2="0" stroke="rgba(34, 211, 238, 0.25)" strokeWidth="0.8" />
                  <line x1="0" y1="-115" x2="0" y2="115" stroke="rgba(34, 211, 238, 0.25)" strokeWidth="0.8" />

                  {/* 45 degree diagonals */}
                  <line x1="-80" y1="-80" x2="80" y2="80" stroke="rgba(34, 211, 238, 0.12)" strokeWidth="0.6" strokeDasharray="2 4" />
                  <line x1="-80" y1="80" x2="80" y2="-80" stroke="rgba(34, 211, 238, 0.12)" strokeWidth="0.6" strokeDasharray="2 4" />

                  {/* Radar Sweep Arc */}
                  <defs>
                    <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="rgba(34, 211, 238, 0.35)" />
                      <stop offset="100%" stopColor="transparent" />
                    </linearGradient>
                  </defs>
                  <g className="animate-radar-sweep origin-center">
                    <path d="M 0 0 L 115 0 A 115 115 0 0 0 81.3 -81.3 Z" fill="url(#sweepGrad)" />
                    <line x1="0" y1="0" x2="115" y2="0" stroke="rgba(34, 211, 238, 0.8)" strokeWidth="1.2" />
                  </g>

                  {/* Range Labels */}
                  <text x="32" y="-4" fill="rgba(34, 211, 238, 0.6)" fontSize="6" fontFamily="monospace">0.5km</text>
                  <text x="62" y="-4" fill="rgba(34, 211, 238, 0.6)" fontSize="6" fontFamily="monospace">1.0km</text>
                  <text x="92" y="-4" fill="rgba(34, 211, 238, 0.6)" fontSize="6" fontFamily="monospace">2.0km</text>
                  <text x="-4" y="-105" fill="#38bdf8" fontSize="7" fontWeight="bold" fontFamily="monospace">N</text>

                  {/* Baseline Center Target */}
                  <circle cx="0" cy="0" r="4" fill="#06b6d4" />
                  <circle cx="0" cy="0" r="8" fill="none" stroke="#38bdf8" strokeWidth="1" className="animate-ping" style={{ transformOrigin: '0 0' }} />
                  <text x="5" y="12" fill="#ffffff" fontSize="7" fontWeight="bold" fontFamily="monospace">
                    #{baselineTruck.id} 基准
                  </text>

                  {/* Satellite Truck Blips */}
                  {trucks.filter(t => !t.isBaseline).map(t => {
                    const radiusPx = Math.min(105, (t.distanceKm / 2.5) * 100);
                    const rad = ((t.bearingDeg - 90) * Math.PI) / 180;
                    const bx = Math.round(radiusPx * Math.cos(rad));
                    const by = Math.round(radiusPx * Math.sin(rad));

                    const isService = t.status === 'service' || t.status === 'collaborative';

                    return (
                      <g 
                        key={t.id} 
                        className="cursor-pointer group"
                        onClick={() => setSelectedTruckForSpecs(t)}
                      >
                        <line x1="0" y1="0" x2={bx} y2={by} stroke="rgba(34, 211, 238, 0.3)" strokeWidth="0.8" strokeDasharray="2 2" />
                        <circle cx={bx} cy={by} r="4.5" fill={isService ? '#f59e0b' : '#64748b'} stroke="#ffffff" strokeWidth="1" />
                        <text x={bx + 6} y={by + 3} fill="#ffffff" fontSize="7" fontWeight="bold" fontFamily="monospace">
                          #{t.id} ({t.distanceKm}k)
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono border-t border-sky-900/60 pt-2 text-sky-400">
                <span>RTK差分精度: ±1.8mm</span>
                <span>载波锁频: 1575.42MHz (B1I/L1)</span>
                <motion.button 
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setViewMode('list')}
                  className="text-white bg-[#006494] px-2 py-0.5 rounded-precision hover:bg-sky-700 cursor-pointer"
                >
                  返回卡片矩阵
                </motion.button>
              </div>
            </motion.section>
          ) : (
            /* BEGIN: FoodTruckCardList with Segmented Shutter Slit Reveal & Rolling Numbers */
            <motion.section 
              key="card-view"
              className="mx-3 mt-2.5 space-y-2.5"
            >
              <AnimatePresence>
                {filteredTrucks.length === 0 ? (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="bg-white border border-[#D3D1CB] rounded-precision p-8 text-center text-[#64748b]"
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
                  filteredTrucks.map((truck, idx) => (
                    <InteractiveTruckCard
                      key={truck.id}
                      truck={truck}
                      index={idx}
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
                      onMore={() => {
                        triggerVibrate();
                        showToast(`已刷新 #${truck.id} 车数据`);
                      }}
                    />
                  ))
                )}
              </AnimatePresence>
            </motion.section>
          )}
        </AnimatePresence>
        {/* END: FoodTruckCardList */}

        {/* BEGIN: HardwareBusBar */}
        <motion.div 
          initial={{ y: 50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 280, damping: 20, delay: 0.35 }}
          className={`fixed left-0 right-0 max-w-md mx-auto px-3 z-40 ${
            embedded ? 'bottom-[calc(var(--ur-bottom-nav-h,0px)+8px)]' : 'bottom-2'
          }`}
        >
          <motion.div 
            whileHover={{ scale: 1.015, backgroundColor: '#16282f' }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              triggerVibrate();
              setShowBusDiagnostics(true);
            }}
            className="bg-[#0f172a]/95 text-sky-300 backdrop-blur-md border border-[#1e3a5f] px-2.5 py-1.5 rounded-precision flex items-center justify-between text-[9px] font-mono shadow-md cursor-pointer transition-colors"
          >
            <div className="flex items-center space-x-2 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="font-bold text-white tracking-wider">CAN-BUS 2.0B</span>
              <span className="text-sky-400/80">心跳: 100Hz</span>
              <span className="text-slate-400">帧校验: OK</span>
            </div>
            <div className="flex items-center space-x-2 text-sky-200 flex-shrink-0">
              <span>TX: <TelemetryNumber value={txRate} />kb/s</span>
              <span>RX: <TelemetryNumber value={rxRate} />kb/s</span>
            </div>
          </motion.div>
        </motion.div>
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
                      className="w-8 h-8 rounded-precision bg-[#0f172a] text-sky-300 flex items-center justify-center font-mono font-bold text-xs"
                    >
                      #{selectedTruckForSpecs.id}
                    </motion.div>
                    <div>
                      <h3 className="font-bold text-[14px] text-[#0f172a]">{selectedTruckForSpecs.name}</h3>
                      <p className="text-[10px] font-mono text-[#64748b]">{selectedTruckForSpecs.specs.rtkCoord}</p>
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
                    <div className="mt-1 flex justify-between text-[10px] font-mono text-[#64748b]">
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
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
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
                  <span className="font-mono font-bold text-amber-700"> {transferOrderTruck.queueCount} </span>单 · 选择目标车分流：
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
                            <span className="font-mono text-xs font-bold text-[#006494]">#{target.id}</span>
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
                      <span className="text-[10px] font-mono text-[#64748b]">目标站台: #{orderModalTruck.id} {orderModalTruck.name}</span>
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
                          <div className="text-[10px] text-[#64748b] font-mono">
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
                          <span className="w-5 text-center font-mono font-bold text-[12px]">{qty}</span>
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
                  <div className="text-[12px] font-mono">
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
                className="w-full max-w-sm bg-[#0e171b] border border-[#1e3a5f] text-sky-300 rounded-precision shadow-2xl p-4 font-mono text-[11px]"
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

        {/* 数据来源诚实标注：底部小字说明哪些是本机配置、哪些是真实订单 */}
        {dataSourceNote && (
          <div className="px-3 py-2 text-[10px] leading-relaxed text-slate-400 border-t border-[#e6e5e1] bg-[#ecebe8]">
            {dataSourceNote}
          </div>
        )}
      </main>
    </div>
  );
}
