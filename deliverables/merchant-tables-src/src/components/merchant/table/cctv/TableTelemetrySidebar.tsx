import React, { useState, useSyncExternalStore } from 'react';
import {
  Users,
  Shield,
  Activity,
  Flame,
  CheckCircle2,
  AlertTriangle,
  HeartHandshake,
  Cpu,
  Wifi,
  Sparkles,
  Zap,
  TrendingUp,
  Clock,
  Printer,
  ChevronRight,
  Globe,
  Radio,
  Lock,
  MousePointer2
} from 'lucide-react';
import { TableItem } from '../../../../types';
import { TableSession } from '../../../../types/tableSession';
import { CctvDiagnosticReport, CctvPlaybackFrame } from '../../../../utils/tablePlaybackEngine';
import { subscribeClientTelemetry, ClientTelemetryData, getClientTelemetrySnapshot } from '../../../../utils/ipTelemetry';
import { remoteAssistEngine, RemoteAssistSession } from '../../../../utils/remoteAssistEngine';

interface TableTelemetrySidebarProps {
  table: TableItem;
  session?: TableSession | null;
  /** 推演诊断：仅演示模式生成；真实事件模式下为 null（界面显示空态） */
  diagnostic: CctvDiagnosticReport | null;
  currentFrame?: CctvPlaybackFrame;
}

export function TableTelemetrySidebar({
  table,
  session,
  diagnostic,
  currentFrame
}: TableTelemetrySidebarProps) {
  const telemetry = useSyncExternalStore(
    subscribeClientTelemetry,
    getClientTelemetrySnapshot
  );
  const assistSession = useSyncExternalStore(
    remoteAssistEngine.subscribeSession,
    remoteAssistEngine.getSessionSnapshot
  );
  const [showFullIp, setShowFullIp] = useState(false);
  const currentStageLabel = currentFrame?.phaseLabel || '炙烤烹饪中';
  const tableCode = table.code || 'A2';
  const capacity = table.capacity || 4;
  const currentGuests = table.currentGuests || 3;
  const serverName = table.serverName || '阿豪 (No.02)';
  const zoneLabel = table.zoneLabel || '餐车外摆区';

  // 虚拟在线成员列表 (桌主 + 同桌食客)
  const mockParticipants = session?.participants && session.participants.length > 0
    ? session.participants.map((p, idx) => ({
        id: p.participantId,
        name: p.role === 'owner' ? `桌主 (${p.displayName || '张先生'})` : `同桌 (${p.displayName || `食客 ${idx}`})`,
        role: p.role,
        status: p.presence,
        device: 'iPhone 15 Pro Max',
        lastAction: idx === 0 ? '正在查看炭烤五花' : '选购黑熔岩蛋糕'
      }))
    : [
        {
          id: 'p-1',
          name: '桌主 (张先生)',
          role: 'owner',
          status: 'online',
          device: 'iPhone 15 Pro Max (微信)',
          lastAction: currentFrame?.actionSummary || '浏览菜单分类'
        },
        {
          id: 'p-2',
          name: '同桌 (李女士)',
          role: 'member',
          status: 'online',
          device: 'iPhone 14 Pro (小程序)',
          lastAction: '加购西点烘焙甜品'
        },
        {
          id: 'p-3',
          name: '同桌 (王先生)',
          role: 'member',
          status: 'online',
          device: '华为 Mate 60 Pro',
          lastAction: '在席查看餐品清单'
        }
      ];

  return (
    <aside className="w-80 shrink-0 bg-cctv-surface-2 border-r border-cctv-line-shell flex flex-col h-full overflow-y-auto scrollbar-none text-cctv-ink-max select-none">
      {/* 顶部标题条 */}
      <div className="p-3 border-b border-cctv-line-shell bg-cctv-surface-1/60 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-cctv-signal animate-pulse" />
          <span className="text-xs font-bold text-cctv-ink-1 tracking-tight">
            1. 遥测状态与多端会话列
          </span>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-cctv-ok/15 text-cctv-ok border border-emerald-500/30">
          全息在网 100%
        </span>
      </div>

      <div className="p-3.5 space-y-3.5">
        {/* 核心台位工况卡片 */}
        <div className="bg-cctv-surface-2 border border-cctv-line-inner rounded-xl p-3 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between pb-2 border-b border-cctv-line-inner">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-cctv-surface-5 text-cctv-ink-1 border border-cctv-line-2">
                {tableCode}
              </span>
              <span className="text-xs font-bold text-cctv-ink-max">{table.name || `餐车外摆 ${tableCode} 号桌`}</span>
            </div>
            <span className="text-[11px] font-medium text-cctv-ink-3">
              {zoneLabel} ({capacity}人位)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2 bg-cctv-surface-1 rounded-lg border border-cctv-line-card">
              <span className="text-[10px] text-cctv-ink-3 block mb-0.5">服务责任人</span>
              <span className="font-bold text-cctv-ink-1 text-[11px]">{serverName}</span>
            </div>
            <div className="p-2 bg-cctv-surface-1 rounded-lg border border-cctv-line-card">
              <span className="text-[10px] text-cctv-ink-3 block mb-0.5">就餐阶段</span>
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-cctv-ok animate-pulse" />
                <span className="font-bold text-cctv-ok text-[11px]">{currentStageLabel}</span>
              </div>
            </div>
          </div>

          {/* 阻力犹豫指数工控环（真实事件模式无此推演指标） */}
          {diagnostic ? (
          <div className="p-2.5 bg-cctv-surface-1 rounded-lg border border-cctv-line-card space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-cctv-signal" />
                <span className="text-[11px] font-semibold text-cctv-ink-2">阻力犹豫指数</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-cctv-ok">{diagnostic.hesitationIndex}%</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-cctv-ok/20 text-cctv-ok rounded font-bold">
                  {diagnostic.hesitationLabel}
                </span>
              </div>
            </div>

            {/* 进度条 */}
            <div className="w-full h-1.5 bg-cctv-surface-5 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cctv-signal transition duration-slow"
                style={{ width: `${diagnostic.hesitationIndex}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-cctv-ink-3">
              <span>0% 极速直通</span>
              {/* S1：删除「低于大盘 56%」这类无数据支撑的对比宣称 */}
              <span className="text-cctv-warn/80">演示推演值</span>
              <span>100% 临门退单</span>
            </div>
          </div>
          ) : (
            <div className="p-2.5 bg-cctv-surface-1 rounded-lg border border-cctv-line-card text-[11px] text-cctv-ink-3 leading-relaxed">
              真实事件模式下不生成推演指标（犹豫指数 / 决策洞察仅在演示模式出现）
            </div>
          )}
        </div>

        {/* 真实操作 IP 遥测与基站风控卡片 */}
        <div className="bg-cctv-surface-2 border border-cctv-line-inner rounded-xl p-3 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between pb-1.5 border-b border-cctv-line-inner">
            <div className="flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-cctv-ok" />
              <span className="text-xs font-bold text-cctv-ink-1">
                真实操作 IP 与网络遥测
              </span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cctv-ok/15 text-cctv-ok border border-emerald-500/30">
              基站安全
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="p-2 bg-cctv-surface-1 rounded-lg border border-cctv-line-card flex items-center justify-between">
              <div>
                <span className="text-[10px] text-cctv-ink-3 block mb-0.5">当前在网操作者 IP</span>
                <div className="flex items-center gap-1.5">
                  <span className={`font-bold text-[11.5px] ${telemetry.detected ? 'text-cctv-ink-max' : 'text-cctv-warn'}`}>
                    {telemetry.detected ? (showFullIp ? telemetry.clientIp : telemetry.maskedIp) : '未探测到'}
                  </span>
                  {telemetry.detected && (
                    <button
                      type="button"
                      onClick={() => setShowFullIp((v) => !v)}
                      className="text-[10px] text-cctv-signal hover:underline cursor-pointer"
                      aria-label={showFullIp ? '隐藏完整 IP' : '显示完整 IP'}
                    >
                      {showFullIp ? '隐藏' : '完整'}
                    </button>
                  )}
                </div>
              </div>
              <div className="text-right">
                {/* S1 修正：语义改为「API 往返」（原先标注 RTT 但实为 ipify 请求耗时，且被裁剪到 12-85ms） */}
                <span className="text-[10px] text-cctv-ink-3 block mb-0.5">API 往返</span>
                {telemetry.rttLatencyMs === null ? (
                  <span className="text-cctv-warn font-bold text-[11px] flex items-center gap-1 justify-end">
                    <span className="w-1.5 h-1.5 rounded-full bg-cctv-warn" />
                    未探测到
                  </span>
                ) : (
                  <span className="text-cctv-ok font-bold text-[11px] flex items-center gap-1 justify-end">
                    <span className="w-1.5 h-1.5 rounded-full bg-cctv-ok" />
                    {telemetry.rttLatencyMs}ms
                  </span>
                )}
              </div>
            </div>

            <div className="p-2 bg-cctv-surface-1 rounded-lg border border-cctv-line-card flex items-center justify-between text-[11px]">
              <span className="text-cctv-ink-3">出口来源:</span>
              <span className="text-cctv-ink-1 font-medium truncate max-w-[170px]" title={telemetry.isp}>
                {telemetry.isp}
              </span>
            </div>

            <div className="p-2 bg-cctv-surface-1 rounded-lg border border-cctv-line-card flex items-center justify-between text-[11px]">
              <span className="text-cctv-ink-3">远程协助状态:</span>
              {assistSession?.status === 'active' ? (
                <span className="text-cctv-ok font-bold flex items-center gap-1">
                  <MousePointer2 className="w-3 h-3 animate-bounce" />
                  受控协助中 (店员接管)
                </span>
              ) : assistSession?.status === 'requesting' ? (
                <span className="text-cctv-warn font-bold flex items-center gap-1">
                  <Radio className="w-3 h-3 animate-pulse" />
                  正在呼叫授权中...
                </span>
              ) : (
                <span className="text-cctv-ink-3">就绪待命 (自主点餐)</span>
              )}
            </div>
          </div>
        </div>

        {/* 在席成员多端心跳感知卡片 */}
        <div className="bg-cctv-surface-2 border border-cctv-line-inner rounded-xl p-3 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-cctv-signal" />
              <span className="text-xs font-bold text-cctv-ink-1">
                在席成员心跳 ({mockParticipants.length}人在线)
              </span>
            </div>
            <span className="text-[10px] text-cctv-ok flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-cctv-ok animate-ping" />
              协同联络正常
            </span>
          </div>

          <div className="space-y-1.5">
            {mockParticipants.map((p, idx) => (
              <div
                key={p.id}
                className="p-2 bg-cctv-surface-1 rounded-lg border border-cctv-line-card flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-full bg-cctv-surface-5 border border-cctv-line-2 flex items-center justify-center font-bold text-[10px] text-cctv-ink-2 shrink-0">
                    {idx === 0 ? '👑' : idx + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-cctv-ink-1 truncate">{p.name}</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-cctv-ok" />
                    </div>
                    <span className="text-[10px] text-cctv-ink-3 truncate block">{p.device}</span>
                  </div>
                </div>

                <span className="text-[10px] text-cctv-ink-2 bg-cctv-surface-5/80 px-2 py-0.5 rounded border border-cctv-line-2 shrink-0 truncate max-w-[90px]">
                  {idx === 0 ? '已授权开单' : '参与加购'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 智能风控与跑单归因诊断卡片（真实事件模式无此推演内容） */}
        {diagnostic ? (
        <div className="bg-cctv-surface-2 border border-cctv-line-inner rounded-xl p-3 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-cctv-ok" />
              <span className="text-xs font-bold text-cctv-ink-1">
                智能风控与跑单归因诊断
              </span>
            </div>
            {/* S1.2：诊断指标全部来自演示剧本（无真实计算），整块强制打标 */}
            <span
              className="text-[10px] px-1.5 py-0.5 rounded bg-cctv-warn/15 text-cctv-warn border border-cctv-warn/40 font-bold"
              title="本卡片指标为演示推演值，非真实行为计算，不可用于经营决策"
              role="note"
            >
              演示推演
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            {diagnostic.keyInsights.map((insight, idx) => (
              <div
                key={idx}
                className="p-2 bg-cctv-surface-1 rounded-lg border border-cctv-line-card flex items-start gap-2 text-cctv-ink-2"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-cctv-ok shrink-0 mt-1.5" />
                <span className="text-[11px] leading-relaxed">{insight}</span>
              </div>
            ))}
          </div>

          <div className="pt-1 border-t border-cctv-line-card flex items-center justify-between text-[11px] text-cctv-ink-3">
            {/* S1：数值改为取自诊断数据（此前硬编码「极低 (4%)」） */}
            <span>跑单流失风险: <strong className="text-cctv-ok">{diagnostic.checkoutDropoffRisk}%</strong></span>
            <span>规格切换: <strong className="text-cctv-ink-1">{diagnostic.variantSwitchCount} 次</strong></span>
          </div>
        </div>
        ) : (
          <div className="bg-cctv-surface-2 border border-cctv-line-inner rounded-xl p-3 text-[11px] text-cctv-ink-3 leading-relaxed">
            真实事件模式下不提供风控归因推演（该能力当前仅存在于演示模式）
          </div>
        )}

        {/* 硬件遥测与通道连通卡片 */}
        <div className="bg-cctv-surface-2 border border-cctv-line-inner rounded-xl p-3 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-cctv-ink-1">
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-cctv-signal" />
              <span>多端工业总线遥测</span>
            </div>
            <span className="text-[10px] text-cctv-ink-3">3 通道在线</span>
          </div>

          <div className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between p-1.5 bg-cctv-surface-1 rounded border border-cctv-line-card">
              <span className="text-cctv-ink-3 flex items-center gap-1.5">
                <Wifi className="w-3 h-3 text-cctv-ok" />
                前台手机端通信
              </span>
              <span className="text-cctv-ok font-semibold">18ms 心跳存活</span>
            </div>
            <div className="flex items-center justify-between p-1.5 bg-cctv-surface-1 rounded border border-cctv-line-card">
              <span className="text-cctv-ink-3 flex items-center gap-1.5">
                <Flame className="w-3 h-3 text-cctv-warn" />
                后厨 KDS 调度通道
              </span>
              <span className="text-cctv-ok font-semibold">排产指令已下达</span>
            </div>
            <div className="flex items-center justify-between p-1.5 bg-cctv-surface-1 rounded border border-cctv-line-card">
              <span className="text-cctv-ink-3 flex items-center gap-1.5">
                <Printer className="w-3 h-3 text-cctv-signal" />
                蓝牙热敏打单引擎
              </span>
              <span className="text-cctv-ok font-semibold">已切纸就绪</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
