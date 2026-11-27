import React, { useState, useRef, useEffect } from 'react';
import {
  MapPin,
  Camera,
  FileText,
  Radio,
  Zap,
  Flame,
  AlertTriangle,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Copy,
  ExternalLink,
  Volume2,
  Bike,
  Store,
  User,
  ShoppingBag,
  Users,
  UtensilsCrossed,
  ChevronRight,
  Maximize2,
  Check,
  Award,
  AlertCircle,
  CreditCard,
  Play,
  Pause,
  ShieldAlert,
  Timer,
  CheckCheck,
  Sparkles,
  MessageSquare,
  History,
  Activity
} from 'lucide-react';
import { matchDishImageUrl } from '../../utils/dishImageMatcher';
import { voiceMessageEngine } from '../../utils/voiceMessageEngine';
import { SLASupervisionInfo } from '../../utils/chatHub';
import { FeishuQuotedBubble } from './FeishuQuoteBanner';
import { MediaEvidenceLightbox } from './MediaEvidenceLightbox';
import { ExceptionWorkflowCard } from './ExceptionWorkflowCard';

export interface MaterialMessageBubbleProps {
  text: string;
  isSelf: boolean;
  senderRole?: 'user' | 'rider' | 'merchant' | 'platform' | 'system';
  senderName?: string;
  time?: string;
  type?: string;
  voiceDuration?: number;
  voiceTranscribed?: string;
  voiceAudioUrl?: string;
  voiceAudioBase64?: string;
  voiceWaveform?: number[];
  isListened?: boolean;
  onVoiceListened?: () => void;
  isRecalled?: boolean;
  recalledBy?: string;
  originalTextBeforeRecall?: string;
  onReEditRecall?: (text: string) => void;
  exceptionWorkflow?: any;
  onWorkflowAction?: (action: 'accept' | 'refund' | 'view_berth', payload?: any) => void;
  orderNo?: string;
  messageId?: string;
  slaSupervision?: SLASupervisionInfo;
  onSLAAction?: (action: 'respond' | 'resolve' | 'log', payload?: any) => void;
  statusChangeInfo?: {
    fromStatus?: string;
    toStatus?: string;
    title?: string;
    description?: string;
    actionOperator?: string;
    operatorRole?: string;
  };
  quoteReply?: {
    id: string;
    senderName: string;
    senderRole: any;
    text: string;
  };
  onLocateMessage?: (targetId: string) => void;
  onQuickAction?: (actionType: string, payload?: any) => void;
  showToast?: (title: string, desc?: string) => void;
  playWalkieTalkieBeep?: () => void;
  playChimeSound?: () => void;
  paymentStatus?: 'unpaid' | 'paid';
  onPayBill?: (amount: number, orderNo: string) => void;
  onRemindPayment?: (orderNo: string) => void;
  onConfirmPaymentReceived?: (orderNo: string) => void;
  viewerRole?: 'user' | 'rider' | 'merchant' | 'platform';
}

// 检查是否为纯 Emoji 消息 (1 到 4 个常用 Emoji)
function isPureEmojiMessage(str: string): boolean {
  const trimmed = str.trim();
  if (!trimmed || trimmed.length > 16) return false;
  // 正则匹配常见 Emoji 与相关符号
  const emojiRegex = /^(\p{Extended_Pictographic}|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]|\uD83E[\uDD00-\uDDFF]|\s)+$/u;
  return emojiRegex.test(trimmed) && !trimmed.includes('【') && !trimmed.includes(':');
}

export const MaterialMessageBubble: React.FC<MaterialMessageBubbleProps> = ({
  text,
  isSelf,
  senderRole = 'user',
  senderName = '',
  time = '',
  type = 'text',
  voiceDuration = 5,
  voiceTranscribed = '',
  voiceAudioUrl,
  voiceAudioBase64,
  voiceWaveform = [16, 24, 32, 20, 28, 40, 36, 18, 26, 30, 22, 14, 28],
  isListened = false,
  onVoiceListened,
  isRecalled = false,
  recalledBy,
  originalTextBeforeRecall,
  onReEditRecall,
  exceptionWorkflow,
  onWorkflowAction,
  orderNo = 'UR-9821',
  messageId,
  slaSupervision,
  onSLAAction,
  statusChangeInfo,
  quoteReply,
  onLocateMessage,
  onQuickAction,
  showToast = () => {},
  playWalkieTalkieBeep = () => {},
  playChimeSound = () => {},
  paymentStatus,
  onPayBill,
  onRemindPayment,
  onConfirmPaymentReceived,
  viewerRole = 'user'
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [playbackProgress, setPlaybackProgress] = useState<number>(0);
  const [playbackCurrentTime, setPlaybackCurrentTime] = useState<number>(0);
  const [playbackTotalDuration, setPlaybackTotalDuration] = useState<number>(voiceDuration || 5);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('影像留存');
  const [isAddingSLALog, setIsAddingSLALog] = useState(false);
  const [slaLogInput, setSlaLogInput] = useState('');
  const [isResolvingSLA, setIsResolvingSLA] = useState(false);
  const [slaResolveInput, setSlaResolveInput] = useState('');
  const [showAllSLALogs, setShowAllSLALogs] = useState(false);
  const [nowTimestamp, setNowTimestamp] = useState<number>(Date.now());
  const voicePlayerRef = useRef<{ stop: () => void } | null>(null);

  const hasSLACard = type === 'sla_supervision' || Boolean(slaSupervision);
  const isSLAResolved =
    slaSupervision?.status === 'resolved' || slaSupervision?.status === 'overdue_resolved';

  // 定时器用于实时刷新 SLA 倒计时和等待耗时 (仅在未解决的工单上启动)
  useEffect(() => {
    if (hasSLACard && !isSLAResolved) {
      const timer = setInterval(() => {
        setNowTimestamp(Date.now());
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [hasSLACard, isSLAResolved]);

  useEffect(() => {
    return () => {
      if (voicePlayerRef.current) {
        voicePlayerRef.current.stop();
        voicePlayerRef.current = null;
      }
    };
  }, []);

  const copyToClipboard = (content: string, label: string) => {
    try {
      navigator.clipboard.writeText(content);
      setCopiedKey(label);
      showToast('已复制到剪贴板', `${label}: ${content}`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('复制失败', '请手动选中复制');
    }
  };

  // 消息已撤回渲染
  if (isRecalled) {
    const roleNameMap: Record<string, string> = {
      merchant: '餐车商家',
      rider: '专线骑手',
      user: '顾客',
      platform: '调度总控'
    };
    const who = isSelf ? '您' : roleNameMap[recalledBy || senderRole] || '对方';
    return (
      <div className="py-1 px-3 text-center text-xs text-[#A8A6A1] font-sans italic flex items-center justify-center gap-2 select-none">
        <span>{who}撤回了一条消息</span>
        {isSelf && originalTextBeforeRecall && onReEditRecall && (
          <button
            type="button"
            onClick={() => onReEditRecall(originalTextBeforeRecall)}
            className="not-italic text-[#1a4d88] hover:text-[#174578] font-medium underline underline-offset-2 cursor-pointer text-xs"
          >
            重新编辑
          </button>
        )}
      </div>
    );
  }

  // 结构化异常工单卡片渲染
  if (exceptionWorkflow) {
    return (
      <ExceptionWorkflowCard
        message={
          {
            id: 'temp-wf',
            orderNo,
            senderRole,
            senderName,
            time,
            text,
            exceptionWorkflow
          } as any
        }
        activeRole={senderRole as any}
        isSelf={isSelf}
        onAction={onWorkflowAction}
        showToast={showToast}
        playChimeSound={playChimeSound}
      />
    );
  }

  // 0. 语音消息渲染 (type === 'voice')
  if (type === 'voice') {
    const cleanTranscription = (voiceTranscribed || text || '')
      .replace(/^【语音消息】：?/, '')
      .replace(/^【语音已转文字】：?/, '')
      .replace(/^语音转文字：/, '')
      .trim();

    const waveBase =
      voiceWaveform && voiceWaveform.length > 0
        ? voiceWaveform
        : [25, 45, 75, 90, 80, 50, 95, 70, 40, 85, 60, 45, 30];
    const playedBarsCount = Math.floor(playbackProgress * waveBase.length);
    const charsList = cleanTranscription.split('');
    const totalChars = charsList.length;
    const activeCharIndex = isAudioPlaying && totalChars > 0 ? Math.min(totalChars - 1, Math.floor(playbackProgress * totalChars)) : -1;

    const toggleVoice = () => {
      if (isAudioPlaying) {
        if (voicePlayerRef.current) {
          voicePlayerRef.current.stop();
          voicePlayerRef.current = null;
        }
        setIsAudioPlaying(false);
        setPlaybackProgress(0);
        setPlaybackCurrentTime(0);
        return;
      }

      playWalkieTalkieBeep();
      setIsAudioPlaying(true);
      setPlaybackProgress(0);
      setPlaybackCurrentTime(0);

      const ctrl = voiceMessageEngine.playVoice(
        voiceAudioBase64 || voiceAudioUrl,
        cleanTranscription,
        voiceDuration || 5,
        () => {
          setIsAudioPlaying(false);
          setPlaybackProgress(1.0);
          voicePlayerRef.current = null;
          if (onVoiceListened) {
            onVoiceListened();
          }
          setTimeout(() => {
            setPlaybackProgress(0);
            setPlaybackCurrentTime(0);
          }, 800);
        },
        playbackRate,
        (prog, cur, total) => {
          setPlaybackProgress(prog);
          setPlaybackCurrentTime(cur);
          if (total) setPlaybackTotalDuration(total);
        }
      );
      voicePlayerRef.current = ctrl;
    };

    const formatSec = (sec: number) => {
      const s = Math.floor(sec);
      const mins = Math.floor(s / 60);
      const rem = s % 60;
      return `${mins}:${String(rem).padStart(2, '0')}`;
    };

    return (
      <div className={`w-[260px] sm:w-[310px] p-3.5 rounded-2xl font-sans space-y-3 border shadow-sm backdrop-blur-sm transition duration-normal ${
        isSelf 
          ? 'bg-[#111827] text-white border-[#37352F] rounded-tr-xs' 
          : 'bg-white/98 text-[#111827] border-[#E2E2DF]/90 rounded-tl-xs shadow-md/5'
      }`}>
        {/* 声学控制与声波脉冲主控条 */}
        <div className="flex items-center justify-between gap-2.5">
          {/* 拟态真实对讲播放按键 (带有声学脉冲外环动画) */}
          <button
            type="button"
            onClick={toggleVoice}
            className={`relative group flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition active:scale-95 shrink-0 select-none ${
              isSelf
                ? 'bg-white text-[#001020] hover:bg-[#F6F6F4] shadow-sm'
                : 'bg-[#111827] text-white hover:bg-black shadow-sm'
            }`}
          >
            {isAudioPlaying && (
              <span className="absolute -inset-1 rounded-full bg-[#4d7a45]/25 animate-ping pointer-events-none" />
            )}
            {isAudioPlaying ? (
              <Pause className="w-3.5 h-3.5 text-[#2b593f] fill-[#2b593f] shrink-0" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="tabular-nums tracking-tight">
              {isAudioPlaying
                ? `${formatSec(playbackCurrentTime)}`
                : `${voiceDuration || 5}" 语音`}
            </span>
          </button>

          {/* 拟态高保真多频段声波波形 (播放中拟真频段上下跃动 + 播放进度流光着色) */}
          <div
            className="flex items-center gap-0.5 flex-1 justify-center h-6 px-1 cursor-pointer select-none"
            onClick={toggleVoice}
            title={isAudioPlaying ? '点击暂停' : '点击收听'}
          >
            {waveBase.map((baseH, i) => {
              const isPlayed = isAudioPlaying && i <= playedBarsCount;
              const animDuration = (0.38 + (i % 5) * 0.1).toFixed(2);
              const animDelay = ((i * 0.06) % 0.35).toFixed(2);
              return (
                <span
                  key={i}
                  className={`w-1 rounded-full transition duration-100 origin-bottom ${
                    isPlayed
                      ? 'bg-[#4d7a45] shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                      : isAudioPlaying
                      ? isSelf
                        ? 'bg-[#a3c79a]/40'
                        : 'bg-[#2b593f]/35'
                      : isSelf
                      ? 'bg-[#71767B]'
                      : 'bg-[#D3D1CB]'
                  }`}
                  style={{
                    height: `${Math.max(20, (baseH || 30) * 0.65)}%`,
                    animation: isAudioPlaying
                      ? `sound-wave ${animDuration}s ease-in-out ${animDelay}s infinite alternate`
                      : 'none'
                  }}
                />
              );
            })}
          </div>

          {/* 右侧：倍速切换微标签 (1.0x / 1.5x / 2.0x) 与 已听回执 */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const nextRate = playbackRate === 1.0 ? 1.5 : playbackRate === 1.5 ? 2.0 : 1.0;
                setPlaybackRate(nextRate);
                showToast('已切换语音倍速', `当前播放速率: ${nextRate}x`);
              }}
              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums border cursor-pointer transition shadow-3xs ${
                isSelf
                  ? 'bg-[#37352F] text-[#E2E2DF] border-[#5A5854] hover:bg-[#5A5854]'
                  : 'bg-[#F6F6F4] text-[#5A5854] border-[#E2E2DF] hover:bg-[#E2E2DF]'
              }`}
              title="切换播放倍速"
            >
              {playbackRate}x
            </button>

            {isListened && (
              <span
                className={`text-[9px] tabular-nums px-1.5 py-0.2 rounded border font-medium ${
                  isSelf
                    ? 'text-[#a3c79a] border-[#4d7a45]/40 bg-[#16301f]/60'
                    : 'text-[#244c35] border-[#a3c79a] bg-[#edf3ec]'
                }`}
              >
                已听
              </span>
            )}
          </div>
        </div>

        {/* 底部转文字卡片：逐字声学同步高亮 + 声效头光标跟随 */}
        {cleanTranscription && (
          <div className={`pt-2.5 border-t space-y-2 transition duration-fast ${
            isSelf ? 'border-[#37352F]' : 'border-[#F6F6F4]'
          }`}>
            <div className="flex items-center justify-between text-[11px] select-none">
              <div className="flex items-center gap-1.5">
                <span className={`relative flex h-2 w-2`}>
                  {isAudioPlaying ? (
                    <>
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#7fae76] opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#4d7a45] animate-pulse-dot" />
                    </>
                  ) : (
                    <span className={`h-2 w-2 rounded-full ${isSelf ? 'bg-[#71767B]' : 'bg-[#D3D1CB]'}`} />
                  )}
                </span>
                <span className={`font-medium ${isSelf ? 'text-[#A8A6A1]' : 'text-[#8A9096]'}`}>
                  {isAudioPlaying ? '实时声学同传 · 逐字同步中' : '语音已转文字'}
                </span>
              </div>

              <div className="tabular-nums text-[10px] text-[#A8A6A1]">
                {isAudioPlaying ? (
                  <span className="text-[#2b593f] font-bold">
                    {formatSec(playbackCurrentTime)} / {formatSec(playbackTotalDuration)}
                  </span>
                ) : (
                  <span>共 {totalChars} 字</span>
                )}
              </div>
            </div>

            {/* 逐字跟随文本容器 (逐字变色与当前高亮音标定位) */}
            <div
              onClick={toggleVoice}
              className={`p-2.5 rounded-xl text-[12.5px] leading-relaxed break-words font-normal tracking-wide transition select-text cursor-pointer ${
                isSelf
                  ? 'bg-[#001020]/70 text-[#F6F6F4] border border-[#37352F]/80 hover:border-[#5A5854]'
                  : 'bg-[#FCFCFB] text-[#37352F] border border-[#E2E2DF]/70 hover:border-[#D3D1CB]'
              }`}
            >
              {charsList.map((char, cIdx) => {
                const isSpoken = isAudioPlaying && cIdx < activeCharIndex;
                const isCurrent = isAudioPlaying && cIdx === activeCharIndex;

                if (isCurrent) {
                  return (
                    <span
                      key={cIdx}
                      className="relative inline-block px-1 -mx-0.5 rounded font-bold text-white bg-[#2b593f] shadow-sm ring-2 ring-[#7fae76]/60 scale-110 z-10 transition-transform duration-75"
                    >
                      {char}
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-[#7fae76] rounded-full animate-ping" />
                    </span>
                  );
                }

                if (isSpoken) {
                  return (
                    <span
                      key={cIdx}
                      className={`font-semibold transition-colors duration-100 ${
                        isSelf
                          ? 'text-[#a3c79a] bg-[#16301f]/40 rounded-xs'
                          : 'text-[#244c35] bg-[#dfe9dc]/70 rounded-xs'
                      }`}
                    >
                      {char}
                    </span>
                  );
                }

                return (
                  <span
                    key={cIdx}
                    className={`transition-colors duration-fast ${
                      isAudioPlaying ? (isSelf ? 'text-[#8A9096]' : 'text-[#A8A6A1]') : ''
                    }`}
                  >
                    {char}
                  </span>
                );
              })}
            </div>

            {/* 逐字同步微型进度条 */}
            {isAudioPlaying && (
              <div className="h-1 w-full bg-[#E2E2DF]/80 dark:bg-[#37352F] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#4d7a45] via-[#7f9fc4] to-[#7fae76] rounded-full transition duration-75"
                  style={{ width: `${Math.min(100, Math.max(0, Math.round(playbackProgress * 100)))}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // 0.05 SLA 督办工单卡片嵌入 (type === 'sla_supervision' || slaSupervision)
  if (type === 'sla_supervision' || slaSupervision) {
    const s = slaSupervision || {
      ticketId: `SLA-${orderNo}-902`,
      level: 'P1',
      category: 'merchant_delay',
      categoryLabel: '高峰履约保效督办',
      title: '时效协同督办',
      description: text || '平台智能调度算法已挂载本单时效督办。',
      status: 'in_progress',
      slaTargetSeconds: 180,
      triggeredAt: Date.now() - 60000,
      deadlineAt: Date.now() + 120000,
      logs: []
    };

    const isResolved = s.status === 'resolved' || s.status === 'overdue_resolved';
    const isPending = s.status === 'pending';
    const isInProgress = s.status === 'in_progress';

    // 计算倒计时或已耗时
    const elapsedSinceTrigger = Math.max(0, Math.round((nowTimestamp - s.triggeredAt) / 1000));
    const remainingSeconds = Math.max(0, Math.round((s.deadlineAt - nowTimestamp) / 1000));
    const isOverdue = nowTimestamp > s.deadlineAt && !isResolved;

    const formatDuration = (totalSec: number) => {
      const mins = Math.floor(totalSec / 60);
      const rem = totalSec % 60;
      return `${mins}分${String(rem).padStart(2, '0')}秒`;
    };

    const levelBadge = {
      P0: { label: 'P0 特急督办 · 15m 红线', bg: 'bg-[#ba1a1a] text-white shadow-[#f0c9c6]' },
      P1: { label: 'P1 紧急协同 · 3m 履约时限', bg: 'bg-[#c26d00] text-white shadow-[#ecd9a8]' },
      P2: { label: 'P2 日常巡检督办', bg: 'bg-[#1c5598] text-white shadow-[#c9d8ec]' }
    }[s.level || 'P1'] || { label: 'P1 紧急协同 · 3m 履约时限', bg: 'bg-[#c26d00] text-white shadow-[#ecd9a8]' };

    return (
      <div className="w-[300px] sm:w-[340px] bg-white border border-[#E2E2DF]/90 rounded-2xl shadow-md font-sans overflow-hidden text-[#37352F] transition">
        {/* 顶部标题栏与级别 */}
        <div className="bg-gradient-to-r from-[#111827] to-[#37352F] text-white px-3.5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldAlert className="w-4 h-4 text-[#c99b3a] shrink-0" />
            <span className="font-bold text-xs tracking-tight truncate">SLA 履约督办工单</span>
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs ${levelBadge.bg}`}>
            {s.level || 'P1'}
          </span>
        </div>

        {/* 工单主体内容 */}
        <div className="p-3.5 space-y-3">
          {/* 状态与单号 */}
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 tabular-nums text-[11px] text-[#8A9096]">
              <span>单号:</span>
              <span className="font-semibold text-[#37352F]">{s.ticketId}</span>
            </div>
            <div>
              {isResolved ? (
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                  s.isMetSLA
                    ? 'bg-[#dfe9dc] text-[#1f4230] border border-[#c4dcbc]'
                    : 'bg-[#f7e9c9] text-[#7a4200] border border-[#ecd9a8]'
                }`}>
                  <CheckCircle2 className="w-3 h-3 text-[#2b593f]" />
                  {s.isMetSLA ? '履约达标办结' : '超时解决办结'}
                </span>
              ) : isPending ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#f7e9c9] text-[#7a4200] border border-[#ecd9a8] animate-pulse">
                  <Clock className="w-3 h-3 text-[#a85b00]" />
                  待接单响应
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#dbe6f5] text-[#143c68] border border-[#c9d8ec]">
                  <Activity className="w-3 h-3 text-[#1a4d88] animate-spin" />
                  督办处置中
                </span>
              )}
            </div>
          </div>

          {/* 督办事项标题与说明 */}
          <div className="bg-[#FCFCFB] rounded-xl p-2.5 border border-[#E2E2DF]/70 space-y-1">
            <div className="text-xs font-bold text-[#111827] flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-[#c26d00] fill-[#c26d00]" />
              <span>{s.title}</span>
            </div>
            <p className="text-[11.5px] text-[#71767B] leading-relaxed font-normal">
              {s.description}
            </p>
          </div>

          {/* 关键 SLA 时间与指标跟进看板 (跟进与记录解决时间) */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            {/* 首次响应指标 */}
            <div className="p-2 rounded-lg bg-[#FCFCFB]/80 border border-[#E2E2DF]/60">
              <div className="text-[10px] text-[#A8A6A1] font-medium">首次响应</div>
              <div className="tabular-nums font-bold text-[#37352F] mt-0.5">
                {s.firstResponseSeconds
                  ? `${s.firstResponseSeconds}秒 · 已响应`
                  : `等待中 (${elapsedSinceTrigger}s)`}
              </div>
              <div className="text-[9.5px] text-[#A8A6A1] mt-0.5 truncate">
                {s.firstResponseByName ? `${s.firstResponseByName}` : '等待协同方确认'}
              </div>
            </div>

            {/* 解决时效指标 (已解决显示解决耗时，未解决显示倒计时) */}
            <div className={`p-2 rounded-lg border ${
              isResolved
                ? s.isMetSLA
                  ? 'bg-[#edf3ec]/70 border-[#c4dcbc]/80'
                  : 'bg-[#fdf6e3]/70 border-[#ecd9a8]/80'
                : isOverdue
                ? 'bg-[#fdf0ef]/80 border-[#f0c9c6]/80'
                : 'bg-[#FCFCFB]/80 border-[#E2E2DF]/60'
            }`}>
              <div className="text-[10px] font-medium text-[#8A9096] flex items-center justify-between">
                <span>{isResolved ? '解决总耗时' : '承诺履约倒计时'}</span>
                {isOverdue && <span className="text-[#a01616] font-bold">已超时</span>}
              </div>
              <div className={`tabular-nums font-bold mt-0.5 ${
                isResolved
                  ? s.isMetSLA
                    ? 'text-[#244c35]'
                    : 'text-[#8f4d00]'
                  : isOverdue
                  ? 'text-[#a01616]'
                  : 'text-[#111827]'
              }`}>
                {isResolved
                  ? formatDuration(s.resolutionSeconds || elapsedSinceTrigger)
                  : isOverdue
                  ? `超时 +${formatDuration(elapsedSinceTrigger - s.slaTargetSeconds)}`
                  : `剩 ${formatDuration(remainingSeconds)}`}
              </div>
              <div className="text-[9.5px] text-[#A8A6A1] mt-0.5 truncate">
                目标时限: {s.slaTargetSeconds}s ({Math.round(s.slaTargetSeconds / 60)}分钟)
              </div>
            </div>
          </div>

          {/* 解决结论说明 */}
          {s.resolutionNote && (
            <div className={`p-2 rounded-lg text-xs leading-relaxed border ${
              s.isMetSLA
                ? 'bg-[#edf3ec] text-[#1a3b29] border-[#c4dcbc]'
                : 'bg-[#fdf6e3] text-[#6b3900] border-[#ecd9a8]'
            }`}>
              <div className="font-bold flex items-center gap-1 text-[11px] mb-0.5">
                <CheckCheck className="w-3.5 h-3.5" />
                <span>办结审计结论 (解决人: {s.resolvedByName || '协同中枢'}):</span>
              </div>
              <p className="text-[11px]">{s.resolutionNote}</p>
            </div>
          )}

          {/* 督办全流程日志流 (可展开/折叠) */}
          {s.logs && s.logs.length > 0 && (
            <div className="pt-2 border-t border-[#F6F6F4] space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-semibold text-[#71767B] flex items-center gap-1">
                  <History className="w-3 h-3 text-[#A8A6A1]" />
                  <span>协同跟进轨迹 ({s.logs.length}条)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllSLALogs(!showAllSLALogs)}
                  className="text-[#1a4d88] hover:text-[#174578] font-medium cursor-pointer"
                >
                  {showAllSLALogs ? '收起' : '查看明细'}
                </button>
              </div>

              {(showAllSLALogs ? s.logs : s.logs.slice(-2)).map((log, idx) => (
                <div key={idx} className="text-[10.5px] bg-[#FCFCFB]/70 p-1.5 rounded border border-[#F6F6F4] flex items-start gap-1.5">
                  <span className="tabular-nums text-[#A8A6A1] shrink-0 mt-0.5">{log.timeStr}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-[#5A5854]">[{log.action}]</span>
                      <span className="text-[#8A9096] font-medium">{log.operatorName}:</span>
                    </div>
                    {log.note && <div className="text-[#71767B] mt-0.5 break-words">{log.note}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 交互操作区 (嵌入在消息上下文中，支持接单响应、跟进记录、标记解决) */}
          {!isResolved && (
            <div className="pt-2.5 border-t border-[#F6F6F4] space-y-2">
              {isPending && (
                <button
                  type="button"
                  onClick={() => {
                    if (onSLAAction) {
                      onSLAAction('respond', { note: '已确认接单，已排入即时加急处置通道' });
                    }
                  }}
                  className="w-full py-1.5 bg-[#111827] hover:bg-black text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer active:scale-98"
                >
                  <Check className="w-3.5 h-3.5 text-[#7fae76]" />
                  <span>立刻确认接单响应</span>
                </button>
              )}

              {isInProgress && (
                <>
                  {isAddingSLALog ? (
                    <div className="space-y-1.5 bg-[#FCFCFB] p-2 rounded-xl border border-[#E2E2DF]">
                      <input
                        type="text"
                        placeholder="输入现场进展说明 (如: 和牛堡已完成煎烤装盒)"
                        value={slaLogInput}
                        onChange={(e) => setSlaLogInput(e.target.value)}
                        className="w-full px-2 py-1 text-xs rounded border border-[#D3D1CB] bg-white focus:outline-hidden focus:ring-1 focus:ring-[#37352F]"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingSLALog(false);
                            setSlaLogInput('');
                          }}
                          className="px-2 py-0.5 text-xs text-[#8A9096] hover:text-[#5A5854] cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!slaLogInput.trim()) return;
                            if (onSLAAction) {
                              onSLAAction('log', { note: slaLogInput.trim() });
                            }
                            setIsAddingSLALog(false);
                            setSlaLogInput('');
                          }}
                          className="px-2.5 py-0.5 bg-[#111827] text-white rounded text-xs font-bold cursor-pointer hover:bg-black"
                        >
                          提交跟进
                        </button>
                      </div>
                    </div>
                  ) : isResolvingSLA ? (
                    <div className="space-y-1.5 bg-[#FCFCFB] p-2 rounded-xl border border-[#c4dcbc]">
                      <input
                        type="text"
                        placeholder="填写解决结论 (如: 骑手已现场装箱取餐，开始专线疾送)"
                        value={slaResolveInput}
                        onChange={(e) => setSlaResolveInput(e.target.value)}
                        className="w-full px-2 py-1 text-xs rounded border border-[#D3D1CB] bg-white focus:outline-hidden focus:ring-1 focus:ring-[#4d7a45]"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsResolvingSLA(false);
                            setSlaResolveInput('');
                          }}
                          className="px-2 py-0.5 text-xs text-[#8A9096] hover:text-[#5A5854] cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onSLAAction) {
                              onSLAAction('resolve', {
                                note: slaResolveInput.trim() || '已现场完成出餐装箱与交接，督办闭环'
                              });
                            }
                            setIsResolvingSLA(false);
                            setSlaResolveInput('');
                          }}
                          className="px-2.5 py-0.5 bg-[#2b593f] text-white rounded text-xs font-bold cursor-pointer hover:bg-[#244c35] shadow-xs"
                        >
                          确认办结销号
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAddingSLALog(true)}
                        className="py-1.5 bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#37352F] rounded-xl text-xs font-medium transition flex items-center justify-center gap-1 cursor-pointer border border-[#E2E2DF]/80 active:scale-98"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-[#71767B]" />
                        <span>追加跟进记录</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsResolvingSLA(true)}
                        className="py-1.5 bg-[#2b593f] hover:bg-[#244c35] text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer active:scale-98"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>标记办结解决</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 已办结状态底栏 */}
          {isResolved && (
            <div className="pt-2 border-t border-[#F6F6F4] flex items-center justify-between text-[11px] text-[#A8A6A1]">
              <span className="tabular-nums text-[10px]">闭环时间: {s.resolvedAt ? new Date(s.resolvedAt).toLocaleTimeString() : time}</span>
              <button
                type="button"
                onClick={() => copyToClipboard(`【SLA督办凭证】单号: ${s.ticketId}，总解决耗时: ${formatDuration(s.resolutionSeconds || 0)}，履约结果: ${s.isMetSLA ? '达标' : '超时'}`, 'SLA 督办工单')}
                className="text-[#8A9096] hover:text-[#37352F] flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>复制工单凭证</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 0.1 状态变更卡片 (type === 'status_change')
  if (type === 'status_change' && statusChangeInfo) {
    return (
      <div className="w-[260px] sm:w-[290px] bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-2xl p-3 shadow-sm font-sans space-y-2 text-[#37352F]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-[#111827] text-xs tracking-tight">
            <span className="w-2 h-2 rounded-full bg-[#c26d00] shrink-0" />
            <span>{statusChangeInfo.title || '状态流转变更'}</span>
          </div>
          <span className="text-[10px] tabular-nums text-[#A8A6A1] font-medium">系统流转</span>
        </div>
        <p className="text-[#71767B] text-xs leading-relaxed font-normal">
          {statusChangeInfo.description || text}
        </p>
        <div className="pt-1.5 border-t border-[#F6F6F4] flex items-center justify-between text-[11px] text-[#A8A6A1]">
          <span className="font-medium text-[#8A9096]">{statusChangeInfo.actionOperator || '主厨王师傅'}</span>
          <span className="tabular-nums text-[10px]">{time}</span>
        </div>
      </div>
    );
  }

  // 0.2 餐车桌台协同互动卡片 (text.startsWith('【餐车交互·') || text.includes('来自食客桌台协同消息'))
  if (text.startsWith('【餐车交互·') || text.includes('来自食客桌台协同消息')) {
    const actionMatch = text.match(/【餐车交互·([^】]+)】/);
    const actionTag = actionMatch ? actionMatch[1] : '桌台互动';
    const truckMatch = text.match(/当前绑定餐车：([^，\n]+)/);
    const truckName = truckMatch ? truckMatch[1] : '流动餐车';
    
    // 清理正文内容
    let cleanText = text
      .replace(/【餐车交互·[^】]+】/, '')
      .replace(/来自食客桌台协同消息：/, '')
      .replace(/，当前绑定餐车：.*$/, '')
      .trim();
    if (!cleanText) cleanText = actionTag;

    const isUrgent = actionTag.includes('催单') || actionTag.includes('急');

    return (
      <div className="w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden shadow-sm border border-[#E2E2DF]/90 bg-white/95 backdrop-blur-md text-[#111827]">
        <div className="px-3 py-1.5 flex items-center justify-between border-b border-[#F6F6F4] bg-[#FCFCFB]/80">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#37352F] tracking-tight">
            <Users className={`w-3.5 h-3.5 stroke-[1.5] ${isUrgent ? 'text-[#a85b00]' : 'text-[#2b593f]'}`} />
            <span>食客桌台协同</span>
          </div>
          <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
            isUrgent ? 'bg-[#f7e9c9] text-[#6b3900]' : 'bg-[#dfe9dc] text-[#1a3b29]'
          }`}>
            {actionTag}
          </span>
        </div>

        <div className="p-3 space-y-2">
          <p className="text-xs font-normal leading-relaxed text-[#37352F]">
            {cleanText}
          </p>
          <div className="pt-1.5 border-t border-[#F6F6F4] flex items-center justify-between text-[10px] text-[#A8A6A1] tabular-nums">
            <span className="truncate max-w-[170px] font-sans">{truckName}</span>
            <span>{time}</span>
          </div>
        </div>
      </div>
    );
  }

  // 1. 纯 Emoji 消息渲染 (去边框的大表情视觉)
  if (isPureEmojiMessage(text)) {
    return (
      <div className="py-1 px-2 select-none">
        <div className="text-3xl sm:text-4xl tracking-wider filter drop-shadow-xs hover:scale-110 transition-transform duration-normal cursor-default animate-in zoom-in-90">
          {text}
        </div>
      </div>
    );
  }

  // 2. 拍照存证留存图片气泡 (含 [IMAGE]:)
  if (text.includes('[IMAGE]:')) {
    const [descPart, imgUrl] = text.split('[IMAGE]:');
    const cleanImgUrl = imgUrl?.trim() || '';
    const lines = descPart.trim().split('\n');
    const titleLine = lines[0]?.replace(/^📷【?/, '').replace(/】?$/, '') || '现场存证凭据';
    const otherLines = lines.slice(1);

    return (
      <div className="space-y-2 max-w-[270px] sm:max-w-[300px] font-sans bg-white/95 backdrop-blur-md p-2.5 rounded-2xl border border-[#E2E2DF]/90 shadow-sm">
        {/* 存证信息头 */}
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#F6F6F4]">
          <div className="flex items-center gap-1.5 min-w-0">
            <Camera className="w-3.5 h-3.5 text-[#1a4d88] shrink-0 stroke-[1.5]" />
            <span className="text-xs font-bold text-[#111827] tracking-tight truncate">
              {titleLine}
            </span>
          </div>
          <span className="text-[10px] tabular-nums text-[#A8A6A1] font-medium shrink-0">
            {time}
          </span>
        </div>

        {/* 详细文字说明 */}
        {otherLines.length > 0 && (
          <div className="text-[11px] leading-relaxed text-[#71767B] space-y-0.5 bg-[#FCFCFB]/80 p-1.5 rounded-xl border border-[#F6F6F4]">
            {otherLines.map((line, idx) => (
              <div key={idx} className="truncate font-normal">
                {line}
              </div>
            ))}
          </div>
        )}

        {/* 存证主图卡片 */}
        {cleanImgUrl && (
          <div className="relative rounded-xl overflow-hidden border border-[#E2E2DF]/90 bg-[#111827] group shadow-xs">
            <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
              src={cleanImgUrl}
              alt="存证留存"
              className="w-full h-36 sm:h-40 object-cover group-hover:scale-105 transition-transform duration-slow cursor-pointer"
              onClick={() => {
                setPreviewTitle(titleLine);
                setPreviewImage(cleanImgUrl);
              }}
            />
            <div className="absolute bottom-1.5 right-1.5 bg-black/60 backdrop-blur-md text-white text-[9px] px-1.5 py-0.5 rounded-md tabular-nums">
              点击微距检视
            </div>
          </div>
        )}

        {/* 全屏微距防伪时空存证灯箱 */}
        <MediaEvidenceLightbox
          isOpen={Boolean(previewImage)}
          onClose={() => setPreviewImage(null)}
          imageUrl={previewImage || ''}
          title={previewTitle || titleLine}
          timeStr={time}
          orderNo={orderNo}
          operatorName={senderName || '协同操作员'}
          operatorRole={senderRole}
        />
      </div>
    );
  }

  // 3. 订单账单核销卡与电子发票申请凭证
  if (text.startsWith('🧾【协同账单核销卡】') || text.startsWith('🧾【顾客申请对账与开票】')) {
    const isCustomerRequest = text.startsWith('🧾【顾客申请对账与开票】');
    
    // 提取字段
    const orderNoMatch = text.match(/订单编号：#?([A-Za-z0-9-]+)/);
    const amountMatch = text.match(/(实付总额|核对金额|应付金额)：¥?([0-9.]+)/);
    const codeMatch = text.match(/分单核销码：#?([0-9]+)/);
    const addressMatch = text.match(/送达地址：(.+)/);
    const summaryMatch = text.match(/商品明细：(.+)/);

    const billOrderNo = orderNoMatch ? orderNoMatch[1] : (orderNo || 'UR-9821');
    const amount = amountMatch ? amountMatch[2] : '186.00';
    const verifyCode = codeMatch ? codeMatch[1] : billOrderNo.slice(-4) || '8829';
    const address = addressMatch ? addressMatch[1] : '科技园区 A 座北塔 1204 室';
    const summary = summaryMatch ? summaryMatch[1] : '碳烤和牛小汉堡双重奏等';

    const isUnpaid = text.includes('未付款') || text.includes('待付款') || text.includes('待支付') || paymentStatus === 'unpaid';
    const isPaid = !isUnpaid && !isCustomerRequest;

    return (
      <div className={`w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden border bg-white/95 backdrop-blur-md shadow-sm text-[#111827] transition ${
        isUnpaid ? 'border-[#dcbd7e]/90 ring-1 ring-[#c99b3a]/25' : 'border-[#E2E2DF]/90'
      }`}>
        {/* 凭证顶部 */}
        <div className={`px-3 py-2 flex items-center justify-between border-b ${
          isUnpaid ? 'bg-[#fdf6e3]/90 border-[#ecd9a8]/80' : 'bg-[#FCFCFB]/80 border-[#F6F6F4]'
        }`}>
          <div className="flex items-center gap-1.5 font-bold text-xs text-[#111827] tracking-tight">
            <FileText className={`w-3.5 h-3.5 stroke-[1.5] ${isUnpaid ? 'text-[#a85b00]' : 'text-[#2b593f]'}`} />
            <span>{isCustomerRequest ? '对账与开票申请' : '协同核销账单'}</span>
          </div>
          
          {/* 真实支付状态胶囊 */}
          {!isCustomerRequest ? (
            isUnpaid ? (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#f7e9c9] text-[#6b3900] border border-[#dcbd7e] flex items-center gap-1 animate-pulse shadow-3xs">
                <AlertCircle className="w-2.5 h-2.5 text-[#8f4d00]" />
                <span>待付款 · 未结清</span>
              </span>
            ) : (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#dfe9dc] text-[#1a3b29] border border-[#a3c79a] flex items-center gap-1 shadow-3xs">
                <Check className="w-2.5 h-2.5 text-[#244c35]" />
                <span>已付款 · 已结清</span>
              </span>
            )
          ) : (
            <span className="text-[10px] tabular-nums font-medium text-[#8A9096]">
              #{billOrderNo}
            </span>
          )}
        </div>

        {/* 核心金额与核销码 */}
        <div className="p-3 space-y-2.5">
          <div className="flex items-baseline justify-between bg-[#FCFCFB]/80 p-2.5 rounded-xl border border-neutral-150">
            <div>
              <span className="text-[10px] text-[#8A9096] font-medium block">
                {isCustomerRequest ? '结算金额' : isUnpaid ? '应付待结总额' : '实付入账总额'}
              </span>
              <div className="flex items-baseline gap-0.5 text-[#111827] tabular-nums font-bold text-lg">
                <span className="text-xs">¥</span>
                <span>{amount}</span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] text-[#8A9096] font-medium block">核销码</span>
              <div className="flex items-center justify-end gap-1">
                <span className="tabular-nums text-base font-bold text-[#111827]">
                  #{verifyCode}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(verifyCode, '核销码')}
                  className="p-1 text-[#A8A6A1] hover:text-[#111827] rounded cursor-pointer transition"
                  title="复制核销码"
                >
                  {copiedKey === '核销码' ? <Check className="w-3 h-3 text-[#2b593f] stroke-[2]" /> : <Copy className="w-3 h-3 stroke-[1.5]" />}
                </button>
              </div>
            </div>
          </div>

          <div className="text-[11px] space-y-1 text-[#71767B]">
            <div className="flex items-start justify-between gap-1">
              <span className="text-[#A8A6A1] font-medium shrink-0">商品:</span>
              <span className="font-medium text-[#37352F] text-right truncate max-w-[190px]">{summary}</span>
            </div>
            <div className="flex items-start justify-between gap-1">
              <span className="text-[#A8A6A1] font-medium shrink-0">地址:</span>
              <span className="text-[#71767B] text-right truncate max-w-[190px] font-normal">{address}</span>
            </div>
          </div>

          {/* 角色隔离与真实未付操作通道 */}
          {!isCustomerRequest && (
            <div className="pt-1.5 border-t border-[#F6F6F4]">
              {isUnpaid ? (
                viewerRole === 'user' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onPayBill) {
                        onPayBill(Number(amount), billOrderNo);
                      } else {
                        showToast('正在调起支付', `已进入订单 #${billOrderNo} 收银台`);
                      }
                    }}
                    className="w-full py-2 bg-gradient-to-r from-[#2b593f] to-[#174578] hover:from-[#244c35] hover:to-[#143c68] text-white rounded-xl text-xs font-bold transition active:scale-98 shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5 stroke-[2]" />
                    <span>立即结清付款 ¥{amount}</span>
                  </button>
                ) : viewerRole === 'merchant' ? (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] text-[#7a4200] bg-[#fdf6e3] px-2 py-1 rounded-md border border-[#ecd9a8] flex items-center justify-between">
                      <span>⚠️ 状态：顾客待结清</span>
                      <span className="tabular-nums font-bold">¥{amount}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRemindPayment && onRemindPayment(billOrderNo)}
                        className="flex-1 py-1 bg-white hover:bg-[#F6F6F4] text-[#5A5854] rounded-lg text-xs font-medium border border-[#E2E2DF] cursor-pointer active:scale-98 transition shadow-3xs"
                      >
                        🔔 催请付款
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfirmPaymentReceived && onConfirmPaymentReceived(billOrderNo)}
                        className="flex-1 py-1 bg-[#2b593f] hover:bg-[#244c35] text-white rounded-lg text-xs font-bold cursor-pointer active:scale-98 transition shadow-3xs"
                      >
                        ✅ 确认核销
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-1.5 rounded-lg bg-[#fdf6e3] border border-[#ecd9a8] text-[10.5px] text-[#6b3900] flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 text-[#a85b00] shrink-0" />
                    <span>【骑手提示】顾客尚未付款，请妥投交接前核对收据</span>
                  </div>
                )
              ) : (
                <div className="p-1.5 rounded-xl bg-[#edf3ec]/90 border border-[#c4dcbc]/90 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1 text-[#1f4230] font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2b593f]" />
                    <span>云端资金已对账结清 · 凭证生效</span>
                  </div>
                  <span className="text-[10px] tabular-nums font-bold text-[#244c35]">已入账</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 4. 菜品素材气泡 (主厨推荐加单 / 顾客加单咨询)
  if (text.startsWith('🍲【主厨推荐加单】') || text.startsWith('🍲【顾客加单咨询】')) {
    const isCustomerInquiry = text.startsWith('🍲【顾客加单咨询】');

    const nameMatch = text.match(/(单品品名|咨询单品)：(.+)/);
    const priceMatch = text.match(/(加单特惠|单品特惠)：¥?([0-9.]+)/);
    const noteMatch = text.match(/(主厨寄语|顾客留言)：(.+)/);

    const dishName = nameMatch ? nameMatch[2].trim() : '经典黑椒炭烤和牛小汉堡';
    const price = priceMatch ? priceMatch[2].trim() : '48.00';
    const note = noteMatch
      ? noteMatch[2].trim()
      : isCustomerInquiry
      ? '请问后厨现在还来得及现做加单吗？如来得及请合并烘烤！'
      : '秘制香气浓郁，与当前订单合并烘烤，无须等待极速出单！';

    const dishImgUrl = matchDishImageUrl({ name: dishName });

    return (
      <div className="w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden border border-[#E2E2DF]/90 bg-white/95 backdrop-blur-md shadow-sm text-[#111827]">
        <div className="relative h-24 w-full bg-[#111827] overflow-hidden">
          <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
            src={dishImgUrl}
            alt={dishName}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute top-2 left-2">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white bg-black/50 backdrop-blur-md shadow-2xs">
              {isCustomerInquiry ? '💡 加单咨询' : '🔥 主厨推荐'}
            </span>
          </div>
          <div className="absolute bottom-2 left-2 right-2 flex items-baseline justify-between text-white">
            <span className="font-bold text-xs truncate max-w-[180px] drop-shadow-xs">{dishName}</span>
            <div className="tabular-nums font-bold text-sm text-[#dcbd7e] drop-shadow-xs">
              ¥{price}
            </div>
          </div>
        </div>

        <div className="p-2.5 space-y-2">
          <p className="text-[11px] leading-relaxed text-[#71767B] bg-[#FCFCFB]/80 p-2 rounded-xl border border-[#F6F6F4]">
            {note}
          </p>

          <div className="flex items-center justify-between pt-1 border-t border-[#F6F6F4]">
            <span className="text-[10px] text-[#A8A6A1] font-medium">合单烘烤 · 同批送达</span>
            <button
              type="button"
              onClick={() => {
                if (onQuickAction) {
                  onQuickAction('confirm_dish', { name: dishName, price });
                } else {
                  showToast('加单意向已记录', `已通知档口主厨跟进【${dishName}】的制作`);
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-[#111827] hover:bg-black text-white font-bold text-xs cursor-pointer active:scale-95 transition shadow-xs"
            >
              {isCustomerInquiry ? '确认制作' : '确认加点'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. 协同售后工单气泡
  if (text.startsWith('📑【协同售后工单】')) {
    const lines = text.split('\n');
    const portLine = lines.find((l) => l.includes('发起端口：'))?.replace('发起端口：', '') || '食客端';
    const typeLine = lines.find((l) => l.includes('工单类型：'))?.replace('工单类型：', '') || '少餐漏送补发';
    const descLine = lines.find((l) => l.includes('问题描述：'))?.replace('问题描述：', '') || '餐品需核对补发';

    return (
      <div className="w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden border border-[#f0c9c6]/90 bg-white/95 backdrop-blur-md shadow-sm text-[#111827]">
        <div className="bg-[#fdf0ef]/80 border-b border-[#f7dcda] px-3 py-1.5 flex items-center justify-between text-[#66100d]">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-tight">
            <AlertCircle className="w-3.5 h-3.5 text-[#a01616] stroke-[1.5]" />
            <span>售后工单</span>
          </div>
          <span className="text-[10px] tabular-nums font-medium text-[#a01616]">
            {portLine}
          </span>
        </div>

        <div className="p-2.5 space-y-2">
          <div className="text-xs font-bold text-[#111827]">
            事项：{typeLine}
          </div>
          <div className="text-[11px] text-[#71767B] bg-[#FCFCFB]/80 p-2 rounded-xl leading-relaxed border border-[#F6F6F4]">
            {descLine}
          </div>
        </div>
      </div>
    );
  }

  // 6. 地理坐标与 GPS 信标存证气泡
  if (
    text.startsWith('📍【送达位置坐标存证】') ||
    text.startsWith('📍【车载实时GPS巡航坐标】') ||
    text.startsWith('📍【餐车停泊取餐口坐标】') ||
    text.startsWith('📍【平台基准地理信标】')
  ) {
    const isRiderGPS = text.startsWith('📍【车载实时GPS巡航坐标】');
    const isMerchantStation = text.startsWith('📍【餐车停泊取餐口坐标】');
    const isUserDestination = text.startsWith('📍【送达位置坐标存证】');

    const lines = text.split('\n');
    const cleanLines = lines.slice(1);

    return (
      <div className="w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden border border-[#E2E2DF]/90 bg-white/95 backdrop-blur-md shadow-sm text-[#111827]">
        <div className="px-3 py-1.5 flex items-center justify-between border-b border-[#F6F6F4] bg-[#FCFCFB]/80">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827] tracking-tight">
            <MapPin className="w-3.5 h-3.5 text-[#2b593f] stroke-[1.5]" />
            <span>
              {isUserDestination
                ? '送达坐标存证'
                : isRiderGPS
                ? '骑手实时GPS'
                : isMerchantStation
                ? '餐车泊位坐标'
                : '地理基准信标'}
            </span>
          </div>
          <span className="text-[10px] tabular-nums text-[#A8A6A1] font-medium">{time}</span>
        </div>

        <div className="p-2.5 space-y-2">
          <div className="p-2 bg-[#FCFCFB]/80 rounded-xl text-[11px] space-y-1 tabular-nums text-[#37352F] border border-[#F6F6F4]">
            {cleanLines.map((line, idx) => (
              <div key={idx} className="truncate leading-snug">
                {line}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={() => {
                showToast('坐标已定位', '雷达地图已自动聚焦并高亮该位置');
              }}
              className="px-2.5 py-1 rounded-lg bg-[#111827] hover:bg-black text-white text-xs font-bold cursor-pointer transition active:scale-95 shadow-xs"
            >
              地图居中
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 7. 车载无线电对讲短语广播 (⚡)
  if (text.startsWith('⚡ [车载对讲播报]') || text.startsWith('⚡ [后厨对讲播报]') || text.startsWith('⚡ [平台调度广播]')) {
    const isRider = text.includes('车载对讲');
    const isKitchen = text.includes('后厨对讲');
    const speechContent = text.replace(/^⚡ \[[^\]]+\] /, '');

    const togglePlay = () => {
      playWalkieTalkieBeep();
      setIsAudioPlaying(true);
      setTimeout(() => setIsAudioPlaying(false), 3000);
    };

    return (
      <div className="w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden border border-[#E2E2DF]/90 bg-white/95 backdrop-blur-md shadow-sm text-[#111827]">
        <div className="px-3 py-1.5 flex items-center justify-between border-b border-[#F6F6F4] bg-[#FCFCFB]/80">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827] tracking-tight">
            <Radio className="w-3.5 h-3.5 text-[#c26d00] stroke-[1.5]" />
            <span>{isRider ? '车载对讲广播' : isKitchen ? '后厨出单对讲' : '调度中枢广播'}</span>
          </div>
          <span className="text-[10px] tabular-nums text-[#A8A6A1] font-medium">{time}</span>
        </div>

        <div className="p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 bg-[#FCFCFB]/80 p-2 rounded-xl border border-[#F6F6F4]">
            <button
              type="button"
              onClick={togglePlay}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111827] hover:bg-black text-white text-xs font-bold cursor-pointer transition active:scale-95 shrink-0 shadow-xs"
            >
              <Volume2 className={`w-3.5 h-3.5 ${isAudioPlaying ? 'animate-bounce' : ''}`} />
              <span>{isAudioPlaying ? '播放中' : '播放对讲'}</span>
            </button>

            <div className="flex items-center gap-0.5 flex-1 justify-end h-4">
              {[18, 32, 45, 24, 60, 48, 20, 36, 52, 28, 14].map((h, i) => (
                <span
                  key={i}
                  className={`w-0.5 rounded-full transition duration-normal ${
                    isAudioPlaying ? 'bg-[#a85b00] animate-pulse' : 'bg-[#D3D1CB]'
                  }`}
                  style={{ height: isAudioPlaying ? `${Math.min(100, h * 1.6)}%` : `${h * 0.4}%` }}
                />
              ))}
            </div>
          </div>

          <div className="text-xs leading-relaxed text-[#37352F] italic px-1 font-normal">
            "{speechContent}"
          </div>
        </div>
      </div>
    );
  }

  // 8. 最高优先级催单与监管通报 (🚨 / 📢)
  if (text.startsWith('🚨【最高优先级加急催单】') || text.startsWith('📢【平台监管督促履约】')) {
    const isCustomerUrge = text.startsWith('🚨');

    return (
      <div className="w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden border border-[#f0c9c6]/90 bg-[#fdf0ef]/80 backdrop-blur-md text-[#111827] shadow-sm">
        <div className="px-3 py-1.5 flex items-center justify-between border-b border-[#f7dcda] bg-[#f7dcda]/70 text-[#66100d]">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-tight">
            <span className="w-2 h-2 rounded-full bg-[#a01616] animate-ping" />
            <span>{isCustomerUrge ? '加急催单提醒' : '平台监管督办'}</span>
          </div>
          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-[#a01616] text-white tabular-nums shadow-3xs">
            加急
          </span>
        </div>

        <div className="p-2.5 space-y-1.5">
          <div className="text-xs leading-relaxed font-semibold text-[#570c0a]">
            {text.replace(/^🚨【[^】]+】\s*/, '').replace(/^📢【[^】]+】\s*/, '') || text}
          </div>
          <div className="text-[10px] text-[#881313]/80 tabular-nums text-right font-medium">
            {time}
          </div>
        </div>
      </div>
    );
  }

  // 9. 路况与出炉通报 (🚦 / 🔥)
  if (text.startsWith('🚦【专线骑手路况报备】') || text.startsWith('🔥【现烤出炉进度通报】')) {
    const isTraffic = text.startsWith('🚦');

    return (
      <div className="w-[260px] sm:w-[290px] font-sans rounded-2xl overflow-hidden border border-[#E2E2DF]/90 bg-white/95 backdrop-blur-md shadow-sm text-[#111827]">
        <div className="px-3 py-1.5 flex items-center justify-between border-b border-[#F6F6F4] bg-[#FCFCFB]/80">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#37352F] tracking-tight">
            {isTraffic ? <Bike className="w-3.5 h-3.5 text-[#a85b00] stroke-[1.5]" /> : <Flame className="w-3.5 h-3.5 text-[#a01616] stroke-[1.5]" />}
            <span>{isTraffic ? '骑手路况报备' : '现烤出炉通报'}</span>
          </div>
          <span className="text-[10px] tabular-nums text-[#A8A6A1] font-medium">{time}</span>
        </div>

        <div className="p-2.5">
          <div className="text-xs leading-relaxed text-[#37352F] font-normal">
            {text.replace(/^🚦【[^】]+】\s*/, '').replace(/^🔥【[^】]+】\s*/, '') || text}
          </div>
        </div>
      </div>
    );
  }

  // 10. 履约态势短语 (提取【...】标签徽章化)
  const bracketMatch = text.match(/^【([^】]+)】(.*)/);
  if (bracketMatch) {
    const tag = bracketMatch[1];
    const rest = bracketMatch[2];

    return (
      <div className="font-sans space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F6F6F4] text-[#37352F] border border-[#E2E2DF]">
            {tag}
          </span>
        </div>
        <div className="text-[12.5px] leading-relaxed pt-0.5">{rest || text}</div>
      </div>
    );
  }

  // 11. 口味加料与特殊需求便签气泡 (🌶️, 🧅, 🧊, 🥢, 📦 等)
  if (
    text.startsWith('🌶️') ||
    text.startsWith('🧅') ||
    text.startsWith('🧊') ||
    text.startsWith('🥢') ||
    text.startsWith('📦')
  ) {
    const symbol = text.slice(0, 2);
    const content = text.slice(2).trim();

    return (
      <div className="font-sans max-w-[260px] sm:max-w-[290px] rounded-2xl border border-[#ecd9a8]/90 bg-[#fdf6e3]/80 backdrop-blur-md p-2.5 shadow-sm space-y-1 text-[#37352F]">
        <div className="flex items-center justify-between border-b border-[#ecd9a8]/60 pb-1">
          <div className="flex items-center gap-1.5">
            <span className="text-base">{symbol}</span>
            <span className="text-xs font-bold text-[#5e3200] tracking-tight">口味与打包备注</span>
          </div>
          <span className="text-[9.5px] tabular-nums font-medium text-[#7a4200] bg-[#f7e9c9]/90 px-1.5 py-0.2 rounded shadow-3xs">后厨注意</span>
        </div>
        <div className="text-xs font-normal text-[#111827] leading-relaxed pt-0.5">
          {content}
        </div>
      </div>
    );
  }

  // 11.5 纯 Emoji 符号 (如 ⏳ 等单/少数字符) 优雅弹性悬浮气泡，充足呼吸感与纵向对齐
  const isPureEmoji =
    /^(\p{Extended_Pictographic}|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]|\uD83E[\uDD00-\uDDFF]|\s)+$/u.test(text.trim()) &&
    text.trim().length <= 16;
  if (isPureEmoji) {
    return (
      <div className={`inline-flex items-center justify-center select-none py-2 px-3.5 rounded-2xl border transition ${
        isSelf
          ? 'bg-[#F6F6F4] hover:bg-[#E2E2DF]/80 border-[#E2E2DF]/90 shadow-3xs rounded-br-xs'
          : 'bg-white hover:bg-[#FCFCFB] border-[#E2E2DF]/90 shadow-3xs rounded-bl-xs'
      }`}>
        <span className="text-2xl sm:text-3xl leading-none tracking-wide filter drop-shadow-xs py-0.5">
          {text.trim()}
        </span>
      </div>
    );
  }

  // 12. 默认普通气泡 (自然换行与文字)
  return (
    <div className="whitespace-pre-wrap break-words leading-relaxed font-sans">
      {quoteReply && (
        <FeishuQuotedBubble
          quoteReply={quoteReply}
          isSelf={isSelf}
          onLocateMessage={onLocateMessage}
        />
      )}
      <div>{text}</div>
    </div>
  );
};

export default MaterialMessageBubble;
