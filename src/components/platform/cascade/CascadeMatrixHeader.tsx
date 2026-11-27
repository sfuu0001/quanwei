import React, { useState, useMemo, useRef } from 'react';
import {
  Building2,
  ChevronRight,
  ChevronDown,
  Search,
  Check,
  X,
  RefreshCw,
  Lock,
  Unlock,
  Truck,
  Users,
  Radio,
  SlidersHorizontal,
  BadgeCheck,
  ShieldCheck,
  Flame,
  CheckCircle2,
  Edit3,
  Layers,
  Thermometer,
  Eye,
  AlertCircle,
  PenTool
} from 'lucide-react';
import {
  CascadeDistrictNode,
  CascadeDirectorNode,
  CascadeTruckNode,
  CascadeRiderNode,
  CascadeSuperAdminNode,
  CascadeMasterControllerNode,
  CURRENT_AUDITOR,
  getTrucksByDirectorId
} from '../../../utils/cascadeMeshEngine';
import { EditableEntityType } from './CascadeEditEntityModal';
import { CascadeHierarchyView } from './CascadeHierarchyView';
import { CascadePerspectiveLinkCanvas } from './CascadePerspectiveLinkCanvas';

interface CascadeMatrixHeaderProps {
  isMatrixOpen: boolean;
  setIsMatrixOpen: (open: boolean) => void;
  selectedDistrictId: string;
  setSelectedDistrictId: (id: string) => void;
  selectedDirectorId: string;
  setSelectedDirectorId: (id: string) => void;
  selectedTruckId: string;
  setSelectedTruckId: (id: string) => void;
  selectedRiderId: string;
  setSelectedRiderId: (id: string) => void;
  currentDistrict: CascadeDistrictNode;
  currentDirector: CascadeDirectorNode;
  currentTruck: CascadeTruckNode;
  currentRider: CascadeRiderNode;
  districts: CascadeDistrictNode[];
  directors: CascadeDirectorNode[];
  trucks: CascadeTruckNode[];
  riders: CascadeRiderNode[];
  superAdmins: CascadeSuperAdminNode[];
  masterControllers: CascadeMasterControllerNode[];
  isEditUnlocked: boolean;
  setIsEditUnlocked: (unlocked: boolean) => void;
  onOpenEditModal: (
    type: EditableEntityType,
    id: string,
    currentName: string,
    extraLabel?: string,
    extraValue?: string
  ) => void;
  onResetEntityNames: () => void;
  showToast: (msg: string, desc?: string) => void;
}

export const CascadeMatrixHeader: React.FC<CascadeMatrixHeaderProps> = ({
  isMatrixOpen,
  setIsMatrixOpen,
  selectedDistrictId,
  setSelectedDistrictId,
  selectedDirectorId,
  setSelectedDirectorId,
  selectedTruckId,
  setSelectedTruckId,
  selectedRiderId,
  setSelectedRiderId,
  currentDistrict,
  currentDirector,
  currentTruck,
  currentRider,
  districts,
  directors,
  trucks,
  riders,
  superAdmins,
  masterControllers,
  isEditUnlocked,
  setIsEditUnlocked,
  onOpenEditModal,
  onResetEntityNames,
  showToast
}) => {
  const [matrixSearch, setMatrixSearch] = useState<string>('');
  const [matrixTab, setMatrixTab] = useState<'grid' | 'hierarchy'>('grid');
  const [isPenLinkEnabled, setIsPenLinkEnabled] = useState<boolean>(true);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredEntity, setHoveredEntity] = useState<{
    type: 'district' | 'director' | 'truck' | 'rider';
    item: any;
  } | null>(null);

  // Search filter
  const q = matrixSearch.trim().toLowerCase();
  const filteredDistricts = districts.filter(
    (d) => !q || d.name.toLowerCase().includes(q) || d.id.toLowerCase().includes(q)
  );
  const filteredDirectors = directors.filter(
    (d) =>
      !q ||
      d.name.toLowerCase().includes(q) ||
      d.title.toLowerCase().includes(q) ||
      d.uid.toLowerCase().includes(q) ||
      d.managedTruckIds.some((tId) => {
        const t = trucks.find((tr) => tr.id === tId);
        return t?.name.toLowerCase().includes(q);
      })
  );
  const filteredTrucks = trucks.filter(
    (t) => !q || t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q) || t.directorName.toLowerCase().includes(q)
  );
  const filteredRiders = riders.filter(
    (r) =>
      !q ||
      r.name.toLowerCase().includes(q) ||
      r.uid.toLowerCase().includes(q) ||
      r.employeeId.toLowerCase().includes(q)
  );

  // 获取当前选中战区总监直属管辖的餐车列表
  const managedTrucksByCurrentDirector = useMemo(() => {
    return getTrucksByDirectorId(selectedDirectorId);
  }, [selectedDirectorId, trucks]);

  return (
    <header className="bg-white border-b border-[#e4e4df] sticky top-0 z-40 px-3 sm:px-6 py-2.5 flex items-center justify-between shadow-xs">
      {/* Left: Brand + MESH pill */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-[#1a1a17] text-white flex items-center justify-center font-black text-xs tracking-tight shadow-2xs">
          UR
        </div>
        <div className="hidden sm:block">
          <div className="flex items-center gap-1.5">
            <h1 className="text-xs sm:text-sm font-bold tracking-tight text-[#1a1a17]">
              CASCADE MESH
            </h1>
            <span className="text-[9px] tabular-nums px-1 rounded-sm bg-[#f0f0ed] text-[#71767b] border border-[#e4e4df]">
              v4.9.2
            </span>
          </div>
          <p className="text-[10px] text-[#71767b] hidden md:block">全域级联穿透与状态分流总成</p>
        </div>
        <span className="text-[9.5px] tabular-nums font-bold px-1.5 py-0.5 rounded-sm bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc] hidden lg:inline-flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45] animate-pulse"></span>
          10Hz MESH
        </span>
      </div>

      {/* Center: Cascade Breadcrumbs & Toggle */}
      <div className="relative flex-1 max-w-2xl mx-2 sm:mx-4 min-w-0">
        <button
          onClick={() => setIsMatrixOpen(!isMatrixOpen)}
          className="w-full flex items-center justify-between px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#f7f6f3] border border-[#e4e4df] hover:border-[#1a1a17] transition cursor-pointer group text-left"
        >
          <div className="flex items-center gap-1 sm:gap-1.5 text-xs overflow-hidden text-ellipsis whitespace-nowrap min-w-0">
            <span className="font-bold text-[#1a1a17] truncate max-w-[90px] sm:max-w-[130px]">
              {currentDistrict.name.replace('金融商圈', '')}
            </span>
            <ChevronRight className="w-3 h-3 text-[#71767b] shrink-0" />
            <span className="font-bold text-[#174578] truncate max-w-[80px] sm:max-w-[110px]">
              {currentDirector.title} {currentDirector.avatarChar}
            </span>
            <ChevronRight className="w-3 h-3 text-[#71767b] shrink-0" />
            <span className="font-bold text-[#8f4d00] truncate max-w-[80px] sm:max-w-[120px]">
              {currentTruck.name.split('(')[0]}
            </span>
            <ChevronRight className="w-3 h-3 text-[#71767b] shrink-0" />
            <span className="font-bold text-[#244c35] truncate max-w-[80px] sm:max-w-[100px] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45]"></span>
              {currentRider.shortName}
            </span>
          </div>

          <div className="flex items-center gap-1 text-[#71767b] group-hover:text-[#1a1a17] shrink-0 pl-1.5">
            <span className="text-[10px] hidden md:inline tabular-nums">级联拓扑</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-normal ${
                isMatrixOpen ? 'rotate-180 text-[#1a1a17]' : ''
              }`}
            />
          </div>
        </button>

        {/* Dropdown Popover */}
        {isMatrixOpen && (
          <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-[95vw] sm:w-[720px] md:w-[820px] lg:w-[940px] bg-white rounded-xl border border-[#e4e4df] shadow-2xl z-50 transition duration-normal p-3 sm:p-4 text-xs max-h-[85vh] overflow-y-auto">
            {/* Popover Top Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e4e4df] gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <SlidersHorizontal className="w-4 h-4 text-[#1a1a17]" />
                <span className="font-bold text-sm text-[#1a1a17]">
                  全域级联穿透矩阵 (4-Level Mesh Topology)
                </span>

                {/* Tab Switcher */}
                <div className="flex items-center bg-[#f0f0ed] p-0.5 rounded-md border border-[#e4e4df] text-[11px]">
                  <button
                    onClick={() => setMatrixTab('grid')}
                    className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                      matrixTab === 'grid'
                        ? 'bg-white text-[#1a1a17] shadow-2xs'
                        : 'text-[#71767b] hover:text-[#1a1a17]'
                    }`}
                  >
                    4-Level 穿透选择
                  </button>
                  <button
                    onClick={() => setMatrixTab('hierarchy')}
                    className={`px-2 py-0.5 rounded font-bold transition cursor-pointer flex items-center gap-1 ${
                      matrixTab === 'hierarchy'
                        ? 'bg-white text-[#174578] shadow-2xs'
                        : 'text-[#71767b] hover:text-[#174578]'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    全域层级用户与权限全景
                  </button>
                </div>
              </div>

              {/* Right: Anti-accidental Edit Lock & Search */}
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                {/* 钢笔透视链路切换胶囊 */}
                <button
                  onClick={() => {
                    const next = !isPenLinkEnabled;
                    setIsPenLinkEnabled(next);
                    showToast(
                      next ? '已开启钢笔透视链路 (动态贝塞尔)' : '已隐藏钢笔透视链路',
                      next ? '自动追踪当前所选节点并计算平滑穿透链路' : '已切换至纯卡片矩阵视角'
                    );
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border shadow-2xs ${
                    isPenLinkEnabled
                      ? 'bg-[#eef3fa] text-[#143c68] border-[#c9d8ec] ring-1 ring-[#adc4dd]'
                      : 'bg-[#fcfcfb] text-[#71767b] border-[#e4e4df] hover:text-[#1a1a17]'
                  }`}
                  title="点击切换是否渲染跨层级透视钢笔贝塞尔链路"
                >
                  <PenTool className={`w-3.5 h-3.5 ${isPenLinkEnabled ? 'text-[#1a4d88]' : 'text-[#71767b]'}`} />
                  <span>钢笔透视链路</span>
                  {isPenLinkEnabled && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1c5598] animate-pulse"></span>
                  )}
                </button>

                {/* 防误操作解锁/锁定按钮 */}
                <button
                  onClick={() => {
                    const next = !isEditUnlocked;
                    setIsEditUnlocked(next);
                    showToast(
                      next ? '已解锁名称编辑 (防误触保护已解除)' : '已锁定防误操作保护',
                      next
                        ? '现在可直接修改区域商圈、战区总监、餐车和单兵名称'
                        : '所有实体已恢复安全锁定保护，防止误操作'
                    );
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                    isEditUnlocked
                      ? 'bg-[#f7e9c9] text-[#6b3900] border border-[#dcbd7e] ring-2 ring-[#c99b3a]/50 animate-pulse'
                      : 'bg-[#fcfcfb] text-[#71767b] border border-[#e4e4df] hover:text-[#1a1a17] hover:bg-white'
                  }`}
                  title={isEditUnlocked ? '点击锁定以防止误操作' : '点击解锁以修改实体名称'}
                >
                  {isEditUnlocked ? (
                    <Unlock className="w-3.5 h-3.5 text-[#8f4d00]" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#71767b]" />
                  )}
                  <span className="whitespace-nowrap">{isEditUnlocked ? '🔓 编辑已解锁' : '🔒 实体保护已锁定'}</span>
                </button>

                {/* Reset Entity Names button if unlocked */}
                {isEditUnlocked && (
                  <button
                    onClick={() => {
                      if (window.confirm('确定要重置所有商圈、总监、餐车和单兵名称至默认初始值吗？')) {
                        onResetEntityNames();
                        showToast('已重置所有实体名称至系统默认基准');
                      }
                    }}
                    className="p-1 rounded-md border border-[#e4e4df] text-[#71767b] hover:text-[#a01616] hover:bg-[#fdf0ef] transition-colors cursor-pointer shrink-0"
                    title="重置所有实体名称"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Matrix Search */}
                <div className="relative w-40 sm:w-52 shrink-0">
                  <Search className="w-3.5 h-3.5 text-[#71767b] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="检索总监/餐车/单兵/商圈..."
                    value={matrixSearch}
                    onChange={(e) => setMatrixSearch(e.target.value)}
                    className="w-full pl-7 pr-6 py-1 text-xs rounded-md border border-[#e4e4df] bg-[#f7f6f3] focus:bg-white focus:outline-hidden focus:border-[#1a1a17]"
                  />
                  {matrixSearch && (
                    <button
                      onClick={() => setMatrixSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71767b] hover:text-[#1a1a17] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Content Body: Tab 1: 4-Column Grid OR Tab 2: Full Hierarchy View */}
            {matrixTab === 'hierarchy' ? (
              <div className="py-3">
                <CascadeHierarchyView
                  superAdmins={superAdmins}
                  masterControllers={masterControllers}
                  districts={districts}
                  directors={directors}
                  trucks={trucks}
                  riders={riders}
                  selectedDistrictId={selectedDistrictId}
                  selectedDirectorId={selectedDirectorId}
                  selectedTruckId={selectedTruckId}
                  selectedRiderId={selectedRiderId}
                  onSelectNode={(type, id) => {
                    if (type === 'district') setSelectedDistrictId(id);
                    if (type === 'director') setSelectedDirectorId(id);
                    if (type === 'truck') setSelectedTruckId(id);
                    if (type === 'rider') setSelectedRiderId(id);
                    showToast(`已选择实体并联动穿透`, `实体编号: ${id}`);
                  }}
                  isEditUnlocked={isEditUnlocked}
                  onOpenEditModal={onOpenEditModal}
                />
              </div>
            ) : (
              <>
                {/* 4-Column Cascade Grid with Relative Positioning & Perspective Link Canvas */}
                <div ref={gridContainerRef} className="relative py-3">
                  {/* ★ 增加透视效果的钢笔链接线条，自动被点击的节点自动计算链路并且正确绘制 */}
                  <CascadePerspectiveLinkCanvas
                    containerRef={gridContainerRef}
                    selectedDistrictId={selectedDistrictId}
                    selectedDirectorId={selectedDirectorId}
                    selectedTruckId={selectedTruckId}
                    selectedRiderId={selectedRiderId}
                    isEnabled={isPenLinkEnabled}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 relative z-10">
                    {/* Col 1: L1 区域商圈 */}
                    <div className="space-y-2 border-r-0 lg:border-r border-[#e4e4df]/60 pr-0 lg:pr-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#71767b]">
                        <span>01 区域商圈 (L1)</span>
                        <span className="tabular-nums text-[10px]">{filteredDistricts.length}</span>
                      </div>
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                        {filteredDistricts.map((d) => (
                          <div key={d.id} className="relative group">
                            <button
                              id={`cascade-col-node-${d.id}`}
                              onClick={() => {
                                setSelectedDistrictId(d.id);
                                showToast(`已切换商圈: ${d.name}`);
                              }}
                              onMouseEnter={() => setHoveredEntity({ type: 'district', item: d })}
                              className={`w-full p-2 rounded-lg text-left transition cursor-pointer flex items-center justify-between ${
                                selectedDistrictId === d.id
                                  ? 'bg-[#1a1a17] text-white shadow-md ring-2 ring-[#5A5854]/60 ring-offset-1'
                                  : 'bg-[#fcfcfb] hover:bg-[#f0f0ed] text-[#37352f]'
                              }`}
                            >
                              <div className="truncate pr-1">
                                <div className="font-bold text-xs truncate">{d.name}</div>
                                <div
                                  className={`text-[9.5px] tabular-nums ${
                                    selectedDistrictId === d.id ? 'text-[#a0a09a]' : 'text-[#71767b]'
                                  }`}
                                >
                                  {d.id}
                                </div>
                              </div>
                              <span
                                className={`text-[9px] px-1 py-0.2 rounded tabular-nums shrink-0 ${
                                  d.status === 'active'
                                    ? 'bg-[#dfe9dc] text-[#1f4230]'
                                    : 'bg-[#F6F6F4] text-[#71767b]'
                                }`}
                              >
                                {d.statusLabel}
                              </span>
                            </button>
                            {isEditUnlocked && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenEditModal('district', d.id, d.name);
                                }}
                                className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded bg-[#c26d00] text-white shadow-xs hover:bg-[#a85b00] transition cursor-pointer"
                                title="修改商圈名称"
                              >
                                <Edit3 className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Col 2: L2 指挥总监 */}
                    <div className="space-y-2 border-r-0 lg:border-r border-[#e4e4df]/60 pr-0 lg:pr-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#71767b]">
                        <span>02 指挥总监 (L2)</span>
                        <span className="tabular-nums text-[10px]">{filteredDirectors.length}</span>
                      </div>
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                        {filteredDirectors.map((dir) => {
                          const isSelected = selectedDirectorId === dir.id;
                          return (
                            <div key={dir.id} className="relative group">
                              <button
                                id={`cascade-col-node-${dir.id}`}
                                onClick={() => {
                                  setSelectedDirectorId(dir.id);
                                  showToast(`已穿透总监席: ${dir.name}`, `直管 ${dir.managedTruckIds.length} 辆移动餐车`);
                                }}
                                onMouseEnter={() => setHoveredEntity({ type: 'director', item: dir })}
                                className={`w-full p-2 rounded-lg text-left transition cursor-pointer flex items-center gap-2 ${
                                  isSelected
                                    ? 'bg-[#1a4d88] text-white shadow-md ring-2 ring-[#7f9fc4]/70 ring-offset-1'
                                    : 'bg-[#fcfcfb] hover:bg-[#f0f0ed] text-[#37352f]'
                                }`}
                              >
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                    isSelected
                                      ? 'bg-white text-[#174578]'
                                      : 'bg-[#dbe6f5] text-[#143c68]'
                                  }`}
                                >
                                  {dir.avatarChar}
                                </div>
                                <div className="truncate flex-1">
                                  <div className="font-bold text-xs truncate">{dir.name}</div>
                                  <div
                                    className={`text-[9.5px] truncate flex items-center justify-between ${
                                      isSelected ? 'text-[#dbe6f5]' : 'text-[#71767b]'
                                    }`}
                                  >
                                    <span>{dir.title}</span>
                                    <span className="tabular-nums text-[9px] opacity-90">
                                      管辖: {dir.managedTruckIds.length}车
                                    </span>
                                  </div>
                                </div>
                              </button>
                              {isEditUnlocked && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenEditModal('director', dir.id, dir.name, '总监职位', dir.jobTitle);
                                  }}
                                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded bg-[#c26d00] text-white shadow-xs hover:bg-[#a85b00] transition cursor-pointer"
                                  title="修改总监名称"
                                >
                                  <Edit3 className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Col 3: L3 移动餐车 */}
                    <div className="space-y-2 border-r-0 lg:border-r border-[#e4e4df]/60 pr-0 lg:pr-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#71767b]">
                        <span>03 移动餐车 (L3)</span>
                        <span className="tabular-nums text-[10px]">{filteredTrucks.length}</span>
                      </div>
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                        {filteredTrucks.map((truck) => {
                          const isSelected = selectedTruckId === truck.id;
                          const isUnderCurrentDirector = truck.directorId === selectedDirectorId;

                          return (
                            <div key={truck.id} className="relative group">
                              <button
                                id={`cascade-col-node-${truck.id}`}
                                onClick={() => {
                                  setSelectedTruckId(truck.id);
                                  showToast(`已锁定餐车: ${truck.name}`);
                                }}
                                onMouseEnter={() => setHoveredEntity({ type: 'truck', item: truck })}
                                className={`w-full p-2 rounded-lg text-left transition cursor-pointer flex items-center justify-between ${
                                  isSelected
                                    ? 'bg-[#a85b00] text-white shadow-md ring-2 ring-[#c99b3a]/70 ring-offset-1'
                                    : isUnderCurrentDirector
                                    ? 'bg-[#fdf6e3]/50 border border-[#ecd9a8]/80 hover:bg-[#f7e9c9]/50 text-[#37352f]'
                                    : 'bg-[#fcfcfb] hover:bg-[#f0f0ed] text-[#37352f]'
                                }`}
                              >
                                <div className="truncate pr-1">
                                  <div className="flex items-center gap-1">
                                    <div className="font-bold text-xs truncate">{truck.name}</div>
                                    {isUnderCurrentDirector && (
                                      <span className={`text-[8px] px-1 rounded font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-[#f7e9c9] text-[#7a4200]'}`}>
                                        直属
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className={`text-[9.5px] truncate ${
                                      isSelected ? 'text-[#f7e9c9]' : 'text-[#71767b]'
                                    }`}
                                  >
                                    {truck.chefName || truck.id} · {truck.tempCelsius}°C
                                  </div>
                                </div>
                                <span
                                  className={`text-[9px] px-1 py-0.2 rounded tabular-nums shrink-0 ${
                                    truck.statusType === 'overloaded'
                                      ? isSelected
                                        ? 'bg-[#751010] text-[#f7dcda]'
                                        : 'bg-[#f7dcda] text-[#751010]'
                                      : truck.statusType === 'idle'
                                      ? isSelected
                                        ? 'bg-[#1f4230] text-[#dfe9dc]'
                                        : 'bg-[#dfe9dc] text-[#1f4230]'
                                      : isSelected
                                      ? 'bg-[#143c68] text-[#dbe6f5]'
                                      : 'bg-[#eef3fa] text-[#143c68]'
                                  }`}
                                >
                                  {truck.queueCount}单
                                </span>
                              </button>
                              {isEditUnlocked && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenEditModal('truck', truck.id, truck.name, '车长主厨', truck.chefName);
                                  }}
                                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded bg-[#c26d00] text-white shadow-xs hover:bg-[#a85b00] transition cursor-pointer"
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

                    {/* Col 4: L4 基层单兵 */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#71767b]">
                        <span>04 基层单兵 (L4)</span>
                        <span className="tabular-nums text-[10px]">{filteredRiders.length}</span>
                      </div>
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                        {filteredRiders.map((rider) => {
                          const isSelected = selectedRiderId === rider.id;
                          return (
                            <div key={rider.id} className="relative group">
                              <button
                                id={`cascade-col-node-${rider.id}`}
                                onClick={() => {
                                  setSelectedRiderId(rider.id);
                                  showToast(`已聚焦单兵: ${rider.name}`);
                                }}
                                onMouseEnter={() => setHoveredEntity({ type: 'rider', item: rider })}
                                className={`w-full p-2 rounded-lg text-left transition cursor-pointer flex items-center justify-between ${
                                  isSelected
                                    ? 'bg-[#2b593f] text-white shadow-md ring-2 ring-[#7fae76]/70 ring-offset-1'
                                    : 'bg-[#fcfcfb] hover:bg-[#f0f0ed] text-[#37352f]'
                                }`}
                              >
                                <div className="truncate pr-1">
                                  <div className="font-bold text-xs truncate flex items-center gap-1">
                                    <span>{rider.name}</span>
                                  </div>
                                  <div
                                    className={`text-[9.5px] truncate ${
                                      isSelected ? 'text-[#dfe9dc]' : 'text-[#71767b]'
                                    }`}
                                  >
                                    {rider.role} · 完单: {rider.completedOrders}
                                  </div>
                                </div>
                                <span
                                  className={`text-[9px] px-1 py-0.2 rounded tabular-nums shrink-0 ${
                                    rider.status === 'locked'
                                      ? isSelected
                                        ? 'bg-[#1f4230] text-white'
                                        : 'bg-[#f7e9c9] text-[#6b3900]'
                                      : isSelected
                                      ? 'bg-[#1f4230] text-white'
                                      : 'bg-[#dfe9dc] text-[#1f4230]'
                                  }`}
                                >
                                  {rider.statusLabel}
                                </span>
                              </button>
                              {isEditUnlocked && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenEditModal('rider', rider.id, rider.name, '单兵职称', rider.jobPosition);
                                  }}
                                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded bg-[#c26d00] text-white shadow-xs hover:bg-[#a85b00] transition cursor-pointer"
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
                </div>

                {/* ★ 战区总监管辖餐车直属透视栏 (满足用户核心诉求：“我查询某个战区总监，我可以直观地看到战区总监下能管理的餐车有哪些”) */}
                <div className="mt-2.5 p-3 rounded-lg bg-[#fdf6e3]/40 border border-[#ecd9a8]/80 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#c26d00] animate-ping"></span>
                      <span className="font-bold text-[#5e3200]">
                        战区总监直辖餐车全景透视：【{currentDirector.name}】
                      </span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#f7e9c9] text-[#7a4200] font-bold">
                        共管辖 {managedTrucksByCurrentDirector.length} 辆移动餐车
                      </span>
                    </div>
                    <span className="text-[11px] text-[#71767b] hidden sm:inline">
                      点击卡片快速穿透至该餐车
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {managedTrucksByCurrentDirector.map((truck) => (
                      <div
                        key={truck.id}
                        onClick={() => {
                          setSelectedTruckId(truck.id);
                          showToast(`已直接穿透至总监管辖餐车: ${truck.name}`);
                        }}
                        className={`p-2 rounded-md border text-xs cursor-pointer transition flex items-center justify-between ${
                          selectedTruckId === truck.id
                            ? 'bg-[#a85b00] text-white border-[#8f4d00] shadow-xs'
                            : 'bg-white border-[#ecd9a8] hover:bg-[#fdf6e3]/80 text-[#37352f]'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold truncate text-xs">{truck.name}</div>
                          <div className="text-[10px] opacity-80 truncate">
                            车长: {truck.chefName || '已在席'} · 负载: {truck.queueCount}单
                          </div>
                        </div>
                        <span
                          className={`text-[9px] px-1 py-0.5 rounded tabular-nums shrink-0 ${
                            selectedTruckId === truck.id
                              ? 'bg-white/20 text-white'
                              : truck.statusType === 'overloaded'
                              ? 'bg-[#f7dcda] text-[#751010]'
                              : 'bg-[#dfe9dc] text-[#1f4230]'
                          }`}
                        >
                          {truck.tempCelsius}°C
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Embedded Active Inspection Panel */}
                <div className="mt-2.5 p-2.5 rounded-lg bg-[#fcfcfb] border border-[#e4e4df] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#1a1a17]">
                      {hoveredEntity ? (
                        hoveredEntity.type === 'district'
                          ? `商圈详情: ${hoveredEntity.item.name} (${hoveredEntity.item.id})`
                          : hoveredEntity.type === 'director'
                          ? `总监档案: ${hoveredEntity.item.name} · 管辖 ${hoveredEntity.item.managedTruckIds?.length || 0} 辆餐车`
                          : hoveredEntity.type === 'truck'
                          ? `餐车遥测: ${hoveredEntity.item.name} · 车长: ${hoveredEntity.item.chefName || '在席'} · 排队: ${hoveredEntity.item.queueCount}单`
                          : `单兵状态: ${hoveredEntity.item.name} · 终端: ${hoveredEntity.item.deviceIp}`
                      ) : (
                        `当前聚焦单兵: ${currentRider.name} · 设备: ${currentRider.deviceIp} · 今日完成: ${currentRider.completedOrders} 单`
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => {
                        setSelectedDistrictId('DIST-SUHE');
                        setSelectedDirectorId('DIR-ZHAO');
                        setSelectedTruckId('TRUCK-03');
                        setSelectedRiderId('RIDER-ZHOU');
                        showToast('已重置穿透路径至标准基准');
                      }}
                      className="px-2.5 py-1 rounded-md border border-[#d2d2cd] text-xs font-medium text-[#37352f] hover:bg-white cursor-pointer"
                    >
                      重设选择
                    </button>
                    <button
                      onClick={() => {
                        setIsMatrixOpen(false);
                        showToast(
                          '已锁定当前穿透视角',
                          `已穿透至 ${currentDistrict.name} > ${currentDirector.name} > ${currentTruck.name} > ${currentRider.name}`
                        );
                      }}
                      className="px-3 py-1 rounded-md bg-[#1a1a17] text-white text-xs font-bold hover:bg-black cursor-pointer"
                    >
                      锁定当前穿透视角
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right: L5 Auditor Chip + Reset Button */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#fcfcfb] border border-[#e4e4df] text-xs">
          <ShieldCheck className="w-3.5 h-3.5 text-[#2b593f]" />
          <span className="text-[#71767b]">审计席:</span>
          <span className="font-bold text-[#1a1a17]">{CURRENT_AUDITOR.name}</span>
          <span className="text-[9px] tabular-nums px-1 rounded bg-[#dbe6f5] text-[#2b3440] font-bold">
            SM4 双签
          </span>
        </div>

        <button
          onClick={() => {
            setSelectedDistrictId('DIST-SUHE');
            setSelectedDirectorId('DIR-ZHAO');
            setSelectedTruckId('TRUCK-03');
            setSelectedRiderId('RIDER-ZHOU');
            showToast('已重设穿透视角至初始苏河湾');
          }}
          className="p-1.5 rounded-lg border border-[#e4e4df] text-[#71767b] hover:text-[#1a1a17] hover:bg-[#f7f6f3] transition-colors cursor-pointer"
          title="重设视角"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
