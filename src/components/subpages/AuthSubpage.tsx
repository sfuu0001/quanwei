import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import { AuthTab, MemberState, getActionDelayMs, waitDelay } from '../../types/member';
import { SpinnerIcon } from '../LoadingPrimitives';

interface AuthSubpageProps {
  state: MemberState;
  initialTab: AuthTab;
  onLoginSuccess: (payload: {
    nickname: string;
    uid: string;
    phone?: string;
    points: number;
    authMethod: string;
    toastMsg: string;
  }) => void;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

const PRESETS = [
  { pts: 120, name: '探索食客 (1024)', uid: 'tcb_u_1024', label: 'L1 探索食客', sub: '120 分 · 9.8 折' },
  { pts: 1450, name: '城市领航 (2048)', uid: 'tcb_u_2048', label: 'L2 城市领航', sub: '1,450 分 · 9.5 折' },
  { pts: 3420, name: '先锋食客 (8001)', uid: 'tcb_u_8001', label: 'L3 黑金尊享', sub: '3,420 分 · 9 折' },
  { pts: 5680, name: '传奇主理 (9999)', uid: 'tcb_u_9999', label: 'L4 传奇主理', sub: '5,680 分 · 8.5 折' },
];

export const AuthSubpage: React.FC<AuthSubpageProps> = ({
  state,
  initialTab,
  onLoginSuccess,
  onShowToast,
}) => {
  const { getRootProps, getText } = useUiComponent('authSubpage');
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab);
  const [smsPhone, setSmsPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsCountdown, setSmsCountdown] = useState(0);
  const [pwdPhone, setPwdPhone] = useState('');
  const [pwdPass, setPwdPass] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [agreedPopKey, setAgreedPopKey] = useState(0);
  const [inlineErr, setInlineErr] = useState<string | null>(null);
  const [errKey, setErrKey] = useState(0);
  const [sendingSms, setSendingSms] = useState(false);
  const [submittingTarget, setSubmittingTarget] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
    setInlineErr(null);
  }, [initialTab]);

  useEffect(() => {
    if (smsCountdown <= 0) return;
    const timer = setInterval(() => {
      setSmsCountdown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [smsCountdown]);

  const showAuthErr = (msg: string) => {
    setInlineErr(msg);
    setErrKey((k) => k + 1);
    onShowToast(msg, 'err');
  };

  const handleSendSms = async () => {
    if (sendingSms || submittingTarget) return;
    const p = smsPhone.trim();
    if (!/^\d{11}$/.test(p)) {
      showAuthErr('请输入 11 位有效手机号');
      return;
    }
    if (smsCountdown > 0) return;
    setSendingSms(true);
    await waitDelay(getActionDelayMs(state.devLatency, 300));
    if (!mountedRef.current) return;
    setSendingSms(false);
    setSmsCountdown(60);
    setSmsCode('888888');
    setInlineErr(null);
    onShowToast('演示验证码 888888 已自动填入');
  };

  const handleSmsSubmit = async () => {
    if (submittingTarget) return;
    const p = smsPhone.trim();
    const c = smsCode.trim();
    if (!/^\d{11}$/.test(p)) {
      showAuthErr('手机号必须为 11 位数字');
      return;
    }
    if (!/^\d{6}$/.test(c)) {
      showAuthErr('验证码必须为 6 位数字');
      return;
    }
    if (!agreed) {
      showAuthErr('请先勾选同意用户协议与隐私政策');
      return;
    }
    setSubmittingTarget('sms');
    await waitDelay(getActionDelayMs(state.devLatency, 360));
    if (!mountedRef.current) return;
    setSubmittingTarget(null);
    const tail = p.slice(-4);
    onLoginSuccess({
      phone: p,
      uid: `tcb_u_${tail}`,
      nickname: `先锋食客 (${tail})`,
      points: tail === '8001' ? 3420 : 120,
      authMethod: '短信免密',
      toastMsg: '短信登录成功',
    });
  };

  const handlePwdSubmit = async () => {
    if (submittingTarget) return;
    const p = pwdPhone.trim();
    if (!/^\d{11}$/.test(p)) {
      showAuthErr('请输入 11 位手机号');
      return;
    }
    if (pwdPass.length < 6) {
      showAuthErr('密码至少 6 位');
      return;
    }
    if (!agreed) {
      showAuthErr('请先勾选同意用户协议与隐私政策');
      return;
    }
    setSubmittingTarget('password');
    await waitDelay(getActionDelayMs(state.devLatency, 360));
    if (!mountedRef.current) return;
    setSubmittingTarget(null);
    const tail = p.slice(-4);
    onLoginSuccess({
      phone: p,
      uid: `tcb_u_${tail}`,
      nickname: `先锋食客 (${tail})`,
      points: tail === '8001' ? 3420 : 260,
      authMethod: '账密登录',
      toastMsg: '密码验证通过',
    });
  };

  const handleAutoLogin = async () => {
    if (submittingTarget) return;
    setSubmittingTarget('auto');
    await waitDelay(getActionDelayMs(state.devLatency, 380));
    if (!mountedRef.current) return;
    setSubmittingTarget(null);
    onLoginSuccess({
      uid: 'tcb_u_8001',
      nickname: '先锋食客 (8001)',
      points: 3420,
      authMethod: '硬件指纹',
      toastMsg: '硬件指纹识别成功',
    });
  };

  const handlePresetLogin = async (p: (typeof PRESETS)[number]) => {
    if (submittingTarget) return;
    setSubmittingTarget(p.uid);
    await waitDelay(getActionDelayMs(state.devLatency, 280));
    if (!mountedRef.current) return;
    setSubmittingTarget(null);
    onLoginSuccess({
      uid: p.uid,
      nickname: p.name,
      points: p.pts,
      authMethod: '快切',
      toastMsg: `已切换为 ${p.name}`,
    });
  };

  const authTabs: AuthTab[] = ['sms', 'password', 'auto', 'presets'];
  const tabIndex = Math.max(0, authTabs.indexOf(activeTab));

  const tabClass = (tab: AuthTab) =>
    tab === activeTab
      ? 'pressable trans-state relative z-10 py-xs rounded text-label-sm text-light-on-primary font-semibold whitespace-nowrap cursor-pointer'
      : 'pressable trans-state relative z-10 py-xs rounded text-label-sm text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer';

  const renderAgreementCheckbox = () => (
    <label className="flex items-center gap-xs text-label-sm text-ink-secondary cursor-pointer select-none">
      <span className="relative inline-flex items-center justify-center w-4 h-4 shrink-0">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => {
            setAgreed(e.target.checked);
            setAgreedPopKey((k) => k + 1);
          }}
          className="sr-only peer"
        />
        <span
          aria-hidden="true"
          className={`icon-box trans-state w-4 h-4 rounded-xs border flex items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-obsidian-dark/30 ${
            agreed ? 'bg-obsidian-dark border-obsidian-dark text-light-on-primary' : 'bg-surface-subtle border-line'
          }`}
        >
          {agreed && (
            <span
              key={`chk-${agreedPopKey}`}
              className={`material-symbols-outlined text-[13px] leading-none ${
                agreedPopKey > 0 ? 'anim-pop-feedback' : ''
              }`}
            >
              check
            </span>
          )}
        </span>
      </span>
      <span>我已阅读并同意《用户协议》与《隐私政策》</span>
    </label>
  );

  return (
    <div {...getRootProps()} className="flex flex-col gap-sm rounded-md">
      <div className="bg-card border border-line rounded-md p-xs">
        <div role="tablist" aria-label="登录方式" className="relative grid grid-cols-4 gap-xs">
          <span
            aria-hidden="true"
            style={{
              width: 'calc((100% - 12px) / 4)',
              transform: `translateX(calc(${tabIndex * 100}% + ${tabIndex * 4}px))`,
            }}
            className="pointer-events-none absolute inset-y-0 left-0 rounded bg-obsidian-dark transition-transform duration-200 ease-[var(--ease-spring)]"
          />
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sms'}
            onClick={() => {
              setActiveTab('sms');
              setInlineErr(null);
            }}
            className={tabClass('sms')}
          >
            短信免密
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'password'}
            onClick={() => {
              setActiveTab('password');
              setInlineErr(null);
            }}
            className={tabClass('password')}
          >
            账密
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'auto'}
            onClick={() => {
              setActiveTab('auto');
              setInlineErr(null);
            }}
            className={tabClass('auto')}
          >
            指纹
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'presets'}
            onClick={() => {
              setActiveTab('presets');
              setInlineErr(null);
            }}
            className={tabClass('presets')}
          >
            快切
          </button>
        </div>
      </div>

      {activeTab === 'sms' && (
        <div key="sms" className="anim-panel-expand bg-card border border-line rounded-md p-lg flex flex-col gap-md">
          <div className="text-title-sm text-ink font-semibold">
            {getText('smsTitle', '手机号短信免密登录')}
          </div>
          {inlineErr && (
            <div
              key={`sms-err-${errKey}`}
              className="anim-shake bg-error-toast/10 border border-error-toast/30 text-error-toast rounded px-md py-xs text-label-sm"
            >
              {inlineErr}
            </div>
          )}
          <div className="flex flex-col gap-xs">
            <label htmlFor="auth-sms-phone" className="text-label-sm text-ink-secondary">
              11 位手机号
            </label>
            <input
              id="auth-sms-phone"
              type="tel"
              maxLength={11}
              value={smsPhone}
              onChange={(e) => setSmsPhone(e.target.value)}
              placeholder="请输入 11 位手机号（如 13800138001）"
              className="input-field w-full bg-surface-subtle border border-line rounded px-md py-sm text-body-sm text-ink"
            />
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="auth-sms-code" className="text-label-sm text-ink-secondary">
              6 位短信验证码
            </label>
            <div className="flex gap-sm">
              <input
                id="auth-sms-code"
                type="text"
                maxLength={6}
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value)}
                placeholder="输入 6 位码"
                className="input-field flex-1 bg-surface-subtle border border-line rounded px-md py-sm text-body-sm text-ink tabular-nums"
              />
              <button
                type="button"
                disabled={sendingSms || submittingTarget !== null}
                onClick={handleSendSms}
                className="pressable trans-state shrink-0 bg-card border border-line hover:border-obsidian-dark disabled:opacity-60 rounded px-md py-sm text-label-md text-ink inline-flex items-center gap-xs whitespace-nowrap cursor-pointer"
              >
                {sendingSms && <SpinnerIcon className="text-xs" />}
                <span>{sendingSms ? '发送中' : smsCountdown > 0 ? `${smsCountdown}s` : '发送验证码'}</span>
              </button>
            </div>
          </div>
          {renderAgreementCheckbox()}
          <button
            type="button"
            disabled={submittingTarget !== null}
            onClick={handleSmsSubmit}
            className={`pressable trans-state w-full bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-70 text-light-on-primary rounded py-md text-title-sm font-semibold inline-flex items-center justify-center gap-xs cursor-pointer ${
              submittingTarget === 'sms' ? 'anim-loading' : ''
            }`}
          >
            {submittingTarget === 'sms' && <SpinnerIcon className="text-sm" />}
            <span>{submittingTarget === 'sms' ? '正在校验登录...' : '验证并登录'}</span>
          </button>
        </div>
      )}

      {activeTab === 'password' && (
        <div key="password" className="anim-panel-expand bg-card border border-line rounded-md p-lg flex flex-col gap-md">
          <div className="text-title-sm text-ink font-semibold">
            {getText('pwdTitle', '账号密码登录')}
          </div>
          {inlineErr && (
            <div
              key={`pwd-err-${errKey}`}
              className="anim-shake bg-error-toast/10 border border-error-toast/30 text-error-toast rounded px-md py-xs text-label-sm"
            >
              {inlineErr}
            </div>
          )}
          <div className="flex flex-col gap-xs">
            <label htmlFor="auth-pwd-phone" className="text-label-sm text-ink-secondary">
              手机号
            </label>
            <input
              id="auth-pwd-phone"
              type="tel"
              maxLength={11}
              value={pwdPhone}
              onChange={(e) => setPwdPhone(e.target.value)}
              placeholder="请输入 11 位手机号"
              className="input-field w-full bg-surface-subtle border border-line rounded px-md py-sm text-body-sm text-ink"
            />
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="auth-pwd-pass" className="text-label-sm text-ink-secondary">
              登录密码（至少 6 位）
            </label>
            <input
              id="auth-pwd-pass"
              type="password"
              value={pwdPass}
              onChange={(e) => setPwdPass(e.target.value)}
              placeholder="请输入登录密码"
              className="input-field w-full bg-surface-subtle border border-line rounded px-md py-sm text-body-sm text-ink"
            />
          </div>
          {renderAgreementCheckbox()}
          <button
            type="button"
            disabled={submittingTarget !== null}
            onClick={handlePwdSubmit}
            className={`pressable trans-state w-full bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-70 text-light-on-primary rounded py-md text-title-sm font-semibold inline-flex items-center justify-center gap-xs cursor-pointer ${
              submittingTarget === 'password' ? 'anim-loading' : ''
            }`}
          >
            {submittingTarget === 'password' && <SpinnerIcon className="text-sm" />}
            <span>{submittingTarget === 'password' ? '正在验证身份...' : '立即登录'}</span>
          </button>
        </div>
      )}

      {activeTab === 'auto' && (
        <div key="auto" className="anim-panel-expand bg-card border border-line rounded-md p-lg flex flex-col items-center text-center gap-md">
          <div className="icon-box anim-dot-live w-12 h-12 rounded-full bg-verified-green-bg border border-verified-green-line text-verified-green flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              fingerprint
            </span>
          </div>
          <div>
            <div className="text-title-sm text-ink font-semibold">
              {getText('autoTitle', '本机硬件指纹识别')}
            </div>
            <div className="text-label-sm text-ink-secondary mt-xs">
              设备码 {state.deviceCode} · 自动匹配历史档案
            </div>
          </div>
          <button
            type="button"
            disabled={submittingTarget !== null}
            onClick={handleAutoLogin}
            className={`pressable trans-state w-full bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-70 text-light-on-primary rounded py-md text-title-sm font-semibold inline-flex items-center justify-center gap-xs cursor-pointer ${
              submittingTarget === 'auto' ? 'anim-loading' : ''
            }`}
          >
            {submittingTarget === 'auto' && <SpinnerIcon className="text-sm" />}
            <span>{submittingTarget === 'auto' ? '硬件指纹识别中...' : '一键硬件识别登录'}</span>
          </button>
        </div>
      )}

      {activeTab === 'presets' && (
        <div key="presets" className="anim-panel-expand bg-card border border-line rounded-md p-lg flex flex-col gap-md">
          <div className="text-title-sm text-ink font-semibold">
            {getText('presetsTitle', '预设身份快切（演示）')}
          </div>
          <div className="grid grid-cols-1 gap-sm">
            {PRESETS.map((p, idx) => {
              const busy = submittingTarget === p.uid;
              return (
                <button
                  key={p.uid}
                  type="button"
                  disabled={submittingTarget !== null}
                  onClick={() => handlePresetLogin(p)}
                  style={{ animationDelay: `${idx * 25}ms` }}
                  className="anim-row-in pressable-card border border-line hover:border-obsidian-dark disabled:opacity-65 rounded p-md text-left flex justify-between items-center cursor-pointer"
                >
                  <div>
                    <div className="text-title-sm text-ink">{p.label}</div>
                    <div className="text-label-sm text-ink-secondary tabular-nums">{p.sub}</div>
                  </div>
                  <span className="font-body text-mono-xs text-ink-secondary inline-flex items-center gap-xs">
                    {busy && <SpinnerIcon className="text-xs" />}
                    <span>{busy ? '切换中' : '切换'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
