/* ============================================================================
 * TableLinkWaiting —— 等待授权页（T3-3）
 * ----------------------------------------------------------------------------
 * 4 态状态机（SPEC §2.4）：
 *   WAITING → granted → JOINED（进菜单）
 *   WAITING → denied  → DENIED（重新申请）
 *   WAITING → 超时    → TIMEOUT（重新申请 / 呼叫服务员）
 * TTL 倒计时必须可见：60s 环形进度，<10s 变 terracotta 脉冲。
 * 禁止编造"预计等待 x 分钟"文案 —— 真实 TTL 就是 60 秒。
 *
 * ============================================================================
 * 2026-10-04 用户要求：移除 60 秒超时看门狗（原 P0 · ROOT-10）
 * ----------------------------------------------------------------------------
 * 移除原因（真实双标签实测取证）：
 *   场景：商家端 CCTV 打开 B1 桌 + 客户端标签页 /t/B1
 *   现象：客户端进入「授权请求已超时」，而点「重新申请」毫无反应；
 *         商家端在手机舱里点「重新申请」，坐标被映射到菜品卡片，
 *         打开了菜品详情页 —— 授权流程根本没被重新触发。
 *
 * 根因（不是"倒计时太短"，而是三条链路同时断）：
 *   ① 镜像 iframe（?embed=cctv）**自己也会跑一遍** TableScanLanding 的
 *      request_link 流程（桌已开台 → 不是成员 → 发起入座申请）。
 *      镜像与真实客户端是**两个独立申请方**，彼此是"陌生人"，
 *      桌主端在另一标签页不会去批准镜像的申请 → 镜像必然 60s 超时。
 *   ② 超时后 `pendingLinkRequest` 仍指向已expired 的请求，
 *      而 `requestLink` 内有 alreadyPending 守卫（只拦 status==='pending'），
 *      但 `TableLinkRequestLauncher` 的 useEffect 依赖是 `[]`——
 *      **超时态不会重新执行**，所以「重新申请」按钮点了也只在
 *      当前组件实例里改 phase，不会产生新的总线事件。
 *   ③ 商家端点「重新申请」时，该界面在**镜像 iframe 内**，
 *      宿主覆盖层按归一化坐标注入 → 由于超时页与点餐页布局不同，
 *      落点漂移到菜品卡 → 打开菜品详情（用户实测现象）。
 *
 * 现在改为：**无限等待 + 明确说明 + 手动取消/呼叫服务员**。
 *   · 删除 60s 倒计时环与 timeout 相位（不再误导"授权请求已超时"）
 *   · waiting 相位改为「正在等待同桌成员授权…」+ 可随时取消 / 呼叫服务员
 *   · 保留 denied 相位（那是真实裁决，必须让用户知道）
 * ========================================================================== */

import React, { useEffect, useState } from 'react';
import { useTableSessionUi } from './useTableSessionUi';
import { uploadJoinRequestWithRetry } from '../../utils/tableSessionCloud';

interface TableLinkWaitingProps {
  tableCode: string;
  onGranted: () => void;
  showToast?: (msg: string) => void;
}

/** denied 相位保留；timeout 相位已移除（2026-10-04） */
type WaitingPhase = 'waiting' | 'denied';

export function TableLinkWaiting({ tableCode, onGranted, showToast }: TableLinkWaitingProps) {
  const { pendingLinkRequest, activeSession, actions } = useTableSessionUi();
  const [phase, setPhase] = useState<WaitingPhase>('waiting');
  /** 已等待秒数（仅用于展示"已等待 N 秒"，不再是倒计时/超时依据） */
  const [waitedSec, setWaitedSec] = useState(0);

  // 已等待时长展示（**不再触发超时**）
  useEffect(() => {
    if (phase !== 'waiting' || !pendingLinkRequest) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      setWaitedSec(Math.round((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingLinkRequest, phase]);

  // granted 由 useTableSessionUi 的 TABLE_LINK_SETTLED 订阅驱动：
  // pendingLinkRequest 清空 + activeSession 出现 = 我已被授权
  useEffect(() => {
    if (phase === 'waiting' && activeSession) {
      onGranted();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession, phase]);

  // 周期性重申（2026-10-05）：首次 join 上云可能因启动期登录未就绪而静默失败，
  // 导致桌主端轮询永远拉不到申请、B 端无限等待（真机实测主诉）。
  // 等待页每 30s 从引擎拉本桌 pending 申请重新上传（服务端按
  // sessionId+requesterId 去重复用），确保桌主端 5s 轮询兜底总能拉到。
  // 注意：申请可能由 TableBindModal 等外部路径创建（引擎直调），hook 的
  // pendingLinkRequest 未必非空，故从引擎 getLinkRequests() 自取。
  useEffect(() => {
    if (phase !== 'waiting') return;
    let cancelled = false;
    const reupload = async () => {
      try {
        const { getLinkRequests } = await import('../../utils/tableSessionEngine');
        const pend = getLinkRequests().find(r => r.status === 'pending' && r.tableCode === tableCode);
        if (!pend || cancelled) return;
        await uploadJoinRequestWithRetry(pend, '');
      } catch {
        /* 静默 */
      }
    };
    reupload();
    const timer = setInterval(reupload, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, tableCode]);

  const handleReapply = () => {
    // 重新申请前先作废当前请求，否则引擎侧可能判定"已有待处理申请"
    if (pendingLinkRequest?.requestId) {
      actions.dismissDialog(pendingLinkRequest.requestId);
    }
    setWaitedSec(0);
    const res = actions.requestLink(tableCode);
    if (res.ok) {
      setPhase('waiting');
    } else {
      showToast?.(res.message);
    }
  };

  return (
    <div className="min-h-screen bg-page-bg flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-md bg-card-bg border border-border-main rounded-console-xl p-8 text-center">
        {phase === 'waiting' && (
          <>
            {/* 等待态指示：无限等待，用脉冲点表示"仍在等待"而非倒计时 */}
            <div
              className="w-28 h-28 rounded-full mx-auto mb-6 flex items-center justify-center border-4"
              style={{ borderColor: 'var(--color-accent-orange)' }}
              aria-label="正在等待授权"
            >
              <div className="w-24 h-24 rounded-full bg-card-bg flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-text-prominent tabular-nums">
                  {waitedSec}
                </span>
                <span className="text-xs text-text-muted">秒已等待</span>
              </div>
            </div>

            <h1 className="text-lg font-bold text-text-prominent mb-2">
              正在等待同桌成员授权
            </h1>
            <p className="text-sm text-text-secondary mb-1">
              已向 <span className="text-text-prominent font-medium">{tableCode}</span> 号桌发送加入请求
            </p>
            <p className="text-xs text-text-muted mb-8">
              任一同桌成员同意后你将立即进入点餐 · 本页面会一直等待，不会自动超时
            </p>

            <div className="flex flex-col gap-3">
              <button
                onClick={handleReapply}
                className="w-full h-12 rounded-console bg-accent-orange text-white text-sm font-medium"
              >
                重新申请
              </button>
              <button
                onClick={() => {
                  actions.dismissDialog(pendingLinkRequest?.requestId ?? '');
                  onGranted();
                }}
                className="text-sm text-text-muted underline underline-offset-4"
              >
                取消并返回
              </button>
              <button
                onClick={() => (window.location.href = 'tel:')}
                className="text-sm text-slate-blue underline underline-offset-4"
              >
                呼叫服务员协助
              </button>
            </div>
          </>
        )}

        {phase === 'denied' && (
          <>
            <div className="text-5xl mb-4">🚪</div>
            <h1 className="text-lg font-bold text-text-prominent mb-2">请求被拒绝</h1>
            <p className="text-sm text-text-secondary mb-8">
              同桌成员拒绝了本次加入申请
            </p>
            <button
              onClick={handleReapply}
              className="w-full h-12 rounded-console bg-accent-orange text-white text-sm font-medium mb-3"
            >
              重新申请
            </button>
            <button
              onClick={() => (window.location.href = 'tel:')}
              className="text-sm text-slate-blue underline underline-offset-4"
            >
              呼叫服务员协助
            </button>
          </>
        )}
      </div>
    </div>
  );
}
