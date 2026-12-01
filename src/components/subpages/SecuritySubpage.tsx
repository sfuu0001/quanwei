import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import { MemberState, getActionDelayMs, maskPhone, waitDelay } from '../../types/member';
import { ConfirmDialog } from '../ConfirmDialog';
import { CollapsePanel, SpinnerIcon } from '../LoadingPrimitives';

interface SecuritySubpageProps {
  state: MemberState;
  onVerifySecSms: () => void;
  onSaveNewPassword: () => void;
  onToggleAnonymous: () => void;
  onToggleAutoLogin: () => void;
  onClearCache: () => void;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

function evaluatePasswordStrength(pwd: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
  barCls: string;
  textCls: string;
} {
  if (!pwd) {
    return { level: 0, label: '至少 6 位字符', barCls: 'bg-line', textCls: 'text-muted' };
  }
  if (pwd.length < 6) {
    return { level: 1, label: '长度不足（需 ≥ 6 位）', barCls: 'bg-error-toast', textCls: 'text-error-toast' };
  }
  const hasLetters = /[a-zA-Z]/.test(pwd);
  const hasDigits = /\d/.test(pwd);
  const hasSymbols = /[^a-zA-Z0-9]/.test(pwd);
  const score = (pwd.length >= 10 ? 1 : 0) + (hasLetters ? 1 : 0) + (hasDigits ? 1 : 0) + (hasSymbols ? 1 : 0);
  if (score >= 3) {
    return { level: 3, label: '密码强度：高', barCls: 'bg-verified-green', textCls: 'text-verified-green' };
  }
  return { level: 2, label: '密码强度：中（建议字母+数字）', barCls: 'bg-amber-badge', textCls: 'text-amber-badge' };
}

export const SecuritySubpage: React.FC<SecuritySubpageProps> = ({
  state,
  onVerifySecSms,
  onSaveNewPassword,
  onToggleAnonymous,
  onToggleAutoLogin,
  onClearCache,
  onShowToast,
}) => {
  const { getRootProps, getText } = useUiComponent('securitySubpage');
  const [pwdExpanded, setPwdExpanded] = useState(false);
  const [secPhone, setSecPhone] = useState(state.phone);
  const [secSms, setSecSms] = useState('');
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd1, setNewPwd1] = useState('');
  const [newPwd2, setNewPwd2] = useState('');
  const [showOldPwd, setShowOldPwd] = useState(false);
  const [showNewPwd1, setShowNewPwd1] = useState(false);
  const [showNewPwd2, setShowNewPwd2] = useState(false);
  const [secErr, setSecErr] = useState<string | null>(null);
  const [errKey, setErrKey] = useState(0);
  const [smsCountdown, setSmsCountdown] = useState(0);
  const [sendingSms, setSendingSms] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const mountedRef = useRef(true);

  const maskedPhone = maskPhone(state.phone);
  const pwdStrength = evaluatePasswordStrength(newPwd1);
  const pwdMismatch = newPwd2.length > 0 && newPwd1 !== newPwd2;
  const pwdMatch = newPwd1.length >= 6 && newPwd2.length > 0 && newPwd1 === newPwd2;

  const activeShields =
    (state.hasPassword ? 1 : 0) +
    (state.autoLoginOn ? 1 : 0) +
    (state.anonymousOrder ? 1 : 0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (smsCountdown <= 0) return;
    const timer = setInterval(() => {
      setSmsCountdown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [smsCountdown]);

  const showSecError = (msg: string) => {
    setSecErr(msg);
    setErrKey((k) => k + 1);
    onShowToast(msg, 'err');
  };

  const handleSendSecSms = async () => {
    if (sendingSms || savingPwd) return;
    const p = secPhone.trim();
    if (!/^\d{11}$/.test(p)) {
      showSecError('请输入 11 位有效手机号');
      return;
    }
    if (state.phone && p !== state.phone) {
      showSecError(`请输入当前绑定的手机号 ${maskedPhone}`);
      return;
    }
    if (smsCountdown > 0) return;
    setSendingSms(true);
    await waitDelay(getActionDelayMs(state.devLatency, 300));
    if (!mountedRef.current) return;
    setSendingSms(false);
    setSmsCountdown(60);
    setSecSms('888888');
    setSecErr(null);
    onVerifySecSms();
    onShowToast('校验码 888888 已发送至手机并自动填入');
  };

  const handleSavePwd = async () => {
    if (savingPwd) return;
    const p = secPhone.trim();
    const smsCode = secSms.trim();
    if (!/^\d{11}$/.test(p)) {
      showSecError('请输入 11 位有效手机号');
      return;
    }
    if (state.phone && p !== state.phone) {
      showSecError('手机号与当前绑定账号不一致');
      return;
    }
    if (!/^\d{6}$/.test(smsCode)) {
      showSecError('请输入 6 位手机短信验证码');
      return;
    }
    if (state.hasPassword && oldPwd.length < 6) {
      showSecError('请输入正确的原密码');
      return;
    }
    if (newPwd1.length < 6) {
      showSecError('新密码长度需不少于 6 位');
      return;
    }
    if (newPwd1 !== newPwd2) {
      showSecError('两次输入的密码不一致');
      return;
    }
    setSavingPwd(true);
    await waitDelay(getActionDelayMs(state.devLatency, 360));
    if (!mountedRef.current) return;
    setSavingPwd(false);
    setSecErr(null);
    setOldPwd('');
    setNewPwd1('');
    setNewPwd2('');
    setSecSms('');
    setShowOldPwd(false);
    setShowNewPwd1(false);
    setShowNewPwd2(false);
    setPwdExpanded(false);
    onSaveNewPassword();
  };

  const handleClearCacheAsync = async () => {
    if (clearingCache) return;
    setClearingCache(true);
    await waitDelay(getActionDelayMs(state.devLatency, 300));
    if (!mountedRef.current) return;
    setClearingCache(false);
    onClearCache();
  };

  return (
    <div {...getRootProps()} className="flex flex-col gap-sm rounded-md">
      {/* Obsidian Security Posture Hero */}
      <section className="anim-enter bg-obsidian-dark text-light-on-primary obsidian-grid rounded-md p-md flex flex-col gap-sm">
        <div className="flex items-center justify-between gap-sm">
          <span className="text-label-sm text-light-on-primary/70">
            {getText('heroTitle', '账号安全中心')}
          </span>
          <span className="text-label-sm text-light-on-primary/70 tabular-nums">
            绑定 {maskedPhone}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-md">
          <div className="flex items-baseline gap-xs">
            <span className="font-headline text-display-lg-mobile tabular-nums leading-none">
              {activeShields}
              <span className="text-title-md text-light-on-primary/50 font-normal">/3</span>
            </span>
            <span className="text-body-sm text-light-on-primary/85">项防护策略已开启</span>
          </div>
          <span className="text-label-sm text-live-dot shrink-0">本机密钥隔离</span>
        </div>

        <div className="pt-xs border-t border-light-on-primary/15 flex items-center justify-between gap-sm text-label-sm text-light-on-primary/70">
          <span>{state.hasPassword ? '已设置登录密码' : '尚未设置登录密码'}</span>
          <span className="font-jetbrains text-mono-xs tabular-nums">设备 {state.deviceCode}</span>
        </div>
      </section>

      {/* Consolidated Password Update Accordion */}
      <section className="anim-enter anim-delay-1 bg-card border border-line rounded-md overflow-hidden flex flex-col">
        <button
          type="button"
          aria-expanded={pwdExpanded}
          onClick={() => setPwdExpanded((prev) => !prev)}
          className="pressable-row px-md py-md w-full flex items-center justify-between text-left gap-sm cursor-pointer"
        >
          <div className="flex items-center gap-sm min-w-0">
            <div className="icon-box w-9 h-9 rounded-sm bg-surface-subtle text-ink flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                key
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-title-md text-ink font-semibold">
                {getText('pwdTitle', '修改登录密码')}
              </div>
              <div className="text-label-sm text-ink-secondary truncate mt-0.5 tabular-nums">
                {maskedPhone} 短信核验 · 密码重设
              </div>
            </div>
          </div>
          <div className="flex items-center gap-xs shrink-0">
            <span
              className={`trans-state text-label-sm font-medium whitespace-nowrap ${
                state.secSmsVerified ? 'text-verified-green' : 'text-muted'
              }`}
            >
              {state.secSmsVerified ? '手机已校验' : '待校验'}
            </span>
            <span
              className={`material-symbols-outlined text-[18px] text-ink-secondary transition-transform duration-200 ease-[var(--ease-spring)] ${
                pwdExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            >
              expand_more
            </span>
          </div>
        </button>

        <CollapsePanel open={pwdExpanded}>
          <div className="px-md pb-md pt-sm border-t border-line-subtle flex flex-col gap-md">
            {secErr && (
              <div
                key={`sec-err-${errKey}`}
                className="anim-shake bg-error-toast/10 border border-error-toast/30 text-error-toast rounded-xs px-sm py-xs text-label-sm flex items-center gap-xs"
              >
                <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                  error
                </span>
                <span>{secErr}</span>
              </div>
            )}

            {/* Step 1: Compact SMS Identity Check */}
            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between text-label-sm">
                <span className="text-ink font-medium">01. 手机短信核验</span>
                <span className="text-muted tabular-nums">
                  {state.secSmsVerified ? '验证码已通过' : '获取自动填入演示码'}
                </span>
              </div>

              <div className="bg-surface-subtle/80 border border-line rounded-sm p-xs flex flex-col gap-xs">
                <div className="flex items-center gap-xs px-xs">
                  <label htmlFor="sec-pwd-phone" className="text-label-sm text-ink-secondary shrink-0">
                    绑定号
                  </label>
                  <input
                    id="sec-pwd-phone"
                    type="tel"
                    maxLength={11}
                    value={secPhone}
                    onChange={(e) => setSecPhone(e.target.value)}
                    placeholder="请输入 11 位绑定手机号"
                    className="flex-1 min-w-0 min-h-[36px] bg-transparent text-body-sm text-ink tabular-nums outline-none px-xs"
                  />
                  {state.phone && secPhone.trim() === state.phone && (
                    <span
                      className="material-symbols-outlined text-[15px] text-verified-green shrink-0"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                  )}
                </div>

                <div className="border-t border-line-subtle pt-xs flex items-center gap-xs">
                  <input
                    id="sec-pwd-sms"
                    type="text"
                    maxLength={6}
                    aria-label="手机短信验证码"
                    value={secSms}
                    onChange={(e) => setSecSms(e.target.value)}
                    placeholder="输入 6 位验证码"
                    className="input-field flex-1 min-w-0 min-h-[36px] bg-card border border-line rounded-xs px-sm py-xs text-body-sm text-ink tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={sendingSms || savingPwd || smsCountdown > 0}
                    onClick={handleSendSecSms}
                    className="pressable trans-state shrink-0 min-h-[36px] bg-card border border-line hover:border-obsidian-dark disabled:opacity-60 rounded-xs px-md py-xs text-label-md text-ink font-semibold inline-flex items-center justify-center gap-xs whitespace-nowrap cursor-pointer"
                  >
                    {sendingSms && <SpinnerIcon className="text-xs" />}
                    <span>
                      {sendingSms
                        ? '发送中'
                        : smsCountdown > 0
                          ? `${smsCountdown}s 后重发`
                          : '获取验证码'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Step 2: Compact Password Inputs + Visibility & Live Strength */}
            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between text-label-sm">
                <span className="text-ink font-medium">02. 重设登录密码</span>
                <span className={`${pwdStrength.textCls} trans-state`}>{pwdStrength.label}</span>
              </div>

              {state.hasPassword && (
                <div className="relative flex items-center">
                  <input
                    type={showOldPwd ? 'text' : 'password'}
                    aria-label="原密码"
                    value={oldPwd}
                    onChange={(e) => setOldPwd(e.target.value)}
                    placeholder="输入原密码（演示默认 123456）"
                    className="input-field w-full min-h-[40px] bg-surface-subtle border border-line rounded-xs pl-3 pr-9 py-xs text-body-sm text-ink"
                  />
                  <button
                    type="button"
                    aria-label={showOldPwd ? '隐藏原密码' : '显示原密码'}
                    onClick={() => setShowOldPwd((v) => !v)}
                    className="pressable absolute right-0.5 w-10 h-10 flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {showOldPwd ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              )}

              <div className="relative flex items-center">
                <input
                  type={showNewPwd1 ? 'text' : 'password'}
                  aria-label="新密码"
                  value={newPwd1}
                  onChange={(e) => setNewPwd1(e.target.value)}
                  placeholder="输入新密码（至少 6 位）"
                  className="input-field w-full min-h-[40px] bg-surface-subtle border border-line rounded-xs pl-3 pr-10 py-xs text-body-sm text-ink"
                />
                <button
                  type="button"
                  aria-label={showNewPwd1 ? '隐藏新密码' : '显示新密码'}
                  onClick={() => setShowNewPwd1((v) => !v)}
                  className="pressable absolute right-0.5 w-10 h-10 flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {showNewPwd1 ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>

              {/* 3-Segment Live Strength Meter */}
              <div className="grid grid-cols-3 gap-xs py-0.5" aria-hidden="true">
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`trans-state h-1 rounded-full ${
                      pwdStrength.level >= step ? pwdStrength.barCls : 'bg-line-subtle'
                    }`}
                  />
                ))}
              </div>

              <div className="relative flex items-center">
                <input
                  type={showNewPwd2 ? 'text' : 'password'}
                  aria-label="确认新密码"
                  value={newPwd2}
                  onChange={(e) => setNewPwd2(e.target.value)}
                  placeholder="再次输入新密码"
                  className={`input-field w-full min-h-[40px] bg-surface-subtle border rounded-xs pl-3 pr-10 py-xs text-body-sm text-ink ${
                    pwdMismatch ? 'border-error-toast/60' : 'border-line'
                  }`}
                />
                <button
                  type="button"
                  aria-label={showNewPwd2 ? '隐藏确认密码' : '显示确认密码'}
                  onClick={() => setShowNewPwd2((v) => !v)}
                  className="pressable absolute right-0.5 w-10 h-10 flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {showNewPwd2 ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>

              {(pwdMismatch || pwdMatch) && (
                <div
                  className={`text-label-sm flex items-center gap-1 ${
                    pwdMismatch ? 'text-error-toast' : 'text-verified-green'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {pwdMismatch ? 'cancel' : 'check_circle'}
                  </span>
                  <span>{pwdMismatch ? '两次输入的密码不一致' : '新密码校验一致'}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-xs pt-xs">
              <button
                type="button"
                disabled={savingPwd}
                onClick={() => setPwdExpanded(false)}
                className="pressable trans-state min-h-[40px] px-md border border-line bg-surface-subtle hover:border-obsidian-dark text-ink-secondary hover:text-ink rounded-xs text-label-md font-medium whitespace-nowrap cursor-pointer"
              >
                收起
              </button>
              <button
                type="button"
                disabled={savingPwd}
                onClick={handleSavePwd}
                className={`pressable trans-state flex-1 min-h-[40px] bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-70 text-light-on-primary rounded-xs py-sm text-label-lg font-semibold inline-flex items-center justify-center gap-xs cursor-pointer ${
                  savingPwd ? 'anim-loading' : ''
                }`}
              >
                {savingPwd && <SpinnerIcon className="text-xs" />}
                <span>{savingPwd ? '正在校验保存...' : '校验并保存新密码'}</span>
              </button>
            </div>
          </div>
        </CollapsePanel>
      </section>

      {/* Consolidated Privacy & Hardware Switches */}
      <section className="anim-enter anim-delay-2 bg-card border border-line rounded-md px-md py-xs flex flex-col">
        <div className="py-sm flex items-center justify-between gap-md">
          <div className="flex items-center gap-sm min-w-0">
            <div className="icon-box w-9 h-9 rounded-sm bg-surface-subtle text-ink flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                visibility_off
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-title-sm text-ink font-semibold">
                {getText('anonTitle', '匿名点单保护')}
              </div>
              <div className="text-label-sm text-ink-secondary truncate">
                隐藏同桌食客可见昵称
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.anonymousOrder}
            aria-label="匿名点单保护"
            onClick={onToggleAnonymous}
            className="pressable min-h-[44px] py-2 pl-2 flex items-center gap-xs shrink-0 cursor-pointer"
          >
            <span className="text-label-sm text-muted">
              {state.anonymousOrder ? '已开' : '已关'}
            </span>
            <span
              className={`trans-state relative w-10 h-5 rounded-full inline-flex items-center p-0.5 ${
                state.anonymousOrder ? 'bg-obsidian-dark' : 'bg-line'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full bg-card shadow-xs transition-transform duration-200 ease-[var(--ease-spring)] ${
                  state.anonymousOrder ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>

        <div className="py-sm border-t border-line-subtle flex items-center justify-between gap-md">
          <div className="flex items-center gap-sm min-w-0">
            <div className="icon-box w-9 h-9 rounded-sm bg-surface-subtle text-ink flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                fingerprint
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-title-sm text-ink font-semibold">
                {getText('bioTitle', '硬件指纹自动登录')}
              </div>
              <div className="text-label-sm text-ink-secondary truncate">
                下次打开自动校验本机身份
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.autoLoginOn}
            aria-label="硬件指纹自动登录"
            onClick={onToggleAutoLogin}
            className="pressable min-h-[44px] py-2 pl-2 flex items-center gap-xs shrink-0 cursor-pointer"
          >
            <span className="text-label-sm text-muted">
              {state.autoLoginOn ? '已开' : '已关'}
            </span>
            <span
              className={`trans-state relative w-10 h-5 rounded-full inline-flex items-center p-0.5 ${
                state.autoLoginOn ? 'bg-obsidian-dark' : 'bg-line'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full bg-card shadow-xs transition-transform duration-200 ease-[var(--ease-spring)] ${
                  state.autoLoginOn ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>

        <div className="py-sm border-t border-line-subtle">
          <button
            type="button"
            disabled={clearingCache}
            onClick={() => setConfirmClearOpen(true)}
            className="pressable trans-state w-full min-h-[42px] border border-error-toast/30 text-error-toast hover:bg-error-toast/5 disabled:opacity-65 rounded-xs py-xs text-label-md font-medium inline-flex items-center justify-center gap-xs cursor-pointer"
          >
            {clearingCache ? (
              <SpinnerIcon className="text-xs" />
            ) : (
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                delete_sweep
              </span>
            )}
            <span>{clearingCache ? '正在清理缓存...' : '清空本机缓存凭据'}</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="清空本机缓存凭据"
        description="清空后将重置通知偏好等本地缓存记录，已同步到云端的会员积分与资产不受影响。"
        confirmLabel="确认清空"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          void handleClearCacheAsync();
        }}
      />
    </div>
  );
};
