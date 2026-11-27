import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldCheck,
  MousePointer2,
  X,
  Check,
  AlertTriangle,
  FileText,
  Radio,
  Sparkles,
  ChevronRight,
  Hand
} from 'lucide-react';
import {
  remoteAssistEngine,
  RemoteAssistSession,
  RemoteAssistPayload
} from '../../utils/remoteAssistEngine';
import { IS_MIRROR_EMBED } from '../../utils/embedMode';

interface CustomerRemoteAssistWrapperProps {
  children: React.ReactNode;
}

export function CustomerRemoteAssistWrapper({ children }: CustomerRemoteAssistWrapperProps) {
  const session = useSyncExternalStore(
    remoteAssistEngine.subscribeSession,
    remoteAssistEngine.getSessionSnapshot
  );

  const [countdown, setCountdown] = useState<number>(30);
  const [agreementChecked, setAgreementChecked] = useState<boolean>(false);
  const [showAgreementDrawer, setShowAgreementDrawer] = useState<boolean>(false);
  const [agreementShake, setAgreementShake] = useState<boolean>(false);

  // 实时光标状态
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [cursorState, setCursorState] = useState<'default' | 'pointer' | 'grab'>('default');
  const [cursorTooltip, setCursorTooltip] = useState<string | null>(null);
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [handOffToast, setHandOffToast] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const prevStatusRef = useRef(session?.status);

  // 监听会话状态变动
  useEffect(() => {
    if (session?.status === 'requesting' && prevStatusRef.current !== 'requesting') {
      setCountdown(30);
      setAgreementChecked(false);
    }
    if (
      (session?.status === 'terminated' || session?.status === 'timeout' || session?.status === 'handed_off') &&
      prevStatusRef.current === 'active'
    ) {
      setHandOffToast(true);
      const timer = setTimeout(() => setHandOffToast(false), 3500);
      return () => clearTimeout(timer);
    }
    prevStatusRef.current = session?.status;
  }, [session?.status]);

  // 订阅远程协助动作流 (光标移动、水波纹)
  useEffect(() => {
    const unsubPayload = remoteAssistEngine.subscribePayload((payload: RemoteAssistPayload) => {
      if (payload.type === 'CURSOR_MOVE' || payload.type === 'CLICK_RIPPLE') {
        setCursorPos({
          x: payload.normalizedX * 100,
          y: payload.normalizedY * 100
        });
        if (payload.cursorState) setCursorState(payload.cursorState);
      }

      if (payload.type === 'CLICK_RIPPLE') {
        const id = Date.now() + Math.random();
        setRipples((prev) => [...prev, { id, x: payload.normalizedX * 100, y: payload.normalizedY * 100 }]);
        setTimeout(() => {
          setRipples((prev) => prev.filter((r) => r.id !== id));
        }, 800);
      }

      if (payload.tooltipText) {
        setCursorTooltip(payload.tooltipText);
        setTimeout(() => setCursorTooltip(null), 1800);
      }

      if (payload.type === 'HAND_OFF') {
        setHandOffToast(true);
        setTimeout(() => setHandOffToast(false), 4000);
      }
    });

    return () => {
      unsubPayload();
    };
  }, []);

  // 请求倒计时驱动
  useEffect(() => {
    if (session?.status !== 'requesting' || !session?.sessionId) return;
    const currentSessionId = session.sessionId;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          remoteAssistEngine.respondAssistRequest(currentSessionId, false, false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [session?.status, session?.sessionId]);

  const handleAgreeClick = () => {
    if (!agreementChecked) {
      setAgreementShake(true);
      setTimeout(() => setAgreementShake(false), 600);
      return;
    }
    if (session) {
      remoteAssistEngine.respondAssistRequest(session.sessionId, true, true);
    }
  };

  const handleRejectClick = () => {
    if (session) {
      remoteAssistEngine.respondAssistRequest(session.sessionId, false, false);
    }
  };

  const handleTerminateClick = () => {
    remoteAssistEngine.terminateAssist('terminated');
  };

  const isActive = session?.status === 'active' || session?.status === 'reconnecting';
  const isReconnecting = session?.status === 'reconnecting';
  const isRequesting = session?.status === 'requesting';

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden select-none">
      {/* 主视口容器：受控协助时平滑微缩 10% (scale 0.9) */}
      <div
        className={`w-full h-full transition-transform duration-slow ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isActive
            ? 'scale-[0.90] ring-2 ring-[#4d7a45]/50 rounded-2xl shadow-2xl overflow-hidden'
            : 'scale-100'
        }`}
        style={{ transformOrigin: 'center center' }}
      >
        {children}

        {/* 全透明交互防误触层：协助中拦截手指（真实食客端专属）。
            CCTV 镜像实例（IS_MIRROR_EMBED）不渲染此层——镜像内点击须冒泡到宿主覆盖层由宿主统一 relay 注入。 */}
        {isActive && !IS_MIRROR_EMBED && (
          <div
            className="absolute inset-0 z-40 bg-transparent cursor-none touch-none"
            aria-label="店员辅助操作中，屏幕全透锁定"
          />
        )}
      </div>

      {/* 动态矢量光标与水波纹渲染（真实食客端专属；镜像实例由宿主覆盖层绘制，避免双光标） */}
      {isActive && !IS_MIRROR_EMBED && (
        <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
          {/* 实时光标指针 */}
          <div
            className="absolute transition-transform duration-75 ease-out -translate-x-1 -translate-y-1"
            style={{
              left: `${cursorPos.x}%`,
              top: `${cursorPos.y}%`,
              transform: 'translate3d(0, 0, 0)'
            }}
          >
            {/* 极细翡翠极光拖尾光晕 */}
            <div className="absolute -inset-2 rounded-full bg-[#7fae76]/20 blur-[2px] animate-pulse" />

            {/* 矢量指针根据三态切换 */}
            {cursorState === 'grab' ? (
              <Hand className="w-5 h-5 text-[#4d7a45] drop-shadow-md fill-white" />
            ) : cursorState === 'pointer' ? (
              <MousePointer2 className="w-5 h-5 text-[#4d7a45] drop-shadow-md fill-[#dfe9dc]" />
            ) : (
              <MousePointer2 className="w-5 h-5 text-[#111827] drop-shadow-md fill-white stroke-[1.5]" />
            )}

            {/* 店员操作免通话轻量提示气泡 */}
            {cursorTooltip && (
              <div className="absolute left-6 -top-2 bg-[#111827]/95 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xl border border-[#5A5854] whitespace-nowrap animate-fadeIn">
                {cursorTooltip}
              </div>
            )}
          </div>

          {/* 点击触控水波纹 */}
          {ripples.map((rip) => (
            <div
              key={rip.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${rip.x}%`, top: `${rip.y}%` }}
            >
              <span className="w-12 h-12 rounded-full bg-[#7fae76]/35 border border-[#4d7a45]/60 animate-ping absolute -inset-6" />
              <span className="w-4 h-4 rounded-full bg-[#4d7a45]/50 shadow-sm absolute -inset-2" />
            </div>
          ))}
        </div>
      )}

      {/* 底部常驻工控协同状态胶囊条 */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-3 inset-x-4 max-w-sm mx-auto z-50 bg-[#111827]/95 backdrop-blur-md border border-[#5A5854]/90 rounded-full px-3.5 py-2 shadow-2xl flex items-center justify-between text-white"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isReconnecting ? 'bg-[#c99b3a] animate-ping' : 'bg-[#7fae76] animate-pulse'}`} />
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#F6F6F4] block truncate">
                  {isReconnecting ? '协助信令弱网重连中…' : '当前正在进行辅助点餐中'}
                </span>
                <span className="text-[10px] text-[#A8A6A1] block truncate">
                  店员 {session?.operatorStaffName || '店长'} 协同操作中 · 支付环节已规避
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTerminateClick}
              className="h-7 px-3 bg-[#a01616] hover:bg-[#ba1a1a] active:bg-[#881313] text-white rounded-full text-xs font-bold shrink-0 transition-colors cursor-pointer shadow-xs ml-2"
            >
              终止协助
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 协助交接仪式轻柔 Toast */}
      <AnimatePresence>
        {handOffToast && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 10 }}
            className="absolute top-16 inset-x-6 max-w-sm mx-auto z-50 bg-[#16301f]/95 border border-[#4d7a45]/80 rounded-xl p-3 shadow-2xl text-white text-center"
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#a3c79a]">
              <Sparkles className="w-4 h-4 text-[#7fae76]" />
              <span>店员已协助为您配齐餐品，请您核对确认</span>
            </div>
            <p className="text-[10px] text-[#c4dcbc]/80 mt-1">
              屏幕已交还给您，请在下方购物车核对菜品并由您本人完成最终支付
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 商家申请协助授权与协议门控弹窗
          2026-10-04（ROOT-12 · 用户选定方案 1）：CCTV 镜像实例**不渲染**本弹窗。

          背景（真实跨源复现，用户截图 + `crossorigin-agree-verify.mjs` 复现一致）：
            商家端左栏「受控协助中」、审计流「协助授权已同意」**都已正确更新**，
            但手机舱里仍卡在「申请协助 17s + 同意协助」弹窗 —— 与真食客端不一致。

          根因：镜像是**第三个独立引擎实例**。
            实例①商家端宿主 127.0.0.1:3000（已收到 active）
            实例②真实客户端   独立标签页    （已收到 active，sid 一致）
            实例③CCTV 镜像iframe localhost:3000（**跨源** → 收不到）
          `localStorage` 与 `BroadcastChannel` 均受同源策略约束，
          镜像的 remoteAssistEngine 永远停在 requesting → 倒计时持续递减。

          为什么必须隐藏而不是修同步：
            ① 授权主体只能是**真食客端**（embedMode.ts:520 已明确镜像「不占桌主位」），
               让画面弹「同意协助」本身就是伪命题；
            ② 更严重 —— 在镜像里点「同意」是**假操作**：
               `respondAssistRequest` 只改镜像自己的 localStorage（自己骗自己），
               真实客户端与商家宿主都收不到，UI 却看起来完全正常。
               这比「不显示」危险得多。
            ③ 顺带修掉「点『重新申请』变成点菜品卡片」——
               那个错位落点正是从本弹窗的布局漂移来的。

          镜像在 active 态下仍会显示底部「正在协助点餐中 + 终止协助」状态条
          （第 209-238 行，该段已正确，不受此处影响）。 */}
      <AnimatePresence>
        {isRequesting && !IS_MIRROR_EMBED && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs select-none">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              className="w-full max-w-sm bg-white rounded-2xl border border-[#E2E2DF]/90 shadow-2xl p-5 text-[#111827] space-y-4"
            >
              {/* 弹窗头部 */}
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#edf3ec] border border-[#c4dcbc] flex items-center justify-center text-[#2b593f] shrink-0">
                  <Radio className="w-5 h-5 animate-pulse" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#111827] tracking-tight">
                      餐车店长申请协助您点餐
                    </h3>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#fdf6e3] text-[#8f4d00] border border-[#ecd9a8]">
                      {countdown}s
                    </span>
                  </div>
                  <p className="text-xs text-[#8A9096] mt-0.5">
                    来自 {session?.operatorStaffName || '店长'} · 台位 {session?.tableCode || 'A2'}
                  </p>
                </div>
              </div>

              {/* 说明主体与安全承诺 */}
              <div className="p-3 bg-[#FCFCFB] rounded-xl border border-[#F6F6F4] space-y-2 text-xs text-[#71767B]">
                <div className="flex items-center gap-1.5 font-bold text-[#37352F]">
                  <ShieldCheck className="w-4 h-4 text-[#2b593f]" />
                  <span>安全与隐私保护声明</span>
                </div>
                <ul className="space-y-1 text-[11.5px] text-[#8A9096] list-disc list-inside">
                  <li>协助期间界面 100% 透明可见，清晰展现操作动线；</li>
                  <li><strong className="text-[#5A5854]">绝对规避支付环节</strong>，最终扣款必须由您亲自核对确认；</li>
                  <li>您享有绝对控制权，可在屏幕底部随时一键终止。</li>
                </ul>
              </div>

              {/* 强制勾选协议门控 */}
              <div className={`p-2.5 rounded-xl border transition ${
                agreementShake ? 'border-[#d4736d] bg-[#fdf0ef]/50 animate-shake' : 'border-[#E2E2DF]/80 bg-white'
              }`}>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreementChecked}
                    onChange={(e) => setAgreementChecked(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded text-[#2b593f] focus:ring-[#4d7a45] border-[#D3D1CB] cursor-pointer"
                  />
                  <div className="text-xs text-[#71767B] leading-snug">
                    <span>我已充分阅读并同意 </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowAgreementDrawer(true);
                      }}
                      className="text-[#244c35] hover:text-[#1f4230] font-bold underline cursor-pointer inline-flex items-center gap-0.5"
                    >
                      《远程协同辅助点餐授权与隐私保护协议》
                    </button>
                  </div>
                </label>
                {agreementShake && (
                  <p className="text-[11px] text-[#a01616] font-semibold mt-1.5 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>请先勾选同意服务协议后方可开启协助</span>
                  </p>
                )}
              </div>

              {/* 动作按键组 */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleRejectClick}
                  className="h-9 px-3 bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  婉拒协助
                </button>

                <button
                  type="button"
                  onClick={handleAgreeClick}
                  disabled={!agreementChecked}
                  className={`h-9 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-sm ${
                    agreementChecked
                      ? 'bg-[#2b593f] hover:bg-[#4d7a45] text-white cursor-pointer ring-2 ring-[#4d7a45]/20'
                      : 'bg-[#E2E2DF] text-[#A8A6A1] cursor-not-allowed'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>同意并开启协助</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 完整协议条款抽屉 */}
      <AnimatePresence>
        {showAgreementDrawer && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-xs select-none">
            <motion.div
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              className="w-full max-w-lg bg-white rounded-t-2xl border-t border-[#E2E2DF] p-5 text-[#111827] max-h-[80vh] flex flex-col space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#2b593f]" />
                  <h4 className="text-sm font-bold text-[#111827]">
                    远程协同辅助点餐授权与隐私保护协议
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAgreementDrawer(false)}
                  className="p-1 rounded-lg text-[#A8A6A1] hover:text-[#5A5854]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 text-xs text-[#71767B] pr-1 leading-relaxed custom-scrollbar">
                <p>
                  欢迎使用 Urban Radar 流动餐车远程协同辅助点餐服务。为了保障您的合法权益及信息安全，请您审慎阅读本协议条款：
                </p>
                <div className="p-2.5 bg-[#FCFCFB] rounded-lg space-y-1.5 border border-[#F6F6F4]">
                  <h5 className="font-bold text-[#37352F]">一、协助范围限定</h5>
                  <p className="text-[#8A9096]">
                    本授权仅限于餐车工作人员在电脑端对当前菜单、菜品详情、口味规格及优惠满减进行辅助演示与勾选。
                  </p>
                </div>
                <div className="p-2.5 bg-[#FCFCFB] rounded-lg space-y-1.5 border border-[#F6F6F4]">
                  <h5 className="font-bold text-[#37352F]">二、资金安全与支付绝对隔离</h5>
                  <p className="text-[#8A9096]">
                    工作人员严禁代客付款，系统已在代码层面强行阻断支付按钮。所有金额结算与支付密码输入必须由您本人在自身手机上最终确认。
                  </p>
                </div>
                <div className="p-2.5 bg-[#FCFCFB] rounded-lg space-y-1.5 border border-[#F6F6F4]">
                  <h5 className="font-bold text-[#37352F]">三、全透明可见与即时终止权</h5>
                  <p className="text-[#8A9096]">
                    协助期间屏幕保持 100% 全透明，指针与动作实时清晰呈现。您可在屏幕底部随时点击「终止协助」立即收回全部控制权。
                  </p>
                </div>
                <div className="p-2.5 bg-[#FCFCFB] rounded-lg space-y-1.5 border border-[#F6F6F4]">
                  <h5 className="font-bold text-[#37352F]">四、行为存证与纠纷溯源</h5>
                  <p className="text-[#8A9096]">
                    为保障服务质量，协助过程中的操作时间戳、真实出口 IP 及所加菜品将记录在毫秒级全链路审计时间流中供复盘核验。
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAgreementChecked(true);
                    setShowAgreementDrawer(false);
                  }}
                  className="w-full h-9 bg-[#2b593f] hover:bg-[#4d7a45] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  我已阅读并理解，同意协议
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
