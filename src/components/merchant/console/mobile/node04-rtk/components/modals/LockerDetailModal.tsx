import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ThermalLocker, Order } from '../../types';
import { sound } from '../../utils/audio';
import { AnimatedButton } from '../ui/AnimatedButton';

interface LockerDetailModalProps {
  locker: ThermalLocker;
  lockers: ThermalLocker[];
  orders: Order[];
  onClose: () => void;
  onSelectLocker: (bayNumber: string) => void;
  onUnlockLocker: (bayNumber: string) => void;
  onResetLocker?: (bayNumber: string) => void;
}

export const LockerDetailModal: React.FC<LockerDetailModalProps> = ({
  locker,
  lockers,
  orders,
  onClose,
  onSelectLocker,
  onUnlockLocker,
  onResetLocker,
}) => {
  const [openedCountdown, setOpenedCountdown] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [announced, setAnnounced] = useState(false);

  const currentOrder = orders.find((o) => o.id === locker.orderId);

  // 上下仓位快速翻页
  const currentIndex = lockers.findIndex((l) => l.bayNumber === locker.bayNumber);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const prevLocker = lockers[(safeIndex - 1 + lockers.length) % lockers.length];
  const nextLocker = lockers[(safeIndex + 1) % lockers.length];

  const handleRemotePop = () => {
    sound.playLockerBeep();
    setOpenedCountdown(4);
    onUnlockLocker(locker.bayNumber);

    const timer = setInterval(() => {
      setOpenedCountdown((prev) => {
        if (prev && prev > 1) {
          return prev - 1;
        } else {
          clearInterval(timer);
          return null;
        }
      });
    }, 1000);
  };

  const handleVoiceBroadcast = () => {
    sound.playCompleteChime();
    setAnnounced(true);
    setTimeout(() => setAnnounced(false), 3000);
  };

  const handleCopyCode = (code: string) => {
    sound.playTick();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const isLockerOpen = openedCountdown !== null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: 'spring', damping: 26, stiffness: 380 }}
        className="bg-white max-w-lg w-full rounded-[4px] shadow-2xl border border-[#d3d1cb] overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏与翻页导航 */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#FAF9F7] border-b border-[#d3d1cb]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[4px] bg-[#35404e] text-white font-['Space_Grotesk'] font-bold text-[16px] flex items-center justify-center shadow-2xs">
              {locker.bayNumber}
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[15px] text-[#111827]">
                  {locker.bayNumber}号智能恒温自提仓
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-[3px] ${
                    locker.targetTemp <= 10
                      ? 'bg-[#eef3fa] text-[#143c68] border border-[#c9d8ec]'
                      : 'bg-[#fdf6e3] text-[#6b3900] border border-[#ecd9a8]'
                  }`}
                >
                  {locker.targetTemp <= 10 ? '4°C 冷藏' : '55°C 恒温'}
                </span>
              </div>
              <span className="text-[11px] text-[#71767b]">
                单独作业界面 · 闭门电磁感应 · 独立循环风道
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* 上下格快速翻转 */}
            <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-[4px] border border-[#d3d1cb]">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  onSelectLocker(prevLocker.bayNumber);
                }}
                className="flex items-center gap-0.5 px-2 py-1 rounded-[3px] text-[11px] font-medium text-[#5a5854] hover:bg-[#FAF9F7] hover:text-[#35404e] transition-all cursor-pointer"
                title={`翻至上一格：${prevLocker.bayNumber}号仓`}
              >
                <span className="material-symbols-outlined text-[13px]">chevron_left</span>
                <span>{prevLocker.bayNumber}仓</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  onSelectLocker(nextLocker.bayNumber);
                }}
                className="flex items-center gap-0.5 px-2 py-1 rounded-[3px] text-[11px] font-medium text-[#5a5854] hover:bg-[#FAF9F7] hover:text-[#35404e] transition-all cursor-pointer"
                title={`翻至下一格：${nextLocker.bayNumber}号仓`}
              >
                <span>{nextLocker.bayNumber}仓</span>
                <span className="material-symbols-outlined text-[13px]">chevron_right</span>
              </button>
            </div>

            {/* 关闭按钮 */}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-[3px] text-[#8a9096] hover:text-[#5A5854] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
              title="关闭单独作业界面"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* 弹窗内容主体 */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* 实时温度仪表与传感器遥测 */}
          <div className="grid grid-cols-3 gap-2.5 p-3 rounded-[4px] bg-[#FAF9F7] border border-[#d3d1cb] text-center tabular-nums">
            <div>
              <div className="text-[11px] text-[#71767b]">当前实时温度</div>
              <div
                className={`text-[20px] font-bold mt-0.5 ${
                  locker.targetTemp <= 10 ? 'text-[#1a4d88]' : 'text-[#8f4d00]'
                }`}
              >
                {locker.temperature}°C
              </div>
              <div className="text-[10px] text-[#8a9096] mt-0.5">目标 {locker.targetTemp}°C</div>
            </div>

            <div>
              <div className="text-[11px] text-[#71767b]">仓内相对湿度</div>
              <div className="text-[20px] font-bold text-[#111827] mt-0.5">
                {locker.humidity}% <span className="text-[11px] font-normal text-[#71767b]">RH</span>
              </div>
              <div className="text-[10px] text-[#2b593f] font-semibold mt-0.5">恒湿微循环开启</div>
            </div>

            <div>
              <div className="text-[11px] text-[#71767b]">电磁阀状态</div>
              <div className="text-[20px] font-bold text-[#35404e] mt-0.5">
                {isLockerOpen ? 'OPEN' : 'LOCKED'}
              </div>
              <div className="text-[10px] text-[#71767b] mt-0.5">PID: 闭环稳定控制</div>
            </div>
          </div>

          {/* 餐品与提货码区域 */}
          {locker.orderId ? (
            <div className="flex flex-col gap-2.5 p-3.5 rounded-[4px] bg-[#f0f9ff] border border-[#b9e6fe]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-[#35404e]">
                    confirmation_number
                  </span>
                  <span className="text-[12px] font-bold text-[#35404e]">顾客提货核销码</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleCopyCode(locker.pickupCode || '')}
                    className="flex items-center gap-0.5 px-2 py-0.5 rounded-[3px] bg-white text-[#35404e] border border-[#b9e6fe] text-[11px] font-medium hover:bg-[#eef3fa] active:scale-95 transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px]">
                      {copiedCode ? 'check' : 'content_copy'}
                    </span>
                    <span>{copiedCode ? '已复制' : '复制提货码'}</span>
                  </button>
                </div>
              </div>

              {/* 超大提货码卡片 */}
              <div className="flex items-center justify-between bg-white p-3 rounded-[4px] border border-dashed border-[#35404e]/40 shadow-2xs">
                <span className="tabular-nums text-[24px] font-bold text-[#35404e] tracking-wider">
                  {locker.pickupCode || '#PK-6688'}
                </span>
                <span className="text-[12px] text-[#71767b] tabular-nums">
                  关联工单: #{locker.orderId}
                </span>
              </div>

              {/* 关联餐品明细 */}
              {currentOrder && (
                <div className="text-[12px] space-y-1 text-[#37352f] pt-1.5 border-t border-[#b9e6fe]/60">
                  <div className="font-bold text-[#111827] flex items-center justify-between">
                    <span>仓内现制餐品:</span>
                    <span className="tabular-nums text-[#35404e]">
                      {currentOrder.items.length}品 · {currentOrder.items.reduce((s, i) => s + i.quantity, 0)}件
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {currentOrder.items.map((item) => (
                      <div key={item.id} className="flex justify-between items-center text-[11px] text-[#5a5854]">
                        <span>• {item.name} {item.spec}</span>
                        <span className="tabular-nums font-bold">x{item.quantity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-[#71767b] tabular-nums pt-1">
                <span>存入时间: {currentOrder?.createdAt || '12:35:00'}</span>
                <span className="text-[#8f4d00] font-bold">已恒温保护 18分钟</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-6 bg-[#FAF9F7] rounded-[4px] border border-dashed border-[#d3d1cb] text-[#71767b] gap-1.5">
              <span className="material-symbols-outlined text-[32px] text-[#8a9096]">
                inbox
              </span>
              <div className="text-[14px] font-bold text-[#111827]">该格位当前空闲可用</div>
              <div className="text-[11px] text-[#71767b]">
                可在制作完成后，将顾客自提或专送餐品存入此格位
              </div>
            </div>
          )}

          {/* 核心硬件交互操作按钮群 */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {/* 远程电磁弹开柜门 */}
            <AnimatedButton
              type="button"
              variant={isLockerOpen ? 'dark' : 'primary'}
              size="sm"
              showArrows={false}
              onClick={handleRemotePop}
              className={`h-10 !w-full justify-center !text-[12.5px] font-bold rounded-[4px] ${
                isLockerOpen ? '!bg-[#a85b00] !text-white hover:!bg-[#8f4d00]' : ''
              }`}
            >
              <span className="material-symbols-outlined text-[16px] mr-1 shrink-0">
                {isLockerOpen ? 'lock_open_right' : 'lock_open'}
              </span>
              <span className="truncate">{isLockerOpen ? `已弹开 (${openedCountdown}s)` : '远程开锁'}</span>
            </AnimatedButton>

            {/* 广播语音叫号 或 测试格门 */}
            {locker.orderId ? (
              <AnimatedButton
                type="button"
                variant="outline"
                size="sm"
                showArrows={false}
                onClick={handleVoiceBroadcast}
                className="h-10 !w-full justify-center !text-[12.5px] font-bold rounded-[4px]"
              >
                <span className="material-symbols-outlined text-[16px] text-[#35404e] mr-1 shrink-0">
                  volume_up
                </span>
                <span className="truncate">{announced ? '已播报' : '语音叫号'}</span>
              </AnimatedButton>
            ) : (
              <AnimatedButton
                type="button"
                variant="outline"
                size="sm"
                showArrows={false}
                onClick={handleRemotePop}
                className="h-10 !w-full justify-center !text-[12.5px] font-bold rounded-[4px]"
              >
                <span className="material-symbols-outlined text-[16px] text-[#35404e] mr-1 shrink-0">
                  key
                </span>
                <span className="truncate">测试磁吸</span>
              </AnimatedButton>
            )}
          </div>

          {/* 结单/取出餐品辅助动作（若有存单） */}
          {locker.orderId && onResetLocker && (
            <div className="flex items-center justify-between pt-1 border-t border-[#f1f3f5] text-[10.5px] text-[#71767b]">
              <span>顾客已取餐离柜？</span>
              <button
                onClick={() => {
                  sound.playTick();
                  onResetLocker(locker.bayNumber);
                  onClose();
                }}
                className="text-[#a01616] hover:underline font-bold cursor-pointer"
              >
                清空复位
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
