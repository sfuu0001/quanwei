import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Crown,
  UserCheck,
  Truck,
  Bike,
  Search,
  ChevronRight,
  ExternalLink,
  Edit3,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Phone,
  Layers,
  Thermometer,
  Clock,
  Sparkles
} from 'lucide-react';
import {
  CascadeSuperAdminNode,
  CascadeMasterControllerNode,
  CascadeDistrictNode,
  CascadeDirectorNode,
  CascadeTruckNode,
  CascadeRiderNode,
  getTrucksByDirectorId
} from '../../../utils/cascadeMeshEngine';
import { EditableEntityType } from './CascadeEditEntityModal';

interface CascadeHierarchyViewProps {
  superAdmins: CascadeSuperAdminNode[];
  masterControllers: CascadeMasterControllerNode[];
  districts: CascadeDistrictNode[];
  directors: CascadeDirectorNode[];
  trucks: CascadeTruckNode[];
  riders: CascadeRiderNode[];
  selectedDistrictId: string;
  selectedDirectorId: string;
  selectedTruckId: string;
  selectedRiderId: string;
  onSelectNode: (type: 'district' | 'director' | 'truck' | 'rider', id: string) => void;
  isEditUnlocked: boolean;
  onOpenEditModal: (
    type: EditableEntityType,
    id: string,
    currentName: string,
    extraLabel?: string,
    extraValue?: string
  ) => void;
}

export const CascadeHierarchyView: React.FC<CascadeHierarchyViewProps> = ({
  superAdmins,
  masterControllers,
  districts,
  directors,
  trucks,
  riders,
  selectedDistrictId,
  selectedDirectorId,
  selectedTruckId,
  selectedRiderId,
  onSelectNode,
  isEditUnlocked,
  onOpenEditModal
}) => {
  // 战区总监快速筛选透视
  const [directorFilter, setDirectorFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // 当前所选战区总监直辖餐车
  const activeDirector = useMemo(() => {
    return directors.find((d) => d.id === selectedDirectorId) || directors[0];
  }, [directors, selectedDirectorId]);

  const managedTrucksForActiveDirector = useMemo(() => {
    if (!activeDirector) return [];
    return getTrucksByDirectorId(activeDirector.id);
  }, [activeDirector, trucks]);

  // 某商圈下的主控管理用户
  const currentControllers = useMemo(() => {
    return masterControllers.filter((c) => c.districtId === selectedDistrictId);
  }, [masterControllers, selectedDistrictId]);

  // 过滤后的总监列表
  const filteredDirectors = useMemo(() => {
    return directors.filter((dir) => {
      if (directorFilter !== 'all' && dir.id !== directorFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = dir.name.toLowerCase().includes(q);
        const matchTitle = dir.jobTitle.toLowerCase().includes(q);
        const matchTruck = dir.managedTruckIds.some((tId) => {
          const t = trucks.find((tr) => tr.id === tId);
          return t?.name.toLowerCase().includes(q);
        });
        if (!matchName && !matchTitle && !matchTruck) return false;
      }
      return true;
    });
  }, [directors, directorFilter, searchQuery, trucks]);

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-normal">
      {/* Top Banner & Quick Controls */}
      <div className="bg-gradient-to-r from-[#111827] to-[#37352F] rounded-xl p-4 sm:p-5 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#1c5598]/20 text-[#adc4dd] border border-[#7f9fc4]/30 text-[10px] font-bold">
              全域精准层级穿透架构
            </span>
            <span className="px-2 py-0.5 rounded bg-[#4d7a45]/20 text-[#a3c79a] border border-[#7fae76]/30 text-[10px] font-bold">
              含本层级下全部权限用户
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-bold tracking-tight">
            HQ 5 级层级用户与战区总监管辖餐车全景矩阵
          </h3>
          <p className="text-xs text-[#D3D1CB]">
            从「最高级多管理员账号」到「商圈主控管理用户」，再到「战区指挥总监 ➔ 直属移动餐车 ➔ 基层单兵」，层级穿透与管辖权限一览无余。
          </p>
        </div>

        {/* Search & Director Picker */}
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          <div className="relative min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#A8A6A1]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索总监 / 餐车 / 用户..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#37352F]/80 border border-[#71767B] text-xs text-white placeholder-[#A8A6A1] focus:outline-none focus:ring-1 focus:ring-[#7f9fc4]"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-[#37352F]/80 border border-[#71767B] px-2 py-1 rounded-lg text-xs">
            <span className="text-[#A8A6A1] text-[11px] shrink-0">透视总监:</span>
            <select
              value={directorFilter}
              onChange={(e) => setDirectorFilter(e.target.value)}
              className="bg-transparent text-white font-medium text-xs focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#37352F]">全部战区总监</option>
              {directors.map((d) => (
                <option key={d.id} value={d.id} className="bg-[#37352F]">
                  {d.name} ({d.managedTruckIds.length} 辆管辖餐车)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ========================================================
          LEVEL 0: 管理这些区域商圈的最高级账号 (一个或多个)
      ======================================================== */}
      <div className="bg-white rounded-xl border border-[#e4e4df] p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-[#e4e4df]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#dbe6f5] text-[#2b3440] flex items-center justify-center font-bold text-xs shadow-2xs">
              L0
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-[#1a1a17]">
                  全域商圈最高级账号管理组 (HQ Super Administrators)
                </h4>
                <span className="px-1.5 py-0.5 rounded bg-[#eef3fa] text-[#35404e] border border-[#c9d8ec] text-[10px] tabular-nums font-bold">
                  {superAdmins.length} 位最高全权账号
                </span>
              </div>
              <p className="text-[11px] text-[#71767b]">
                拥有全域所有商圈开设、总监授权签批、SM4 根证书核发及紧急熔断执行最高权
              </p>
            </div>
          </div>
        </div>

        {/* Super Admins Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {superAdmins.map((admin) => (
            <div
              key={admin.id}
              className="p-3.5 rounded-lg border border-[#e4e4df] bg-[#fcfcfb] hover:bg-white hover:border-[#adc4dd] transition space-y-2 relative group"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#3f4a5b] text-white flex items-center justify-center font-bold text-xs">
                    {admin.avatarChar}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-[#1a1a17]">{admin.name}</span>
                      <Crown className="w-3.5 h-3.5 text-[#c26d00] fill-[#c99b3a]" />
                    </div>
                    <span className="text-[10px] text-[#35404e] font-medium">
                      {admin.role}
                    </span>
                  </div>
                </div>

                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                    admin.status === 'online'
                      ? 'bg-[#dfe9dc] text-[#1f4230]'
                      : 'bg-[#F6F6F4] text-[#71767B]'
                  }`}
                >
                  {admin.statusLabel}
                </span>
              </div>

              <div className="text-[11px] text-[#71767b] space-y-1 pt-1 border-t border-[#e4e4df]/80">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="tabular-nums text-[#71767b]">UID: {admin.uid}</span>
                  <span className="text-[#244c35] font-bold">SM4 国密验签</span>
                </div>
                <p className="text-[11px] text-[#37352f] leading-snug line-clamp-2">
                  <span className="font-semibold text-[#232b35]">特权范围: </span>
                  {admin.scope}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================
          LEVEL 1: 区域商圈 & 商圈主控管理用户
      ======================================================== */}
      <div className="bg-white rounded-xl border border-[#e4e4df] p-4 sm:p-5 shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between pb-3 border-b border-[#e4e4df] flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#dbe6f5] text-[#143c68] flex items-center justify-center font-bold text-xs shadow-2xs">
              L1
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-[#1a1a17]">
                  区域商圈及商圈主控管理用户 (District & Master Controllers)
                </h4>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#eef3fa] text-[#143c68] border border-[#c9d8ec] font-bold">
                  精准到商圈主控层级
                </span>
              </div>
              <p className="text-[11px] text-[#71767b]">
                当前商圈各控制席调度长与现场督查负责人，负责辖区大屏全局监控与高峰分流
              </p>
            </div>
          </div>

          {/* District Switcher Pills */}
          <div className="flex items-center gap-1.5">
            {districts.map((d) => (
              <div key={d.id} className="relative group">
                <button
                  onClick={() => onSelectNode('district', d.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    selectedDistrictId === d.id
                      ? 'bg-[#1a1a17] text-white shadow-xs'
                      : 'bg-[#fcfcfb] text-[#71767b] border border-[#e4e4df] hover:bg-white hover:text-[#1a1a17]'
                  }`}
                >
                  <Building2 className="w-3 h-3" />
                  {d.name}
                  <span className="text-[9px] opacity-75 font-normal">({d.statusLabel})</span>
                </button>
                {isEditUnlocked && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenEditModal('district', d.id, d.name);
                    }}
                    className="absolute -top-1.5 -right-1.5 p-1 rounded-full bg-[#c26d00] text-white shadow-sm hover:scale-110 transition-transform cursor-pointer"
                    title="修改商圈名称"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Master Controllers Card Row */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#71767b]">
            <span className="font-bold text-[#37352f] flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#1a4d88]" />
              该商圈下设主控管理用户群：
            </span>
            <span className="text-[11px]">共 {currentControllers.length} 位主控与协同督查席</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {currentControllers.map((ctrl) => (
              <div
                key={ctrl.id}
                className="p-3 rounded-lg border border-[#c9d8ec]/80 bg-[#eef3fa]/30 hover:bg-[#eef3fa]/60 transition-colors space-y-2"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-[#1a4d88] text-white flex items-center justify-center font-bold text-xs">
                      {ctrl.avatarChar}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-[#1a1a17]">{ctrl.name}</span>
                        {ctrl.isPrimary && (
                          <span className="text-[9px] px-1 rounded bg-[#dbe6f5] text-[#143c68] font-bold">
                            主控
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[#71767b]">{ctrl.title}</p>
                    </div>
                  </div>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#dfe9dc] text-[#1f4230]">
                    {ctrl.statusLabel}
                  </span>
                </div>

                <div className="pt-1.5 border-t border-[#c9d8ec]/60 text-[10px] text-[#555] space-y-1">
                  <div className="flex items-center justify-between text-[#71767b]">
                    <span className="tabular-nums">工号: {ctrl.uid}</span>
                    <span className="flex items-center gap-1">
                      <Phone className="w-2.5 h-2.5" />
                      {ctrl.phone}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap pt-0.5">
                    {ctrl.permissions.map((p, idx) => (
                      <span
                        key={idx}
                        className="px-1.5 py-0.5 rounded bg-white border border-[#c9d8ec] text-[#113258] text-[9px] font-medium"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================
          LEVEL 2: 战区指挥总监 & 直辖移动餐车透视
          (核心满足：“我查询某个战区总监，我可以直观地看到战区总监下能管理的餐车有哪些”)
      ======================================================== */}
      <div className="bg-white rounded-xl border border-[#e4e4df] p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#e4e4df] flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#f7e9c9] text-[#7a4200] flex items-center justify-center font-bold text-xs shadow-2xs">
              L2
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-[#1a1a17]">
                  战区指挥总监与直属管辖餐车矩阵 (Theater Directors & Managed Trucks)
                </h4>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8] font-bold">
                  支持直观查询总监管辖餐车
                </span>
              </div>
              <p className="text-[11px] text-[#71767b]">
                点击任意战区总监卡片，即刻透视并联动其直属管辖的所有流动餐车站台与现场单兵
              </p>
            </div>
          </div>
        </div>

        {/* Directors Cards & Underneath Managed Trucks */}
        <div className="space-y-4">
          {filteredDirectors.map((director) => {
            const isSelected = selectedDirectorId === director.id;
            const managedTrucks = getTrucksByDirectorId(director.id);

            return (
              <div
                key={director.id}
                className={`rounded-xl border transition overflow-hidden ${
                  isSelected
                    ? 'border-[#c26d00] bg-[#fdf6e3]/10 shadow-sm'
                    : 'border-[#e4e4df] bg-[#fcfcfb] hover:bg-white'
                }`}
              >
                {/* Director Row Header */}
                <div
                  onClick={() => onSelectNode('director', director.id)}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer border-b border-[#e4e4df]/60"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white shadow-xs ${
                        isSelected ? 'bg-[#a85b00]' : 'bg-[#5A5854]'
                      }`}
                    >
                      {director.avatarChar}
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#1a1a17]">
                          {director.name}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#f7e9c9] text-[#6b3900] font-bold">
                          {director.title}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#a85b00] text-white font-bold animate-pulse">
                            当前透视中
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#71767b]">
                        {director.jobTitle} · 终端: {director.terminalIp}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <div className="text-right">
                      <div className="text-xs font-bold text-[#7a4200]">
                        直辖管辖 {managedTrucks.length} 辆移动餐车
                      </div>
                      <div className="text-[10px] text-[#71767b]">
                        {director.managedRiderIds.length} 名直属单兵
                      </div>
                    </div>

                    {isEditUnlocked && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenEditModal(
                            'director',
                            director.id,
                            director.name,
                            '职位职称',
                            director.jobTitle
                          );
                        }}
                        className="p-1.5 rounded-lg border border-[#dcbd7e] bg-[#fdf6e3] text-[#6b3900] hover:bg-[#f7e9c9] transition-colors text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="修改总监名称"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>改名</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* ★ Direct Managed Trucks Gallery for this Director */}
                <div className="p-3.5 bg-white space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#37352f] flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#a85b00]" />
                      【{director.name}】直辖移动餐车透视明细：
                    </span>
                    <span className="text-[11px] text-[#71767b]">
                      点击任意餐车可直接穿透联动
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {managedTrucks.map((truck) => {
                      const isTruckSelected = selectedTruckId === truck.id;

                      return (
                        <div
                          key={truck.id}
                          onClick={() => {
                            onSelectNode('director', director.id);
                            onSelectNode('truck', truck.id);
                          }}
                          className={`p-2.5 rounded-lg border transition cursor-pointer space-y-1.5 relative group ${
                            isTruckSelected
                              ? 'border-[#c26d00] bg-[#fdf6e3]/30 ring-1 ring-[#c99b3a]'
                              : 'border-[#e4e4df] bg-[#fcfcfb] hover:bg-white hover:border-[#dcbd7e]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-2 h-2 rounded-full bg-[#c26d00] shrink-0" />
                              <span className="text-xs font-bold text-[#1a1a17] truncate">
                                {truck.name}
                              </span>
                            </div>

                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                                truck.statusType === 'overloaded'
                                  ? 'bg-[#f7dcda] text-[#751010]'
                                  : truck.statusType === 'idle'
                                  ? 'bg-[#dfe9dc] text-[#1f4230]'
                                  : 'bg-[#dbe6f5] text-[#143c68]'
                              }`}
                            >
                              {truck.statusLabel}
                            </span>
                          </div>

                          <div className="text-[10px] text-[#71767b] space-y-0.5">
                            <div className="flex items-center justify-between">
                              <span>车长: {truck.chefName || '未指定'}</span>
                              <span className="tabular-nums flex items-center gap-0.5 text-[#8f4d00]">
                                <Thermometer className="w-2.5 h-2.5" />
                                {truck.tempCelsius}°C
                              </span>
                            </div>
                            <p className="truncate text-[#555]">泊位: {truck.location}</p>
                          </div>

                          {isEditUnlocked && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenEditModal(
                                  'truck',
                                  truck.id,
                                  truck.name,
                                  '车长/主厨',
                                  truck.chefName
                                );
                              }}
                              className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#f7e9c9] text-[#6b3900] opacity-0 group-hover:opacity-100 hover:bg-[#ecd9a8] transition cursor-pointer"
                              title="修改餐车名称"
                            >
                              <Edit3 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================
          LEVEL 4: 基层单兵 / 专送骑手 (该层级下全部权限用户)
      ======================================================== */}
      <div className="bg-white rounded-xl border border-[#e4e4df] p-4 sm:p-5 shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between pb-3 border-b border-[#e4e4df] flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#dfe9dc] text-[#1f4230] flex items-center justify-center font-bold text-xs shadow-2xs">
              L4
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-[#1a1a17]">
                  基层单兵与末端专送权限用户 (Field Riders & Terminal Operators)
                </h4>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#edf3ec] text-[#1f4230] border border-[#c4dcbc] font-bold">
                  全部实名专送单兵
                </span>
              </div>
              <p className="text-[11px] text-[#71767b]">
                执行一线订单极速送达的专送单兵，可在此快速穿透查看其领取的 15 项核心操作权限
              </p>
            </div>
          </div>
        </div>

        {/* Riders Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {riders.map((rider) => {
            const isSelected = selectedRiderId === rider.id;
            return (
              <div
                key={rider.id}
                onClick={() => onSelectNode('rider', rider.id)}
                className={`p-3 rounded-lg border transition cursor-pointer space-y-2 relative group ${
                  isSelected
                    ? 'border-[#4d7a45] bg-[#edf3ec]/20 ring-1 ring-[#7fae76]'
                    : 'border-[#e4e4df] bg-[#fcfcfb] hover:bg-white hover:border-[#a3c79a]'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs text-white ${
                        isSelected ? 'bg-[#2b593f]' : 'bg-[#71767B]'
                      }`}
                    >
                      {rider.avatarChar}
                    </div>
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-[#1a1a17]">{rider.name}</span>
                      </div>
                      <p className="text-[10px] text-[#71767b]">{rider.role}</p>
                    </div>
                  </div>

                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                      rider.status === 'locked'
                        ? 'bg-[#f7e9c9] text-[#6b3900]'
                        : 'bg-[#dfe9dc] text-[#1f4230]'
                    }`}
                  >
                    {rider.statusLabel}
                  </span>
                </div>

                <div className="text-[10px] text-[#71767b] space-y-0.5 pt-1.5 border-t border-[#e4e4df]/80">
                  <div className="flex items-center justify-between">
                    <span className="tabular-nums">工号: {rider.employeeId}</span>
                    <span className="font-bold text-[#1f4230]">
                      今日: {rider.completedOrders}单
                    </span>
                  </div>
                  <p className="truncate text-[#555]">{rider.affiliatedEntity}</p>
                  <p className="tabular-nums text-[9px] text-[#888] truncate">{rider.deviceIp}</p>
                </div>

                {isEditUnlocked && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenEditModal('rider', rider.id, rider.name, '单兵职务', rider.jobPosition);
                    }}
                    className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#f7e9c9] text-[#6b3900] opacity-0 group-hover:opacity-100 hover:bg-[#ecd9a8] transition cursor-pointer"
                    title="修改单兵名称"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
