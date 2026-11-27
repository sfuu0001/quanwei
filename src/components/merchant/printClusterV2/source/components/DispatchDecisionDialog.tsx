import React from 'react';
import type { DecisionReason } from '../../bridge/dispatchTarget';

/**
 * 出单去向决策口（PRD-PRT-2026-003 方案 §4.2）
 * ---------------------------------------------------------------------------
 * 用户明确要求：接口没绑定设备时，**不能静默失败**，要提示「需要被接管 还是 自主绑定真实设备」。
 *
 * 三条硬约束（方案 §4.2）：
 *   ① 弹窗期间**零网络请求** —— 不能"先试试看"，试出来的失败对用户毫无价值；
 *   ② 选完①或②后**立即重放**刚才那次「测试出单」（用户意图已表达，不该再点一次）；
 *   ③ 文案必须讲清"本接口是一条分单规则"，否则用户会以为必须自己绑机。
 *
 * 视觉沿用本项目既有口径：rounded-[3px] 白卡 + 工控蓝主键（**禁止全黑按钮**）+ 危险/中性副键。
 */
export interface DispatchDecisionDialogProps {
  open: boolean;
  /** 被点击的接口名 */
  stationName: string;
  reason: DecisionReason;
  detail: string;
  /** 接管是否已开启（决定选项①的文案） */
  takeoverEnabled: boolean;
  onPickTakeover: () => void;
  onPickBind: () => void;
  onCancel: () => void;
}

export const DispatchDecisionDialog: React.FC<DispatchDecisionDialogProps> = ({
  open,
  stationName,
  reason,
  detail,
  takeoverEnabled,
  onPickTakeover,
  onPickBind,
  onCancel,
}) => {
  if (!open) return null;
  const masterUnbound = reason === 'takeover-master-unbound';

  return (
    <div
      className="fixed inset-0 bg-[#2f3131]/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="bg-white border border-[#d3d1cb]/60 rounded-[3px] w-full max-w-md shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-[#f3f3f4] border-b border-[#d3d1cb]/30 flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] text-[#c26d00]">help</span>
          <span className="font-['Space_Grotesk'] text-[14px] font-bold text-[#111827]">
            这台接口还没指定出单去向
          </span>
        </div>

        <div className="p-3.5 space-y-3 text-[12px]">
          <div className="p-2.5 rounded-[3px] border border-[#dcbd7e] bg-[#fdf6e3] text-[11px] leading-relaxed text-[#92400E]">
            <div className="font-bold">
              {masterUnbound
                ? '「单机接管总控」尚未绑定设备'
                : `「${stationName}」是一条分单规则，尚未绑定真实打印机`}
            </div>
            <div className="mt-1">{detail}</div>
          </div>

          <div className="text-[11px] text-[#5a5854] leading-relaxed">
            本接口本体<b>不需要</b>自己绑机也能出纸 —— 选一条路即可：
          </div>

          {/* ① 交给总控代打 */}
          <button
            type="button"
            onClick={onPickTakeover}
            className="w-full text-left p-2.5 rounded-[3px] border border-[#3f4a5b]/40 bg-white hover:bg-[#cbe6ff]/30 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-1.5 font-bold text-[12px] text-[#001e30]">
              <span className="material-symbols-outlined text-[15px] text-[#3f4a5b]">alt_route</span>
              ① {takeoverEnabled ? '沿用「单机接管总控」代打' : '打开「单机接管总控」并指定一台设备'}
            </div>
            <div className="mt-1 text-[11px] text-[#5a5854] leading-relaxed">
              {takeoverEnabled
                ? '接管已开启：本接口的出单会直接交给总控绑定的那台设备，无需为它单独绑机。'
                : '接管未开启：先为总控选定一台设备，之后所有被收纳接口的出单都由它代打。'}
            </div>
          </button>

          {/* ② 自主绑定 */}
          <button
            type="button"
            onClick={onPickBind}
            className="w-full text-left p-2.5 rounded-[3px] border border-[#C6E2C6] bg-white hover:bg-[#EEF7EE]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-1.5 font-bold text-[12px] text-[#2b593f]">
              <span className="material-symbols-outlined text-[15px] text-[#2b593f]">link</span>
              ② 给本接口自主绑定一台真实设备
            </div>
            <div className="mt-1 text-[11px] text-[#5a5854] leading-relaxed">
              适合本档口要独立出纸的场景。会打开配对弹窗（默认「本机打印桥」页签），
              绑定后这条分单规则的出单去向即固定为它。
            </div>
          </button>

          <div className="text-[10px] text-[#5f6368] flex items-start gap-1 leading-relaxed">
            <span className="material-symbols-outlined text-[13px] text-[#3f4a5b] shrink-0">info</span>
            <span>
              本次点击<b>没有发出任何打印请求</b>（未指定去向时不试探、不乱打）。
              选完①或②后会自动重放刚才那次「测试出单」。
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2 bg-[#f3f3f4] border-t border-[#d3d1cb]/30 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-7 px-3 bg-white border border-[#d3d1cb]/40 text-[#111827] rounded-[3px] hover:bg-[#F6F6F4] transition-colors cursor-pointer text-[11px]"
          >
            先不打印
          </button>
        </div>
      </div>
    </div>
  );
};

export default DispatchDecisionDialog;
