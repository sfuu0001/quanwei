import React, { useState } from 'react';
import { Order } from '../types/radar';

interface ArbitrationWorkshopProps {
  selectedOrder: Order;
  onExecuteRuling: (
    rulingType: 'redispatch' | 'apology_coupon' | 'instant_refund' | 'reject_lock',
    order: Order,
    extras?: { bountyAmount?: number; rejectReason?: string }
  ) => void;
  onHideWorkshop?: () => void;
}

export const ArbitrationWorkshop: React.FC<ArbitrationWorkshopProps> = ({
  selectedOrder,
  onExecuteRuling,
  onHideWorkshop,
}) => {
  const [selectedEvidenceTab, setSelectedEvidenceTab] = useState<'all' | 'ledger' | 'gps' | 'temp'>('all');
  const [lastExecutedRuling, setLastExecutedRuling] = useState<string | null>(null);
  const [isBodyFolded, setIsBodyFolded] = useState(false);
  const [isGpsStowed, setIsGpsStowed] = useState(false);
  const [isTempStowed, setIsTempStowed] = useState(false);
  const [bountyAmount, setBountyAmount] = useState<number>(3.0);
  const [rejectReason, setRejectReason] = useState<string>(
    '证据链完整，顾客诉求与事实不符，仲裁驳回并固化存证'
  );

  // Build smooth SVG wave path from temperature historyBars
  const tempBars = selectedOrder.temperature.historyBars;
  const tempPoints = tempBars.map((val, i) => {
    const x = (i / Math.max(1, tempBars.length - 1)) * 360 + 20;
    const y = 52 - ((val - 15) / 75) * 36;
    return { x, y: Math.max(10, Math.min(54, y)), val };
  });
  const tempWavePath = tempPoints.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx1 = prev.x + (pt.x - prev.x) * 0.45;
    const cy1 = prev.y;
    const cx2 = prev.x + (pt.x - prev.x) * 0.55;
    const cy2 = pt.y;
    return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${pt.x} ${pt.y}`;
  }, '');
  const tempAreaPath = `${tempWavePath} L ${tempPoints[tempPoints.length - 1].x} 64 L ${tempPoints[0].x} 64 Z`;

  const handleRulingClick = (
    type: 'redispatch' | 'apology_coupon' | 'instant_refund' | 'reject_lock',
    name: string
  ) => {
    setLastExecutedRuling(name);
    const extras =
      type === 'redispatch'
        ? { bountyAmount }
        : type === 'reject_lock'
        ? { rejectReason }
        : undefined;
    onExecuteRuling(type, selectedOrder, extras);
    setTimeout(() => {
      setLastExecutedRuling(null);
    }, 4000);
  };

  const evidenceTabs: { id: 'all' | 'ledger' | 'gps' | 'temp'; label: string; icon: string }[] = [
    { id: 'all', label: '全量存证', icon: 'layers' },
    { id: 'ledger', label: '01. 时间戳', icon: 'conversion_path' },
    { id: 'gps', label: '02. 轨迹遥测', icon: 'Share_location' },
    { id: 'temp', label: '03. 温控锁鲜', icon: 'device_thermostat' },
  ];

  const getStepFlowIcon = (event: string, isBreach?: boolean, delta?: string, idx?: number) => {
    if (isBreach || (delta && (delta.includes('异常') || delta.includes('WARN')))) {
      return 'warning';
    }
    if (event.includes('下单') || event.includes('支付') || event.includes('付款') || event.includes('点单') || idx === 0) {
      return 'receipt_long';
    }
    if (event.includes('KDS') || event.includes('出票') || event.includes('厨') || event.includes('烤') || event.includes('出品')) {
      return 'skillet';
    }
    if (event.includes('骑手') || event.includes('取餐') || event.includes('配送') || event.includes('绕行') || event.includes('转单')) {
      return 'two_wheeler';
    }
    if (event.includes('柜') || event.includes('门磁')) {
      return 'lock_clock';
    }
    return 'task_alt';
  };

  return (
    <aside className="glass-card rounded-[6px] flex flex-col sticky top-20 overflow-hidden">
      {/* Workshop Header (Frosted Glass) */}
      <div className="px-4 py-3 bg-white/70 backdrop-blur-xl border-b border-[#e2e8f0]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-bold text-[14px] text-[#0f172a] whitespace-nowrap">
            即时仲裁决策工坊
          </h2>
          <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
          <span className="text-[12px] text-[#64748b] font-mono tabular-nums truncate">
            证据链实时核验
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-[#dc2626] font-semibold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#dc2626]"></span>
            仲裁在线
          </span>
          <button
            type="button"
            onClick={() => setIsBodyFolded(!isBodyFolded)}
            className="h-6 px-2 rounded-[3.5px] bg-white/75 backdrop-blur-md border border-[#cbd5e1]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] text-[11px] leading-none font-mono tabular-nums text-[#475569] hover:text-[#006494] hover:bg-white inline-flex items-center gap-1 cursor-pointer transition"
            title={isBodyFolded ? '展开存证详情' : '折叠存证详情'}
          >
            <span className="material-symbols-outlined">
              {isBodyFolded ? 'unfold_more' : 'unfold_less'}
            </span>
            <span className="leading-none">{isBodyFolded ? '展开存证' : '收起存证'}</span>
          </button>
          {onHideWorkshop && (
            <button
              type="button"
              onClick={onHideWorkshop}
              className="h-6 px-2 rounded-[3.5px] bg-white/75 backdrop-blur-md border border-[#cbd5e1]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] text-[11px] leading-none font-mono tabular-nums text-[#475569] hover:text-[#006494] hover:bg-white inline-flex items-center gap-1 cursor-pointer transition"
              title="收纳隐藏即时仲裁决策工坊"
            >
              <span className="material-symbols-outlined text-[#006494]">
                right_panel_close
              </span>
              <span className="leading-none">收纳隐藏</span>
            </button>
          )}
        </div>
      </div>

      {/* Target Context & Interactive Evidence Filter Bar (Frosted Glass) */}
      <div className="px-4 py-2.5 bg-[#ffffff] border-b border-[#e2e8f0]/85 flex flex-col gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
        <div className="flex items-center justify-between text-[12px] font-mono tabular-nums">
          <div className="flex items-center gap-2">
            <span className="text-[#64748b]">当前锁定运单:</span>
            <strong className="text-[#0f172a] text-[14px] font-bold">
              {selectedOrder.id}
            </strong>
            <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
            <span className="text-[#475569]">{selectedOrder.typeLabel}</span>
          </div>
          <span
            className={`font-semibold text-[12px] leading-none inline-flex items-center gap-1 ${
              selectedOrder.slaRiskLevel === 'HIGH' || selectedOrder.slaRiskLevel === 'CRIT'
                ? 'text-[#dc2626]'
                : 'text-[#006494]'
            }`}
          >
            <span className="material-symbols-outlined">
              {selectedOrder.slaRiskLevel === 'HIGH' || selectedOrder.slaRiskLevel === 'CRIT'
                ? 'sync_problem'
                : 'published_with_changes'}
            </span>
            <span className="leading-none">{selectedOrder.arbitrationState}</span>
          </span>
        </div>

        {/* Interactive Evidence Tabs (Frosted Glass Tab Strip) */}
        {!isBodyFolded && (
          <div
            role="tablist"
            className="flex items-center justify-start gap-1 bg-[#ffffff] px-1 pt-1 border border-[#e2e8f0]/80 rounded-[5px] overflow-x-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
          >
            {evidenceTabs.map((tab) => {
              const isSelected = selectedEvidenceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isSelected}
                  type="button"
                  onClick={() => setSelectedEvidenceTab(tab.id)}
                  className={`w-fit shrink-0 px-2.5 py-1.5 text-[11.5px] leading-none cursor-pointer transition whitespace-nowrap inline-flex items-center justify-start text-left gap-1 border-b-2 rounded-t-[3.5px] ${
                    isSelected
                      ? 'bg-white/90 backdrop-blur-md text-[#006494] font-semibold border-[#006494] shadow-2xs'
                      : 'border-transparent text-[#475569] hover:text-[#0f172a] hover:bg-white/60'
                  }`}
                >
                  <span className="material-symbols-outlined">
                    {tab.icon.toLowerCase()}
                  </span>
                  <span className="leading-none text-left">{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Evidence Chains & Interactive Inspector */}
      <div className="p-4 flex flex-col gap-4 overflow-y-auto max-h-[620px] bg-white/40 backdrop-blur-md">
        {!isBodyFolded && (
          <>
            {/* Evidence 1: 全流程时间戳存证链 */}
            {(selectedEvidenceTab === 'all' || selectedEvidenceTab === 'ledger') && (
              <div className="flex flex-col gap-2 p-3 rounded-[6px] bg-white/65 backdrop-blur-xl border border-[#e2e8f0]/85 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03),inset_0_1px_0_rgba(255,255,255,0.95)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] leading-none font-semibold text-[#0f172a] inline-flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[#006494]">
                      conversion_path
                    </span>
                    <span className="leading-none">01. 全流程时间戳存证链</span>
                  </h3>
                  <span className="text-[11px] leading-none font-mono tabular-nums text-[#64748b] inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[#16a34a]">
                      verified_user
                    </span>
                    <span className="leading-none">CRC32 校验通过</span>
                  </span>
                </div>

                <div className="flex flex-col divide-y divide-[#e2e8f0]/60 bg-white/55 backdrop-blur-md rounded-[4px] px-2.5 py-0.5 border border-white/80 font-mono tabular-nums text-[11.5px] relative">
                  {selectedOrder.timestamps.map((t, idx) => {
                    const iconName = getStepFlowIcon(t.event, t.isBreach, t.delta, idx);
                    const isWarnOrBreach =
                      t.isBreach || t.delta.includes('异常') || t.delta.includes('WARN');
                    return (
                      <div
                        key={idx}
                        className={`flex items-center justify-between py-1.5 ${
                          t.isBreach
                            ? 'text-[#dc2626] font-semibold'
                            : 'text-[#334155]'
                        }`}
                      >
                        <div className="inline-flex items-center gap-1.5 min-w-0 pr-2 text-[11.5px] leading-none">
                          <span
                            className={`w-4 h-4 rounded-full border text-[10px] inline-flex items-center justify-center shrink-0 shadow-2xs ${
                              isWarnOrBreach
                                ? 'bg-[#fef2f2] border-[#fecaca] text-[#dc2626]'
                                : 'bg-white border-[#d1d5db] text-[#006494]'
                            }`}
                          >
                            <span className="material-symbols-outlined">
                              {iconName}
                            </span>
                          </span>
                          <span className="truncate leading-none">
                            [{t.time}] {t.event}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-[11.5px] leading-none ${
                            t.isBreach
                              ? 'text-[#dc2626] font-bold'
                              : 'text-[#006494] font-semibold'
                          }`}
                        >
                          <span className="material-symbols-outlined">
                            {isWarnOrBreach ? 'error' : 'check_circle'}
                          </span>
                          <span className="leading-none">{t.delta}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Evidence 2: 骑手高频轨迹与时速遥测 (Wave Aesthetic + Animated Mask + Stowable) */}
            {(selectedEvidenceTab === 'all' || selectedEvidenceTab === 'gps') && (
              <div className="flex flex-col gap-2 p-3 rounded-[6px] bg-white/65 backdrop-blur-xl border border-[#e2e8f0]/85 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03),inset_0_1px_0_rgba(255,255,255,0.95)]">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setIsGpsStowed(!isGpsStowed)}
                    className="inline-flex items-center gap-1.5 text-left cursor-pointer group"
                  >
                    <h3 className="text-[13px] leading-none font-semibold text-[#0f172a] group-hover:text-[#006494] transition-colors inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[#006494]">
                        share_location
                      </span>
                      <span className="leading-none">02. 骑手高频轨迹与时速遥测</span>
                    </h3>
                    <span className="h-5 px-1.5 rounded-full bg-white/80 backdrop-blur-md border border-[#cbd5e1]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] text-[10px] leading-none font-mono tabular-nums text-[#475569] inline-flex items-center gap-0.5">
                      <span className="material-symbols-outlined text-[#006494]">
                        {isGpsStowed ? 'unfold_more' : 'unfold_less'}
                      </span>
                      <span className="leading-none">{isGpsStowed ? '展开' : '收纳'}</span>
                    </span>
                  </button>
                  <span className="text-[11px] font-mono tabular-nums text-[#006494] font-semibold">
                    {selectedOrder.trajectory.statusText}
                  </span>
                </div>

                {isGpsStowed ? (
                  /* Stowed Compact Wave-Masked Bar */
                  <div
                    onClick={() => setIsGpsStowed(false)}
                    className="wave-mask-shimmer relative h-10 bg-white/75 backdrop-blur-md border border-[#e2e8f0] rounded-[6px] px-3 flex items-center justify-between cursor-pointer hover:border-[#006494]/50 transition overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
                  >
                    <svg
                      className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
                      viewBox="0 0 400 40"
                      preserveAspectRatio="none"
                    >
                      <path
                        d="M0,26 C70,10 130,36 200,20 C270,4 330,32 400,16 L400,40 L0,40 Z"
                        fill="url(#stowedGpsGrad)"
                      />
                      <defs>
                        <linearGradient id="stowedGpsGrad" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#006494" stopOpacity="0.22" />
                          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.35" />
                          <stop offset="100%" stopColor="#dc2626" stopOpacity="0.18" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <div className="relative z-10 inline-flex items-center gap-1.5 text-[11.5px] leading-none font-mono tabular-nums min-w-0">
                      <span className="material-symbols-outlined text-[#006494] shrink-0">
                        storefront
                      </span>
                      <span className="text-[#475569] truncate inline-flex items-center gap-1 leading-none">
                        <span className="leading-none">{selectedOrder.trajectory.startPoint}</span>
                        <span className="material-symbols-outlined text-[#94a3b8]">
                          arrow_forward
                        </span>
                        <strong
                          className={`inline-flex items-center gap-0.5 leading-none ${
                            selectedOrder.trajectory.stallDuration.includes('违规')
                              ? 'text-[#dc2626]'
                              : 'text-[#006494]'
                          }`}
                        >
                          <span className="material-symbols-outlined">
                            {selectedOrder.trajectory.stallDuration.includes('违规')
                              ? 'warning'
                              : 'two_wheeler'}
                          </span>
                          <span className="leading-none">{selectedOrder.trajectory.currentPoint}</span>
                        </strong>
                        <span className="material-symbols-outlined text-[#94a3b8]">
                          arrow_forward
                        </span>
                        <span className="inline-flex items-center gap-0.5 leading-none">
                          <span className="material-symbols-outlined text-[#006494]">
                            flag
                          </span>
                          <span className="leading-none">{selectedOrder.trajectory.destination}</span>
                        </span>
                      </span>
                    </div>
                    <div className="relative z-10 flex items-center gap-2 shrink-0 ml-2 font-mono tabular-nums text-[11px]">
                      <span
                        className={`font-semibold ${
                          selectedOrder.trajectory.stallDuration.includes('违规')
                            ? 'text-[#dc2626]'
                            : 'text-[#006494]'
                        }`}
                      >
                        {selectedOrder.trajectory.stallDuration}
                      </span>
                      <span className="text-[#006494] text-[10.5px] underline">展开波形</span>
                    </div>
                  </div>
                ) : (
                  /* Expanded Wave Aesthetic Trajectory Visualization with Animated Mask */
                  <div className="bg-white/60 backdrop-blur-md border border-[#e2e8f0]/85 rounded-[6px] p-3 flex flex-col gap-2.5 relative overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <div className="wave-mask-shimmer h-20 bg-white/80 backdrop-blur-md rounded-[5px] relative overflow-hidden flex items-center justify-between px-6 border border-[#e5e7eb]/90">
                      {/* Multi-layer SVG Wave + Animated Sweeping Mask */}
                      <svg
                        className="absolute inset-0 w-full h-full pointer-events-none"
                        viewBox="0 0 400 80"
                        preserveAspectRatio="none"
                      >
                        <defs>
                          <linearGradient id="trajWaveFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#006494" stopOpacity="0.18" />
                            <stop offset="100%" stopColor="#006494" stopOpacity="0.01" />
                          </linearGradient>
                          <linearGradient id="trajActiveStroke" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#006494" />
                            <stop offset="65%" stopColor="#0284c7" />
                            <stop
                              offset="100%"
                              stopColor={
                                selectedOrder.trajectory.stallDuration.includes('违规')
                                  ? '#dc2626'
                                  : '#006494'
                              }
                            />
                          </linearGradient>
                          <linearGradient id="trajSweepMaskGrad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="white" stopOpacity="0.15" />
                            <stop offset="50%" stopColor="white" stopOpacity="1" />
                            <stop offset="100%" stopColor="white" stopOpacity="0.15" />
                          </linearGradient>
                          <mask id="trajAnimatedMask">
                            <rect x="-400" y="0" width="800" height="80" fill="url(#trajSweepMaskGrad)">
                              <animateTransform
                                attributeName="transform"
                                type="translate"
                                from="-200 0"
                                to="200 0"
                                dur="3.4s"
                                repeatCount="indefinite"
                              />
                            </rect>
                          </mask>
                        </defs>

                        {/* Ambient secondary harmonic wave */}
                        <path
                          className="wave-drift-slow"
                          d="M -20 48 C 50 22, 120 66, 200 38 C 280 12, 350 58, 420 34 L 420 80 L -20 80 Z"
                          fill="url(#trajWaveFill)"
                        />

                        {/* Full baseline wave track (pending segment to destination) */}
                        <path
                          d="M 42 42 C 95 18, 145 58, 200 36 C 255 14, 305 56, 358 38"
                          fill="none"
                          stroke="#cbd5e1"
                          strokeWidth="2.2"
                          strokeDasharray="4 3"
                        />

                        {/* Active completed wave track */}
                        <path
                          d="M 42 42 C 95 18, 145 58, 200 36"
                          fill="none"
                          stroke="url(#trajActiveStroke)"
                          strokeWidth="3"
                          strokeLinecap="round"
                        />

                        {/* Animated Mask Highlight Wave Overlay */}
                        <path
                          d="M 42 42 C 95 18, 145 58, 200 36 C 255 14, 305 56, 358 38"
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          mask="url(#trajAnimatedMask)"
                        />
                      </svg>

                      {/* Bottom soft frosted gradient mask */}
                      <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white/90 to-transparent pointer-events-none"></div>

                      {/* Start node */}
                      <div className="relative z-10 flex flex-col items-center">
                        <span className="w-4 h-4 rounded-full bg-[#006494] border border-white shadow-xs text-[10px] inline-flex items-center justify-center text-white">
                          <span className="material-symbols-outlined">
                            storefront
                          </span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-[#64748b] mt-1 whitespace-nowrap bg-white/85 px-1 rounded">
                          {selectedOrder.trajectory.startPoint}
                        </span>
                      </div>

                      {/* Stall/Current node */}
                      <div className="relative z-10 flex flex-col items-center mx-auto -mt-1">
                        <div className="relative flex items-center justify-center">
                          <span
                            className={`absolute w-5 h-5 rounded-full animate-ping opacity-35 ${
                              selectedOrder.trajectory.stallDuration.includes('违规')
                                ? 'bg-[#dc2626]'
                                : 'bg-[#006494]'
                            }`}
                          ></span>
                          <span
                            className={`relative w-4 h-4 rounded-full border border-white text-[10px] inline-flex items-center justify-center text-white shadow-xs ${
                              selectedOrder.trajectory.stallDuration.includes('违规')
                                ? 'bg-[#dc2626]'
                                : 'bg-[#006494]'
                            }`}
                          >
                            <span className="material-symbols-outlined">
                              {selectedOrder.trajectory.stallDuration.includes('违规')
                                ? 'priority_high'
                                : 'two_wheeler'}
                            </span>
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-mono tabular-nums font-semibold mt-1 whitespace-nowrap bg-white/90 px-1.5 rounded ${
                            selectedOrder.trajectory.stallDuration.includes('违规')
                              ? 'text-[#dc2626]'
                              : 'text-[#006494]'
                          }`}
                        >
                          {selectedOrder.trajectory.currentPoint}
                        </span>
                      </div>

                      {/* Dest node */}
                      <div className="relative z-10 flex flex-col items-center">
                        <span className="w-4 h-4 rounded-full bg-white border border-[#006494] shadow-xs text-[10px] inline-flex items-center justify-center text-[#006494]">
                          <span className="material-symbols-outlined">
                            location_on
                          </span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-[#64748b] mt-1 whitespace-nowrap bg-white/85 px-1 rounded">
                          {selectedOrder.trajectory.destination}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums text-[#475569]">
                      <span>
                        坐标: {selectedOrder.trajectory.lat}°N, {selectedOrder.trajectory.lng}°E
                      </span>
                      <span>
                        驻留状态:{' '}
                        <strong
                          className={
                            selectedOrder.trajectory.stallDuration.includes('违规')
                              ? 'text-[#dc2626]'
                              : 'text-[#006494]'
                          }
                        >
                          {selectedOrder.trajectory.stallDuration}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Evidence 3: 保温箱与温柜实时温控存证 (Wave Aesthetic + Animated Mask + Stowable) */}
            {(selectedEvidenceTab === 'all' || selectedEvidenceTab === 'temp') && (
              <div className="flex flex-col gap-2 p-3 rounded-[6px] bg-white/65 backdrop-blur-xl border border-[#e2e8f0]/85 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03),inset_0_1px_0_rgba(255,255,255,0.95)]">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setIsTempStowed(!isTempStowed)}
                    className="inline-flex items-center gap-1.5 text-left cursor-pointer group"
                  >
                    <h3 className="text-[13px] leading-none font-semibold text-[#0f172a] group-hover:text-[#006494] transition-colors inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[#006494]">
                        device_thermostat
                      </span>
                      <span className="leading-none">03. 保温箱与温柜实时温控存证</span>
                    </h3>
                    <span className="h-5 px-1.5 rounded-full bg-white/80 backdrop-blur-md border border-[#cbd5e1]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] text-[10px] leading-none font-mono tabular-nums text-[#475569] inline-flex items-center gap-0.5">
                      <span className="material-symbols-outlined text-[#006494]">
                        {isTempStowed ? 'unfold_more' : 'unfold_less'}
                      </span>
                      <span className="leading-none">{isTempStowed ? '展开' : '收纳'}</span>
                    </span>
                  </button>
                  <span
                    className={`text-[11px] font-mono tabular-nums font-semibold ${
                      selectedOrder.temperature.qualified ? 'text-[#16a34a]' : 'text-[#dc2626]'
                    }`}
                  >
                    {selectedOrder.temperature.currentTemp.toFixed(1)}°C ·{' '}
                    {selectedOrder.temperature.qualified ? '锁温达标' : '低于阈值'}
                  </span>
                </div>

                {isTempStowed ? (
                  /* Stowed Compact Wave-Masked Bar */
                  <div
                    onClick={() => setIsTempStowed(false)}
                    className="wave-mask-shimmer relative h-10 bg-white/75 backdrop-blur-md border border-[#e2e8f0] rounded-[6px] px-3 flex items-center justify-between cursor-pointer hover:border-[#006494]/50 transition overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
                  >
                    <svg
                      className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
                      viewBox="0 0 400 40"
                      preserveAspectRatio="none"
                    >
                      <path
                        d="M0,22 C65,34 135,8 200,22 C265,36 335,10 400,20 L400,40 L0,40 Z"
                        fill={selectedOrder.temperature.qualified ? '#006494' : '#dc2626'}
                        fillOpacity="0.22"
                      />
                    </svg>
                    <div className="relative z-10 flex items-center gap-2 text-[11.5px] font-mono tabular-nums min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          selectedOrder.temperature.qualified ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
                        }`}
                      ></span>
                      <span className="text-[#475569] truncate">
                        {selectedOrder.temperature.containerName} · 出餐 {selectedOrder.temperature.initialTemp.toFixed(1)}°C → 实测{' '}
                        <strong className="text-[#0f172a]">
                          {selectedOrder.temperature.currentTemp.toFixed(1)}°C
                        </strong>
                      </span>
                    </div>
                    <span className="relative z-10 text-[#006494] font-mono tabular-nums text-[10.5px] underline shrink-0 ml-2">
                      展开波形
                    </span>
                  </div>
                ) : (
                  /* Expanded Thermal Wave Curve Visualization with Animated Mask */
                  <div className="bg-white/60 backdrop-blur-md border border-[#e2e8f0]/85 rounded-[6px] p-3 flex flex-col gap-2 relative overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums">
                      <span className="text-[#475569]">
                        {selectedOrder.temperature.containerName}
                      </span>
                      <span className="text-[#006494] font-semibold">
                        {selectedOrder.temperature.targetTemp}
                      </span>
                    </div>

                    {/* Wave Aesthetic Sparkline Container with Animated Shimmer Mask */}
                    <div className="wave-mask-shimmer w-full h-16 bg-white/80 backdrop-blur-md border border-[#e5e7eb]/90 rounded-[5px] relative overflow-hidden">
                      <svg
                        className="w-full h-full"
                        viewBox="0 0 400 64"
                        preserveAspectRatio="none"
                      >
                        <defs>
                          <linearGradient id="tempWaveFillGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="0%"
                              stopColor={selectedOrder.temperature.qualified ? '#006494' : '#dc2626'}
                              stopOpacity="0.32"
                            />
                            <stop
                              offset="100%"
                              stopColor={selectedOrder.temperature.qualified ? '#38bdf8' : '#f87171'}
                              stopOpacity="0.02"
                            />
                          </linearGradient>
                          <linearGradient id="tempSweepMaskGrad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="white" stopOpacity="0.1" />
                            <stop offset="50%" stopColor="white" stopOpacity="1" />
                            <stop offset="100%" stopColor="white" stopOpacity="0.1" />
                          </linearGradient>
                          <mask id="tempAnimatedWaveMask">
                            <rect x="-400" y="0" width="800" height="64" fill="url(#tempSweepMaskGrad)">
                              <animateTransform
                                attributeName="transform"
                                type="translate"
                                from="-200 0"
                                to="200 0"
                                dur="3.0s"
                                repeatCount="indefinite"
                              />
                            </rect>
                          </mask>
                        </defs>

                        {/* Secondary ambient background wave */}
                        <path
                          className="wave-drift-slow"
                          d="M -20 44 C 60 24, 140 54, 220 32 C 300 14, 360 48, 420 28 L 420 64 L -20 64 Z"
                          fill={selectedOrder.temperature.qualified ? '#006494' : '#dc2626'}
                          fillOpacity="0.07"
                        />

                        {/* Primary smooth thermal wave area fill */}
                        <path d={tempAreaPath} fill="url(#tempWaveFillGrad)" />

                        {/* Primary smooth thermal wave line */}
                        <path
                          d={tempWavePath}
                          fill="none"
                          stroke={selectedOrder.temperature.qualified ? '#006494' : '#dc2626'}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />

                        {/* Animated Masked Highlight Wave */}
                        <path
                          d={tempWavePath}
                          fill="none"
                          stroke={selectedOrder.temperature.qualified ? '#38bdf8' : '#fca5a5'}
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          mask="url(#tempAnimatedWaveMask)"
                        />

                        {/* Wave crest sensor nodes */}
                        {tempPoints.map((pt, idx) => (
                          <circle
                            key={idx}
                            cx={pt.x}
                            cy={pt.y}
                            r="2.8"
                            fill="#ffffff"
                            stroke={selectedOrder.temperature.qualified ? '#006494' : '#dc2626'}
                            strokeWidth="2"
                          />
                        ))}
                      </svg>

                      {/* Bottom frosted mask edge */}
                      <div className="absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-white/85 to-transparent pointer-events-none"></div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#64748b]">
                      <span>出餐温度 {selectedOrder.temperature.initialTemp.toFixed(1)}°C</span>
                      <span>波动容差 {selectedOrder.temperature.tolerance}</span>
                      <span>当前实测 {selectedOrder.temperature.currentTemp.toFixed(1)}°C</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Ruling Toast Banner */}
        {lastExecutedRuling && (
          <div className="p-2.5 bg-[#f0f7ff]/80 backdrop-blur-xl border border-[#006494]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] rounded-[5px] flex items-center justify-between text-[12px] font-mono tabular-nums text-[#0f172a]">
            <span className="font-semibold text-[#006494]">
              已执行裁决: {lastExecutedRuling}
            </span>
            <span className="text-[#475569] text-[11px]">CAN 2.0B 已广播</span>
          </div>
        )}

        {/* 快速仲裁裁决操作面板 - Tab样式依次左对齐 */}
        <div className="p-3 rounded-[6px] bg-white/65 backdrop-blur-xl border border-[#e2e8f0]/85 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03),inset_0_1px_0_rgba(255,255,255,0.95)] flex flex-col gap-2.5">
          {/* 裁决参数配置：替派赏金档位 / 驳回仲裁固化事由（均可编辑，随裁决一并回写宿主） */}
          <div className="flex flex-col gap-2 p-2.5 rounded-[4px] bg-white/55 border border-[#e2e8f0]/80">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-mono tabular-nums text-[#475569]">替派调度赏金:</span>
              {[2.0, 3.0, 5.0, 8.0].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBountyAmount(amt)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-[3px] cursor-pointer border transition ${
                    bountyAmount === amt
                      ? 'bg-[#006494] text-white border-[#006494]'
                      : 'bg-white/60 text-[#475569] border-[#cbd5e1] hover:bg-white'
                  }`}
                >
                  +¥{amt.toFixed(1)}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-mono tabular-nums text-[#475569]">驳回仲裁固化事由:</span>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-2.5 py-1.5 text-[11.5px] rounded-[3px] border border-[#e2e8f0] bg-white/70 text-[#0f172a] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-bold text-[#0f172a]">
              中枢即时裁决指令
            </span>
            <span className="text-[11px] text-[#64748b] font-mono tabular-nums">
              点击立即下发执行
            </span>
          </div>

          <div
            role="tablist"
            className="flex flex-wrap items-center justify-start gap-x-4 gap-y-3 px-2.5 py-2 rounded-[4px] bg-white/55 backdrop-blur-md border border-[#e2e8f0]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
          >
            <button
              onClick={() => handleRulingClick('redispatch', '触发就近骑手替派')}
              className={`ruling-tab-btn ${
                lastExecutedRuling === '触发就近骑手替派' ? 'active-ruling-tab' : ''
              }`}
              type="button"
              title="触发就近骑手替派"
            >
              <p data-text="触发就近骑手替派">触发就近骑手替派</p>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>

            <button
              onClick={() => handleRulingClick('apology_coupon', '免责通知并发放超时券')}
              className={`ruling-tab-btn ${
                lastExecutedRuling === '免责通知并发放超时券' ? 'active-ruling-tab' : ''
              }`}
              type="button"
              title="免责并发超时券"
            >
              <p data-text="免责并发超时券">免责并发超时券</p>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>

            <button
              onClick={() => handleRulingClick('instant_refund', '支持全额极速退款')}
              className={`ruling-tab-btn ${
                lastExecutedRuling === '支持全额极速退款' ? 'active-ruling-tab' : ''
              }`}
              type="button"
              title="支持全额极速退款"
            >
              <p data-text="支持全额极速退款">支持全额极速退款</p>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>

            <button
              onClick={() => handleRulingClick('reject_lock', '驳回仲裁 · 固化存证')}
              className={`ruling-tab-btn ${
                lastExecutedRuling === '驳回仲裁 · 固化存证' ? 'active-ruling-tab' : ''
              }`}
              type="button"
              title="驳回仲裁 · 固化存证"
            >
              <p data-text="驳回仲裁·固化存证">驳回仲裁·固化存证</p>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Stow Footer Bar (Frosted Glass) */}
      {onHideWorkshop && (
        <div className="px-4 py-2 bg-white/70 backdrop-blur-xl border-t border-[#e2e8f0]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex items-center justify-between">
          <button
            type="button"
            onClick={onHideWorkshop}
            className="text-[11px] leading-none font-mono tabular-nums text-[#475569] hover:text-[#006494] inline-flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[#006494]">
              right_panel_close
            </span>
            <span className="leading-none">收纳隐藏决策工坊面板</span>
          </button>
          <span className="text-[10.5px] font-mono tabular-nums text-[#94a3b8]">
            WORKSHOP DOCK
          </span>
        </div>
      )}
    </aside>
  );
};
