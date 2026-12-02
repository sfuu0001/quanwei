import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import {
  MemberState,
  UsedIdentityItem,
  deriveTier,
  getActionDelayMs,
  waitDelay,
} from '../../types/member';
import { ConfirmDialog } from '../ConfirmDialog';
import { CollapsePanel, SpinnerIcon } from '../LoadingPrimitives';

interface DeviceSubpageProps {
  state: MemberState;
  onCopyCode: () => void;
  onRegenCode: () => void;
  onAlignIdentity: (label: string) => void;
  onRestoreIdentity: (sourceLabel: string) => void;
  onSwitchUsedIdentity: (item: UsedIdentityItem) => void;
  onRemoveUsedIdentity: (uid: string) => void;
  onToggleSameTable: () => void;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

export const DeviceSubpage: React.FC<DeviceSubpageProps> = ({
  state,
  onCopyCode,
  onRegenCode,
  onAlignIdentity,
  onRestoreIdentity,
  onSwitchUsedIdentity,
  onRemoveUsedIdentity,
  onToggleSameTable,
  onShowToast,
}) => {
  const { getRootProps, getText } = useUiComponent('deviceSubpage');
  const [alignExpanded, setAlignExpanded] = useState(false);
  const [recoverExpanded, setRecoverExpanded] = useState(false);
  const [alignCodeInput, setAlignCodeInput] = useState('');
  const [recoverCodeInput, setRecoverCodeInput] = useState('');
  const [regenBusy, setRegenBusy] = useState(false);
  const [alignBusy, setAlignBusy] = useState<'code' | 'quick' | null>(null);
  const [recoverBusy, setRecoverBusy] = useState<'code' | 'backup' | null>(null);
  const [switchingUid, setSwitchingUid] = useState<string | null>(null);
  const [exitingUid, setExitingUid] = useState<string | null>(null);
  const [highlightUid, setHighlightUid] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [syncPopKey, setSyncPopKey] = useState(0);
  const [pendingRemoveItem, setPendingRemoveItem] = useState<UsedIdentityItem | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleCopyClick = () => {
    onCopyCode();
    setCopiedCode(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedCode(false);
    }, 1500);
  };

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 390;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 844;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1.25 : 1.25;

  const handleRegenAsync = async () => {
    if (regenBusy) return;
    setRegenBusy(true);
    await waitDelay(getActionDelayMs(state.devLatency, 280));
    if (!mountedRef.current) return;
    setRegenBusy(false);
    onRegenCode();
  };

  const handleAlignSubmit = async () => {
    if (alignBusy) return;
    const val = alignCodeInput.trim().toUpperCase();
    if (val.length < 4) {
      onShowToast('请输入至少 4 位对端识别码', 'err');
      return;
    }
    setAlignBusy('code');
    await waitDelay(getActionDelayMs(state.devLatency, 340));
    if (!mountedRef.current) return;
    setAlignBusy(null);
    onAlignIdentity(`刚刚 · 对端 ${val}`);
    setAlignExpanded(false);
    setAlignCodeInput('');
    onShowToast(`身份对齐成功：已同步至 ${val}`);
  };

  const handleQuickAlign = async () => {
    if (alignBusy) return;
    setAlignBusy('quick');
    await waitDelay(getActionDelayMs(state.devLatency, 320));
    if (!mountedRef.current) return;
    setAlignBusy(null);
    onAlignIdentity('刚刚 · 100% 校验');
    setAlignExpanded(false);
    onShowToast('本机指纹与云端身份已对齐');
  };

  const handleRecoverSubmit = async () => {
    if (recoverBusy) return;
    const val = recoverCodeInput.trim();
    if (val.length < 4) {
      onShowToast('请输入有效的历史识别码或手机号', 'err');
      return;
    }
    setRecoverBusy('code');
    await waitDelay(getActionDelayMs(state.devLatency, 380));
    if (!mountedRef.current) return;
    setRecoverBusy(null);
    onRestoreIdentity(`凭证 ${val.toUpperCase()}`);
    setRecoverExpanded(false);
    setRecoverCodeInput('');
  };

  const handleBackupRecover = async () => {
    if (recoverBusy) return;
    setRecoverBusy('backup');
    await waitDelay(getActionDelayMs(state.devLatency, 360));
    if (!mountedRef.current) return;
    setRecoverBusy(null);
    onRestoreIdentity('云端备份');
    setRecoverExpanded(false);
  };

  const handleSwitchIdentityAsync = async (item: UsedIdentityItem) => {
    if (switchingUid || exitingUid) return;
    setSwitchingUid(item.uid);
    await waitDelay(getActionDelayMs(state.devLatency, 280));
    if (!mountedRef.current) return;
    setSwitchingUid(null);
    onSwitchUsedIdentity(item);
    setHighlightUid(item.uid);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setHighlightUid(null);
    }, 1000);
  };

  const handleRemoveIdentityAsync = async (uid: string) => {
    if (switchingUid || exitingUid) return;
    setExitingUid(uid);
    await waitDelay(180);
    if (!mountedRef.current) return;
    setExitingUid(null);
    onRemoveUsedIdentity(uid);
  };

  return (
    <div {...getRootProps()} className="flex flex-col gap-sm rounded-md">
      <div className="anim-enter bg-obsidian-dark text-light-on-primary obsidian-grid rounded-md p-md flex flex-col gap-sm">
        {/* 【2026-12-02 新版对齐】当前身份行（昵称 + 渠道徽章 + uid）——原型 member-center.html 顶部新增 */}
        <div className="min-w-0">
          <div className="flex items-center gap-xs min-w-0">
            <span className="font-body text-title-md text-light-on-primary truncate">
              {state.nickname || '访客食客'}
              {state.uid && state.uid !== 'guest' ? ` (${state.uid.slice(-4)})` : ''}
            </span>
            <span className="trans-state font-body text-mono-xs px-xs py-0.5 rounded-full bg-card/15 text-light-on-primary border border-light-on-primary/25 whitespace-nowrap shrink-0">
              {state.authMethod || '短信免密'}
            </span>
          </div>
          <div className="text-label-sm text-light-on-primary/60 mt-0.5">{state.uid || 'guest'}</div>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-body text-mono-xs text-light-on-primary/80 uppercase">
            {getText('codeLabel', '本机识别码')}
          </span>
          <span
            className={`trans-state font-body text-mono-xs px-sm py-xs rounded-full ${
              state.identityAligned
                ? 'bg-verified-green-bg text-verified-green border border-verified-green-line'
                : 'bg-card/15 text-light-on-primary border border-light-on-primary/25'
            }`}
          >
            {state.identityAligned ? '已对齐' : '待对齐'}
          </span>
        </div>
        <div key={state.deviceCode} className="anim-pop-feedback font-headline text-display-lg-mobile tabular-nums">
          {state.deviceCode}
        </div>
        <p className="text-body-sm text-light-on-primary/80">
          同桌扫码点餐自动同步购物车与会员折扣。
        </p>
        <div className="grid grid-cols-2 gap-sm pt-xs">
          <button
            type="button"
            onClick={handleCopyClick}
            className="pressable trans-state bg-live-dot text-obsidian-dark rounded-xs py-xs text-label-lg font-semibold inline-flex items-center justify-center gap-xs cursor-pointer"
          >
            <span
              key={copiedCode ? 'copied' : 'copy'}
              className={`inline-flex items-center gap-xs ${copiedCode ? 'anim-pop-feedback' : ''}`}
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                {copiedCode ? 'check' : 'content_copy'}
              </span>
              <span>{copiedCode ? '已复制' : '复制识别码'}</span>
            </span>
          </button>
          <button
            type="button"
            disabled={regenBusy}
            onClick={handleRegenAsync}
            className="pressable trans-state bg-card/15 hover:bg-card/25 disabled:opacity-60 border border-light-on-primary/25 text-light-on-primary rounded-xs py-xs text-label-lg inline-flex items-center justify-center gap-xs cursor-pointer"
          >
            {regenBusy && <SpinnerIcon className="text-xs" />}
            <span>{regenBusy ? '刷新中...' : '刷新识别码'}</span>
          </button>
        </div>
      </div>

      {/* Used Identities History List */}
      <section className="anim-enter anim-delay-1 bg-card border border-line rounded-md px-md py-sm flex flex-col">
        <div className="py-xs border-b border-line-subtle flex items-center justify-between gap-sm">
          <div className="flex items-center gap-xs">
            <span className="text-title-sm text-ink font-semibold">
              {getText('historyTitle', '使用过的身份')}
            </span>
            <span className="text-label-sm text-muted tabular-nums">
              · 共 {state.usedIdentities.length} 个
            </span>
          </div>
          <span className="text-label-sm text-ink-secondary">本机近期记录</span>
        </div>

        {state.usedIdentities.length > 0 ? (
          <div className="flex flex-col">
            {state.usedIdentities.map((item, idx) => {
              const tier = deriveTier(item.points);
              const isActive = !state.isGuest && item.uid === state.uid;
              const isSwitching = switchingUid === item.uid;
              const isExiting = exitingUid === item.uid;
              const isHighlighted = highlightUid === item.uid;

              return (
                <div
                  key={item.uid}
                  style={isExiting ? undefined : { animationDelay: `${Math.min(idx * 30, 120)}ms` }}
                  className={`${isExiting ? 'anim-row-exit' : 'anim-row-in'} ${
                    isHighlighted ? 'anim-tx-highlight' : ''
                  } -mx-1 px-xs py-sm border-b border-line-subtle last:border-b-0 flex items-center justify-between gap-sm rounded`}
                >
                  <div className="flex items-center gap-sm min-w-0">
                    <div
                      className={`icon-box trans-state w-9 h-9 rounded-sm flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-obsidian-dark text-light-on-primary'
                          : 'bg-surface-subtle text-ink-secondary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                        {tier.icon}
                      </span>
                    </div>

                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center gap-xs min-w-0">
                        <span className="text-title-sm text-ink font-semibold truncate">
                          {item.nickname}
                        </span>
                        {isActive && (
                          <span className="text-label-sm text-verified-green font-medium whitespace-nowrap shrink-0">
                            当前使用
                          </span>
                        )}
                      </div>
                      <div className="text-label-sm text-ink-secondary truncate tabular-nums">
                        {tier.shortName} · {item.points.toLocaleString()} 分 · {item.deviceCode} ·{' '}
                        {item.lastUsedAt}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-xs shrink-0">
                    {isActive ? (
                      <span
                        className="material-symbols-outlined text-[24px] text-verified-green px-xs"
                        aria-label="当前活跃身份"
                      >
                        check_circle
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={switchingUid !== null || exitingUid !== null}
                          onClick={() => handleSwitchIdentityAsync(item)}
                          className="pressable trans-state min-h-[32px] px-sm border border-obsidian-dark bg-card hover:bg-obsidian-dark hover:text-light-on-primary disabled:opacity-55 text-ink rounded-xs text-label-sm font-semibold inline-flex items-center justify-center gap-xs whitespace-nowrap cursor-pointer"
                        >
                          {isSwitching && <SpinnerIcon className="text-[11px]" />}
                          <span>{isSwitching ? '切换中' : '切换'}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`移除身份 ${item.nickname}`}
                          disabled={switchingUid !== null || exitingUid !== null}
                          onClick={() => setPendingRemoveItem(item)}
                          className="pressable trans-state w-9 h-9 rounded-xs text-muted hover:text-error-toast hover:bg-error-toast/5 disabled:opacity-45 inline-flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="anim-enter py-md text-center text-label-sm text-ink-secondary">
            暂无历史身份记录，登录或切换账号后将自动留存
          </div>
        )}
      </section>

      {/* Collapsible Identity Alignment */}
      <div className="anim-enter anim-delay-2 bg-card border border-line rounded-sm p-md flex flex-col gap-sm">
        <button
          type="button"
          aria-expanded={alignExpanded}
          onClick={() => setAlignExpanded((prev) => !prev)}
          className="pressable-row -mx-xs px-xs py-xs rounded w-full flex items-center justify-between text-left gap-sm cursor-pointer"
        >
          <div className="flex items-center gap-sm min-w-0">
            <div className="icon-box w-8 h-8 rounded-xs bg-surface-subtle border border-line flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[24px] text-verified-green" aria-hidden="true">
                sync_lock
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-title-sm text-ink font-semibold">
                {getText('alignTitle', '身份对齐')}
              </div>
              <div className="text-label-sm text-ink-secondary truncate">
                最近：{state.lastAlignedAt}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-xs shrink-0">
            <span
              className={`trans-state font-body text-mono-xs px-xs py-0.5 rounded-xs border whitespace-nowrap ${
                state.identityAligned
                  ? 'border-verified-green-line bg-verified-green-bg text-verified-green'
                  : 'border-line bg-surface-subtle text-ink-secondary'
              }`}
            >
              {state.identityAligned ? '100% MATCH' : '需校验'}
            </span>
            <span
              className={`material-symbols-outlined text-[24px] text-ink-secondary transition-transform duration-200 ease-[var(--ease-spring)] ${
                alignExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            >
              expand_more
            </span>
          </div>
        </button>

        <CollapsePanel open={alignExpanded}>
          <div className="flex flex-col gap-sm pt-sm border-t border-line-subtle">
            <p className="text-label-sm text-ink-secondary">
              与同桌点餐终端或云端主档案进行硬件指纹校验与密钥对齐。
            </p>
            <div className="flex items-center gap-xs">
              <input
                type="text"
                maxLength={12}
                value={alignCodeInput}
                onChange={(e) => setAlignCodeInput(e.target.value)}
                placeholder={`输入对端识别码（如 ${state.deviceCode}）`}
                className="input-field flex-1 min-w-0 bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink uppercase font-body placeholder:normal-case"
              />
              <button
                type="button"
                disabled={alignBusy !== null}
                onClick={handleAlignSubmit}
                className="pressable trans-state shrink-0 bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-65 text-light-on-primary rounded-xs px-md py-xs text-label-md font-semibold inline-flex items-center gap-xs whitespace-nowrap cursor-pointer"
              >
                {alignBusy === 'code' && <SpinnerIcon className="text-xs" />}
                <span>{alignBusy === 'code' ? '对齐中' : '立即对齐'}</span>
              </button>
            </div>
            <div className="flex items-center justify-between pt-xs border-t border-line-subtle">
              <span className="text-label-sm text-ink-secondary">本机指纹实时校准</span>
              <button
                type="button"
                disabled={alignBusy !== null}
                onClick={handleQuickAlign}
                className="pressable trans-state px-sm py-xs rounded-xs border border-line bg-surface-subtle hover:border-obsidian-dark disabled:opacity-65 text-label-sm text-ink font-medium inline-flex items-center gap-xs whitespace-nowrap cursor-pointer"
              >
                {alignBusy === 'quick' && <SpinnerIcon className="text-xs" />}
                <span>{alignBusy === 'quick' ? '校验中...' : '一键校验对齐'}</span>
              </button>
            </div>
          </div>
        </CollapsePanel>
      </div>

      {/* Collapsible Identity Recovery */}
      <div className="anim-enter anim-delay-3 bg-card border border-line rounded-sm p-md flex flex-col gap-sm">
        <button
          type="button"
          aria-expanded={recoverExpanded}
          onClick={() => setRecoverExpanded((prev) => !prev)}
          className="pressable-row -mx-xs px-xs py-xs rounded w-full flex items-center justify-between text-left gap-sm cursor-pointer"
        >
          <div className="flex items-center gap-sm min-w-0">
            <div className="icon-box w-8 h-8 rounded-xs bg-surface-subtle border border-line flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[24px] text-ink" aria-hidden="true">
                history
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-title-sm text-ink font-semibold">
                {getText('recoverTitle', '身份恢复')}
              </div>
              <div className="text-label-sm text-ink-secondary truncate">
                找回等级、积分与券包档案
              </div>
            </div>
          </div>
          <div className="flex items-center gap-xs shrink-0">
            <span className="font-body text-mono-xs px-xs py-0.5 rounded-xs border border-line bg-surface-subtle text-ink-secondary whitespace-nowrap">
              云端加密备份
            </span>
            <span
              className={`material-symbols-outlined text-[24px] text-ink-secondary transition-transform duration-200 ease-[var(--ease-spring)] ${
                recoverExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            >
              expand_more
            </span>
          </div>
        </button>

        <CollapsePanel open={recoverExpanded}>
          <div className="flex flex-col gap-sm pt-sm border-t border-line-subtle">
            <p className="text-label-sm text-ink-secondary">
              换设备或清理缓存后，输入历史识别码或绑定手机号找回等级、积分与券包。
            </p>
            <div className="flex items-center gap-xs">
              <input
                type="text"
                maxLength={18}
                value={recoverCodeInput}
                onChange={(e) => setRecoverCodeInput(e.target.value)}
                placeholder="历史识别码 / 手机号（如 13800138001）"
                className="input-field flex-1 min-w-0 bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink font-body"
              />
              <button
                type="button"
                disabled={recoverBusy !== null}
                onClick={handleRecoverSubmit}
                className="pressable trans-state shrink-0 bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-65 text-light-on-primary rounded-xs px-md py-xs text-label-md font-semibold inline-flex items-center gap-xs whitespace-nowrap cursor-pointer"
              >
                {recoverBusy === 'code' && <SpinnerIcon className="text-xs" />}
                <span>{recoverBusy === 'code' ? '恢复中' : '恢复档案'}</span>
              </button>
            </div>
            <div className="bg-surface-subtle border border-line rounded-xs p-sm flex items-center justify-between gap-sm">
              <div className="min-w-0">
                <div className="text-label-md text-ink font-semibold truncate">
                  先锋食客 (8001) · L3 黑金
                </div>
                <div className="text-label-sm text-ink-secondary tabular-nums">
                  3,420 积分 · 余额 ¥286.50
                </div>
              </div>
              <button
                type="button"
                disabled={recoverBusy !== null}
                onClick={handleBackupRecover}
                className="pressable trans-state shrink-0 border border-verified-green-line bg-verified-green-bg disabled:opacity-65 text-verified-green rounded-xs px-sm py-xs text-label-sm font-semibold inline-flex items-center gap-xs whitespace-nowrap cursor-pointer"
              >
                {recoverBusy === 'backup' && <SpinnerIcon className="text-xs" />}
                <span>{recoverBusy === 'backup' ? '恢复中' : '一键恢复'}</span>
              </button>
            </div>
          </div>
        </CollapsePanel>
      </div>

      {/* Hardware Fingerprint Params */}
      <div className="anim-enter anim-delay-4 bg-card border border-line rounded-md p-md flex flex-col gap-sm">
        <div className="text-title-sm text-ink font-semibold">硬件指纹参数</div>
        <div className="flex justify-between text-label-sm py-xs border-b border-line-subtle">
          <span className="text-ink-secondary">像素比 (DPR)</span>
          <span className="text-ink tabular-nums">{dpr}</span>
        </div>
        <div className="flex justify-between text-label-sm py-xs border-b border-line-subtle">
          <span className="text-ink-secondary">视口分辨率</span>
          <span className="text-ink tabular-nums">
            {viewportWidth} × {viewportHeight}
          </span>
        </div>
        <div className="flex items-center justify-between pt-xs">
          <span className="text-title-sm text-ink">同桌点餐自动同步</span>
          <button
            type="button"
            onClick={() => {
              setSyncPopKey((k) => k + 1);
              onToggleSameTable();
            }}
            className={`pressable trans-state px-md py-xs rounded-full text-label-sm whitespace-nowrap cursor-pointer ${
              state.sameTableSync
                ? 'bg-obsidian-dark text-light-on-primary'
                : 'bg-surface-subtle text-ink-secondary'
            }`}
          >
            <span
              key={syncPopKey}
              className={syncPopKey > 0 ? 'anim-pop-feedback inline-block' : 'inline-block'}
            >
              {state.sameTableSync ? '已开启' : '已关闭'}
            </span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={pendingRemoveItem !== null}
        title="移除本机历史身份"
        description={`确定从当前设备移除「${pendingRemoveItem?.nickname ?? ''}」的登录记录吗？移除后仍可通过账号或验证码重新登录。`}
        confirmLabel="确认移除"
        onCancel={() => setPendingRemoveItem(null)}
        onConfirm={() => {
          const target = pendingRemoveItem;
          setPendingRemoveItem(null);
          if (target) void handleRemoveIdentityAsync(target.uid);
        }}
      />
    </div>
  );
};
