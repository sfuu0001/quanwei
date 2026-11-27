import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Compass,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  FileCheck,
  Check,
  CheckCircle2,
  X,
  Clock,
  Plus,
  Radio,
  Sliders,
  Sparkles,
  Search,
  ChevronRight
} from 'lucide-react';
import {
  globalFranchiseGeofenceEngine,
  FRANCHISE_GEOFENCE_EVENT
} from '../../../utils/franchiseGeofenceEngine';
import {
  FranchiseGeofenceConfig,
  TemporaryDispatchPermit,
  GeofenceInspectionStatus,
  FranchiseTenantContext
} from '../../../types/franchise';

interface FranchiseGeofenceTabProps {
  context: FranchiseTenantContext;
  showToast: (msg: string) => void;
}

export const FranchiseGeofenceTab: React.FC<FranchiseGeofenceTabProps> = ({ context, showToast }) => {
  const [selectedFranchiseeId, setSelectedFranchiseeId] = useState<string>(
    context.isHqUser ? 'all' : context.currentFranchiseeId
  );
  const [configs, setConfigs] = useState<FranchiseGeofenceConfig[]>(() =>
    globalFranchiseGeofenceEngine.getConfigs()
  );
  const [permits, setPermits] = useState<TemporaryDispatchPermit[]>(() =>
    globalFranchiseGeofenceEngine.getPermits(
      selectedFranchiseeId === 'all' ? undefined : selectedFranchiseeId
    )
  );

  const [activeSubView, setActiveSubView] = useState<'status' | 'permits' | 'new_permit'>('status');

  // Simulated live inspection
  const [simulatedTruckId, setSimulatedTruckId] = useState<string>('truck-01');
  const [simulatedLat, setSimulatedLat] = useState<number>(31.2425);
  const [simulatedLng, setSimulatedLng] = useState<number>(121.4695);
  const [simulatedLocName, setSimulatedLocName] = useState<string>('静安大悦城摩天轮广场');

  const [inspectionResult, setInspectionResult] = useState<GeofenceInspectionStatus>(() =>
    globalFranchiseGeofenceEngine.inspectTruckLocation(
      simulatedTruckId,
      simulatedLat,
      simulatedLng,
      simulatedLocName
    )
  );

  // New Permit Form State
  const [permitTruckId, setPermitTruckId] = useState('truck-01');
  const [permitFranId, setPermitFranId] = useState('FRAN-SH-001');
  const [eventName, setEventName] = useState('2026 外滩潮玩电音节餐饮快闪专位');
  const [targetLocationName, setTargetLocationName] = useState('上海市黄浦区中山东一路外滩广场');
  const [targetLat, setTargetLat] = useState('31.2380');
  const [targetLng, setTargetLng] = useState('121.4920');
  const [allowedRadiusKm, setAllowedRadiusKm] = useState('1.5');
  const [startTime, setStartTime] = useState('2026-09-15 11:00');
  const [endTime, setEndTime] = useState('2026-09-17 22:00');
  const [reason, setReason] = useState('获得主办方特邀出展餐饮保供资格，已通过文旅与城管临时报备');
  const [estimatedRevenue, setEstimatedRevenue] = useState('35000');

  useEffect(() => {
    const handleUpdate = () => {
      setConfigs(globalFranchiseGeofenceEngine.getConfigs());
      setPermits(
        globalFranchiseGeofenceEngine.getPermits(
          selectedFranchiseeId === 'all' ? undefined : selectedFranchiseeId
        )
      );
    };

    window.addEventListener(FRANCHISE_GEOFENCE_EVENT, handleUpdate);
    return () => window.removeEventListener(FRANCHISE_GEOFENCE_EVENT, handleUpdate);
  }, [selectedFranchiseeId]);

  const handleRunInspection = () => {
    const result = globalFranchiseGeofenceEngine.inspectTruckLocation(
      simulatedTruckId,
      simulatedLat,
      simulatedLng,
      simulatedLocName
    );
    setInspectionResult(result);
    showToast(`餐车 ${simulatedTruckId} 电子围栏实时合规核查已完成`);
  };

  const handleReviewPermit = (permitId: string, approved: boolean) => {
    globalFranchiseGeofenceEngine.reviewPermit(
      permitId,
      approved,
      approved ? '材料齐全，特批跨区出摊' : '活动场地不具备保供资格，驳回',
      '总部营运总监 · 陆明远'
    );
    setPermits(
      globalFranchiseGeofenceEngine.getPermits(
        selectedFranchiseeId === 'all' ? undefined : selectedFranchiseeId
      )
    );
    showToast(approved ? '特批出摊申请已核准放行！' : '特批出摊申请已被驳回');
  };

  const handleSubmitPermit = (e: React.FormEvent) => {
    e.preventDefault();
    const franNames: Record<string, string> = {
      'FRAN-SH-001': '黑曜石流动餐车 · 静安卓越分部',
      'FRAN-SH-002': '黑曜石流动餐车 · 浦东潮玩特许部',
      'FRAN-SH-003': '黑曜石流动餐车 · 徐汇西岸艺术驿站'
    };

    globalFranchiseGeofenceEngine.submitTemporaryPermit({
      franchiseeId: permitFranId,
      franchiseeName: franNames[permitFranId] || '特许分舵',
      truckId: permitTruckId,
      eventName,
      targetLocationName,
      targetLat: parseFloat(targetLat) || 31.24,
      targetLng: parseFloat(targetLng) || 121.48,
      allowedRadiusKm: parseFloat(allowedRadiusKm) || 1.5,
      startTime,
      endTime,
      reason,
      estimatedRevenue: parseFloat(estimatedRevenue) || 0
    });

    setActiveSubView('permits');
    showToast('跨区出摊特批申请已上报总部运营中台，等待审核');
  };

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[#111827] text-white p-3.5 border border-[#37352F]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#1c5598]/20 text-[#7f9fc4] border border-[#7f9fc4]/30 flex items-center justify-center font-bold">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold tracking-tight">电子围栏营运合规与特批跨区出摊</h4>
              <span className="text-[10px] px-1.5 py-0.5 bg-[#7f9fc4]/20 text-[#adc4dd] tabular-nums">
                Geofence & Dispatch
              </span>
            </div>
            <p className="text-[11px] text-[#8a9096]">
              精准网格授权半径 · 越界违规即时拦截 · 音乐节/市集出摊联合报备
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubView('new_permit')}
            className="px-3 py-1.5 bg-[#1a4d88] hover:bg-[#174578] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>申请跨区特批出摊</span>
          </button>
        </div>
      </div>

      {/* 2. Sub Tabs */}
      <div className="flex border-b border-[#E2E2DF] text-xs font-semibold bg-[#FCFCFB]">
        <button
          type="button"
          onClick={() => setActiveSubView('status')}
          className={`py-2 px-4 border-b-2 cursor-pointer transition-colors ${
            activeSubView === 'status'
              ? 'border-[#1a4d88] bg-white text-[#113258]'
              : 'border-transparent text-[#71767B] hover:bg-[#F6F6F4]'
          }`}
        >
          餐车围栏监控与实时合规核验
        </button>
        <button
          type="button"
          onClick={() => setActiveSubView('permits')}
          className={`py-2 px-4 border-b-2 cursor-pointer transition-colors ${
            activeSubView === 'permits'
              ? 'border-[#1a4d88] bg-white text-[#113258]'
              : 'border-transparent text-[#71767B] hover:bg-[#F6F6F4]'
          }`}
        >
          临时出摊特批报备单 ({permits.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubView('new_permit')}
          className={`py-2 px-4 border-b-2 cursor-pointer transition-colors ${
            activeSubView === 'new_permit'
              ? 'border-[#1a4d88] bg-white text-[#113258]'
              : 'border-transparent text-[#71767B] hover:bg-[#F6F6F4]'
          }`}
        >
          填写报备申请
        </button>
      </div>

      {/* SUBVIEW 1: Live Simulation & Status */}
      {activeSubView === 'status' && (
        <div className="space-y-4">
          {/* Quick Inspection Simulator Box */}
          <div className="bg-white border border-[#E2E2DF] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#F6F6F4] pb-2">
              <h5 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-[#1a4d88]" />
                <span>实时车载 GPS 经纬度合规核验器</span>
              </h5>
              <button
                type="button"
                onClick={handleRunInspection}
                className="px-3 py-1 bg-[#111827] text-white text-xs font-bold hover:bg-[#37352F] cursor-pointer"
              >
                执行围栏比对
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="text-[#8A9096] block">核查餐车编号:</label>
                <select
                  value={simulatedTruckId}
                  onChange={(e) => setSimulatedTruckId(e.target.value)}
                  className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB]"
                >
                  <option value="truck-01">truck-01 (静安卓越部)</option>
                  <option value="truck-02">truck-02 (静安卓越部)</option>
                  <option value="truck-03">truck-03 (浦东潮玩部)</option>
                  <option value="truck-04">truck-04 (徐汇西岸部)</option>
                </select>
              </div>

              <div>
                <label className="text-[#8A9096] block">停靠点位名称:</label>
                <input
                  type="text"
                  value={simulatedLocName}
                  onChange={(e) => setSimulatedLocName(e.target.value)}
                  className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB]"
                />
              </div>

              <div>
                <label className="text-[#8A9096] block">GPS 纬度 (Lat):</label>
                <input
                  type="number"
                  step="0.0001"
                  value={simulatedLat}
                  onChange={(e) => setSimulatedLat(parseFloat(e.target.value) || 0)}
                  className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] tabular-nums"
                />
              </div>

              <div>
                <label className="text-[#8A9096] block">GPS 经度 (Lng):</label>
                <input
                  type="number"
                  step="0.0001"
                  value={simulatedLng}
                  onChange={(e) => setSimulatedLng(parseFloat(e.target.value) || 0)}
                  className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] tabular-nums"
                />
              </div>
            </div>

            {/* Inspection Outcome Alert */}
            <div
              className={`p-3 border flex items-start gap-3 ${
                inspectionResult.complianceStatus === 'in_bounds'
                  ? 'bg-[#edf3ec] border-[#c4dcbc] text-[#1a3b29]'
                  : inspectionResult.complianceStatus === 'temporary_permitted'
                  ? 'bg-[#eef3fa] border-[#c9d8ec] text-[#113258]'
                  : 'bg-[#fdf0ef] border-[#f0c9c6] text-[#66100d]'
              }`}
            >
              <div className="mt-0.5">
                {inspectionResult.complianceStatus === 'in_bounds' ? (
                  <ShieldCheck className="w-5 h-5 text-[#2b593f]" />
                ) : inspectionResult.complianceStatus === 'temporary_permitted' ? (
                  <FileCheck className="w-5 h-5 text-[#1a4d88]" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-[#a01616]" />
                )}
              </div>
              <div className="text-xs space-y-0.5">
                <div className="flex items-center gap-2">
                  <strong className="text-sm">
                    {inspectionResult.complianceStatus === 'in_bounds'
                      ? '在网格内合规营运'
                      : inspectionResult.complianceStatus === 'temporary_permitted'
                      ? '跨区出摊特批有效 (特许合法)'
                      : '疑似越界脱网经营！触碰电子围栏告警'}
                  </strong>
                  <span className="text-[10px] tabular-nums px-1.5 py-0.2 bg-white/80 font-bold">
                    距网格中心 {inspectionResult.distanceToCenterKm} km
                  </span>
                </div>
                <p>
                  当前位置: <strong>{inspectionResult.currentLocationName}</strong> | 归属网格:{' '}
                  {inspectionResult.targetTerritoryName}
                </p>
                {inspectionResult.activePermitName && (
                  <p className="font-semibold text-[#174578]">
                    生效特批令: {inspectionResult.activePermitName}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Grid Authorized Configs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {configs.map((cfg) => (
              <div key={cfg.franchiseeId} className="bg-white border border-[#E2E2DF] p-3.5 space-y-2">
                <div className="flex items-center justify-between border-b border-[#F6F6F4] pb-2">
                  <span className="font-bold text-xs text-[#111827]">{cfg.franchiseeName}</span>
                  <span className="text-[10px] px-2 py-0.5 bg-[#eef3fa] text-[#174578] tabular-nums font-bold">
                    半径 {cfg.radiusKm} km
                  </span>
                </div>
                <div className="text-xs space-y-1 text-[#71767B]">
                  <p className="font-semibold text-[#37352F]">{cfg.authorizedTerritoryName}</p>
                  <p className="text-[11px] text-[#8A9096]">
                    授权车牌: <span className="tabular-nums text-[#174578]">{cfg.assignedTruckIds.join(', ')}</span>
                  </p>
                  <p className="text-[11px] text-[#8A9096]">
                    中心坐标: <span className="tabular-nums">{cfg.centerLat}, {cfg.centerLng}</span>
                  </p>
                </div>
                <div className="pt-2 border-t border-[#F6F6F4] space-y-1">
                  <span className="text-[10px] text-[#8a9096] font-medium block">准入核心点位:</span>
                  {cfg.allowedGridPoints.map((pt, i) => (
                    <div key={i} className="flex items-center justify-between text-[11px] text-[#5A5854]">
                      <span>• {pt.name}</span>
                      <span className="text-[9px] px-1 bg-[#F6F6F4] text-[#71767B]">{pt.tag}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBVIEW 2: Temporary Permits List */}
      {activeSubView === 'permits' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3">
            {permits.map((p) => (
              <div key={p.id} className="bg-white border border-[#E2E2DF] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F6F6F4] pb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-sm text-[#111827]">{p.eventName}</h4>
                      <span className="text-xs px-2 py-0.5 bg-[#eef3fa] text-[#174578] tabular-nums font-semibold">
                        {p.truckId}
                      </span>
                    </div>
                    <p className="text-xs text-[#8A9096] mt-0.5">
                      报备加盟商: {p.franchiseeName} · 单号: <span className="tabular-nums">{p.id}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {p.status === 'approved' && (
                      <span className="px-2.5 py-1 bg-[#dfe9dc] text-[#1f4230] text-xs font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2b593f]" />
                        已审批通过
                      </span>
                    )}
                    {p.status === 'pending' && (
                      <span className="px-2.5 py-1 bg-[#f7e9c9] text-[#7a4200] text-xs font-bold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#a85b00]" />
                        等待总部审核
                      </span>
                    )}
                    {p.status === 'rejected' && (
                      <span className="px-2.5 py-1 bg-[#f7dcda] text-[#751010] text-xs font-bold flex items-center gap-1">
                        <X className="w-3.5 h-3.5 text-[#a01616]" />
                        已驳回
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-[#FCFCFB] p-2.5">
                  <div>
                    <span className="text-[#8a9096] block text-[10px]">出摊目标地址:</span>
                    <strong className="text-[#37352F]">{p.targetLocationName}</strong>
                  </div>
                  <div>
                    <span className="text-[#8a9096] block text-[10px]">特批营运时间窗:</span>
                    <strong className="text-[#37352F]">{p.startTime} 至 {p.endTime}</strong>
                  </div>
                  <div>
                    <span className="text-[#8a9096] block text-[10px]">预估出摊营业额:</span>
                    <strong className="text-[#244c35] tabular-nums font-black">¥{p.estimatedRevenue.toLocaleString()}</strong>
                  </div>
                </div>

                <div className="text-xs text-[#71767B]">
                  <span>申请理由: </span>
                  <span>{p.reason}</span>
                </div>

                {p.reviewNote && (
                  <p className="text-xs text-[#174578] bg-[#eef3fa] p-2 border border-[#dbe6f5] font-medium">
                    审批意见: {p.reviewNote} ({p.reviewedBy} · {p.reviewedAt})
                  </p>
                )}

                {context.isHqUser && p.status === 'pending' && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F6F6F4]">
                    <button
                      type="button"
                      onClick={() => handleReviewPermit(p.id, false)}
                      className="px-3 py-1.5 bg-[#fdf0ef] text-[#881313] text-xs cursor-pointer border border-[#f0c9c6]"
                    >
                      驳回申请
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewPermit(p.id, true)}
                      className="px-3 py-1.5 bg-[#2b593f] hover:bg-[#244c35] text-white font-bold text-xs cursor-pointer shadow-xs"
                    >
                      核准特批出摊
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBVIEW 3: New Permit Form */}
      {activeSubView === 'new_permit' && (
        <form onSubmit={handleSubmitPermit} className="bg-white border border-[#E2E2DF] p-4 space-y-3 text-xs">
          <h4 className="font-bold text-sm text-[#111827] border-b border-[#E2E2DF] pb-2">
            提交跨区出摊 / 临时快闪活动特批报备单
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[#71767B] font-medium block">申报特许分舵:</label>
              <select
                value={permitFranId}
                onChange={(e) => setPermitFranId(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB]"
              >
                <option value="FRAN-SH-001">静安卓越分部 (FRAN-SH-001)</option>
                <option value="FRAN-SH-002">浦东潮玩特许部 (FRAN-SH-002)</option>
                <option value="FRAN-SH-003">徐汇西岸艺术驿站 (FRAN-SH-003)</option>
              </select>
            </div>

            <div>
              <label className="text-[#71767B] font-medium block">拟派流动餐车:</label>
              <input
                type="text"
                value={permitTruckId}
                onChange={(e) => setPermitTruckId(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] tabular-nums"
              />
            </div>

            <div>
              <label className="text-[#71767B] font-medium block">活动 / 赛事名称:</label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[#71767B] font-medium block">目标场地详细地址:</label>
              <input
                type="text"
                value={targetLocationName}
                onChange={(e) => setTargetLocationName(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB]"
              />
            </div>

            <div>
              <label className="text-[#71767B] font-medium block">特批活动开始时间:</label>
              <input
                type="text"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] tabular-nums"
              />
            </div>

            <div>
              <label className="text-[#71767B] font-medium block">特批活动结束时间:</label>
              <input
                type="text"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[#71767B] font-medium block">特批允许活动半径 (km):</label>
              <input
                type="number"
                step="0.1"
                value={allowedRadiusKm}
                onChange={(e) => setAllowedRadiusKm(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] tabular-nums"
              />
            </div>

            <div>
              <label className="text-[#71767B] font-medium block">预估营业额 (元):</label>
              <input
                type="number"
                value={estimatedRevenue}
                onChange={(e) => setEstimatedRevenue(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB] tabular-nums"
              />
            </div>

            <div>
              <label className="text-[#71767B] font-medium block">报备事由说明:</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full mt-1 p-2 bg-[#FCFCFB] border border-[#D3D1CB]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E2DF]">
            <button
              type="button"
              onClick={() => setActiveSubView('permits')}
              className="px-4 py-2 bg-[#F6F6F4] text-[#5A5854] text-xs cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#1a4d88] hover:bg-[#174578] text-white font-bold text-xs cursor-pointer shadow-xs"
            >
              确认提交报备
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
