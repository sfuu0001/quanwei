/**
 * 新人礼包 / 可领券弹窗（2026-11-19）
 *
 * 两种模式：
 *  - firstVisit：首访弹窗，只展示 showOnFirstVisit 的券，关闭后写 seen 标记（只弹一次）
 *  - catalog：券包「可领取」入口，展示全部 claimable 券
 *
 * 领取走 claimCouponByCode（已含库存校验 + 写持券人 + 广播），领取后两秒自动关闭。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Gift, Check, ArrowRight, Clock } from 'lucide-react';
import type { CouponItem } from '../../types/coupon';
import { claimCouponByCode, getClaimableCoupons } from '../../utils/couponEngine';

const SEEN_KEY = 'obsidian_welcome_coupon_seen_v1';

export function markWelcomeSeen(): void {
  try { localStorage.setItem(SEEN_KEY, new Date().toISOString()); } catch { /* 忽略 */ }
}

export function hasSeenWelcome(): boolean {
  try { return !!localStorage.getItem(SEEN_KEY); } catch { return true; }
}

/** 是否应该弹首屏礼包：未看过 + 存在「首访展示」的可领券 */
export function shouldShowWelcome(): boolean {
  if (hasSeenWelcome()) return false;
  return getClaimableCoupons().some((c) => c.showOnFirstVisit);
}

interface Props {
  mode: 'firstVisit' | 'catalog';
  onClose: () => void;
  onGoCoupons?: () => void;
}

export const WelcomeCouponModal: React.FC<Props> = ({ mode, onClose, onGoCoupons }) => {
  const [claimed, setClaimed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const list: CouponItem[] = useMemo(() => {
    const all = getClaimableCoupons();
    return mode === 'firstVisit' ? all.filter((c) => c.showOnFirstVisit) : all;
  }, [mode]);

  useEffect(() => {
    if (mode === 'firstVisit') markWelcomeSeen();
    // 首访弹窗无券时自动关闭
    if (list.length === 0) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const claimOne = (code: string) => {
    const r = claimCouponByCode(code);
    if (r.success) setClaimed((prev) => new Set(prev).add(code));
    return r.success;
  };

  const claimAll = () => {
    setBusy(true);
    const next = new Set(claimed);
    let ok = 0;
    for (const c of list) {
      if (next.has(c.code)) continue;
      if (claimCouponByCode(c.code).success) { next.add(c.code); ok += 1; }
    }
    setClaimed(next);
    setBusy(false);
    if (ok > 0) {
      window.setTimeout(() => { onGoCoupons ? onGoCoupons() : onClose(); }, 1300);
    }
  };

  const faceText = (c: CouponItem) =>
    c.couponType === 'discount_percent'
      ? `${(c.discountValue * 10).toFixed(1).replace(/\.0$/, '')}折`
      : c.couponType === 'delivery_free'
      ? '免配送'
      : `¥${c.discountValue}`;

  return createPortal(
    <div
      className="customer-font-scope fixed inset-0 z-[90] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white w-full max-w-[420px] rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        <div className="relative bg-[#111827] px-4 pt-5 pb-4 text-white overflow-hidden">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 text-white/50 hover:text-white transition-colors cursor-pointer"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center">
              <Gift className="w-4 h-4 text-[#dcbd7e]" />
            </span>
            <div>
              <div className="text-[15px] font-bold leading-tight">
                {mode === 'firstVisit' ? '新人专享礼包' : '可领取优惠券'}
              </div>
              <div className="text-[11px] text-white/60 mt-0.5">
                {list.length} 张券可直接领取，领取后自动进入券包
              </div>
            </div>
          </div>
        </div>

        <div className="px-3 py-3 space-y-2 max-h-[46vh] overflow-y-auto">
          {list.map((c) => {
            const done = claimed.has(c.code);
            return (
              <div
                key={c.id}
                className={`flex items-stretch gap-3 rounded-xl border p-2.5 transition-colors ${
                  done ? 'border-[#c4dcbc] bg-[#edf3ec]/60' : 'border-[#e8e8e4] bg-[#fcfcfb]'
                }`}
              >
                <div className="w-[74px] shrink-0 flex flex-col items-center justify-center border-r border-dashed border-[#e0e0dc] pr-2">
                  <span className="text-[10px] uppercase tracking-wider text-[#8a8a82]">
                    {c.couponType === 'discount_percent' ? '折扣' : c.couponType === 'delivery_free' ? '免配送' : '立减'}
                  </span>
                  <span className="font-customer-mono text-[26px] leading-none font-bold text-[#111] tabular-nums mt-0.5">{faceText(c)}</span>
                  <span className="text-[10px] text-[#8a8a82] mt-1">
                    {c.minSpend === 0 ? '无门槛' : `满¥${c.minSpend}`}
                  </span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-center">
                  <div className="text-[13px] font-bold text-[#111] truncate">{c.title}</div>
                  <div className="flex items-center gap-1 text-[10.5px] text-[#71767b] mt-0.5">
                    <Clock className="w-3 h-3" />
                    至 {c.expireDate}
                    {c.totalQuantity > 0 && (
                      <span className="ml-1">· 剩 {Math.max(0, c.totalQuantity - c.issuedCount)} 张</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={done}
                  onClick={() => claimOne(c.code)}
                  className={`self-center h-7 px-2.5 rounded-lg text-[11px] font-bold shrink-0 ${
                    done ? 'bg-[#dfe9dc] text-[#244c35]' : 'bg-[#111] text-white active:opacity-80'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : '领取'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-3 pb-3 pt-1">
          <button
            type="button"
            disabled={busy || claimed.size === list.length}
            onClick={claimAll}
            className="w-full h-10 rounded-xl bg-[#111] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 active:opacity-80"
          >
            {claimed.size === list.length ? '已全部领取' : `一键领取全部（${list.length - claimed.size} 张）`}
            {claimed.size < list.length && <ArrowRight className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full h-8 mt-1 text-[11.5px] text-[#8a8a82] hover:text-[#111] transition-colors"
          >
            暂不需要
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
