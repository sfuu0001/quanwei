import React, { useState } from 'react';
import {
  Check,
  CheckCheck,
  Clock,
  BellRing,
  Store,
  User,
  Bike,
  ShieldCheck,
  ChevronRight,
  Info
} from 'lucide-react';
import {
  ChatMessageItem,
  MessageReadReceiptSummary,
  getMessageReadReceiptSummary,
  ChatRole
} from '../../utils/chatHub';
import { Order } from '../../types';
import { FeishuReadReceiptModal } from './FeishuReadReceiptModal';

export interface FeishuReadReceiptCapsuleProps {
  message: ChatMessageItem;
  order?: Order;
  activeRole: ChatRole;
  isFirstMessage?: boolean;
  isSelf: boolean;
  compact?: boolean;
  showToast?: (title: string, desc?: string) => void;
  playChimeSound?: () => void;
  onOpenModal?: () => void;
}

export const FeishuReadReceiptCapsule: React.FC<FeishuReadReceiptCapsuleProps> = ({
  message,
  order,
  activeRole,
  isFirstMessage = false,
  isSelf,
  compact = false,
  showToast = () => {},
  playChimeSound = () => {},
  onOpenModal
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleOpenDetail = () => {
    if (onOpenModal) {
      onOpenModal();
    } else {
      setIsModalOpen(true);
    }
  };

  // 计算消息的已读未读摘要
  const summary: MessageReadReceiptSummary = getMessageReadReceiptSummary(message, order, activeRole);

  // 飞书式双色/环形微徽标
  const renderFeishuRingIcon = () => {
    if (summary.isAllRead) {
      return <CheckCheck className="w-2.5 h-2.5 text-[#2b593f] stroke-[2]" />;
    }
    if (summary.readCount > 0) {
      // 部分已读：类似飞书/钉钉的已读进度环
      return (
        <svg className="w-2.5 h-2.5 text-[#a85b00] -rotate-90" viewBox="0 0 16 16">
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke="currentColor"
            strokeWidth="2.5"
            fill="transparent"
            className="text-[#E2E2DF]"
          />
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke="currentColor"
            strokeWidth="2.5"
            fill="transparent"
            strokeDasharray={37.7}
            strokeDashoffset={37.7 * (1 - summary.readCount / Math.max(1, summary.totalParticipants))}
            className="text-[#c26d00] transition duration-slow"
          />
        </svg>
      );
    }
    return <Check className="w-2.5 h-2.5 text-[#A8A6A1] stroke-[1.5]" />;
  };

  return (
    <>
      <div className="flex flex-col items-end">
        {/* 飞书 / 钉钉标志性已读未读交互胶囊 (支持极简微标模式降噪) */}
        {compact ? (
          <button
            type="button"
            onClick={handleOpenDetail}
            className={`group inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] tabular-nums tracking-tight transition duration-fast cursor-pointer select-none border backdrop-blur-xs shadow-3xs active:scale-95 ${
              summary.isAllRead
                ? 'bg-[#edf3ec]/80 hover:bg-[#dfe9dc]/90 text-[#1f4230] border-[#c4dcbc]/80'
                : summary.readCount > 0
                ? 'bg-[#fdf6e3]/80 hover:bg-[#f7e9c9]/90 text-[#6b3900] border-[#ecd9a8]/80'
                : 'bg-[#F6F6F4]/80 hover:bg-[#E2E2DF]/90 text-[#71767B] border-[#E2E2DF]/80'
            }`}
            title={`点击查看已读详情 (${summary.readCount}/${summary.totalParticipants})`}
          >
            {renderFeishuRingIcon()}
            <span className="font-sans font-semibold text-[9.5px]">
              {summary.isAllRead ? '已读' : `${summary.readCount}/${summary.totalParticipants}`}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleOpenDetail}
            className={`group inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] tabular-nums tracking-tight transition duration-fast cursor-pointer select-none border shadow-2xs backdrop-blur-xs active:scale-95 ${
              summary.isAllRead
                ? 'bg-[#edf3ec]/90 hover:bg-[#dfe9dc] text-[#1f4230] border-[#c4dcbc]/80 hover:border-[#a3c79a]'
                : summary.readCount > 0
                ? 'bg-[#fdf6e3]/90 hover:bg-[#f7e9c9] text-[#6b3900] border-[#ecd9a8]/80 hover:border-[#dcbd7e]'
                : 'bg-[#F6F6F4]/90 hover:bg-[#E2E2DF] text-[#71767B] border-[#E2E2DF]/80'
            }`}
            title="点击查看各角色详细已读时间与未读催阅明细"
          >
            {renderFeishuRingIcon()}

            {/* 状态文字展示：全员已读 或 商家已读·客户端已读·骑手未读 */}
            <span className="font-sans font-semibold">
              {summary.isAllRead
                ? `全部已读 (${summary.readCount}/${summary.totalParticipants})`
                : summary.readCount > 0
                ? `${summary.readCount}人已读 · ${summary.unreadRolesSummary}`
                : `未读 (0/${summary.totalParticipants})`}
            </span>

            <ChevronRight className="w-2.5 h-2.5 opacity-40 group-hover:opacity-100 transition-opacity" />
          </button>
        )}

        {/* 若为首条消息 (订单创建 / 商家接单启动锚点)，展示钉钉/飞书风格的【三端全链路触达看板】 */}
        {isFirstMessage && (
          <div className="mt-2 w-full max-w-sm rounded-2xl bg-white/90 backdrop-blur-xl border border-[#E2E2DF]/80 p-3 shadow-sm space-y-2 text-left">
            <div className="flex items-center justify-between border-b border-[#F6F6F4] pb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45] animate-pulse" />
                <span className="text-[11px] font-bold text-[#111827] tracking-tight">
                  首条协同启动 · 三端已读态
                </span>
              </div>
              <button
                type="button"
                onClick={handleOpenDetail}
                className="text-[10px] text-[#8A9096] hover:text-[#111827] tabular-nums flex items-center gap-0.5 cursor-pointer font-medium"
              >
                <span>明细</span>
                <ChevronRight className="w-3 h-3 stroke-[1.5]" />
              </button>
            </div>

            {/* 三端状态横向矩阵：餐车商家、客户端食客、专线骑手 */}
            <div className="grid grid-cols-3 gap-1.5">
              {summary.readMembers
                .concat(summary.unreadMembers)
                .slice(0, 3)
                .map((member) => (
                  <div
                    key={member.role}
                    onClick={handleOpenDetail}
                    className={`p-2 rounded-xl border flex flex-col justify-between transition cursor-pointer shadow-3xs backdrop-blur-xs ${
                      member.isRead
                        ? 'bg-[#edf3ec]/60 border-[#c4dcbc]/80 hover:bg-[#edf3ec]/90'
                        : 'bg-[#fdf6e3]/60 border-[#ecd9a8]/80 hover:bg-[#fdf6e3]/90'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-[#37352F] truncate">
                        {member.roleLabel.replace('端', '')}
                      </span>
                      {member.isRead ? (
                        <span className="w-2 h-2 rounded-full bg-[#4d7a45] shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-[#c26d00] shrink-0" />
                      )}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[9.5px] tabular-nums">
                      {member.isRead ? (
                        <span className="text-[#244c35] font-medium">
                          {member.readTimeStr ? member.readTimeStr.slice(0, 5) : '已读'}
                        </span>
                      ) : (
                        <span className="text-[#8f4d00] font-medium">未读</span>
                      )}
                      {!member.isRead && member.role !== activeRole && (
                        <span className="text-[8.5px] text-[#7a4200] underline">DING</span>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* 弹出的飞书/钉钉已读未读明细抽屉 Modal */}
      <FeishuReadReceiptModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        message={message}
        summary={summary}
        order={order}
        activeRole={activeRole}
        showToast={showToast}
        playChimeSound={playChimeSound}
      />
    </>
  );
};
