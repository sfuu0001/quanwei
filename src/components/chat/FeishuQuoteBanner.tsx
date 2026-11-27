import React from 'react';
import {
  CornerUpLeft,
  X,
  Camera,
  Volume2,
  MapPin,
  FileText,
  AlertTriangle,
  UtensilsCrossed,
  ArrowUpRight,
  Sparkles
} from 'lucide-react';
import { ChatMessageItem, ChatRole } from '../../utils/chatHub';

export interface FeishuQuoteBannerProps {
  quotedMessage: ChatMessageItem | null;
  onCancel: () => void;
}

// 获取角色专属微胶囊徽章样式
export function getRoleBadgeStyle(role?: ChatRole | string) {
  switch (role) {
    case 'merchant':
      return {
        label: '餐车档口',
        badgeClass: 'bg-[#edf3ec] text-[#244c35] border-[#c4dcbc]/80',
        dotClass: 'bg-[#4d7a45]'
      };
    case 'rider':
      return {
        label: '专线骑手',
        badgeClass: 'bg-[#fdf6e3] text-[#7a4200] border-[#ecd9a8]/80',
        dotClass: 'bg-[#c26d00]'
      };
    case 'platform':
      return {
        label: '调度基站',
        badgeClass: 'bg-[#eef3fa] text-[#35404e] border-[#c9d8ec]/80',
        dotClass: 'bg-[#4a5568]'
      };
    case 'user':
    default:
      return {
        label: '顾客本人',
        badgeClass: 'bg-[#F6F6F4] text-[#37352F] border-[#D3D1CB]/80',
        dotClass: 'bg-[#5A5854]'
      };
  }
}

// 识别被引用内容类型及微图标
export function getQuoteContentDetails(msg?: {
  text?: string;
  voiceTranscribed?: string;
  voiceDuration?: number;
  imageTitle?: string;
  statusChangeInfo?: any;
}) {
  const rawText = msg?.text || '';
  if (rawText.includes('[IMAGE]:') || msg?.imageTitle) {
    return {
      type: 'image',
      icon: Camera,
      typeLabel: '存证影像',
      snippet: msg?.imageTitle || '现场验真留样照'
    };
  }
  if (msg?.voiceDuration || rawText.includes('⚡ [车载对讲') || rawText.includes('⚡ [后厨对讲')) {
    return {
      type: 'voice',
      icon: Volume2,
      typeLabel: '对讲音频',
      snippet: msg?.voiceTranscribed || (msg?.voiceDuration ? `${msg.voiceDuration}″ 语音录音` : '车载语音对讲广播')
    };
  }
  if (rawText.startsWith('📍')) {
    return {
      type: 'location',
      icon: MapPin,
      typeLabel: '地理坐标',
      snippet: rawText.replace(/📍【.*?】/, '').trim().split('\n')[0] || '实时高精定位点'
    };
  }
  if (rawText.startsWith('🧾')) {
    return {
      type: 'invoice',
      icon: FileText,
      typeLabel: '核销账单',
      snippet: rawText.replace(/🧾【.*?】/, '').trim().split('\n')[0] || '订单核销明细'
    };
  }
  if (rawText.startsWith('🚨') || rawText.startsWith('📢')) {
    return {
      type: 'urgent',
      icon: AlertTriangle,
      typeLabel: '加急通报',
      snippet: rawText.replace(/[🚨📢]【.*?】/, '').trim().split('\n')[0] || '最高优先级加急'
    };
  }
  if (rawText.startsWith('🍲') || rawText.startsWith('🥢')) {
    return {
      type: 'dish',
      icon: UtensilsCrossed,
      typeLabel: '菜品工单',
      snippet: rawText.replace(/[🍲🥢]【.*?】/, '').trim().split('\n')[0] || '备料换餐/加单'
    };
  }

  const clean = rawText || msg?.voiceTranscribed || msg?.statusChangeInfo?.title || '协同消息';
  return {
    type: 'text',
    icon: CornerUpLeft,
    typeLabel: '文本消息',
    snippet: clean
  };
}

/**
 * 1. 输入框上方悬浮待发引用卡片胶囊 (Floating Capsule)
 */
export const FeishuQuoteBanner: React.FC<FeishuQuoteBannerProps> = ({
  quotedMessage,
  onCancel
}) => {
  if (!quotedMessage) return null;

  const roleStyle = getRoleBadgeStyle(quotedMessage.senderRole);
  const details = getQuoteContentDetails(quotedMessage);
  const Icon = details.icon;

  return (
    <div
      id="chat-active-quote-capsule"
      className="mx-2 mb-1.5 px-2.5 py-1.5 bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-xl shadow-2xs text-xs text-[#5A5854] animate-in slide-in-from-bottom-2 fade-in duration-fast flex items-center justify-between gap-2 group/banner"
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        {/* 微型回复图标与角色徽章 */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="w-5 h-5 rounded-md bg-[#F6F6F4] flex items-center justify-center text-[#71767B]">
            <Icon className="w-3 h-3 stroke-[1.5]" />
          </span>
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] tabular-nums border ${roleStyle.badgeClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${roleStyle.dotClass}`} />
            <span>{quotedMessage.senderName || roleStyle.label}</span>
          </span>
        </div>

        {/* 类型标签与引用文字预览 */}
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <span className="text-[10px] text-[#A8A6A1] tabular-nums shrink-0">
            [{details.typeLabel}]
          </span>
          <span className="truncate text-[#5A5854] font-sans text-xs">
            {details.snippet}
          </span>
        </div>
      </div>

      {/* 取消引用按钮 */}
      <button
        type="button"
        onClick={onCancel}
        className="w-5 h-5 rounded-md hover:bg-[#F6F6F4] flex items-center justify-center text-[#A8A6A1] hover:text-[#5A5854] transition cursor-pointer shrink-0"
        title="取消引用"
      >
        <X className="w-3.5 h-3.5 stroke-[1.5]" />
      </button>
    </div>
  );
};

export interface FeishuQuotedBubbleProps {
  quoteReply?: {
    id: string;
    senderName: string;
    senderRole: ChatRole;
    text: string;
  };
  isSelf?: boolean;
  onLocateMessage?: (targetId: string) => void;
}

/**
 * 2. 消息气泡内部渲染的交互式引用胶囊 (Click-to-Locate Interactive Capsule)
 */
export const FeishuQuotedBubble: React.FC<FeishuQuotedBubbleProps> = ({
  quoteReply,
  isSelf = false,
  onLocateMessage
}) => {
  if (!quoteReply) return null;

  const roleStyle = getRoleBadgeStyle(quoteReply.senderRole);
  const details = getQuoteContentDetails({ text: quoteReply.text });
  const Icon = details.icon;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onLocateMessage && quoteReply.id) {
      onLocateMessage(quoteReply.id);
    }
  };

  return (
    <div
      onClick={handleClick}
      role="button"
      tabIndex={0}
      title="点击定位并高亮原消息"
      className={`mb-2 px-2.5 py-1.5 rounded-xl border text-[11.5px] leading-snug transition duration-fast cursor-pointer select-none group/quote ${
        isSelf
          ? 'bg-white/10 hover:bg-white/18 border-white/15 text-[#F6F6F4] border-l-[3px] border-l-[#c99b3a] active:scale-[0.99]'
          : 'bg-[#F6F6F4]/90 hover:bg-[#E2E2DF]/80 border-[#E2E2DF]/90 text-[#37352F] border-l-[3px] border-l-[#37352F] active:scale-[0.99]'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 mb-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className={`w-3 h-3 shrink-0 ${isSelf ? 'text-[#dcbd7e]' : 'text-[#71767B]'}`} />
          <span className={`font-semibold truncate text-[11px] ${isSelf ? 'text-white' : 'text-[#111827]'}`}>
            @{quoteReply.senderName}
          </span>
          <span className={`text-[9.5px] tabular-nums px-1 py-0.2 rounded border ${
            isSelf ? 'bg-white/10 border-white/20 text-[#D3D1CB]' : roleStyle.badgeClass
          }`}>
            {roleStyle.label}
          </span>
        </div>

        {/* 定位回跳图标暗示 */}
        <span className={`inline-flex items-center gap-0.5 text-[10px] tabular-nums shrink-0 transition-opacity ${
          isSelf
            ? 'text-[#dcbd7e]/80 group-hover/quote:text-[#ecd9a8]'
            : 'text-[#8A9096] group-hover/quote:text-[#37352F]'
        }`}>
          <span>定位</span>
          <ArrowUpRight className="w-2.5 h-2.5 stroke-[2] group-hover/quote:translate-x-0.5 group-hover/quote:-translate-y-0.5 transition-transform" />
        </span>
      </div>

      <div className={`truncate text-xs font-sans ${isSelf ? 'text-[#E2E2DF]' : 'text-[#71767B]'}`}>
        {details.snippet}
      </div>
    </div>
  );
};

