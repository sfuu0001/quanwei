import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Order, OrderItem } from '../../types';
import { sound } from '../../utils/audio';
import { CashRegisterTicker, StateMachineText } from '../ui/CashRegisterTicker';

/**
 * 1. 手机端/车载相机扫码核销弹窗 (MobileCameraScannerModal)
 */
interface MobileCameraScannerModalProps {
  onClose: () => void;
  onScanSuccess: (codeOrOrderId: string) => void;
}

export const MobileCameraScannerModal: React.FC<MobileCameraScannerModalProps> = ({
  onClose,
  onScanSuccess,
}) => {
  const [manualInput, setManualInput] = useState('PK-6688');
  const [isSimulatingScan, setIsSimulatingScan] = useState(false);

  const triggerSimulatedScan = (targetCode: string) => {
    sound.playLockerBeep();
    setIsSimulatingScan(true);
    setTimeout(() => {
      onScanSuccess(targetCode);
      onClose();
    }, 650);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/65 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 14 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] bg-white rounded-[6px] border border-[#d3d1cb] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-[#3f4a5b] text-white flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[13px] font-bold">
            <span className="material-symbols-outlined text-[17px] text-[#8a99ad]">
              qr_code_scanner
            </span>
            <span>MobileCameraScanner · 光学/扫码枪中枢</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-[#8a9096] hover:text-white cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="relative h-48 bg-[#090d16] flex flex-col items-center justify-center overflow-hidden border-b border-[#37352F]">
          {/* Grid overlay */}
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, #8a99ad 1px, transparent 1px), linear-gradient(to bottom, #8a99ad 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />
          {/* Reticle */}
          <div className="relative w-36 h-36 border border-[#8a99ad]/40 rounded-[6px] flex items-center justify-center">
            <span className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-2 border-l-2 border-[#2b593f]" />
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-2 border-r-2 border-[#2b593f]" />
            <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-2 border-l-2 border-[#2b593f]" />
            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-2 border-r-2 border-[#2b593f]" />

            {/* Laser line */}
            <motion.div
              animate={{ y: [-55, 55, -55] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="w-full h-[2px] bg-gradient-to-r from-transparent via-[#2b593f] to-transparent shadow-[0_0_8px_#2b593f]"
            />

            <span className="material-symbols-outlined text-[42px] text-white/25">qr_code_2</span>
          </div>

          <div className="mt-2.5 flex items-center gap-2 text-[10.5px] tabular-nums text-[#D3D1CB] z-10">
            <span className="w-2 h-2 rounded-full bg-[#2b593f] animate-ping" />
            <span>
              {isSimulatingScan
                ? '光学解码成功 · 正在解锁柜门...'
                : 'HID 扫码枪已就绪 / 将提货码对准取景框'}
            </span>
          </div>
        </div>

        {/* Quick Demo Scan Chips + Manual Input */}
        <div className="p-3.5 bg-[#FAF9F7] flex flex-col gap-3 text-[12px]">
          <div>
            <div className="text-[11px] font-bold text-[#8A9096] mb-1.5">
              模拟车载镜头一键识别待核销码：
            </div>
            <div className="grid grid-cols-3 gap-1.5 masonry-row-ltr">
              {[
                { label: '#PK-6688 (02柜)', code: 'PK-6688' },
                { label: '#PK-6690 (04柜)', code: 'PK-6690' },
                { label: '#UR-98215 (骑手)', code: 'UR-98215' },
              ].map((chip, idx) => (
                <button
                  key={`${chip.code}-${idx}`}
                  type="button"
                  onClick={() => triggerSimulatedScan(chip.code)}
                  className="py-1.5 px-2 rounded-[4px] bg-white border border-[#d3d1cb] hover:border-[#3f4a5b] text-[#3f4a5b] tabular-nums text-[10.5px] font-bold cursor-pointer shadow-2xs active:scale-95 transition-all truncate"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#E2E2DF] pt-2.5">
            <label className="block text-[11px] font-bold text-[#71767B] mb-1">
              手动输入单号 / 提货码立即核销：
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value.toUpperCase())}
                placeholder="输入单号如 UR-PK-6688 或 PK-6688"
                className="flex-1 h-8 px-2.5 rounded-[4px] bg-white border border-[#d3d1cb] tabular-nums text-[12px] font-bold text-[#111827] outline-none focus:border-[#3f4a5b]"
              />
              <button
                type="button"
                onClick={() => triggerSimulatedScan(manualInput)}
                className="h-8 px-3 rounded-[4px] bg-[#3f4a5b] hover:bg-[#004e75] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[14px]">verified</span>
                <span>立即核销</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

/**
 * 2. 划菜作废 + 致歉赠送补偿方案弹窗 (MerchantStrikeOffCompensationModal)
 */
interface MerchantStrikeOffCompensationModalProps {
  order: Order;
  item: OrderItem;
  onClose: () => void;
  onConfirmStrikeOff: (
    orderId: string,
    itemId: string,
    reason: string,
    compensationAmount: number,
    compensationGift: string
  ) => void;
}

export const MerchantStrikeOffCompensationModal: React.FC<
  MerchantStrikeOffCompensationModalProps
> = ({ order, item, onClose, onConfirmStrikeOff }) => {
  const [reason, setReason] = useState('档口食材临时沽清，无法现制');
  const [compAmount, setCompAmount] = useState<number>(0);
  const [compGift, setCompGift] = useState<string>('致歉赠饮：手捣爆汁青提柠檬茶 x1');

  const presetReasons = [
    '档口食材临时沽清，无法现制',
    '现炙烤台火力校准，出品耗时过长',
    '客人主动要求退菜/换菜',
    '出品品控未达标，主厨拦截重做/作废',
  ];

  const presetGifts = [
    '无额外赠品（仅作废本菜品）',
    '致歉赠饮：手捣爆汁青提柠檬茶 x1',
    '致歉甜品：宇治抹茶雪顶大福 x1',
    '全单9折致歉权益券',
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] bg-white rounded-[6px] border border-[#d3d1cb] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-2.5 bg-[#fdf0ef] border-b border-[#f0c9c6] flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[#881313] font-bold text-[13px]">
            <span className="material-symbols-outlined text-[17px]">Remove_shopping_cart</span>
            <span>划菜作废与致歉补偿 · #{order.id}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-[#d4736d] hover:text-[#881313] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px] text-[#5A5854]">
          <div className="p-2.5 rounded-[4px] bg-[#FAF9F7] border border-[#e2e2df] flex items-center justify-between">
            <div>
              <div className="font-bold text-[#111827] text-[13px]">{item.name}</div>
              <div className="text-[11px] text-[#8A9096]">{item.spec}</div>
            </div>
            <span className="tabular-nums font-bold text-[13px] text-[#881313]">
              作废 x<CashRegisterTicker value={item.quantity} />
            </span>
          </div>

          {/* 原因选择 */}
          <div>
            <label className="block text-[11.5px] font-bold text-[#5A5854] mb-1">
              作废注销原因：
            </label>
            <div className="flex flex-wrap gap-1 mb-1.5">
              {presetReasons.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setReason(r);
                  }}
                  className={`px-2 py-0.5 rounded-[3px] text-[10.5px] border cursor-pointer transition-colors ${
                    reason === r
                      ? 'bg-[#3f4a5b] text-white border-[#3f4a5b] font-bold'
                      : 'bg-[#FCFCFB] text-[#71767B] border-[#E2E2DF] hover:bg-[#F6F6F4]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full h-8 px-2.5 rounded-[4px] border border-[#d3d1cb] text-[12px] outline-none focus:border-[#3f4a5b]"
            />
          </div>

          {/* 致歉补偿金额 (¥0 起步) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11.5px] font-bold text-[#5A5854]">
                致歉现金补偿金额（¥0 起步）：
              </label>
              <span className="tabular-nums font-bold text-[13px] text-[#2b593f]">
                ¥<CashRegisterTicker value={compAmount} />
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 masonry-row-ltr">
              {[0, 5, 10, 15, 25].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setCompAmount(amt);
                  }}
                  className={`h-7 rounded-[4px] tabular-nums text-[11.5px] font-bold border cursor-pointer transition-all ${
                    compAmount === amt
                      ? 'bg-[#2b593f] text-white border-[#2b593f] shadow-2xs'
                      : 'bg-white text-[#5A5854] border-[#E2E2DF] hover:bg-[#FCFCFB]'
                  }`}
                >
                  ¥{amt}
                </button>
              ))}
            </div>
          </div>

          {/* 致歉赠送方案 */}
          <div>
            <label className="block text-[11.5px] font-bold text-[#5A5854] mb-1">
              致歉赠品方案：
            </label>
            <select
              value={compGift}
              onChange={(e) => setCompGift(e.target.value)}
              className="w-full h-8 px-2 rounded-[4px] border border-[#d3d1cb] bg-white text-[12px] text-[#37352F] outline-none focus:border-[#3f4a5b]"
            >
              {presetGifts.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#FAF9F7] border-t border-[#e2e2df] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-[4px] bg-white border border-[#D3D1CB] text-[#5A5854] text-[12px] font-medium cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playCompleteChime();
              onConfirmStrikeOff(order.id, item.id, reason, compAmount, compGift);
              onClose();
            }}
            className="h-8 px-3.5 rounded-[4px] bg-[#881313] hover:bg-[#9f1239] text-white text-[12px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[15px]">gavel</span>
            <span>确认作废并下发补偿</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

/**
 * 3. 拒单弹窗 (默认「食材售罄，无法现制」) & 退单审核驳回弹窗
 */
interface RejectOrRefundAuditModalProps {
  mode: 'reject_order' | 'audit_refund';
  order: Order;
  onClose: () => void;
  onConfirmRejectOrder?: (orderId: string, reason: string) => void;
  onApproveRefund?: (orderId: string) => void;
  onRejectRefund?: (orderId: string, reason: string) => void;
}

export const RejectOrRefundAuditModal: React.FC<RejectOrRefundAuditModalProps> = ({
  mode,
  order,
  onClose,
  onConfirmRejectOrder,
  onApproveRefund,
  onRejectRefund,
}) => {
  const [reason, setReason] = useState(
    mode === 'reject_order'
      ? '食材售罄，无法现制'
      : '菜品已进入现炙烤台制作完成，不支持半途退单'
  );

  const rejectPresets =
    mode === 'reject_order'
      ? [
          '食材售罄，无法现制',
          '餐车当前档口爆单，超出SLA履约能力',
          '车载设备临时校准维护中',
          '配送地址超出餐车专送围栏范围',
        ]
      : [
          '菜品已进入现炙烤台制作完成，不支持半途退单',
          '专送骑手已取餐出发在途',
          '定制化现制餐品已开封摆盘，已电话与食客协商一致',
        ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[395px] bg-white rounded-[6px] border border-[#d3d1cb] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-2.5 bg-[#FAF9F7] border-b border-[#e2e2df] flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-[#111827] text-[13px]">
            <span className="material-symbols-outlined text-[17px] text-[#a01616]">
              {mode === 'reject_order' ? 'block' : 'policy'}
            </span>
            <span>
              {mode === 'reject_order'
                ? `商家拒单确认 · #${order.id}`
                : `退单申请风控审核 · #${order.id}`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-[#8a9096] hover:text-[#5A5854] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px] text-[#5A5854]">
          {mode === 'audit_refund' && order.refundRequest && (
            <div className="p-2.5 rounded-[4px] bg-[#fdf6e3] border border-[#f7e9c9] space-y-1">
              <div className="flex items-center justify-between font-bold text-[#8f4d00]">
                <span>食客申请退单原因：{order.refundRequest.reason}</span>
                <span className="tabular-nums">¥{order.refundRequest.amount.toFixed(2)}</span>
              </div>
              {order.refundRequest.customerNote && (
                <div className="text-[11px] text-[#9a3412]">
                  食客留言：“{order.refundRequest.customerNote}”
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-[11.5px] font-bold text-[#5A5854] mb-1">
              {mode === 'reject_order' ? '选择或填写拒单原因：' : '若驳回申请，请填写驳回原因：'}
            </label>
            <div className="flex flex-wrap gap-1 mb-1.5">
              {rejectPresets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setReason(p);
                  }}
                  className={`px-2 py-0.5 rounded-[3px] text-[10.5px] border cursor-pointer transition-colors ${
                    reason === p
                      ? 'bg-[#3f4a5b] text-white border-[#3f4a5b] font-bold'
                      : 'bg-[#FCFCFB] text-[#71767B] border-[#E2E2DF] hover:bg-[#F6F6F4]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="w-full p-2 rounded-[4px] border border-[#d3d1cb] text-[12px] outline-none focus:border-[#3f4a5b]"
            />
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#FAF9F7] border-t border-[#e2e2df] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-[4px] bg-white border border-[#D3D1CB] text-[#5A5854] text-[11.5px] font-medium cursor-pointer"
          >
            取消
          </button>

          {mode === 'reject_order' ? (
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                onConfirmRejectOrder?.(order.id, reason.trim() || '食材售罄，无法现制');
                onClose();
              }}
              className="h-8 px-3.5 rounded-[4px] bg-[#a01616] hover:bg-[#881313] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[14px]">cancel</span>
              <span>确认拒单并原路退回</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  onRejectRefund?.(order.id, reason.trim() || '餐品已制作完成，不支持退单');
                  onClose();
                }}
                className="h-8 px-3 rounded-[4px] bg-[#fdf0ef] border border-[#f0c9c6] text-[#881313] hover:bg-[#f7dcda] text-[11.5px] font-bold cursor-pointer"
              >
                驳回申请
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  onApproveRefund?.(order.id);
                  onClose();
                }}
                className="h-8 px-3.5 rounded-[4px] bg-[#2b593f] hover:bg-[#244c35] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[14px]">check_circle</span>
                <span>同意退单并原路退款</span>
              </button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

/**
 * 4. 删除订单弹窗（必填原因 + 删除前创建安全快照开关）
 */
interface DeleteOrderWithSnapshotModalProps {
  order: Order;
  onClose: () => void;
  onConfirmDelete: (orderId: string, reason: string, createSnapshot: boolean) => void;
}

export const DeleteOrderWithSnapshotModal: React.FC<DeleteOrderWithSnapshotModalProps> = ({
  order,
  onClose,
  onConfirmDelete,
}) => {
  const [reason, setReason] = useState('测试联调重复录单，归档清理');
  const [createSnapshot, setCreateSnapshot] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const handleConfirm = () => {
    if (!reason.trim()) {
      setErrorMsg('删除原因属于风控必填项，请填写后再执行删除');
      return;
    }
    sound.playCompleteChime();
    onConfirmDelete(order.id, reason.trim(), createSnapshot);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] bg-white rounded-[6px] border border-[#d3d1cb] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-2.5 bg-[#fdf0ef] border-b border-[#f0c9c6] flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-[#991b1b] text-[13px]">
            <span className="material-symbols-outlined text-[17px]">delete_forever</span>
            <span>高危工单删除 · #{order.id}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-[#d4736d] hover:text-[#881313] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px] text-[#5A5854]">
          {/* 安全快照开关 */}
          <div
            onClick={() => {
              sound.playTick();
              setCreateSnapshot(!createSnapshot);
            }}
            className={`p-2.5 rounded-[4px] border flex items-center justify-between cursor-pointer transition-all ${
              createSnapshot
                ? 'bg-[#edf3ec] border-[#c4dcbc] text-[#065f46]'
                : 'bg-[#FCFCFB] border-[#E2E2DF] text-[#71767B]'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#2b593f]">
                backup
              </span>
              <div>
                <div className="font-bold text-[12px]">删除前创建安全快照 (Safety Snapshot)</div>
                <div className="text-[10.5px] opacity-80">
                  自动将工单全量 JSON 写入防篡改审计存根
                </div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded tabular-nums text-[10px] font-bold ${
                createSnapshot ? 'bg-[#2b593f] text-white' : 'bg-[#E2E2DF] text-[#71767B]'
              }`}
            >
              {createSnapshot ? 'ON 开启' : 'OFF 关闭'}
            </span>
          </div>

          <div>
            <label className="block text-[11.5px] font-bold text-[#5A5854] mb-1">
              删除原因（必填）：
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrorMsg('');
              }}
              placeholder="请输入删除该笔工单的具体原因..."
              className="w-full h-8 px-2.5 rounded-[4px] border border-[#d3d1cb] text-[12px] outline-none focus:border-[#a01616]"
            />
            {errorMsg && <p className="text-[11px] text-[#a01616] mt-1 font-bold">{errorMsg}</p>}
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#FAF9F7] border-t border-[#e2e2df] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-[4px] bg-white border border-[#D3D1CB] text-[#5A5854] text-[11.5px] font-medium cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="h-8 px-3.5 rounded-[4px] bg-[#a01616] hover:bg-[#881313] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[14px]">delete</span>
            <span>{createSnapshot ? '创建快照并删除' : '强制删除'}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

/**
 * 5. 堂食单转外卖专送审核弹窗 (TransferToDeliveryAuditModal)
 */
interface TransferToDeliveryAuditModalProps {
  order: Order;
  onClose: () => void;
  onConfirmTransfer: (orderId: string, address: string, riderName: string, fee: number) => void;
}

export const TransferToDeliveryAuditModal: React.FC<TransferToDeliveryAuditModalProps> = ({
  order,
  onClose,
  onConfirmTransfer,
}) => {
  const [address, setAddress] = useState(
    order.transferDeliveryAudit?.targetAddress || '静安大悦城北座写字楼 1502室'
  );
  const [riderName, setRiderName] = useState('陈志远 (专送快骑)');
  const [fee, setFee] = useState(order.transferDeliveryAudit?.deliveryFee || 8);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[395px] bg-white rounded-[6px] border border-[#d3d1cb] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-2.5 bg-[#eef2ff] border-b border-[#c9d8ec] flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-[#3730a3] text-[13px]">
            <span className="material-symbols-outlined text-[17px]">delivery_dining</span>
            <span>堂食转外卖专送审批 · #{order.id}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-[#7f9fc4] hover:text-[#174578] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px] text-[#5A5854]">
          <div className="p-2.5 rounded-[4px] bg-[#fcfcfb] border border-[#e2e2df] flex items-center justify-between">
            <span>原堂食台位：<strong>{order.tableInfo?.table || 'A4号露台桌'}</strong></span>
            <span className="tabular-nums text-[#3f4a5b] font-bold">转出为：专送·GPS</span>
          </div>

          <div>
            <label className="block text-[11.5px] font-bold text-[#5A5854] mb-1">
              目标配送地址：
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full h-8 px-2.5 rounded-[4px] border border-[#d3d1cb] text-[12px] outline-none focus:border-[#4338ca]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11.5px] font-bold text-[#5A5854] mb-1">
                指派专送骑手：
              </label>
              <input
                type="text"
                value={riderName}
                onChange={(e) => setRiderName(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[4px] border border-[#d3d1cb] text-[12px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-bold text-[#5A5854] mb-1">
                专送履约费 (¥)：
              </label>
              <input
                type="number"
                value={fee}
                onChange={(e) => setFee(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-[4px] border border-[#d3d1cb] tabular-nums text-[12px] outline-none"
              />
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#FAF9F7] border-t border-[#e2e2df] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-[4px] bg-white border border-[#D3D1CB] text-[#5A5854] text-[11.5px] font-medium cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playCompleteChime();
              onConfirmTransfer(order.id, address, riderName, fee);
              onClose();
            }}
            className="h-8 px-3.5 rounded-[4px] bg-[#4338ca] hover:bg-[#3730a3] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[14px]">check_circle</span>
            <span>批准转专送并呼叫骑手</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

/**
 * 6. 全渠道订单上下文即时会话弹窗 (UnifiedOmniChatModal)
 */
interface UnifiedOmniChatModalProps {
  order: Order;
  onClose: () => void;
}

export const UnifiedOmniChatModal: React.FC<UnifiedOmniChatModalProps> = ({
  order,
  onClose,
}) => {
  const [messages, setMessages] = useState([
    {
      id: 'm1',
      sender: 'customer',
      name: `食客 (${order.uid || 'UID-8849'})`,
      time: '12:46',
      text: `老板您好，我的单号是 #${order.id}，请问大概还有多久出餐呀？`,
    },
    {
      id: 'm2',
      sender: 'merchant',
      name: '当班调度 (阿豪)',
      time: '12:47',
      text: '您好！主厨已经在现炙烤台全力制作中，预计3分钟内即可出炉装盒！',
    },
  ]);
  const [inputText, setInputText] = useState('');

  const quickReplies = [
    '餐品已存入恒温柜，请凭提货码取餐',
    '专送骑手已取餐出发，请留意电话',
    '抱歉让您久等，随单为您加赠特调果茶一杯',
  ];

  const handleSend = (txt: string) => {
    if (!txt.trim()) return;
    sound.playTick();
    const nowStr = new Date().toTimeString().slice(0, 5);
    setMessages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        sender: 'merchant',
        name: '当班调度 (阿豪)',
        time: nowStr,
        text: txt.trim(),
      },
    ]);
    setInputText('');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] bg-white rounded-[6px] border border-[#d3d1cb] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-3.5 py-2.5 bg-[#3f4a5b] text-white flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[13px] font-bold">
            <span className="material-symbols-outlined text-[17px]">forum</span>
            <span>UnifiedOmniChat · 工单 #{order.id} 会话</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        {/* Context Banner */}
        <div className="px-3 py-1.5 bg-[#f0f9ff] border-b border-[#c9d8ec] flex items-center justify-between text-[11px] text-[#35404e]">
          <span>
            渠道：<strong>{order.channelLabel}</strong> · {order.uid || 'UID-102938'}
          </span>
          <span className="tabular-nums font-bold">¥{order.netAmount.toFixed(2)}</span>
        </div>

        {/* Messages */}
        <div className="p-3 h-56 overflow-y-auto bg-[#FAF9F7] space-y-2.5 flex flex-col">
          {messages.map((m) => {
            const isMerchant = m.sender === 'merchant';
            return (
              <div
                key={m.id}
                className={`flex flex-col max-w-[82%] ${
                  isMerchant ? 'self-end items-end' : 'self-start items-start'
                }`}
              >
                <span className="text-[9.5px] text-[#8a9096] mb-0.5">
                  {m.name} · {m.time}
                </span>
                <div
                  className={`px-2.5 py-1.5 rounded-[5px] text-[12px] leading-snug ${
                    isMerchant
                      ? 'bg-[#3f4a5b] text-white'
                      : 'bg-white border border-[#E2E2DF] text-[#37352F]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })}
        </div>

        {/* Quick Replies */}
        <div className="px-3 py-1.5 bg-white border-t border-[#F6F6F4] flex items-center gap-1 overflow-x-auto no-scrollbar">
          {quickReplies.map((qr) => (
            <button
              key={qr}
              type="button"
              onClick={() => handleSend(qr)}
              className="px-2 py-0.5 rounded-full bg-[#F6F6F4] hover:bg-[#eef3fa] hover:text-[#3f4a5b] text-[#71767B] text-[10px] whitespace-nowrap cursor-pointer transition-colors"
            >
              {qr}
            </button>
          ))}
        </div>

        {/* Input */}
        <div className="p-2.5 bg-white border-t border-[#E2E2DF] flex items-center gap-1.5">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend(inputText)}
            placeholder="输入回复食客/骑手消息..."
            className="flex-1 h-8 px-2.5 rounded-[4px] border border-[#d3d1cb] text-[12px] outline-none focus:border-[#3f4a5b]"
          />
          <button
            type="button"
            onClick={() => handleSend(inputText)}
            className="h-8 px-3 rounded-[4px] bg-[#3f4a5b] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">send</span>
            <span>发送</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

/**
 * 7. 多选订单合并批量打印弹窗 (BatchMergePrintModal)
 */
interface BatchMergePrintModalProps {
  orders: Order[];
  onClose: () => void;
}

export const BatchMergePrintModal: React.FC<BatchMergePrintModalProps> = ({
  orders,
  onClose,
}) => {
  const [printing, setPrinting] = useState(false);
  const totalSum = orders.reduce((s, o) => s + o.netAmount, 0);

  const handleBatchPrint = () => {
    sound.playPrintSound();
    setPrinting(true);
    setTimeout(() => {
      setPrinting(false);
      onClose();
    }, 1000);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[395px] bg-white rounded-[6px] border border-[#d3d1cb] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="px-4 py-2.5 bg-[#FAF9F7] border-b border-[#d3d1cb] flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-[#111827] text-[13px]">
            <span className="material-symbols-outlined text-[18px] text-[#3f4a5b]">print</span>
            <span>合并批量打印热敏联单 ({orders.length} 笔)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-[#8a9096] hover:text-[#5A5854] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        <div className="p-3.5 overflow-y-auto tabular-nums text-[11.5px] bg-[#FAF9F7] border border-dashed border-[#8a9096] m-3 rounded-[4px] space-y-2.5 animate-receipt">
          <div className="text-center font-bold text-[13px] pb-1.5 border-b border-dashed border-[#8a9096]">
            黑曜石餐车 · 批量合并汇总联 ({orders.length}单)
          </div>
          {orders.map((o, idx) => (
            <div key={o.id} className="pb-2 border-b border-dashed border-[#D3D1CB] space-y-0.5">
              <div className="flex justify-between font-bold text-[#111827]">
                <span>
                  {idx + 1}. #{o.id} [{o.channelLabel}]
                </span>
                <span>¥{o.netAmount.toFixed(2)}</span>
              </div>
              <div className="text-[10.5px] text-[#8A9096]">
                {o.items.map((i) => `${i.name}x${i.quantity}`).join('、')}
              </div>
            </div>
          ))}
          <div className="flex justify-between font-bold text-[13px] pt-1 text-[#3f4a5b]">
            <span>合并实收总额</span>
            <span>¥<CashRegisterTicker value={totalSum.toFixed(2)} /></span>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#FAF9F7] border-t border-[#e2e2df] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-[4px] bg-white border border-[#D3D1CB] text-[#5A5854] text-[11.5px] font-medium cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleBatchPrint}
            className="h-8 px-3.5 rounded-[4px] bg-[#3f4a5b] hover:bg-[#004e75] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[15px]">print</span>
            <span>{printing ? '高速吐纸中...' : `立即合并打印 (${orders.length}笔)`}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
