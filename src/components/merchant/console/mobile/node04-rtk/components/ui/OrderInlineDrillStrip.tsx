import React from 'react';
import { sound } from '../../utils/audio';
import { OrderEmbeddedView } from '../views/OrderEmbeddedWorkspaces';

interface OrderInlineDrillStripProps {
  orderId: string;
  currentView: OrderEmbeddedView;
  onDrillThrough: (targetView: OrderEmbeddedView, orderId: string) => void;
  showToast: (msg: string) => void;
  onClose?: () => void;
}

/**
 * 订单号行内原生展开条 (Zero Floating, 100% In-Place)
 * 严格按照零悬浮规范：卡片原位向下展开一行紧凑功能条 (高约 34px)
 * 提供 4 大原生穿透动作：时序划菜、加急催单、叫号协同、完整流水
 */
export const OrderInlineDrillStrip: React.FC<OrderInlineDrillStripProps> = ({
  orderId,
  currentView,
  onDrillThrough,
  showToast,
  onClose,
}) => {
  const cleanId = orderId.replace(/^#/, '');

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.playTick();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(cleanId);
    }
    showToast(`✓ 已复制单号 #${cleanId}`);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full bg-[#fcfcfb] border border-[#c9d8ec] rounded-[4px] px-2 py-1.5 flex items-center justify-between gap-1 animate-intro-down select-none shadow-2xs"
    >
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
        <span className="tabular-nums text-[9px] text-[#3f4a5b] font-bold shrink-0 bg-[#dbe6f5]/70 px-1 py-0.2 rounded border border-[#c9d8ec]">
          穿透直达
        </span>

        {/* 1. ⏱️ 时序划菜 */}
        {currentView !== 'timeline-pass' && (
          <button
            type="button"
            onClick={() => onDrillThrough('timeline-pass', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-[#f0f9ff] hover:bg-[#eef3fa] text-[#3f4a5b] border border-[#c9d8ec] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「时序划菜」查看全部出餐时序与档口进度"
          >
            <span className="material-symbols-outlined text-[12px]">timer</span>
            <span>时序划菜</span>
          </button>
        )}

        {/* 2. ⚡ 加急催单 */}
        {currentView !== 'urgent-dispatch' && (
          <button
            type="button"
            onClick={() => onDrillThrough('urgent-dispatch', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-[#fdf0ef] hover:bg-[#f7dcda] text-[#a01616] border border-[#f0c9c6] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「加急催单」下发后厨催单信令"
          >
            <span className="material-symbols-outlined text-[12px]">bolt</span>
            <span>加急催单</span>
          </button>
        )}

        {/* 3. 📢 叫号协同 */}
        {currentView !== 'call-workbench' && (
          <button
            type="button"
            onClick={() => onDrillThrough('call-workbench', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-[#edf3ec] hover:bg-[#dfe9dc] text-[#2b593f] border border-[#c4dcbc] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「全景叫号」联动排队与广播叫号"
          >
            <span className="material-symbols-outlined text-[12px]">campaign</span>
            <span>全景叫号</span>
          </button>
        )}

        {/* 4. 🧾 完整流水 */}
        {currentView !== 'stream-orders' && (
          <button
            type="button"
            onClick={() => onDrillThrough('stream-orders', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-white hover:bg-[#F6F6F4] text-[#5A5854] border border-[#E2E2DF] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「全部流水」查看账单对账与电子客单"
          >
            <span className="material-symbols-outlined text-[12px]">receipt_long</span>
            <span>全部流水</span>
          </button>
        )}

        {/* 5. 🔍 履约雷达 */}
        {currentView !== 'radar-sla' && (
          <button
            type="button"
            onClick={() => onDrillThrough('radar-sla', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-[#edf3ec] hover:bg-[#dfe9dc] text-[#2b593f] border border-[#c4dcbc] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「履约雷达」查看三栖档口压力"
          >
            <span className="material-symbols-outlined text-[12px]">radar</span>
            <span>履约雷达</span>
          </button>
        )}

        {/* 6. 📦 核销骑手 */}
        {currentView !== 'scanner-delivery' && (
          <button
            type="button"
            onClick={() => onDrillThrough('scanner-delivery', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-[#faf5ff] hover:bg-[#f3e8ff] text-[#7e22ce] border border-[#e9d5ff] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「核销骑手」快速核验自提码或开启柜门"
          >
            <span className="material-symbols-outlined text-[12px]">qr_code_scanner</span>
            <span>核销骑手</span>
          </button>
        )}

        {/* 7. 🛡️ 清分风控 */}
        {currentView !== 'settlement-risk' && (
          <button
            type="button"
            onClick={() => onDrillThrough('settlement-risk', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-[#fdf6e3] hover:bg-[#f7e9c9] text-[#b45309] border border-[#ecd9a8] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「清分风控」审核退单或核销挂账"
          >
            <span className="material-symbols-outlined text-[12px]">account_balance</span>
            <span>清分风控</span>
          </button>
        )}

        {/* 8. 📋 工单总控 (若不在工单总控) */}
        {currentView !== 'dispatch-list' && (
          <button
            type="button"
            onClick={() => onDrillThrough('dispatch-list', cleanId)}
            className="h-6 px-2 rounded-[3px] bg-white hover:bg-[#eef3fa] text-[#3f4a5b] border border-[#E2E2DF] font-bold text-[10px] flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shrink-0"
            title="穿透至「工单总控」查看全渠道总表"
          >
            <span className="material-symbols-outlined text-[12px]">dashboard</span>
            <span>工单总控</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={handleCopy}
          className="w-5.5 h-5.5 rounded text-[#8a9096] hover:text-[#5A5854] hover:bg-[#F6F6F4] flex items-center justify-center cursor-pointer transition-colors"
          title="复制订单号"
        >
          <span className="material-symbols-outlined text-[12px]">content_copy</span>
        </button>

        {onClose && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              sound.playTick();
              onClose();
            }}
            className="w-5.5 h-5.5 rounded text-[#8a9096] hover:text-[#5A5854] hover:bg-[#F6F6F4] flex items-center justify-center cursor-pointer transition-colors"
            title="收起行内功能条"
          >
            <span className="material-symbols-outlined text-[12px]">close</span>
          </button>
        )}
      </div>
    </div>
  );
};
