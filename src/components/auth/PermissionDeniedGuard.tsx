import React, { useState } from 'react';
import {
  ShieldAlert,
  Lock,
  KeyRound,
  ArrowLeft,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles
} from 'lucide-react';
import {
  TabPermissionRequirement,
  ROLE_LEVEL_META,
  verifyAndGrantManagerOverride,
  getActiveManagerOverride
} from '../../utils/rbacEngine';
import { MerchantSession, maskPhoneNumber } from '../../utils/staffAndRiderAuthEngine';

interface PermissionDeniedGuardProps {
  requirement?: TabPermissionRequirement;
  merchantSession?: MerchantSession | null;
  onBackToAllowedTab: () => void;
  onOpenShiftHandover: () => void;
  onOverrideGranted: () => void;
  showToast: (msg: string) => void;
}

export const PermissionDeniedGuard: React.FC<PermissionDeniedGuardProps> = ({
  requirement,
  merchantSession,
  onBackToAllowedTab,
  onOpenShiftHandover,
  onOverrideGranted,
  showToast
}) => {
  const [overridePin, setOverridePin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeOverride = getActiveManagerOverride();
  const currentRoleMeta = merchantSession ? ROLE_LEVEL_META[merchantSession.role] : null;
  const requiredRoleMeta = requirement ? ROLE_LEVEL_META[requirement.minimumRole] : null;

  const handleVerifyOverride = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    setTimeout(() => {
      const res = verifyAndGrantManagerOverride(
        overridePin,
        merchantSession?.name || '未知操作员',
        `临时放行访问模块: [${requirement?.tabLabel || '受限模块'}]`
      );
      setIsSubmitting(false);

      if (res.success) {
        showToast(res.message);
        onOverrideGranted();
      } else {
        setErrorMsg(res.message);
      }
    }, 200);
  };

  return (
    <div className="w-full py-8 sm:py-12 px-4 flex items-center justify-center">
      <div className="bg-white rounded-2xl border border-[#D3D1CB] shadow-xl max-w-xl w-full p-6 sm:p-8 text-[#1a1a17]">
        {/* Top Warning Banner */}
        <div className="flex items-start gap-4 pb-5 border-b border-[#E2E2DF]">
          <div className="w-12 h-12 rounded-xl bg-[#fdf6e3] border border-[#ecd9a8] flex items-center justify-center text-[#8f4d00] shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#f7e9c9]/70 border border-[#dcbd7e]/60 text-[10px] tabular-nums text-[#6b3900] font-bold mb-1">
              <Lock className="w-3 h-3" />
              <span>RBAC 岗位权限受限</span>
            </div>
            <h2 className="text-lg font-bold text-[#1a1a17] tracking-tight">
              当前岗位无权访问「{requirement?.tabLabel || '该受控模块'}」
            </h2>
            <p className="text-xs text-[#8A9096] mt-1">
              {requirement?.helpTip || '此模块属于敏感经营与财务资产范畴，需满足对应的岗位层级授权。'}
            </p>
          </div>
        </div>

        {/* Current Identity vs Required Hierarchy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-5">
          <div className="p-3 rounded-xl bg-[#FCFCFB] border border-[#E2E2DF]">
            <span className="text-[10px] tabular-nums text-[#A8A6A1] block uppercase tracking-wider">
              当前在岗身份
            </span>
            <div className="text-sm font-bold text-[#1a1a17] mt-1 flex items-center gap-1.5">
              <span>{merchantSession?.name || '未登入'}</span>
              <span className="text-xs font-normal text-[#8A9096] tabular-nums">
                ({merchantSession?.phone ? maskPhoneNumber(merchantSession.phone) : '无'})
              </span>
            </div>
            <div className="mt-1">
              <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium border ${currentRoleMeta?.badgeColor || 'bg-[#F6F6F4] text-[#71767B]'}`}>
                {currentRoleMeta?.name || '未知岗位'}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#fdf6e3]/50 border border-[#ecd9a8]">
            <span className="text-[10px] tabular-nums text-[#8f4d00] block uppercase tracking-wider">
              准入最低要求
            </span>
            <div className="text-sm font-bold text-[#1a1a17] mt-1 flex items-center gap-1.5">
              <span>{requiredRoleMeta?.name || '店长授权'}</span>
            </div>
            <div className="mt-1">
              <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium border ${requiredRoleMeta?.badgeColor || 'bg-[#f7e9c9] text-[#7a4200]'}`}>
                {requiredRoleMeta?.tier || '核心管理权限'}
              </span>
            </div>
          </div>
        </div>

        {/* Action 1: Manager Temporary PIN Override */}
        <div className="bg-[#fbfbf9] p-4 rounded-xl border border-[#E2E2DF] mb-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#37352F] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#a85b00]" />
              店长现场临时提权 (放行 15 分钟)
            </span>
            <span className="text-[10px] tabular-nums text-[#A8A6A1]">测试放行码: 8888</span>
          </div>
          <form onSubmit={handleVerifyOverride} className="flex gap-2">
            <input
              type="password"
              maxLength={8}
              value={overridePin}
              onChange={(e) => setOverridePin(e.target.value)}
              placeholder="输入 4~6 位店长放行 PIN"
              className="flex-1 text-xs tabular-nums px-3 py-1.5 border border-[#D3D1CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#c26d00] bg-white"
            />
            <button
              type="submit"
              disabled={isSubmitting || !overridePin}
              className="px-3.5 py-1.5 bg-[#1a1a17] hover:bg-[#37352F] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-40"
            >
              {isSubmitting ? '核验中...' : '立即提权放行'}
            </button>
          </form>
          {errorMsg && (
            <p className="text-[11px] text-[#a01616] mt-1.5 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {errorMsg}
            </p>
          )}
        </div>

        {/* Footer Navigation Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-[#E2E2DF]">
          <button
            type="button"
            onClick={onBackToAllowedTab}
            className="w-full sm:w-auto px-4 py-2 rounded-lg border border-[#D3D1CB] text-[#5A5854] hover:bg-[#FCFCFB] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回允许的常规操作</span>
          </button>

          <button
            type="button"
            onClick={onOpenShiftHandover}
            className="w-full sm:w-auto px-4 py-2 rounded-lg bg-[#fdf6e3] hover:bg-[#f7e9c9] border border-[#dcbd7e]/80 text-[#6b3900] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
          >
            <UserCheck className="w-3.5 h-3.5 text-[#a85b00]" />
            <span>快速交接班 / 切换店长登录</span>
          </button>
        </div>
      </div>
    </div>
  );
};
