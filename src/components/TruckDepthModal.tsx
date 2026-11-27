import React, { useState } from 'react';
import {
  X,
  MapPin,
  Compass,
  Navigation,
  Clock,
  Flame,
  ShieldCheck,
  Zap,
  Thermometer,
  BatteryCharging,
  ChefHat,
  Star,
  PhoneCall,
  CheckCircle2,
  Calendar,
  Layers,
  Sparkles,
  Info,
  Radio
} from 'lucide-react';
import { TruckInfo } from '../types';
import { getAmapNavigationUrls } from '../utils/truckLocationEngine';

interface TruckDepthModalProps {
  isOpen: boolean;
  onClose: () => void;
  truck: TruckInfo;
}

type DepthTab = 'radar' | 'schedule' | 'kitchen' | 'chef';

export const TruckDepthModal: React.FC<TruckDepthModalProps> = ({
  isOpen,
  onClose,
  truck
}) => {
  const [activeTab, setActiveTab] = useState<DepthTab>('radar');
  const [copiedToast, setCopiedToast] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleNavigate = () => {
    const lat = truck.latitude || 31.2425;
    const lng = truck.longitude || 121.4678;
    const urls = getAmapNavigationUrls(lat, lng, truck.name || '流动餐车停靠点');
    if (typeof window !== 'undefined') {
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      if (isMobile) {
        window.location.href = urls.amapUri;
        setTimeout(() => window.open(urls.webNavUrl, '_blank'), 1200);
      } else {
        window.open(urls.webNavUrl, '_blank');
      }
    }
    setCopiedToast(`已启动高德地图导航至：${truck.name}`);
    setTimeout(() => setCopiedToast(null), 2500);
  };

  const handleCall = () => {
    setCopiedToast('正在接通餐车现场服务台 (400-882-9018)');
    setTimeout(() => setCopiedToast(null), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      {/* Light Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in duration-normal"
        onClick={onClose}
      />

      {/* Main Container - Pure White & Crisp Minimalist Aesthetic */}
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#e2e2df] overflow-hidden flex flex-col z-10 max-h-[92vh] animate-in fade-in zoom-in-95 duration-normal">
        {/* Floating Toast Notification */}
        {copiedToast && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 bg-black text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-fast">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#7fae76]" />
            <span>{copiedToast}</span>
          </div>
        )}

        {/* 1. Header Banner & Cover (Pure White Background with Crisp Details) */}
        <div className="relative bg-[#fbfbf9] border-b border-[#e2e2df] shrink-0">
          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#111827] border border-[#e2e2df] shadow-xs flex items-center justify-center transition cursor-pointer"
            title="关闭"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-4 sm:p-5">
            {/* Top Badges */}
            <div className="flex items-center gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1.5 bg-black text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-2xs">
                <Radio className="w-3 h-3 text-[#7fae76] animate-pulse" />
                {truck.code}
              </span>
              <span className="inline-flex items-center gap-1 bg-[#edf3ec] text-[#2b593f] border border-[#c4dcbc] text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45] animate-ping"></span>
                {truck.statusText}
              </span>
              <span className="inline-flex items-center gap-1 bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8] text-[11px] font-semibold px-2 py-0.5 rounded-full">
                <ShieldCheck className="w-3 h-3 text-[#a85b00]" />
                食安A级示范
              </span>
            </div>

            {/* Truck Title & Rating */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-[#111827] tracking-tight">
                  {truck.name}
                </h1>
                <p className="text-xs text-[#5c5b56] mt-0.5">
                  移动黑曜石先锋料理厨房 · 现制炭烤与星级融合料理
                </p>
              </div>

              {/* Rating Box */}
              <div className="bg-white border border-[#e2e2df] rounded-xl px-2.5 py-1.5 text-center shadow-2xs shrink-0">
                <div className="flex items-center justify-center gap-1 text-[#c26d00] font-black text-sm">
                  <Star className="w-3.5 h-3.5 fill-[#c99b3a] text-[#c99b3a]" />
                  <span>{truck.rating || 4.95}</span>
                </div>
                <span className="text-[10px] text-[#71767b] font-medium block mt-0.5">
                  {truck.reviewCount || 382}条评价
                </span>
              </div>
            </div>

            {/* Key Quick Stats Bar (White Cards) */}
            <div className="grid grid-cols-3 gap-2 mt-4">
              <div className="bg-white border border-[#e2e2df] rounded-xl p-2 text-center shadow-2xs">
                <span className="text-[10px] font-medium text-[#71767b] block">直线距离</span>
                <span className="text-sm font-bold text-black">{truck.distanceKm} km</span>
              </div>
              <div className="bg-white border border-[#e2e2df] rounded-xl p-2 text-center shadow-2xs">
                <span className="text-[10px] font-medium text-[#71767b] block">步行约耗时</span>
                <span className="text-sm font-bold text-black">{truck.walkingTimeMin || 8} 分钟</span>
              </div>
              <div className="bg-white border border-[#e2e2df] rounded-xl p-2 text-center shadow-2xs">
                <span className="text-[10px] font-medium text-[#71767b] block">今日已出餐</span>
                <span className="text-sm font-bold text-[#2b593f]">{truck.totalOrdersToday} 份</span>
              </div>
            </div>
          </div>

          {/* 2. Sub Navigation Tabs */}
          <div className="flex items-center px-4 border-t border-[#e2e2df] bg-white overflow-x-auto hide-scrollbar">
            <button
              onClick={() => setActiveTab('radar')}
              className={`py-2.5 px-3 text-xs font-bold whitespace-nowrap transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'radar'
                  ? 'border-black text-black'
                  : 'border-transparent text-[#71767b] hover:text-black'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>实时遥测与方位</span>
            </button>
            <button
              onClick={() => setActiveTab('schedule')}
              className={`py-2.5 px-3 text-xs font-bold whitespace-nowrap transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'schedule'
                  ? 'border-black text-black'
                  : 'border-transparent text-[#71767b] hover:text-black'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>今日巡游时刻表</span>
            </button>
            <button
              onClick={() => setActiveTab('kitchen')}
              className={`py-2.5 px-3 text-xs font-bold whitespace-nowrap transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'kitchen'
                  ? 'border-black text-black'
                  : 'border-transparent text-[#71767b] hover:text-black'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>后厨设备与食安</span>
            </button>
            <button
              onClick={() => setActiveTab('chef')}
              className={`py-2.5 px-3 text-xs font-bold whitespace-nowrap transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'chef'
                  ? 'border-black text-black'
                  : 'border-transparent text-[#71767b] hover:text-black'
              }`}
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>主厨与品牌理念</span>
            </button>
          </div>
        </div>

        {/* 3. Tab Content Area (White & Crisp) */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-grow space-y-4 hide-scrollbar bg-white">
          {/* TAB 1: RADAR & TELEMETRY */}
          {activeTab === 'radar' && (
            <div className="space-y-4">
              {/* Radar Map Visual Card */}
              <div className="bg-[#fcfcfb] border border-[#e2e2df] rounded-xl p-4 flex flex-col items-center justify-center relative overflow-hidden">
                <div className="relative w-36 h-36 flex items-center justify-center my-1">
                  <div className="absolute inset-0 rounded-full border border-[#D3D1CB]"></div>
                  <div className="absolute inset-3 rounded-full border border-[#E2E2DF]"></div>
                  <div className="absolute inset-6 rounded-full border border-[#7fae76]/40 animate-ping opacity-30"></div>

                  <div className="relative z-10 w-16 h-16 bg-white rounded-2xl border border-[#e2e2df] shadow-xs flex flex-col items-center justify-center">
                    <Navigation className="w-6 h-6 text-black transform rotate-45 stroke-[2.5]" />
                    <span className="text-[9px] font-bold text-[#111827] mt-0.5">GPS 锁定</span>
                  </div>
                </div>

                <div className="w-full text-center mt-2">
                  <div className="text-xs font-bold text-[#111827]">
                    当前停靠点：{truck.currentLocationName}
                  </div>
                  <div className="text-[11px] text-[#71767b] mt-0.5">
                    下一站：{truck.nextStopName} ({truck.nextStopEta})
                  </div>
                </div>
              </div>

              {/* Live Vehicle & Kitchen Telemetry Grid */}
              <div>
                <h3 className="text-xs font-bold text-[#111827] mb-2 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-black" />
                  <span>移动餐车实时遥测数据 (IoT 5G 联网)</span>
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-white border border-[#e2e2df] rounded-xl p-3 shadow-2xs">
                    <div className="flex items-center justify-between text-xs text-[#71767b] mb-1">
                      <span className="flex items-center gap-1">
                        <BatteryCharging className="w-3.5 h-3.5 text-[#2b593f]" />
                        动力电池电量
                      </span>
                      <span className="font-bold text-black">{truck.batteryPercent}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#F6F6F4] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#4d7a45] rounded-full"
                        style={{ width: `${truck.batteryPercent}%` }}
                      ></div>
                    </div>
                  </div>

                  <div className="bg-white border border-[#e2e2df] rounded-xl p-3 shadow-2xs">
                    <div className="flex items-center justify-between text-xs text-[#71767b] mb-1">
                      <span className="flex items-center gap-1">
                        <Thermometer className="w-3.5 h-3.5 text-[#1a4d88]" />
                        后厨冷链温控
                      </span>
                      <span className="font-bold text-black">2.8 °C</span>
                    </div>
                    <span className="text-[10px] text-[#2b593f] font-medium block">
                      恒温冷鲜保鲜中
                    </span>
                  </div>

                  <div className="bg-white border border-[#e2e2df] rounded-xl p-3 shadow-2xs">
                    <div className="flex items-center justify-between text-xs text-[#71767b] mb-1">
                      <span className="flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-[#a85b00]" />
                        炭烤炙台温度
                      </span>
                      <span className="font-bold text-black">380 °C</span>
                    </div>
                    <span className="text-[10px] text-[#71767b] font-medium block">
                      果木高温锁汁
                    </span>
                  </div>

                  <div className="bg-white border border-[#e2e2df] rounded-xl p-3 shadow-2xs">
                    <div className="flex items-center justify-between text-xs text-[#71767b] mb-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-black" />
                        巡游车速 / 进度
                      </span>
                      <span className="font-bold text-black">{truck.speedKmh} km/h</span>
                    </div>
                    <span className="text-[10px] text-[#71767b] font-medium block">
                      今日路线进度 {truck.routeProgress}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-black" />
                  <span>今日巡游停靠时刻表 (静安·苏河湾线)</span>
                </h3>
                <span className="text-[10px] text-[#2b593f] font-medium bg-[#edf3ec] px-2 py-0.5 rounded-full border border-[#c4dcbc]">
                  按时运行中
                </span>
              </div>

              <div className="space-y-2.5">
                {truck.schedule &&
                  truck.schedule.map((stop, index) => {
                    const isCurrent = stop.status === 'current';
                    const isPassed = stop.status === 'passed';
                    return (
                      <div
                        key={index}
                        className={`p-3 rounded-xl border transition ${
                          isCurrent
                            ? 'bg-[#edf3ec]/40 border-[#a3c79a] shadow-xs'
                            : isPassed
                            ? 'bg-[#FCFCFB]/70 border-[#e2e2df] opacity-75'
                            : 'bg-white border-[#e2e2df]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded ${
                                isCurrent
                                  ? 'bg-black text-white'
                                  : isPassed
                                  ? 'bg-[#E2E2DF] text-[#71767B]'
                                  : 'bg-[#F6F6F4] text-[#5A5854]'
                              }`}
                            >
                              {stop.time}
                            </span>
                            <span className="text-xs font-bold text-[#111827]">
                              {stop.location}
                            </span>
                          </div>

                          {isCurrent && (
                            <span className="text-[10px] text-[#2b593f] font-bold inline-flex items-center gap-1 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45] animate-ping"></span>
                              实时停靠中
                            </span>
                          )}
                          {isPassed && (
                            <span className="text-[10px] text-[#71767b] font-medium shrink-0">
                              已离站
                            </span>
                          )}
                          {!isCurrent && !isPassed && (
                            <span className="text-[10px] text-[#8f4d00] font-medium shrink-0">
                              即将到达
                            </span>
                          )}
                        </div>

                        {stop.note && (
                          <p className="text-[11px] text-[#5c5b56] mt-1.5 pl-0.5">
                            {stop.note}
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 3: KITCHEN SPECS & SAFETY */}
          {activeTab === 'kitchen' && (
            <div className="space-y-3.5">
              {/* Hygiene Certificate Card */}
              <div className="p-3.5 rounded-xl bg-[#fdf6e3]/60 border border-[#ecd9a8] flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-[#a85b00] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-[#6b3900]">
                    A级示范级移动厨房 · 食品安全全流程把控
                  </h4>
                  <p className="text-[11px] text-[#7a4200]/90 mt-0.5 leading-relaxed">
                    持有上海市市场监管局特许移动餐车经营许可。每日食材全冷链恒温直供，明厨亮灶实时可溯源。
                  </p>
                </div>
              </div>

              {/* Hardware Specs */}
              <div>
                <h4 className="text-xs font-bold text-[#111827] mb-2 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-black" />
                  <span>专业级移动后厨设备配置</span>
                </h4>
                <div className="space-y-2">
                  {truck.equipmentSpecs &&
                    truck.equipmentSpecs.map((spec, i) => (
                      <div
                        key={i}
                        className="bg-white border border-[#e2e2df] rounded-xl p-2.5 flex items-center gap-2.5 text-xs text-[#111827] shadow-2xs"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#2b593f] shrink-0" />
                        <span className="font-medium">{spec}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CHEF & PHILOSOPHY */}
          {activeTab === 'chef' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-xl bg-[#fbfbf9] border border-[#e2e2df] flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-black text-white flex items-center justify-center shrink-0 font-bold text-base shadow-xs">
                  <ChefHat className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-[#111827]">{truck.chefName}</h4>
                    <span className="text-[10px] bg-black text-white px-2 py-0.5 rounded-full font-bold">
                      主理人
                    </span>
                  </div>
                  <p className="text-xs text-[#2b593f] font-medium mt-0.5">
                    {truck.chefTitle}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[#e2e2df] bg-white space-y-2 shadow-2xs">
                <h5 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#c26d00]" />
                  <span>主厨料理哲学 · 街头先锋美学</span>
                </h5>
                <p className="text-xs text-[#5c5b56] leading-relaxed">
                  "{truck.chefBio}"
                </p>
                <p className="text-xs text-[#5c5b56] leading-relaxed pt-1">
                  黑曜石流动餐车致力于将传统星级餐厅中繁琐昂贵的就餐仪式，解构为快速、灵动、充满都市烟火气的高品质手作美食。
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 4. Footer Actions (White & Crisp) */}
        <div className="p-3.5 sm:p-4 bg-white border-t border-[#e2e2df] flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleCall}
            className="flex-1 bg-white hover:bg-[#FCFCFB] text-[#111827] border border-[#e2e2df] py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-2xs cursor-pointer active:scale-98"
          >
            <PhoneCall className="w-3.5 h-3.5 text-[#71767b]" />
            <span>拨打餐车前台</span>
          </button>

          <button
            onClick={handleNavigate}
            className="flex-1 bg-black text-white hover:bg-[#37352F] py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer active:scale-98"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>高德导航前往</span>
          </button>
        </div>
      </div>
    </div>
  );
};
