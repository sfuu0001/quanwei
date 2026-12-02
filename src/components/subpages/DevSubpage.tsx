import React, { useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import { DevLatency, DevPayResult, MemberState } from '../../types/member';
import { ConfirmDialog } from '../ConfirmDialog';

interface DevSubpageProps {
  state: MemberState;
  onToggleAdmin: () => void;
  onApplyPoints: (pts: number) => void;
  onSetLatency: (lat: DevLatency) => void;
  onSetPayResult: (res: DevPayResult) => void;
  onToggleOffline: () => void;
  onResetDemo: () => void;
}

export const DevSubpage: React.FC<DevSubpageProps> = ({
  state,
  onToggleAdmin,
  onApplyPoints,
  onSetLatency,
  onSetPayResult,
  onToggleOffline,
  onResetDemo,
}) => {
  const { getRootProps, getText } = useUiComponent('devSubpage');
  const [pointsInput, setPointsInput] = useState(String(state.points));
  const [adminPopKey, setAdminPopKey] = useState(0);
  const [offlinePopKey, setOfflinePopKey] = useState(0);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleApplyPoints = () => {
    const pts = Math.max(0, Math.min(9999, Number(pointsInput) || 0));
    setPointsInput(String(pts));
    onApplyPoints(pts);
  };

  return (
    <div
      {...getRootProps()}
      className="anim-enter bg-card border border-line rounded-md p-md flex flex-col gap-sm"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-sm">
          <div className="icon-box w-8 h-8 rounded bg-obsidian-dark text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              terminal
            </span>
          </div>
          <div>
            <div className="text-title-sm text-ink font-semibold">
              {getText('title', '管理员调试权限')}
            </div>
            <div className="trans-state text-label-sm text-ink-secondary">
              {state.isAdminDeveloper ? '已登录开发者态' : '普通演示沙盒'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setAdminPopKey((k) => k + 1);
            onToggleAdmin();
          }}
          className={`pressable trans-state px-md py-xs rounded-full text-label-sm whitespace-nowrap cursor-pointer ${
            state.isAdminDeveloper
              ? 'bg-verified-green text-light-on-secondary'
              : 'bg-surface-subtle text-ink-secondary hover:text-ink'
          }`}
        >
          <span
            key={adminPopKey}
            className={adminPopKey > 0 ? 'anim-pop-feedback inline-block' : 'inline-block'}
          >
            {state.isAdminDeveloper ? '已授权' : '登录管理员'}
          </span>
        </button>
      </div>

      <div className="flex flex-col gap-xs pt-sm border-t border-line-subtle">
        <label htmlFor="input-dev-points" className="text-label-sm text-ink-secondary">
          {getText('pointsLabel', '自定义成长积分调试（0–9999）')}
        </label>
        <div className="flex gap-sm">
          <input
            id="input-dev-points"
            type="number"
            min={0}
            max={9999}
            value={pointsInput}
            onChange={(e) => setPointsInput(e.target.value)}
            className="input-field flex-1 bg-surface-subtle border border-line rounded px-md py-sm text-body-sm text-ink tabular-nums"
          />
          <button
            type="button"
            onClick={handleApplyPoints}
            className="pressable trans-state bg-obsidian-dark hover:bg-obsidian-hover text-light-on-primary rounded px-md py-sm text-label-md whitespace-nowrap cursor-pointer"
          >
            应用
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-xs pt-sm border-t border-line-subtle">
        <span className="text-label-sm text-ink-secondary">网络延迟模拟</span>
        <div className="grid grid-cols-3 gap-xs">
          {(['0ms', '600ms', '2000ms'] as DevLatency[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onSetLatency(l)}
              className={`pressable trans-state py-xs rounded text-label-sm border cursor-pointer ${
                state.devLatency === l
                  ? 'bg-obsidian-dark text-light-on-primary border-obsidian-dark'
                  : 'bg-surface-subtle text-ink-secondary border-line hover:text-ink'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-xs">
        <span className="text-label-sm text-ink-secondary">支付结果模拟</span>
        <div className="grid grid-cols-3 gap-xs">
          {(['成功', '余额不足', '超时'] as DevPayResult[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onSetPayResult(r)}
              className={`pressable trans-state py-xs rounded text-label-sm border cursor-pointer ${
                state.devPayResult === r
                  ? 'bg-obsidian-dark text-light-on-primary border-obsidian-dark'
                  : 'bg-surface-subtle text-ink-secondary border-line hover:text-ink'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between pt-sm border-t border-line-subtle">
        <span className="text-title-sm text-ink">离线降级模式</span>
        <button
          type="button"
          onClick={() => {
            setOfflinePopKey((k) => k + 1);
            onToggleOffline();
          }}
          className={`pressable trans-state px-md py-xs rounded-full text-label-sm whitespace-nowrap cursor-pointer ${
            state.devOffline
              ? 'bg-error-toast text-light-on-error'
              : 'bg-surface-subtle text-ink-secondary hover:text-ink'
          }`}
        >
          <span
            key={offlinePopKey}
            className={`${offlinePopKey > 0 ? 'anim-pop-feedback' : ''} text-mono-xs inline-block`}
          >
            {state.devOffline ? '模拟离线' : '云端在线'}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => setConfirmResetOpen(true)}
        className="pressable trans-state w-full min-h-[42px] border border-line hover:border-obsidian-dark text-ink rounded py-sm text-label-md mt-xs cursor-pointer"
      >
        {getText('resetBtn', '一键恢复初始演示数据')}
      </button>

      <ConfirmDialog
        open={confirmResetOpen}
        title="恢复初始演示数据"
        description="确定恢复默认演示账号状态吗？本地保存的积分、储值、地址与优惠券变更将被重置。"
        confirmLabel="恢复初始值"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          setPointsInput('3420');
          onResetDemo();
        }}
      />
    </div>
  );
};
