import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import {
  CouponItem,
  CouponStatus,
  MemberState,
  getActionDelayMs,
  getCouponFace,
  waitDelay,
} from '../../types/member';
import { CollapsePanel, SpinnerIcon } from '../LoadingPrimitives';

interface CouponsSubpageProps {
  state: MemberState;
  onUseCoupon: (id: string) => void;
  onClaimCoupon: (id: string) => void;
  onClaimAllCoupons?: () => void;
  onRedeemCode: (code: string, title: string, desc: string) => boolean;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

const COUPON_TABS: Array<{ key: CouponStatus; label: string }> = [
  { key: 'available', label: '可用' },
  { key: 'claimable', label: '可领取' },
  { key: 'used', label: '已用' },
];

function getCouponRuleCopy(c: CouponItem): string {
  if (c.status === 'used') {
    return '本券已完成核销结算，核销记录仅作消费凭证留存。';
  }
  if (c.title.includes('免邮')) {
    return '适用范围：全城自营餐车及门店专送订单 · 可与会员等级折扣同享 · 每单限抵 1 次配送费。';
  }
  if (c.title.includes('升') || c.title.includes('赠饮')) {
    return '适用范围：任意正价主食套餐订单自动生效 · 不可折现或叠加同类饮品礼券。';
  }
  return '适用范围：堂食扫码点餐及外送订单通用 · 可与会员等级折扣同享 · 单笔实付达门槛自动抵扣。';
}

function computeVoucherSummary(avail: CouponItem[]): { numericTotal: number; extraPerks: number } {
  let numericTotal = 0;
  let extraPerks = 0;
  for (const c of avail) {
    const face = getCouponFace(c);
    if (face.prefix === '¥') {
      numericTotal += Number(face.val) || 0;
    } else {
      extraPerks += 1;
    }
  }
  return { numericTotal, extraPerks };
}

export const CouponsSubpage: React.FC<CouponsSubpageProps> = ({
  state,
  onUseCoupon,
  onClaimCoupon,
  onClaimAllCoupons,
  onRedeemCode,
  onShowToast,
}) => {
  const { getRootProps, getText } = useUiComponent('couponsSubpage');
  const [couponTab, setCouponTab] = useState<CouponStatus>('available');
  const [showScannerBox, setShowScannerBox] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [claimingAll, setClaimingAll] = useState(false);
  const [busyCouponId, setBusyCouponId] = useState<string | null>(null);
  const [exitingCouponId, setExitingCouponId] = useState<string | null>(null);
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(null);
  const [redeemingCouponId, setRedeemingCouponId] = useState<string | null>(null);
  const [highlightIds, setHighlightIds] = useState<string[]>([]);
  const [countPopKey, setCountPopKey] = useState(0);

  const prevAvailIdsRef = useRef<Set<string>>(
    new Set(state.coupons.filter((c) => c.status === 'available').map((c) => c.id))
  );
  const prevAvailCountRef = useRef(
    state.coupons.filter((c) => c.status === 'available').length
  );
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!redeemingCouponId) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setRedeemingCouponId(null);
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [redeemingCouponId]);

  const avail = state.coupons.filter((c) => c.status === 'available');
  const claim = state.coupons.filter((c) => c.status === 'claimable');
  const used = state.coupons.filter((c) => c.status === 'used');
  const list = couponTab === 'available' ? avail : couponTab === 'claimable' ? claim : used;
  const tabIndex = Math.max(
    0,
    COUPON_TABS.findIndex((t) => t.key === couponTab)
  );
  const tabCounts: Record<CouponStatus, number> = {
    available: avail.length,
    claimable: claim.length,
    used: used.length,
  };

  useEffect(() => {
    if (prevAvailCountRef.current !== avail.length) {
      prevAvailCountRef.current = avail.length;
      setCountPopKey((k) => k + 1);
    }
    const newlyAvailable: string[] = [];
    const nextSet = new Set<string>();
    for (const c of avail) {
      nextSet.add(c.id);
      if (!prevAvailIdsRef.current.has(c.id)) {
        newlyAvailable.push(c.id);
      }
    }
    prevAvailIdsRef.current = nextSet;
    if (newlyAvailable.length === 0) return;

    setHighlightIds((prev) => Array.from(new Set([...prev, ...newlyAvailable])));
    const timer = window.setTimeout(() => {
      setHighlightIds((prev) => prev.filter((id) => !newlyAvailable.includes(id)));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [avail]);

  const { numericTotal, extraPerks } = computeVoucherSummary(avail);
  const demoCodeUsed = state.redeemedCodes.includes('OBS-2026');

  const handleRedeem = async () => {
    if (redeeming) return;
    const code = codeInput.trim().toUpperCase();
    if (code.length < 4) {
      onShowToast('请输入至少 4 位有效兑换码', 'err');
      return;
    }
    setRedeeming(true);
    await waitDelay(getActionDelayMs(state.devLatency, 320));
    if (!mountedRef.current) return;
    setRedeeming(false);
    const ok = onRedeemCode(code, '口令专享立减 ¥20', `满 ¥99 可用 · 兑换码 ${code}`);
    if (ok) {
      setCodeInput('');
      setCouponTab('available');
      setShowScannerBox(false);
    }
  };

  const handleMockScan = async () => {
    if (scanning) return;
    setScanning(true);
    await waitDelay(getActionDelayMs(state.devLatency, 420));
    if (!mountedRef.current) return;
    setScanning(false);
    const code = `SCAN-${Date.now().toString().slice(-4)}`;
    const ok = onRedeemCode(code, '扫码专享赠饮券', '任意主食订单免费加赠冷萃饮品');
    if (ok) {
      setCouponTab('available');
      setShowScannerBox(false);
    }
  };

  const handleUseCouponAsync = async (id: string) => {
    if (busyCouponId || exitingCouponId || claimingAll) return;
    setBusyCouponId(id);
    await waitDelay(getActionDelayMs(state.devLatency, 300));
    if (!mountedRef.current) return;
    setBusyCouponId(null);
    setRedeemingCouponId(null);
    setExitingCouponId(id);
    if (expandedRuleId === id) setExpandedRuleId(null);
    await waitDelay(180);
    if (!mountedRef.current) return;
    setExitingCouponId(null);
    onUseCoupon(id);
  };

  const handleCopyVoucherCode = (verifyCode: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(verifyCode).catch(() => {});
    }
    onShowToast(`已复制核销码 ${verifyCode}`);
  };

  const handleClaimCouponAsync = async (id: string) => {
    if (busyCouponId || exitingCouponId || claimingAll) return;
    setBusyCouponId(id);
    await waitDelay(getActionDelayMs(state.devLatency, 300));
    if (!mountedRef.current) return;
    setBusyCouponId(null);
    setExitingCouponId(id);
    if (expandedRuleId === id) setExpandedRuleId(null);
    await waitDelay(180);
    if (!mountedRef.current) return;
    setExitingCouponId(null);
    onClaimCoupon(id);
  };

  const handleClaimAllAsync = async () => {
    if (!onClaimAllCoupons || claimingAll || busyCouponId || claim.length === 0) return;
    setClaimingAll(true);
    await waitDelay(getActionDelayMs(state.devLatency, 340));
    if (!mountedRef.current) return;
    setClaimingAll(false);
    setExpandedRuleId(null);
    onClaimAllCoupons();
    setCouponTab('available');
  };

  const handleFillDemoCode = () => {
    if (demoCodeUsed) {
      onShowToast('演示口令 OBS-2026 已兑换过了', 'err');
      return;
    }
    setCodeInput('OBS-2026');
    onShowToast('已填入体验口令 OBS-2026');
  };

  const tabClass = (tab: CouponStatus) =>
    tab === couponTab
      ? 'trans-state min-h-[44px] py-sm px-xs text-label-lg text-ink font-semibold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1'
      : 'trans-state min-h-[44px] py-sm px-xs text-label-lg text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer flex items-center justify-center gap-1';

  return (
    <div {...getRootProps()} className="flex flex-col gap-sm rounded-md">
      {/* Sticky Segmented Tabs */}
      <div className="sticky -top-[12px] z-20 bg-card/95 backdrop-blur-sm border-b border-line -mx-md -mt-md px-md">
        <div role="tablist" aria-label="优惠券分类" className="relative grid grid-cols-3">
          {COUPON_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={couponTab === t.key}
              onClick={() => {
                setCouponTab(t.key);
                setExpandedRuleId(null);
                setRedeemingCouponId(null);
              }}
              className={tabClass(t.key)}
            >
              <span>{t.label}</span>
              <span className="font-body text-mono-xs tabular-nums opacity-75">
                {tabCounts[t.key]}
              </span>
            </button>
          ))}
          <span
            aria-hidden="true"
            style={{ transform: `translateX(${tabIndex * 100}%)` }}
            className="pointer-events-none absolute bottom-0 left-0 w-1/3 h-0.5 bg-obsidian-dark transition-transform duration-200 ease-[var(--ease-spring)]"
          />
        </div>
      </div>

      {/* Obsidian Voucher Wallet Hero + Integrated Redeem & QR Scan */}
      <section className="anim-enter bg-obsidian-dark text-light-on-primary obsidian-grid rounded-md p-md flex flex-col gap-sm mt-xs">
        <div className="flex items-center justify-between gap-sm">
          <span className="text-label-sm text-light-on-primary/70">
            {getText('heroTitle', '礼遇券包资产')}
          </span>
          <div className="flex items-center gap-xs text-label-sm text-light-on-primary/70 tabular-nums">
            <span>待领 {claim.length}</span>
            <span aria-hidden="true">·</span>
            <span>已核销 {used.length}</span>
          </div>
        </div>

        <div className="flex items-baseline justify-between gap-md">
          <div className="flex items-baseline gap-xs">
            <span
              key={countPopKey}
              className={`font-headline text-display-lg-mobile tabular-nums leading-none ${
                countPopKey > 0 ? 'anim-pop-feedback inline-block' : ''
              }`}
            >
              {avail.length}
            </span>
            <span className="text-body-sm text-light-on-primary/85">
              {getText('heroUnit', '张当前可用礼券')}
            </span>
          </div>
          <div className="text-right text-label-sm text-live-dot tabular-nums shrink-0">
            {numericTotal > 0 ? `立减总额 ¥${numericTotal}` : '含免邮与升杯特权'}
            {numericTotal > 0 && extraPerks > 0 ? ` · +${extraPerks} 项特权` : ''}
          </div>
        </div>

        <div className="pt-sm border-t border-light-on-primary/15 flex flex-col gap-xs">
          <div className="flex items-center gap-xs">
            <input
              type="text"
              maxLength={18}
              disabled={redeeming}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRedeem();
              }}
              aria-label="输入优惠券兑换码"
              placeholder="输入口令码兑换（如 OBS-2026）"
              className="trans-state flex-1 min-w-0 min-h-[38px] bg-card/10 focus:bg-card/15 border border-light-on-primary/20 focus:border-live-dot rounded-xs px-sm py-xs text-body-sm text-light-on-primary placeholder:text-light-on-primary/45 uppercase font-body placeholder:normal-case outline-none disabled:opacity-60"
            />
            <button
              type="button"
              disabled={redeeming}
              onClick={handleRedeem}
              className="pressable trans-state shrink-0 min-h-[38px] bg-live-dot hover:opacity-90 disabled:opacity-60 text-obsidian-dark rounded-xs px-md py-xs text-label-md font-semibold inline-flex items-center justify-center gap-xs whitespace-nowrap cursor-pointer"
            >
              {redeeming && <SpinnerIcon className="text-xs" />}
              <span>{redeeming ? '兑换中' : getText('redeemBtn', '兑换')}</span>
            </button>
            <button
              type="button"
              disabled={redeeming || scanning}
              aria-expanded={showScannerBox}
              aria-label={showScannerBox ? '收起扫码面板' : '打开扫码领券'}
              onClick={() => setShowScannerBox((prev) => !prev)}
              className={`pressable trans-state shrink-0 min-h-[38px] border rounded-xs px-sm py-xs text-label-md font-semibold inline-flex items-center justify-center gap-xs whitespace-nowrap cursor-pointer ${
                showScannerBox
                  ? 'bg-card text-obsidian-dark border-card'
                  : 'bg-card/10 hover:bg-card/20 border-light-on-primary/20 text-light-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                {showScannerBox ? 'close' : 'qr_code_scanner'}
              </span>
              <span>{showScannerBox ? '收起' : '扫码'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-sm text-label-sm text-light-on-primary/65">
            <span>支持台卡二维码或口令入包</span>
            <button
              type="button"
              onClick={handleFillDemoCode}
              className="pressable trans-state text-light-on-primary/85 hover:text-live-dot underline underline-offset-2 whitespace-nowrap cursor-pointer"
            >
              {demoCodeUsed ? 'OBS-2026 已兑换' : '试填口令 OBS-2026'}
            </button>
          </div>
        </div>

        <CollapsePanel open={showScannerBox}>
          <div className="pt-sm border-t border-light-on-primary/15 flex flex-col items-center text-center gap-sm">
            <div className="icon-box relative overflow-hidden w-14 h-14 rounded-sm border border-live-dot/60 bg-card/10 flex items-center justify-center text-live-dot">
              <span className="material-symbols-outlined text-3xl" aria-hidden="true">
                qr_code_2
              </span>
              <span
                aria-hidden="true"
                className="anim-scan-beam pointer-events-none absolute inset-x-1.5 h-0.5 bg-live-dot shadow-[0_0_8px_#12a35f]"
              />
            </div>
            <div>
              <div className="text-title-sm text-light-on-primary font-semibold">
                {scanning ? '正在校验二维码核销权限...' : '对准餐车台卡或海报二维码'}
              </div>
              <div className="text-label-sm text-light-on-primary/70 mt-xs">
                自动识别活动券包并实时存入当前会员账号
              </div>
            </div>
            <div className="w-full grid grid-cols-2 gap-xs">
              <button
                type="button"
                disabled={scanning}
                onClick={() => setShowScannerBox(false)}
                className="pressable trans-state min-h-[38px] bg-card/10 hover:bg-card/20 disabled:opacity-50 border border-light-on-primary/20 text-light-on-primary rounded-xs py-xs text-label-md cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={handleMockScan}
                className="pressable trans-state min-h-[38px] bg-live-dot disabled:opacity-75 text-obsidian-dark rounded-xs py-xs text-label-md font-semibold inline-flex items-center justify-center gap-xs cursor-pointer"
              >
                {scanning && <SpinnerIcon className="text-xs" />}
                <span>{scanning ? '识别中...' : '模拟扫码领券'}</span>
              </button>
            </div>
          </div>
        </CollapsePanel>
      </section>

      {/* Section Bar & Optional Batch Claim */}
      <div className="flex items-center justify-between gap-sm pt-xs">
        <div className="text-label-md text-ink-secondary tabular-nums">
          {couponTab === 'available'
            ? `可用礼券 · 共 ${avail.length} 张`
            : couponTab === 'claimable'
              ? `会员专属待领 · 共 ${claim.length} 张`
              : `历史核销凭证 · 共 ${used.length} 张`}
        </div>
        {couponTab === 'claimable' && claim.length > 1 && onClaimAllCoupons && (
          <button
            type="button"
            disabled={claimingAll || busyCouponId !== null}
            onClick={handleClaimAllAsync}
            className="pressable trans-state text-label-md text-verified-green hover:underline disabled:opacity-55 inline-flex items-center gap-xs whitespace-nowrap cursor-pointer"
          >
            {claimingAll && <SpinnerIcon className="text-xs" />}
            <span>{claimingAll ? '领取中...' : '一键全部领取'}</span>
          </button>
        )}
      </div>

      {/* Perforated Coupon Ticket Stub List */}
      <div className="flex flex-col gap-sm">
        {list.length > 0 ? (
          list.map((c, idx) => {
            const face = getCouponFace(c);
            const isAvail = c.status === 'available';
            const isClaim = c.status === 'claimable';
            const isExiting = exitingCouponId === c.id;
            const isHighlighted = highlightIds.includes(c.id);
            const ruleOpen = expandedRuleId === c.id;
            const redeemOpen = isAvail && redeemingCouponId === c.id;
            const verifyCode = `OBS-${c.id.toUpperCase()}-26`;

            const stubSurfaceCls = isAvail
              ? 'bg-obsidian-dark obsidian-grid text-light-on-primary border-r border-dashed border-light-on-primary/25'
              : isClaim
                ? 'bg-verified-green-bg text-verified-green border-r border-dashed border-verified-green-line'
                : 'bg-surface-subtle text-muted border-r border-dashed border-line';

            return (
              <article
                key={`${couponTab}-${c.id}`}
                data-scroll-reveal="row"
                style={isExiting ? undefined : { animationDelay: `${Math.min(idx * 30, 120)}ms` }}
                className={`${isExiting ? 'anim-row-exit' : 'anim-enter'} ${
                  isHighlighted ? 'anim-tx-highlight' : ''
                } ${
                  isAvail || isClaim ? 'pressable-card' : 'trans-state'
                } relative overflow-hidden bg-card border border-line ${
                  isAvail ? 'hover:border-obsidian-dark' : isClaim ? 'hover:border-verified-green' : ''
                } rounded-md flex flex-col ${!isAvail && !isClaim ? 'opacity-75' : ''}`}
              >
                <div className="flex items-stretch">
                  {/* Left Ticket Stub */}
                  <div
                    style={
                      isAvail
                        ? {
                            backgroundImage:
                              'radial-gradient(circle at 22% 20%, rgba(18, 163, 95, 0.2), transparent 68%)',
                          }
                        : undefined
                    }
                    className={`relative w-[104px] shrink-0 px-sm py-md flex flex-col items-center justify-center text-center ${stubSurfaceCls}`}
                  >
                    <div className="flex items-baseline justify-center gap-0.5 leading-none">
                      {face.prefix && (
                        <span className="font-body text-title-sm font-semibold">{face.prefix}</span>
                      )}
                      <span
                        className={`font-headline ${
                          face.prefix ? 'text-[26px] leading-none' : 'text-headline-lg'
                        } font-bold tabular-nums`}
                      >
                        {face.val}
                      </span>
                    </div>
                    <span
                      className={`font-body text-label-sm mt-xs ${
                        isAvail ? 'text-light-on-primary/75' : 'opacity-85'
                      }`}
                    >
                      {face.sub}
                    </span>

                    {/* Die-cut Semi-Circular Notches Straddling Perforation Seam */}
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full bg-canvas border border-line absolute -right-1.5 -top-1.5 z-10"
                    />
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full bg-canvas border border-line absolute -right-1.5 -bottom-1.5 z-10"
                    />
                  </div>

                  {/* Right Voucher Info & Primary Action */}
                  <div className="flex-1 min-w-0 p-md flex flex-col justify-between gap-sm">
                    <div className="flex items-start justify-between gap-sm">
                      <div className="min-w-0 flex flex-col gap-xs">
                        <h3 className="text-title-md text-ink font-semibold truncate">
                          {c.title}
                        </h3>
                        <p className="text-body-sm text-ink-secondary truncate">{c.desc}</p>
                      </div>

                      {isAvail ? (
                        <button
                          type="button"
                          aria-expanded={redeemOpen}
                          disabled={busyCouponId !== null || exitingCouponId !== null}
                          onClick={() => {
                            setExpandedRuleId(null);
                            setRedeemingCouponId((prev) => (prev === c.id ? null : c.id));
                          }}
                          className={`pressable trans-state shrink-0 min-h-[36px] disabled:opacity-60 rounded-xs px-md py-xs text-label-md font-semibold inline-flex items-center justify-center gap-xs whitespace-nowrap cursor-pointer ${
                            redeemOpen
                              ? 'border border-line bg-surface-subtle text-ink hover:border-obsidian-dark'
                              : 'bg-obsidian-dark hover:bg-obsidian-hover text-light-on-primary'
                          }`}
                        >
                          {busyCouponId === c.id && <SpinnerIcon className="text-xs" />}
                          <span>
                            {busyCouponId === c.id
                              ? '核销中'
                              : redeemOpen
                                ? '收起码'
                                : getText('useBtn', '去使用')}
                          </span>
                        </button>
                      ) : isClaim ? (
                        <button
                          type="button"
                          disabled={busyCouponId !== null || exitingCouponId !== null || claimingAll}
                          onClick={() => handleClaimCouponAsync(c.id)}
                          className="pressable trans-state shrink-0 min-h-[34px] border border-obsidian-dark bg-card hover:bg-obsidian-dark hover:text-light-on-primary disabled:opacity-60 text-ink rounded-xs px-md py-xs text-label-md font-semibold inline-flex items-center justify-center gap-xs whitespace-nowrap cursor-pointer"
                        >
                          {busyCouponId === c.id && <SpinnerIcon className="text-xs" />}
                          <span>{busyCouponId === c.id ? '领取中' : '领取'}</span>
                        </button>
                      ) : (
                        <span className="shrink-0 text-label-sm text-muted whitespace-nowrap pt-0.5">
                          已核销
                        </span>
                      )}
                    </div>

                    {/* Clean Unboxed Metadata & Interactive Rule Toggle */}
                    <div className="pt-xs border-t border-line-subtle flex items-center justify-between gap-sm">
                      <div className="text-label-sm text-muted truncate">
                        {isAvail
                          ? '立即可用 · 可叠会员折扣'
                          : isClaim
                            ? '会员限时礼遇 · 领后生效'
                            : '核销存档 · 不可重复使用'}
                      </div>
                      <button
                        type="button"
                        aria-expanded={ruleOpen}
                        onClick={() => {
                          setRedeemingCouponId(null);
                          setExpandedRuleId((prev) => (prev === c.id ? null : c.id));
                        }}
                        className="pressable trans-state shrink-0 min-h-[32px] px-1 text-label-sm text-ink-secondary hover:text-ink inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
                      >
                        <span>规则</span>
                        <span
                          className={`material-symbols-outlined text-[15px] transition-transform duration-200 ease-[var(--ease-spring)] ${
                            ruleOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expandable In-Store Verification & Confirm Drawer */}
                {isAvail && (
                  <CollapsePanel open={redeemOpen}>
                    <div className="bg-obsidian-dark text-light-on-primary border-t border-light-on-primary/15 px-md py-md flex flex-col gap-sm">
                      <div className="flex items-center gap-sm">
                        <div className="icon-box w-12 h-12 rounded-xs bg-card/10 border border-live-dot/50 text-live-dot flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                            qr_code_2
                          </span>
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          <div className="text-label-sm text-light-on-primary/70">
                            门店核销码（向店员出示或下单自动抵扣）
                          </div>
                          <div className="flex items-center gap-xs">
                            <span className="font-jetbrains text-title-sm text-live-dot tracking-wider tabular-nums">
                              {verifyCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyVoucherCode(verifyCode)}
                              className="pressable trans-state text-label-sm text-light-on-primary/80 hover:text-light-on-primary underline underline-offset-2 cursor-pointer"
                            >
                              复制
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-xs pt-xs">
                        <button
                          type="button"
                          disabled={busyCouponId === c.id}
                          onClick={() => setRedeemingCouponId(null)}
                          className="pressable trans-state min-h-[38px] rounded-xs border border-light-on-primary/20 bg-card/10 hover:bg-card/20 text-light-on-primary text-label-md font-medium cursor-pointer disabled:opacity-50"
                        >
                          暂不使用
                        </button>
                        <button
                          type="button"
                          disabled={busyCouponId !== null || exitingCouponId !== null}
                          onClick={() => handleUseCouponAsync(c.id)}
                          className="pressable trans-state min-h-[38px] rounded-xs bg-live-dot hover:opacity-90 text-obsidian-dark text-label-md font-semibold inline-flex items-center justify-center gap-xs cursor-pointer disabled:opacity-60"
                        >
                          {busyCouponId === c.id && <SpinnerIcon className="text-xs" />}
                          <span>{busyCouponId === c.id ? '核销中...' : '确认完成核销'}</span>
                        </button>
                      </div>
                    </div>
                  </CollapsePanel>
                )}

                {/* Expandable Rule Details */}
                <CollapsePanel open={ruleOpen}>
                  <div className="bg-surface-subtle/80 border-t border-line-subtle px-md py-sm flex flex-col gap-xs text-label-sm text-ink-secondary">
                    <p className="leading-relaxed">{getCouponRuleCopy(c)}</p>
                    <div className="font-jetbrains text-mono-xs text-muted tabular-nums">
                      券编号：{c.id.toUpperCase()}
                    </div>
                  </div>
                </CollapsePanel>
              </article>
            );
          })
        ) : (
          <div className="anim-enter bg-card border border-line rounded-md p-lg flex flex-col items-center text-center gap-sm">
            <div className="icon-box w-10 h-10 rounded-full bg-surface-subtle border border-line text-muted flex items-center justify-center">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                confirmation_number
              </span>
            </div>
            <div className="flex flex-col gap-xs">
              <div className="text-title-sm text-ink font-semibold">
                {couponTab === 'available'
                  ? '暂无可用优惠券'
                  : couponTab === 'claimable'
                    ? '待领礼券已全部收入囊中'
                    : '暂无历史核销记录'}
              </div>
              <div className="text-label-sm text-ink-secondary">
                {couponTab === 'available'
                  ? '可前往「可领取」领券或使用口令码兑换'
                  : couponTab === 'claimable'
                    ? '可返回「可用」查看并使用已领取的礼券'
                    : '堂食或外送核销优惠券后将在此留存记录'}
              </div>
            </div>
            {couponTab === 'available' && claim.length > 0 && (
              <button
                type="button"
                onClick={() => setCouponTab('claimable')}
                className="pressable trans-state mt-xs bg-obsidian-dark hover:bg-obsidian-hover text-light-on-primary rounded-xs px-md py-xs text-label-md font-semibold cursor-pointer"
              >
                前往领取 ({claim.length})
              </button>
            )}
            {couponTab === 'claimable' && avail.length > 0 && (
              <button
                type="button"
                onClick={() => setCouponTab('available')}
                className="pressable trans-state mt-xs border border-line bg-surface-subtle hover:border-obsidian-dark text-ink rounded-xs px-md py-xs text-label-md font-semibold cursor-pointer"
              >
                查看可用礼券 ({avail.length})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
