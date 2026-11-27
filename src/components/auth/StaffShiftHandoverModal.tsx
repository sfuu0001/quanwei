import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UserCheck,
  X,
  Check,
  Shield,
  Clock,
  Sparkles,
  ArrowRightLeft,
  ChevronRight
} from 'lucide-react';
import {
  PRESET_MERCHANT_STAFF,
  PresetStaffAccount,
  MerchantSession,
  loginMerchantWithPhone,
  maskPhoneNumber
} from '../../utils/staffAndRiderAuthEngine';
import { ROLE_LEVEL_META } from '../../utils/rbacEngine';
import { syncCascadeIdentityFromSession } from '../../utils/cascadeMeshEngine';

interface StaffShiftHandoverModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSession: MerchantSession | null;
  onHandoverSuccess: (newSession: MerchantSession) => void;
  showToast: (msg: string) => void;
}

export const StaffShiftHandoverModal: React.FC<StaffShiftHandoverModalProps> = ({
  isOpen,
  onClose,
  currentSession,
  onHandoverSuccess,
  showToast
}) => {
  const [isSwitching, setIsSwitching] = useState<string | null>(null);

  const handleSelectStaff = async (staff: PresetStaffAccount) => {
    setIsSwitching(staff.staffNo);

    try {
      const res = await loginMerchantWithPhone({
        phone: staff.phone,
        authMethod: 'one_click'
      });

      if (res.success && res.session) {
        syncCascadeIdentityFromSession(res.session, 'merchant');
        showToast(`交接班成功！当前当值人员已切换为【${staff.name}】(${staff.roleTitle})`);
        onHandoverSuccess(res.session);
        onClose();
      } else {
        showToast(res.message);
      }
    } catch {
      showToast('交接班切换失败，请重试');
    } finally {
      setIsSwitching(null);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.2 }}
          className="bg-white rounded-2xl border border-[#D3D1CB] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="bg-[#1a1a17] text-white p-4 sm:p-5 flex items-start justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#c26d00]/20 border border-[#c99b3a]/40 text-[10px] tabular-nums text-[#dcbd7e] mb-2">
                <ArrowRightLeft className="w-3 h-3 text-[#c99b3a]" />
                <span>FOOD TRUCK SHIFT HANDOVER MATRIX</span>
              </div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                餐车站在岗交接班 · 岗位即时换登
              </h2>
              <p className="text-xs text-[#D3D1CB] mt-1">
                支持餐车一线员工快速交接考勤。设备底层硬件指纹保持绑定，瞬间完成岗位权限重配。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#A8A6A1] hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Current Shift Badge */}
          <div className="bg-[#FCFCFB] px-4 py-2.5 border-b border-[#E2E2DF] flex items-center justify-between text-xs">
            <span className="text-[#8A9096]">当前在岗交接人员:</span>
            <span className="font-bold text-[#1a1a17] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#4d7a45] animate-pulse" />
              {currentSession ? `${currentSession.name} (${currentSession.roleTitle})` : '未登录'}
            </span>
          </div>

          {/* Staff Roster Cards */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5">
            {PRESET_MERCHANT_STAFF.map((staff) => {
              const isCurrent = currentSession?.phone === staff.phone;
              // 兜底：预设名单若引入新岗位而 ROLE_LEVEL_META 未同步，不应整页崩溃
              const roleMeta = ROLE_LEVEL_META[staff.role] || {
                name: staff.roleTitle,
                description: '',
                badgeColor: 'text-[#71767B] bg-[#FCFCFB] border-[#E2E2DF]'
              };
              const isLoading = isSwitching === staff.staffNo;

              return (
                <div
                  key={staff.staffNo}
                  onClick={() => !isCurrent && !isLoading && handleSelectStaff(staff)}
                  className={`p-3 rounded-xl border text-left transition ${
                    isCurrent
                      ? 'border-[#2b593f] bg-[#edf3ec]/50 cursor-default ring-1 ring-[#4d7a45]/30'
                      : 'border-[#E2E2DF] hover:border-[#A8A6A1] hover:bg-[#FCFCFB] cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#F6F6F4] border border-[#E2E2DF] flex items-center justify-center text-xl shrink-0">
                        {staff.avatar}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#1a1a17]">{staff.name}</span>
                          <span className="text-[10px] tabular-nums text-[#8A9096] px-1.5 py-0.2 rounded bg-[#F6F6F4] border border-[#E2E2DF]">
                            {staff.staffNo}
                          </span>
                          <span className={`text-[10px] font-medium px-1.5 py-0.2 rounded border ${roleMeta.badgeColor}`}>
                            {staff.roleTitle}
                          </span>
                        </div>
                        <p className="text-xs text-[#8A9096] mt-1 tabular-nums">
                          手机号: {maskPhoneNumber(staff.phone)} · {staff.tag}
                        </p>
                        <p className="text-[11px] text-[#A8A6A1] mt-0.5">
                          {roleMeta.description}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 self-center">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1f4230] bg-[#dfe9dc] px-2 py-1 rounded-md">
                          <Check className="w-3.5 h-3.5" />
                          当值中
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(isSwitching)}
                          className="px-3 py-1 bg-white hover:bg-[#F6F6F4] text-[#1a1a17] border border-[#D3D1CB] text-xs font-semibold rounded-md transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          {isLoading ? '切换中...' : '交接上班'}
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="p-4 bg-[#FCFCFB] border-t border-[#E2E2DF] flex items-center justify-between text-xs text-[#8A9096]">
            <span>如需录入新员工，请使用店长权限在「员工花名册」中录入。</span>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-[#D3D1CB] bg-white text-[#5A5854] hover:bg-[#F6F6F4] font-medium cursor-pointer"
            >
              关闭
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
