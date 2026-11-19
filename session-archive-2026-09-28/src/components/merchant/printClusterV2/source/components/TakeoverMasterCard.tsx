/**
 * 单机接管总控大卡片 (Takeover Master Card)
 * ---------------------------------------------------------------------------
 * 设计对齐：与 `PrinterCard` 同族语言 —— 8×8 图标徽章 / 点阵蓝图舞台 /
 *   协议胶囊 / 底部操作条 / rounded-[3px] / 同色系边框。横跨 2 列，故内部用**双栏**。
 *
 * PRD-PRT-2026-002 变更：收纳目标选择器**改为已链接设备列表**（真实打印机，
 * 含蓝牙 / USB / 网口 / WiFi 协议徽章与可用态灯），并支持设备命名与备注。
 * 选中设备后自动解析其所属**虚拟接口**（分单规则），因为接管作用于规则层。
 * 若该设备尚未被任何接口绑定，则提示并可一键新建接口后再接管。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PrinterStation } from '../../../../../types';
import {
  type LinkedPrinterDevice,
  PROTOCOL_META,
  deviceAddress,
  deviceLabel,
  deviceLabelDistinct,
} from '../../../../../types/linkedPrinter';
import { PortalPopover } from './PortalPopover';
import {
  DISPLAY_NAME_MAX,
  REMARK_MAX,
  isSessionAvailable,
  resolveStationForDevice,
  stationsReferencingDevice,
} from '../../../../../utils/linkedPrinterStore';
import { SplitText } from './SplitText';

export interface TakeoverState {
  enabled: boolean;
  stationId: string;
  startedAt: string;
}

/** 选择器条目：设备优先，兼容「未绑定设备的接口」 */
type Selection =
  | { kind: 'device'; deviceId: string }
  | { kind: 'station'; stationId: string }
  | null;

interface TakeoverMasterCardProps {
  stations: PrinterStation[];
  /** 已链接设备（真实打印机）—— 选择器的主列表 */
  devices: LinkedPrinterDevice[];
  takeover: TakeoverState;
  onEnable: (stationId: string) => void;
  onDisable: () => void;
  onNotify?: (type: 'success' | 'info' | 'warning' | 'error', title: string, detail?: string) => void;
  onTakeoverPulse?: (stationName: string) => void;
  /** 改名（写入 displayName，硬件名只读保留） */
  onRenameDevice?: (deviceId: string, displayName: string) => void;
  /** 改备注 */
  onRemarkDevice?: (deviceId: string, remark: string) => void;
  /** 打开扫描配对（列表为空时的唯一出口） */
  onOpenScan?: () => void;
  /** 对已链接设备执行一次**真实**握手复检（Phase 6） */
  onRehandshake?: (device: LinkedPrinterDevice) => void;
  /** 为尚未加入分单规则的设备新建一个虚拟接口，返回新接口 id */
  onBindDevice?: (device: LinkedPrinterDevice) => string | undefined;
  /**
   * 解绑一组虚拟接口的出单设备（PRD-PRT-2026-003 §6.4）。
   * 一台设备可被多个接口共用，故此处按**接口 id 列表**解绑；
   * 若其中包含接管总控，上层会一并解除接管（不留半死状态）。
   */
  onUnbindStations?: (stationIds: string[]) => void;
}

/** 把 ISO 起始时间格式化为「已持续 X 分 Y 秒」；无效时间返回 null（不编造） */
function formatDuration(startedAt: string, nowMs: number): string | null {
  if (!startedAt) return null;
  const t = Date.parse(startedAt);
  if (Number.isNaN(t)) return null;
  const secs = Math.max(0, Math.floor((nowMs - t) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0 ? `${h} 时 ${m} 分 ${s} 秒` : m > 0 ? `${m} 分 ${s} 秒` : `${s} 秒`;
}

const isBound = (s?: PrinterStation | null) =>
  !!s && !!(s.connectionType || s.deviceIp || s.macAddress);

export const TakeoverMasterCard: React.FC<TakeoverMasterCardProps> = ({
  stations,
  devices,
  takeover,
  onEnable,
  onDisable,
  onNotify,
  onTakeoverPulse,
  onRenameDevice,
  onRemarkDevice,
  onOpenScan,
  onRehandshake,
  onBindDevice,
  onUnbindStations,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sel, setSel] = useState<Selection>(null);
  const [confirming, setConfirming] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [remarkDraft, setRemarkDraft] = useState('');
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const master = useMemo(
    () => stations.find((s) => s.id === takeover.stationId) || null,
    [stations, takeover.stationId]
  );
  /** 收纳目标若绑定了设备，取出该设备以显示协议等真实信息 */
  const masterDevice = useMemo(() => {
    if (!master) return undefined;
    if (master.boundDeviceId) return devices.find((d) => d.id === master.boundDeviceId);
    return devices.find(
      (d) =>
        (d.ipAddress && d.ipAddress === master.deviceIp) ||
        (d.macAddress && d.macAddress === master.macAddress)
    );
  }, [master, devices]);

  const draftDevice = useMemo(
    () => (sel?.kind === 'device' ? devices.find((d) => d.id === sel.deviceId) : undefined),
    [sel, devices]
  );
  const draftStation = useMemo(() => {
    if (sel?.kind === 'device') {
      return draftDevice ? resolveStationForDevice(draftDevice, stations) : undefined;
    }
    if (sel?.kind === 'station') return stations.find((s) => s.id === sel.stationId);
    return undefined;
  }, [sel, draftDevice, stations]);

  /** 未被任何已链接设备引用的接口（存量数据兼容：仍可被接管） */
  const orphanStations = useMemo(
    () =>
      stations.filter(
        (s) => !devices.some((d) => resolveStationForDevice(d, stations)?.id === s.id)
      ),
    [stations, devices]
  );

  useEffect(() => {
    if (!takeover.enabled) return undefined;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [takeover.enabled]);

  // 外点/Escape 关闭已由 PortalPopover 统一处理（portal 里的选项不在 pickerRef 内，
  // 旧的 document mousedown 关闭会在选项 click 之前把浮层卸载掉，选项将永远点不到）。

  const onlineStations = stations.filter((s) => s.status === 'online');
  const canEnable = !!draftStation && draftStation.status === 'online';
  const needBind = sel?.kind === 'device' && !!draftDevice && !draftStation;

  const masterOffline = !!master && master.status !== 'online';
  const masterNoPaper = !!master && !!master.sensorStatus?.paperOut;
  const isAlert = takeover.enabled && (masterOffline || masterNoPaper || !master);
  const alertText = !master
    ? '收纳接口已不在配置中 · 全部订单已停发'
    : masterOffline
      ? `收纳目标「${masterDevice ? deviceLabel(masterDevice) : master.name}」已离线 · 全部订单已停发`
      : masterNoPaper
        ? `收纳目标「${masterDevice ? deviceLabel(masterDevice) : master.name}」缺纸 · 请立即换卷`
        : '';

  const duration = formatDuration(takeover.startedAt, nowMs);
  const takenOverCount = takeover.enabled ? Math.max(0, stations.length - 1) : 0;
  const masterUnbound = takeover.enabled && !!master && !masterDevice && !isBound(master);

  const startEdit = (d: LinkedPrinterDevice) => {
    setEditingId(d.id);
    setNameDraft(d.displayName || '');
    setRemarkDraft(d.remark || '');
  };

  const commitEdit = () => {
    if (!editingId) return;
    onRenameDevice?.(editingId, nameDraft);
    onRemarkDevice?.(editingId, remarkDraft);
    onNotify?.(
      'success',
      '设备命名与备注已保存',
      `${nameDraft.trim() || '（沿用硬件名）'}${remarkDraft.trim() ? ` · ${remarkDraft.trim()}` : ''}`
    );
    setEditingId(null);
  };

  const doBindAndEnable = () => {
    if (!draftDevice || !onBindDevice) return;
    const newId = onBindDevice(draftDevice);
    if (!newId) {
      onNotify?.('error', '新建接口失败', '请重试或先手动创建虚拟接口');
      return;
    }
    setSel({ kind: 'station', stationId: newId });
    onNotify?.(
      'info',
      `已为「${deviceLabel(draftDevice)}」新建虚拟接口`,
      '请再次点击「启用接管模式」完成接管'
    );
  };

  const handleEnable = () => {
    if (!draftStation) return;
    if (draftStation.status !== 'online') {
      onNotify?.('warning', '该设备当前离线', '离线设备无法作为收纳目标，请选择在线设备');
      return;
    }
    onEnable(draftStation.id);
    setConfirming(false);
    setPickerOpen(false);
    onNotify?.(
      'success',
      `已由「${draftDevice ? deviceLabel(draftDevice) : draftStation.name}」收纳全部出单`,
      `其余 ${Math.max(0, stations.length - 1)} 个虚拟接口已暂停接单；需手动解除`
    );
    onTakeoverPulse?.(draftStation.name);
  };

  const handleDisable = () => {
    onDisable();
    onNotify?.('info', '已解除接管模式', '各虚拟接口恢复按菜品品类分流接单');
  };

  const cardBorder = isAlert
    ? 'border-[#ba1a1a]/50'
    : takeover.enabled
      ? 'border-[#006494]/60'
      : 'border-[#c4c7c8]/40 hover:border-[#006494]/60';
  const iconTone = isAlert
    ? 'bg-[#FEE2E2] border-[#ba1a1a]/40 text-[#ba1a1a]'
    : takeover.enabled
      ? 'bg-[#cbe6ff]/40 border-[#006494]/20 text-[#006494]'
      : 'bg-[#eeeeee] border-[#c4c7c8]/50 text-[#006494]';

  /** 选择器内的设备行（含协议徽章 / 可用态灯 / 命名备注入口） */
  const renderDeviceRow = (d: LinkedPrinterDevice) => {
    const meta = PROTOCOL_META[d.protocol];
    const bound = resolveStationForDevice(d, stations);
    const available = isSessionAvailable(d.id);
    const usable = bound ? bound.status === 'online' : available;
    const selected = sel?.kind === 'device' && sel.deviceId === d.id;
    // 引用计数（PRD-PRT-2026-003 §6.4）：一台设备可被多个接口共用，必须让用户看得见
    const refs = stationsReferencingDevice(d.id, devices, stations);
    return (
      <div key={d.id} className="rounded-[2px]">
        {editingId === d.id ? (
          <div className="p-2 rounded-[2px] bg-[#f3f3f4] border border-[#006494]/30 space-y-1.5">
            <div className="text-[10px] font-bold text-[#006494] truncate">
              命名与备注 · {d.hardwareName}
            </div>
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value.slice(0, DISPLAY_NAME_MAX))}
              placeholder={`显示名（留空沿用硬件名，≤${DISPLAY_NAME_MAX} 字）`}
              style={{ fontSize: '16px' }}
              className="w-full h-7 px-2 rounded-[2px] border border-[#c4c7c8]/60 bg-white text-[#1a1c1c] focus:outline-none focus:border-[#006494]"
            />
            <input
              value={remarkDraft}
              onChange={(e) => setRemarkDraft(e.target.value.slice(0, REMARK_MAX))}
              placeholder={`备注，如「前台那台，卡纸拍盖子」（≤${REMARK_MAX} 字）`}
              style={{ fontSize: '16px' }}
              className="w-full h-7 px-2 rounded-[2px] border border-[#c4c7c8]/60 bg-white text-[#1a1c1c] focus:outline-none focus:border-[#006494]"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="flex-1 h-6 text-[10px] font-semibold rounded-[2px] border border-[#c4c7c8]/60 bg-white text-[#444748] hover:bg-[#f3f3f4] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={commitEdit}
                className="flex-1 h-6 text-[10px] font-semibold rounded-[2px] border border-[#006494] bg-[#cbe6ff] text-[#001e30] hover:bg-[#b3daff] cursor-pointer"
              >
                保存
              </button>
            </div>
          </div>
        ) : (
          <div
            className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between gap-2 transition-colors ${
              usable ? 'hover:bg-[#cbe6ff]' : 'opacity-70'
            } ${selected ? 'bg-[#cbe6ff]' : ''}`}
          >
            <button
              type="button"
              disabled={!usable}
              onClick={() => {
                setSel({ kind: 'device', deviceId: d.id });
                setPickerOpen(false);
              }}
              className={`flex-1 min-w-0 text-left text-[11px] ${
                usable ? 'cursor-pointer text-[#1a1c1c]' : 'cursor-not-allowed text-[#9aa0a6]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {/* 同名区分（IA-2026-09-28）：多台同型号机并排时自动追加寻址尾段，避免分不清哪台是哪台 */}
                <span className="font-semibold truncate">{deviceLabelDistinct(d, devices)}</span>
                <span
                  className={`px-1 py-0.5 rounded-[2px] border text-[9px] font-bold shrink-0 ${meta.tone}`}
                >
                  {meta.short}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    available ? 'bg-[#2C682C]' : 'bg-[#D97706]'
                  }`}
                  title={
                    available
                      ? '当前可用（本页面已持有连接）'
                      : '需重新授权（刷新后会话句柄失效）'
                  }
                />
              </span>
              <span className="block text-[9px] text-[#5f6368] truncate">
                {deviceAddress(d)}
                {refs.length === 0
                  ? ' · 未加入分单规则'
                  : ` · 被 ${refs.length} 个接口引用${
                      refs.length === 1 ? `：${refs[0].name}` : ''
                    }`}
                {d.remark ? ` · ${d.remark}` : ''}
              </span>
              {/* 最近一次真实握手结果（不编造延迟） */}
              {d.lastHandshake && (
                <span
                  className={`block text-[9px] truncate ${
                    d.lastHandshake.ok ? 'text-[#2C682C]' : 'text-[#B45309]'
                  }`}
                >
                  最近握手 {d.lastHandshake.ok ? '成功' : '失败'}
                  {typeof d.lastHandshake.latencyMs === 'number'
                    ? ` · ${d.lastHandshake.latencyMs}ms`
                    : ''}
                  {d.lastHandshake.viaBridge ? ' · 经桥' : ''}
                </span>
              )}
            </button>
            {/* 绑定 / 解绑微键（PRD-PRT-2026-003 §6.3）：与卡片上那两个键同一套语义 */}
            {refs.length === 0 && onBindDevice && (
              <button
                type="button"
                onClick={() => {
                  const newId = onBindDevice(d);
                  if (newId) setSel({ kind: 'station', stationId: newId });
                }}
                title="为它新建虚拟接口并纳入分单规则；之后即可被接管"
                className="h-6 px-1.5 shrink-0 rounded-[2px] border border-[#006494]/40 bg-white text-[#006494] hover:bg-[#cbe6ff]/40 text-[10px] font-bold flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[12px]">link</span>
                绑定
              </button>
            )}
            {refs.length > 0 && onUnbindStations && (
              <button
                type="button"
                onClick={() => onUnbindStations(refs.map((r) => r.id))}
                title={`解绑：${refs.map((r) => r.name).join(' / ')} —— 解绑后它们变为「未指定去向」，分单规则保留`}
                className="h-6 px-1.5 shrink-0 rounded-[2px] border border-[#ba1a1a]/40 bg-white text-[#ba1a1a] hover:bg-[#FEF2F2] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[12px]">link_off</span>
                解绑{refs.length > 1 ? `(${refs.length})` : ''}
              </button>
            )}
            {onRehandshake && (
              <button
                type="button"
                onClick={() => onRehandshake(d)}
                title="重新握手（真实探测；蓝牙/USB/串口需在配对弹窗中重新授权）"
                className="w-6 h-6 shrink-0 rounded-[2px] border border-[#c4c7c8]/50 bg-white text-[#5f6368] hover:text-[#006494] hover:border-[#006494] flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[13px]">
                  published_with_changes
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startEdit(d)}
              title="命名与备注"
              className="w-6 h-6 shrink-0 rounded-[2px] border border-[#c4c7c8]/50 bg-white text-[#5f6368] hover:text-[#006494] hover:border-[#006494] flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">edit</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`bg-white border rounded-[3px] p-3 flex flex-col justify-between space-y-2.5 shadow-xs relative overflow-hidden group hover:shadow-md transition-all duration-300 ${cardBorder}`}
    >
      {/* ══════════════ 顶栏 ══════════════ */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-[3px] flex items-center justify-center relative overflow-hidden border shadow-xs shrink-0 ${iconTone}`}
          >
            <span className="material-symbols-outlined text-[20px]">alt_route</span>
            {takeover.enabled && !isAlert && (
              <span className="absolute inset-0 rounded-full border border-[#006494] anim-radar-ping pointer-events-none" />
            )}
            {isAlert && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#ba1a1a] opacity-90" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-[#ba1a1a]" />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-['Space_Grotesk'] text-[15px] font-bold text-[#1a1c1c] truncate">
                单机接管总控
              </span>
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#e8e8e8] text-[#1a1c1c] text-[10px] font-bold shrink-0">
                TAKEOVER
              </span>
            </div>
            <span className="text-[11px] text-[#444748]">
              打烊 / 机器故障时，把全部虚拟打印接口的出单统一收纳到这一个
            </span>
          </div>
        </div>
        {isAlert ? (
          <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#FEE2E2] text-[#ba1a1a] border border-[#ba1a1a]/40 anim-pulse-badge shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a]" />
            告警
          </span>
        ) : takeover.enabled ? (
          <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#cbe6ff] text-[#001e30] border border-[#006494]/30 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#006494] anim-pulse-badge" />
            接管中
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-[#eeeeee] text-[#5f6368] border border-[#c4c7c8]/50 shrink-0">
            未启用
          </span>
        )}
      </div>

      {isAlert && (
        <div className="flex items-center gap-2 px-2 py-1.5 rounded-[3px] bg-[#ba1a1a] text-white text-[11px] font-bold">
          <span className="material-symbols-outlined text-[15px] shrink-0">report</span>
          <span className="min-w-0">{alertText}</span>
        </div>
      )}

      {/* ══════════════ 双栏主体 ══════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] gap-3 lg:h-[256px]">
        {/* 左：舞台 */}
        <div className="relative w-full h-[200px] lg:h-full bg-gradient-to-b from-[#fafbfc] to-[#f2f4f6] border border-[#c4c7c8]/40 rounded-[3px] p-3 flex flex-col justify-between items-center overflow-hidden shadow-2xs select-none">
          <div className="absolute inset-0 bg-[radial-gradient(#c4c7c8_1px,transparent_1px)] [background-size:12px_12px] opacity-40 pointer-events-none" />
          <div className="w-full flex items-center justify-between text-[10px] z-10">
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-white border border-[#c4c7c8]/40 text-[#444748] font-semibold">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isAlert ? 'bg-[#ba1a1a]' : takeover.enabled ? 'bg-[#006494]' : 'bg-[#c4c7c8]'
                }`}
              />
              分单规则层
            </span>
            <span className="text-[#006494] font-semibold bg-[#cbe6ff]/40 px-1.5 py-0.5 rounded-[2px] border border-[#006494]/20 flex items-center gap-1">
              <span className="material-symbols-outlined text-[11px] anim-pulse-badge">
                account_tree
              </span>
              收纳总线
            </span>
          </div>

          <div className="flex flex-col items-center justify-center my-auto relative z-10">
            <div className="relative w-28 h-24 rounded-xl bg-white border-2 border-[#c4c7c8]/60 shadow-md flex items-center justify-center overflow-hidden">
              <div className="absolute top-1.5 inset-x-3 h-2 bg-[#2d3135] rounded-xs" />
              <div className="flex flex-col items-center">
                <span
                  className={`material-symbols-outlined text-[34px] ${
                    isAlert ? 'text-[#ba1a1a]' : 'text-[#006494]'
                  }`}
                >
                  {takeover.enabled ? 'sync_alt' : 'alt_route'}
                </span>
                {takeover.enabled && !isAlert && (
                  <>
                    <span className="absolute bottom-1 inset-x-4 h-0.5 bg-[#006494] anim-pulse-badge" />
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#006494] anim-radar-wave" />
                  </>
                )}
              </div>
            </div>
            <div className="mt-2 text-center px-2 max-w-full">
              {takeover.enabled && master ? (
                <div
                  key={master.id}
                  className={`text-[13px] font-bold leading-tight ${
                    isAlert ? 'text-[#ba1a1a]' : 'text-[#006494]'
                  }`}
                  aria-label={`被 ${masterDevice ? deviceLabel(masterDevice) : master.name} 接管中`}
                >
                  <SplitText
                    text={`被 ${masterDevice ? deviceLabel(masterDevice) : master.name} 接管中`}
                    delay={18}
                    initialDelay={40}
                    splitBy="chars"
                  />
                </div>
              ) : (
                <div className="text-[12px] font-bold text-[#1a1c1c] leading-tight">
                  全部品类订单统一收纳
                </div>
              )}
              <div className="text-[10px] text-[#5f6368] mt-0.5 truncate">
                {takeover.enabled && master
                  ? duration
                    ? `已持续 ${duration} · 全部品类只发此设备`
                    : '全部品类只发此设备'
                  : `已链接设备 ${devices.length} 台 · 启用后其余接口暂停接单`}
              </div>
            </div>
          </div>

          <div className="w-full flex items-center justify-between pt-2 border-t border-[#c4c7c8]/30 text-[10px] z-10">
            <span className="text-[#444748]">
              {takeover.enabled ? (
                <>
                  已收纳: <b className="text-[#1a1c1c]">{takenOverCount}</b> 个虚拟接口
                </>
              ) : (
                <>
                  在线接口: <b className="text-[#1a1c1c]">{onlineStations.length}</b> /{' '}
                  {stations.length}
                </>
              )}
            </span>
            <span className="flex items-center gap-1 px-2.5 py-0.5 bg-white border border-[#006494]/30 rounded-full text-[#006494] font-semibold shadow-2xs">
              <span className="material-symbols-outlined text-[11px]">rule</span>
              <span>{takeover.enabled ? '规则已合并' : '按品类分流'}</span>
            </span>
          </div>
        </div>

        {/* 右：控件区 */}
        <div className="flex flex-col justify-between gap-2">
          {takeover.enabled ? (
            <>
              <div className="rounded-[3px] border border-[#c4c7c8]/40 bg-[#f3f3f4]/60 p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] text-[#444748]">
                  <span>收纳目标</span>
                  <span className="flex items-center gap-1">
                    {masterDevice && (
                      <span
                        className={`px-1 py-0.5 rounded-[2px] border text-[9px] font-bold ${
                          PROTOCOL_META[masterDevice.protocol].tone
                        }`}
                      >
                        {PROTOCOL_META[masterDevice.protocol].short}
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded-[2px] font-semibold ${
                        masterUnbound ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#EEF7EE] text-[#2C682C]'
                      }`}
                    >
                      {masterUnbound ? '未绑定真实机' : '已绑定真实机'}
                    </span>
                  </span>
                </div>
                <div className="text-[12px] font-bold text-[#1a1c1c] truncate">
                  {masterDevice ? deviceLabel(masterDevice) : master?.name || '—'}
                </div>
                <div className="text-[10px] text-[#444748] truncate">
                  {masterDevice ? deviceAddress(masterDevice) : '—'}
                  {' · '}
                  {master?.categoriesHandled?.includes('all')
                    ? '全部品类'
                    : (master?.categoriesHandled || []).join(' · ') || '未配置品类'}
                </div>
                {masterDevice?.remark && (
                  <div className="text-[10px] text-[#5f6368] truncate">备注：{masterDevice.remark}</div>
                )}
                {masterUnbound && (
                  <div className="text-[10px] text-[#B45309] font-semibold">
                    ⚠️ 该接口尚未链接真实打印机，订单将在本接口排队
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={devices.length === 0 && orphanStations.length === 0}
                  onClick={() => {
                    setConfirming(false);
                    setPickerOpen(true);
                  }}
                  className="flex-1 h-7 text-[11px] font-semibold rounded-[3px] border border-[#c4c7c8]/60 bg-white text-[#444748] hover:bg-[#f3f3f4] transition-colors cursor-pointer disabled:opacity-50"
                  title="更换收纳目标（立即切换）"
                >
                  更换收纳接口
                </button>
                <button
                  type="button"
                  onClick={handleDisable}
                  className="flex-1 h-7 text-[11px] font-semibold rounded-[3px] border border-[#ba1a1a]/40 bg-white text-[#ba1a1a] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                  title="解除接管，各虚拟接口恢复按品类分流"
                >
                  解除接管
                </button>
              </div>
            </>
          ) : confirming ? (
            <>
              <div className="rounded-[3px] bg-[#FFFBEB] border border-[#D97706]/40 p-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#B45309]">
                  <span className="material-symbols-outlined text-[14px]">warning</span>
                  请确认这次接管
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#444748]">
                  开启后，全部虚拟打印接口的出单将统一收纳到
                  <b className="text-[#1a1c1c]">
                    {draftDevice ? deviceLabel(draftDevice) : draftStation?.name}
                  </b>
                  ，其余 <b className="text-[#1a1c1c]">{Math.max(0, stations.length - 1)} 个</b>
                  接口暂停接单。本操作作用于<b className="text-[#1a1c1c]">分单规则层</b>。
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="flex-1 h-7 text-[11px] font-semibold rounded-[3px] border border-[#c4c7c8]/60 bg-white text-[#444748] hover:bg-[#f3f3f4] transition-colors cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleEnable}
                  className="flex-1 h-7 text-[11px] font-semibold rounded-[3px] border border-[#006494] bg-[#cbe6ff] text-[#001e30] hover:bg-[#b3daff] transition-colors cursor-pointer"
                >
                  确认开启接管
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] text-[#444748]">
                  <span>收纳接口</span>
                  <span className="tabular-nums">已链接设备 {devices.length} 台</span>
                </div>
                <div className="relative" ref={pickerRef}>
                  <button
                    type="button"
                    disabled={devices.length === 0 && orphanStations.length === 0}
                    onClick={() => setPickerOpen((v) => !v)}
                    className="w-full h-7 px-2 flex items-center justify-between gap-2 rounded-[3px] border border-[#c4c7c8]/60 bg-white text-[11px] text-[#1a1c1c] hover:border-[#006494] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span className="truncate">
                      {draftDevice
                        ? deviceLabel(draftDevice)
                        : draftStation
                          ? draftStation.name
                          : '— 未指定 —'}
                    </span>
                    <span className="material-symbols-outlined text-[14px] text-[#5f6368] shrink-0">
                      expand_more
                    </span>
                  </button>

                  <PortalPopover open={pickerOpen} anchorRef={pickerRef} onClose={() => setPickerOpen(false)} minWidth={220}>
                    <div className="max-h-64 overflow-y-auto pcv2-scroll">
                      <div className="px-2 py-1 text-[10px] text-[#5f6368] font-semibold">
                        已链接设备（真实打印机）
                      </div>
                      {devices.length === 0 ? (
                        <div className="px-2 py-2 text-[11px] text-[#5f6368] space-y-1.5">
                          <div>
                            尚无已链接设备。蓝牙 / USB / 网口 / WiFi 打印机需先扫描配对。
                          </div>
                          {onOpenScan && (
                            <button
                              type="button"
                              onClick={() => {
                                setPickerOpen(false);
                                onOpenScan();
                              }}
                              className="w-full h-7 rounded-[2px] border border-[#006494] bg-[#cbe6ff] text-[#001e30] text-[11px] font-semibold hover:bg-[#b3daff] cursor-pointer"
                            >
                              ＋ 扫描并链接新设备
                            </button>
                          )}
                        </div>
                      ) : (
                        devices.map(renderDeviceRow)
                      )}

                      {orphanStations.length > 0 && (
                        <>
                          <div className="px-2 py-1 mt-1 text-[10px] text-[#5f6368] font-semibold border-t border-[#c4c7c8]/40">
                            未绑定设备的虚拟接口
                          </div>
                          {orphanStations.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSel({ kind: 'station', stationId: s.id });
                                setPickerOpen(false);
                              }}
                              className={`w-full px-2 py-1.5 rounded-[2px] text-left text-[11px] hover:bg-[#cbe6ff] cursor-pointer ${
                                sel?.kind === 'station' && sel.stationId === s.id
                                  ? 'bg-[#cbe6ff] font-bold'
                                  : ''
                              }`}
                            >
                              <span className="truncate block">{s.name}</span>
                              <span className="block text-[9px] text-[#5f6368] truncate">
                                {s.deviceIp || '未配置地址'} · 未绑定已链接设备
                              </span>
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  </PortalPopover>
                </div>
              </div>

              {needBind ? (
                <div className="rounded-[3px] border border-[#D97706]/40 bg-[#FFFBEB] px-2 py-1.5 text-[10px] text-[#444748] leading-relaxed">
                  该设备<b className="text-[#1a1c1c]">尚未加入分单规则</b>
                  （没有虚拟接口引用它）。需先为它新建一个虚拟接口，才能作为收纳目标。
                  {onBindDevice && (
                    <button
                      type="button"
                      onClick={doBindAndEnable}
                      className="mt-1 w-full h-6 rounded-[2px] border border-[#D97706] bg-white text-[#92400E] text-[10px] font-semibold hover:bg-[#FEF3C7] cursor-pointer"
                    >
                      为它新建虚拟接口
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-[3px] border border-[#c4c7c8]/40 bg-[#f3f3f4]/60 px-2 py-1.5 text-[10px] text-[#444748] leading-relaxed">
                  收纳范围 <b className="text-[#1a1c1c]">全部订单</b> · 解除方式{' '}
                  <b className="text-[#1a1c1c]">仅手动</b>
                  {sel && !canEnable && (
                    <span className="block text-[#B45309] font-semibold mt-0.5">
                      所选设备离线或需重新授权，无法作为收纳目标
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={!canEnable}
                onClick={() => setConfirming(true)}
                title={
                  devices.length === 0 && orphanStations.length === 0
                    ? '尚未链接任何设备'
                    : !sel
                      ? '请先指定一台接管机'
                      : !canEnable
                        ? '所选设备离线或需重新授权'
                        : `把全部接口的出单统一收纳到「${
                            draftDevice ? deviceLabel(draftDevice) : draftStation?.name
                          }」`
                }
                className={`w-full h-8 text-[11px] font-semibold rounded-[3px] border transition-colors flex items-center justify-center gap-1.5 ${
                  canEnable
                    ? 'border-[#006494] bg-[#cbe6ff] text-[#001e30] hover:bg-[#b3daff] cursor-pointer'
                    : 'border-[#c4c7c8]/60 bg-[#f3f3f4] text-[#9aa0a6] cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">power_settings_new</span>
                启用接管模式
              </button>
            </>
          )}
        </div>
      </div>

      {/* 接管中更换目标的浮层 */}
      {takeover.enabled && pickerOpen && (
        <div className="absolute z-50 left-3 right-3 bottom-3 rounded-[3px] border border-[#c4c7c8]/70 bg-white shadow-xl p-1 max-h-56 overflow-y-auto pcv2-scroll">
          <div className="px-2 py-1 text-[10px] text-[#5f6368] font-semibold">
            选择新的收纳目标（立即切换）
          </div>
          {devices.map((d) => {
            const st = resolveStationForDevice(d, stations);
            const current = !!st && st.id === takeover.stationId;
            const usable = !!st && st.status === 'online';
            return (
              <button
                key={d.id}
                type="button"
                disabled={!usable}
                onClick={() => {
                  setPickerOpen(false);
                  if (current || !st) return;
                  onEnable(st.id);
                  onNotify?.('success', `已改由「${deviceLabel(d)}」收纳全部出单`, '收纳目标已切换');
                  onTakeoverPulse?.(st.name);
                }}
                className={`w-full px-2 py-1.5 rounded-[2px] text-left text-[11px] flex items-center justify-between gap-2 transition-colors ${
                  usable
                    ? 'text-[#1a1c1c] hover:bg-[#cbe6ff] cursor-pointer'
                    : 'text-[#9aa0a6] cursor-not-allowed'
                } ${current ? 'bg-[#cbe6ff] font-bold' : ''}`}
              >
                <span className="truncate">{deviceLabel(d)}</span>
                <span className="flex items-center gap-1 shrink-0">
                  <span
                    className={`px-1 py-0.5 rounded-[2px] border text-[9px] font-bold ${
                      PROTOCOL_META[d.protocol].tone
                    }`}
                  >
                    {PROTOCOL_META[d.protocol].short}
                  </span>
                  {current && <span className="text-[9px] text-[#006494]">当前</span>}
                  {!st && <span className="text-[9px] text-[#B45309]">未加入分单规则</span>}
                </span>
              </button>
            );
          })}
          {orphanStations.map((s) => {
            const current = s.id === takeover.stationId;
            return (
              <button
                key={s.id}
                type="button"
                disabled={s.status !== 'online'}
                onClick={() => {
                  setPickerOpen(false);
                  if (current) return;
                  onEnable(s.id);
                  onNotify?.('success', `已改由「${s.name}」收纳全部出单`, '收纳目标已切换');
                  onTakeoverPulse?.(s.name);
                }}
                className={`w-full px-2 py-1.5 rounded-[2px] text-left text-[11px] hover:bg-[#cbe6ff] cursor-pointer ${
                  current ? 'bg-[#cbe6ff] font-bold' : ''
                }`}
              >
                <span className="truncate block">{s.name}</span>
                <span className="block text-[9px] text-[#5f6368]">未绑定已链接设备</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TakeoverMasterCard;
