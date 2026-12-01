import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import { MemberState, getActionDelayMs, waitDelay } from '../../types/member';
import { SpinnerIcon } from '../LoadingPrimitives';

interface PaymentSubpageProps {
  state: MemberState;
  onSelectPayment: (method: '微信免密支付' | '支付宝免密支付') => void;
  onToggleNopass: () => void;
}

const WechatIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
    <rect width="24" height="24" rx="5" fill="#07C160" />
    <path
      d="M9.6 6.8C6.5 6.8 4 8.9 4 11.5c0 1.5.8 2.8 2.1 3.7l-.5 1.6 1.8-.9c.7.2 1.4.3 2.2.3.3 0 .6 0 .9-.1-.2-.5-.3-1-.3-1.5 0-2.4 2.2-4.3 5-4.3.3 0 .6 0 .9.1-.5-2.1-2.8-3.6-6.5-3.6zm-2.1 3.7c-.4 0-.7-.3-.7-.7s.3-.7.7-.7.7.3.7.7-.3.7-.7.7zm4.1 0c-.4 0-.7-.3-.7-.7s.3-.7.7-.7.7.3.7.7-.3.7-.7.7z"
      fill="#FFFFFF"
    />
    <path
      d="M15.2 11.1c-2.5 0-4.5 1.7-4.5 3.8s2 3.8 4.5 3.8c.6 0 1.2-.1 1.7-.3l1.4.7-.4-1.3c1-.7 1.7-1.8 1.7-2.9 0-2.1-2-3.8-4.4-3.8zm-1.5 3.1c-.3 0-.6-.3-.6-.6s.3-.6.6-.6.6.3.6.6-.3.6-.6.6zm3 0c-.3 0-.6-.3-.6-.6s.3-.6.6-.6.6.3.6.6-.3.6-.6.6z"
      fill="#FFFFFF"
    />
  </svg>
);

const AlipayIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
    <rect width="24" height="24" rx="5" fill="#1677FF" />
    <path
      d="M18.6 15.1c-1.4-.5-3-1.2-4.3-1.9.7-1.2 1.2-2.6 1.5-4h-3.1V7.9h3.8V6.8h-3.8V5h-1.8v1.8H7.2v1.1h3.7v1.3H7.8v1h5.8c-.2.9-.6 1.8-1.1 2.5-1.3-.5-2.6-.8-3.7-.6-1.5.2-2.5 1.2-2.5 2.5 0 1.4 1.1 2.4 2.8 2.4 1.5 0 2.9-.8 4-2.1 1.4.7 3 1.4 4.8 2l.7-1.8zm-9.4.8c-1 0-1.6-.5-1.6-1.2s.7-1.2 1.6-1.2c.8 0 1.8.3 2.8.8-.8.9-1.8 1.6-2.8 1.6z"
      fill="#FFFFFF"
    />
  </svg>
);

export const PaymentSubpage: React.FC<PaymentSubpageProps> = ({
  state,
  onSelectPayment,
  onToggleNopass,
}) => {
  const { getRootProps, getText } = useUiComponent('paymentSubpage');
  const [busyMethod, setBusyMethod] = useState<'微信免密支付' | '支付宝免密支付' | null>(null);
  const [nopassPopKey, setNopassPopKey] = useState(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const methods: Array<{ name: '微信免密支付' | '支付宝免密支付'; icon: React.ReactNode }> = [
    { name: '微信免密支付', icon: <WechatIcon /> },
    { name: '支付宝免密支付', icon: <AlipayIcon /> },
  ];

  const handleSelectAsync = async (method: '微信免密支付' | '支付宝免密支付') => {
    if (busyMethod || state.defaultPayment === method) return;
    setBusyMethod(method);
    await waitDelay(getActionDelayMs(state.devLatency, 260));
    if (!mountedRef.current) return;
    setBusyMethod(null);
    onSelectPayment(method);
  };

  return (
    <div {...getRootProps()} className="flex flex-col gap-sm rounded-md">
      <div className="anim-enter bg-card border border-line rounded-md p-md flex flex-col gap-sm">
        <div className="text-title-sm text-ink font-semibold">
          {getText('title', '默认免密渠道')}
        </div>
        <div className="flex flex-col gap-sm">
          {methods.map((m, idx) => {
            const active = state.defaultPayment === m.name;
            const busy = busyMethod === m.name;
            return (
              <button
                key={m.name}
                type="button"
                disabled={busyMethod !== null}
                onClick={() => handleSelectAsync(m.name)}
                style={{ animationDelay: `${idx * 30}ms` }}
                className={`anim-row-in pressable-card border rounded-sm p-md flex items-center justify-between disabled:opacity-75 cursor-pointer ${
                  active ? 'border-obsidian-dark bg-surface-subtle' : 'border-line bg-card hover:border-obsidian-dark'
                }`}
              >
                <div className="flex items-center gap-sm">
                  <div className="icon-box w-8 h-8 rounded-xs bg-card border border-line flex items-center justify-center shrink-0">
                    {m.icon}
                  </div>
                  <span className="text-title-sm text-ink">{m.name}</span>
                </div>
                <span
                  className={`trans-state font-body text-mono-xs px-sm py-xs rounded-xs inline-flex items-center gap-xs whitespace-nowrap ${
                    active
                      ? 'bg-verified-green-bg text-verified-green border border-verified-green-line'
                      : 'bg-surface-subtle text-ink-secondary border border-line'
                  }`}
                >
                  {busy && <SpinnerIcon className="text-[11px]" />}
                  <span>{busy ? '切换中' : active ? '当前默认' : '选择'}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-sm border-t border-line-subtle">
          <div className="flex items-center gap-sm">
            <div className="icon-box w-8 h-8 rounded bg-surface-subtle border border-line flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px] text-ink" aria-hidden="true">
                verified_user
              </span>
            </div>
            <div>
              <div className="text-title-sm text-ink">
                {getText('nopassTitle', '本机免密支付授权')}
              </div>
              <div className="text-label-sm text-ink-secondary">
                仅本设备生效，换设备需重新授权
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setNopassPopKey((k) => k + 1);
              onToggleNopass();
            }}
            className={`pressable trans-state px-md py-xs rounded-full text-label-sm whitespace-nowrap cursor-pointer ${
              state.nopassAuthorized
                ? 'bg-obsidian-dark text-light-on-primary'
                : 'bg-surface-subtle text-ink-secondary'
            }`}
          >
            <span
              key={nopassPopKey}
              className={nopassPopKey > 0 ? 'anim-pop-feedback inline-block' : 'inline-block'}
            >
              {state.nopassAuthorized ? '已授权' : '未授权'}
            </span>
          </button>
        </div>
      </div>

      <div className="anim-enter anim-delay-1 bg-surface-subtle border border-line rounded-md p-md flex items-center gap-sm text-label-sm text-ink-secondary">
        <span className="material-symbols-outlined text-[16px] text-verified-green shrink-0" aria-hidden="true">
          lock
        </span>
        <span>
          {getText('securityNote', '全链路采用 TLS 1.3 加密传输与本机密钥隔离，保障免密扣款安全。')}
        </span>
      </div>
    </div>
  );
};
