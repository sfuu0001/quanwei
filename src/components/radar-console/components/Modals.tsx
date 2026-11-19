import React, { useEffect, useState } from 'react';
import { Order } from '../types/radar';

// 1. Emergency Freeze Modal
interface FreezeModalProps {
  isOpen: boolean;
  isFrozen: boolean;
  fuseReason: string;
  onFuseReasonChange: (v: string) => void;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export const FreezeModal: React.FC<FreezeModalProps> = ({
  isOpen,
  isFrozen,
  fuseReason,
  onFuseReasonChange,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md p-4 animate-fade-in font-mono tabular-nums">
      <div className="glass-card bg-white/92 backdrop-blur-2xl border-2 border-[#ba1a1a]/60 rounded-[4px] shadow-2xl max-w-lg w-full p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-[#ba1a1a] text-[16px] leading-none">
          <span className="material-symbols-outlined">warning</span>
          <h3 className="font-bold text-[16px] leading-none">
            {isFrozen ? '系统紧急熔断已生效 (SYSTEM FROZEN)' : '确认触发全站紧急熔断 (EMERGENCY FREEZE)'}
          </h3>
        </div>

        <p className="text-[13px] text-[#1a1c1c] leading-relaxed">
          {isFrozen
            ? '当前全站处于熔断防护状态：所有自动改派、KDS批量出单与无人机/骑手自动流转已暂停。确认恢复实时调度运行？'
            : '熔断将立即广播 CAN 0xFF 停止所有自动调度派单，锁定全部移动餐车与保温自提柜，所有逾期工单暂停自动扣款并移交人工仲裁席。此操作已记录至审计日志。'}
        </p>

        <div className="p-3 glass-inner rounded-[3px] text-[11px] text-[#444748] flex flex-col gap-1">
          <div>操作执行人: 中枢指挥 01 (SUPERVISOR)</div>
          <div>总线信道: CAN 2.0B BROADCAST (PRIORITY: EMERGENCY_0)</div>
          <div>影响节点: 7个移动餐车 & 3组智能恒温自提柜</div>
        </div>

        {/* 熔断触发事由输入（可自定义，经 obsidian_emergency_fuse_v1 与异常退款与兜底审核中枢打通） */}
        <div className="flex flex-col gap-1">
          <span className="text-[12px] text-[#1a1c1c] font-semibold">熔断触发事由说明:</span>
          <input
            type="text"
            value={fuseReason}
            onChange={(e) => onFuseReasonChange(e.target.value)}
            placeholder="请填写熔断触发事由（如恶劣天气 / 运力极度紧张）"
            className="w-full px-2.5 py-1.5 text-[12px] rounded-[2px] border border-[#ba1a1a]/40 bg-white/80 text-[#1a1c1c] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="glass-btn px-3 py-1.5 rounded-[2px] text-[12px] cursor-pointer"
          >
            取消
          </button>
          <button
            onClick={() => {
              onConfirm(fuseReason);
              onClose();
            }}
            className={`px-4 py-1.5 rounded-[2px] text-[12px] font-bold cursor-pointer transition ${
              isFrozen ? 'glass-btn-primary' : 'glass-btn-danger'
            }`}
          >
            {isFrozen ? '立即解除熔断恢复运行' : '确认立即紧急熔断'}
          </button>
        </div>
      </div>
    </div>
  );
};

// 2. Command Palette (⌘K)
interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  onSelectOrder: (order: Order) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  orders,
  onSelectOrder,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onClose();
      }
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filtered = orders.filter((o) => {
    const q = query.toLowerCase();
    return (
      o.id.toLowerCase().includes(q) ||
      o.typeLabel.toLowerCase().includes(q) ||
      (o.courierName && o.courierName.toLowerCase().includes(q)) ||
      (o.customerName && o.customerName.toLowerCase().includes(q)) ||
      o.destinationText.toLowerCase().includes(q) ||
      o.dishes.some((d) => d.name.toLowerCase().includes(q))
    );
  });

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/35 backdrop-blur-md p-4 animate-fade-in font-mono tabular-nums"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-card bg-white/92 backdrop-blur-2xl border border-white/80 rounded-[4px] shadow-2xl max-w-xl w-full overflow-hidden flex flex-col"
      >
        <div className="p-3 border-b border-[#e2e2e2]/80 flex items-center gap-2 bg-white/60 backdrop-blur-md text-[13px] leading-none">
          <span className="material-symbols-outlined text-[#006494]">search</span>
          <input
            autoFocus
            type="text"
            className="flex-1 bg-transparent text-[13px] text-[#1a1c1c] focus:outline-none placeholder:text-[#747878]"
            placeholder="搜索运单号、骑手姓名、菜品或送达地址..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd className="px-1.5 py-0.5 glass-badge rounded text-[10px] text-[#747878]">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-[#eeeeee] p-1">
          {filtered.length === 0 ? (
            <div className="p-4 text-center text-[#747878] text-[12px]">未找到匹配的工单记录</div>
          ) : (
            filtered.map((order) => (
              <div
                key={order.id}
                onClick={() => {
                  onSelectOrder(order);
                  onClose();
                }}
                className="p-3 hover:bg-[#f8fafc] cursor-pointer flex items-center justify-between transition-colors rounded-[3px]"
              >
                <div className="flex items-center gap-2 overflow-hidden whitespace-nowrap">
                  <span className="font-mono tabular-nums font-bold text-[#0f172a] text-[13px]">
                    {order.id}
                  </span>
                  <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                  <span className="text-[12px] text-[#006494] font-medium">{order.typeLabel}</span>
                  <span className="text-[#cbd5e1]" aria-hidden="true">·</span>
                  <span className="text-[12px] text-[#475569] truncate">
                    {order.customerName ? `${order.customerName} · ` : ''}
                    {order.destinationText}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-3 font-mono tabular-nums">
                  <span className="text-[11.5px] font-semibold text-[#dc2626]">{order.slaValue}</span>
                  <span className="text-[13.5px] font-bold text-[#0f172a]">¥{order.amount.toFixed(2)}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-2 bg-white/60 backdrop-blur-md border-t border-[#e2e2e2]/80 text-[11px] text-[#747878] flex justify-between">
          <span>快速定位目标工单并直接载入仲裁工坊</span>
          <span>共 {filtered.length} 条检索结果</span>
        </div>
      </div>
    </div>
  );
};

// 3. Action Feedback Modal
interface ActionModalProps {
  isOpen: boolean;
  actionName: string;
  order: Order | null;
  onClose: () => void;
  onConfirm: (detail?: { bountyAmount?: number; redoReason?: string }) => void;
}

export const ActionModal: React.FC<ActionModalProps> = ({
  isOpen,
  actionName,
  order,
  onClose,
  onConfirm,
}) => {
  const [bountyAmount, setBountyAmount] = useState<number>(3.0);
  const [redoReason, setRedoReason] = useState<string>(
    '果木炭火火候过猛导致肉串焦化，主厨已重新下炉烤制'
  );

  if (!isOpen || !order) return null;

  const buildDetail = (): { bountyAmount?: number; redoReason?: string } | undefined => {
    if (actionName.includes('+加码转派')) return { bountyAmount };
    if (actionName.includes('烤焦重做')) return { redoReason };
    return undefined;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md p-4 animate-fade-in font-mono tabular-nums">
      <div className="glass-card bg-white/92 backdrop-blur-2xl border border-white/80 rounded-[4px] shadow-2xl max-w-md w-full p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-[#e2e2e2]/80 pb-2 text-[14px] leading-none">
          <span className="font-bold text-[14px] leading-none text-[#1a1c1c] inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[#006494]">touch_app</span>
            <span className="leading-none">确认指令: {actionName}</span>
          </span>
          <button onClick={onClose} className="text-[#747878] hover:text-black inline-flex items-center">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="text-[12px] text-[#444748] flex flex-col gap-2">
          <div>
            目标运单: <strong className="text-[#1a1c1c]">{order.id}</strong> ({order.typeLabel})
          </div>
          <div>
            责任主体: {order.courierName ? `骑手 ${order.courierName}` : order.tableNumber ? `桌号 ${order.tableNumber}` : `自提柜格口 ${order.lockerSlot}`}
          </div>
          <div className="p-2.5 glass-inner rounded-[3px] text-[11px]">
            {actionName.includes('+加码转派') && '系统将从动态运力保障基金划拨补贴，重新广播加急抢单池。'}
            {actionName.includes('呼叫主理人直送') && '将向餐车轮值主理人手持终端发起高优先级直达震动通知。'}
            {actionName.includes('骑手拨号催促') && '正通过中枢虚拟保密专线呼叫骑手终端，全程双向录音存证。'}
            {actionName.includes('烤焦重做') && '通知热厨进入即刻插单补做流程，自动延长顾客前台SLA预计时间。'}
            {actionName.includes('远程开门') && '向智能柜 02 号格口下发电磁锁脱扣信号，开门并记录光敏传感状态。'}
            {actionName.includes('重发取餐码') && '通过阿里云短信信道重新生成动态六位提货核销令牌。'}
            {!actionName.includes('加码') && !actionName.includes('直送') && !actionName.includes('拨号') && !actionName.includes('烤焦') && !actionName.includes('开门') && !actionName.includes('取餐码') && '确认向下位机控制器下发操作指令？'}
          </div>

          {/* 可编辑：加码转派赏金档位（与异常退款与兜底审核同款金额档位） */}
          {actionName.includes('+加码转派') && (
            <div className="flex flex-col gap-1.5 p-2.5 bg-white/60 border border-[#e2e8f0] rounded-[3px]">
              <span className="text-[11px] text-[#1a1c1c] font-semibold">调度赏金档位（可编辑）:</span>
              <div className="flex items-center gap-2 flex-wrap">
                {[2.0, 3.0, 5.0, 8.0].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setBountyAmount(amt)}
                    className={`px-3 py-1 text-[11px] font-semibold rounded-[2px] cursor-pointer border transition ${
                      bountyAmount === amt
                        ? 'bg-[#006494] text-white border-[#006494]'
                        : 'bg-white text-[#475569] border-[#cbd5e1] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    +¥{amt.toFixed(1)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 可编辑：烤焦重做 / 延误说明 */}
          {actionName.includes('烤焦重做') && (
            <div className="flex flex-col gap-1.5 p-2.5 bg-white/60 border border-[#e2e8f0] rounded-[3px]">
              <span className="text-[11px] text-[#1a1c1c] font-semibold">重做与延误说明（可编辑，将同步后厨与顾客）:</span>
              <input
                type="text"
                value={redoReason}
                onChange={(e) => setRedoReason(e.target.value)}
                className="w-full px-2.5 py-1.5 text-[12px] rounded-[2px] border border-[#cbd5e1] bg-white text-[#1a1c1c] focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#e2e2e2]/80">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded glass-btn text-[12px] cursor-pointer"
          >
            取消
          </button>
          <button
            onClick={() => {
              onConfirm(buildDetail());
              onClose();
            }}
            className="px-3.5 py-1.5 glass-btn-primary rounded text-[12px] font-bold cursor-pointer"
          >
            确认执行
          </button>
        </div>
      </div>
    </div>
  );
};

// 4. Node Inspection Modal
interface AuditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuditModal: React.FC<AuditModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md p-4 animate-fade-in font-mono tabular-nums">
      <div className="glass-card bg-white/92 backdrop-blur-2xl border border-white/80 rounded-[4px] shadow-2xl max-w-2xl w-full p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-[#e2e2e2]/80 pb-2 text-[15px] leading-none">
          <div className="inline-flex items-center gap-2 text-[#006494]">
            <span className="material-symbols-outlined">verified</span>
            <h3 className="font-bold text-[15px] leading-none text-[#1a1c1c]">
              全节点工业巡检与通信链路审计报告 (ALL NODES AUDIT)
            </h3>
          </div>
          <button onClick={onClose} className="text-[#747878] hover:text-black inline-flex items-center">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-[11px]">
          <div className="p-2.5 glass-inner rounded-[3px]">
            <div className="text-[#747878]">CAN BUS 2.0B 负载</div>
            <div className="text-[16px] font-bold text-[#1a1c1c] mt-1">14.2% (良好)</div>
            <div className="text-[10px] text-[#006494] mt-1">波特率 115200 稳频</div>
          </div>
          <div className="p-2.5 glass-inner rounded-[3px]">
            <div className="text-[#747878]">RTK-5G 差分基站</div>
            <div className="text-[16px] font-bold text-[#006494] mt-1">FIXED 100%</div>
            <div className="text-[10px] text-[#747878] mt-1">厘米级定位在线</div>
          </div>
          <div className="p-2.5 glass-inner rounded-[3px]">
            <div className="text-[#747878]">自提柜红外阵列</div>
            <div className="text-[16px] font-bold text-[#1a1c1c] mt-1">12/12 正常</div>
            <div className="text-[10px] text-[#006494] mt-1">门磁传感器 0 误报</div>
          </div>
        </div>

        <div className="glass-inner rounded-[3px] p-3 text-[12px] flex flex-col gap-1.5 max-h-48 overflow-y-auto">
          <div className="text-[#006494] font-bold">[12:59:01] 节点 #01 (黑曜石餐车中枢) → 心跳回应正常 1000ms</div>
          <div className="text-[#1a1c1c]">[12:58:45] 节点 #02 (热厨KDS ESC/POS切刀) → 自检切刀寿命余量 98.4%</div>
          <div className="text-[#1a1c1c]">[12:58:20] 节点 #03 (智能恒温柜控制器) → PID温控闭环稳定在 65.4°C</div>
          <div className="text-[#1a1c1c]">[12:57:55] 节点 #04 (车载高频RTK收发机) → 卫星可见数 28颗 / 载噪比 44dB</div>
          <div className="text-[#006494]">[12:57:30] 全量CRC-32校验序列一致性比对: PASS (无掉包)</div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#e2e2e2]/80">
          <button
            onClick={onClose}
            className="px-4 py-1.5 glass-btn-primary rounded text-[12px] font-bold cursor-pointer"
          >
            完成巡检并关闭
          </button>
        </div>
      </div>
    </div>
  );
};
