import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Ticket, ArrowRight, Copy, Check, Wallet, Ban, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import { UserCouponRecord } from '../types/coupon';
import { getUserCouponRecords, getClaimableCoupons, claimCouponByCode } from '../utils/couponEngine';
import { copyTextToClipboard } from '../utils/clipboard';
import { useToast } from './ui/ToastContext';
import { useDomainReload } from '../utils/useDomainReload';

/**
 * CouponWalletPanel —— 食客端侧边栏「优惠券包」独立显示界面 (2026-11-20)
 *
 * 与菜品滚动区完全独立：由侧边栏「优惠券包」标签点击唤起，
 * 替换右侧整个菜品流区域渲染；正常加载 (默认分类) 下不渲染本面板。
 * 数据走 couponEngine 单点读取 (自带旧扁平快照迁移兜底，禁止直读 storage)。
 */

/** 按过期时间实时计算券是否已过期（与 UserCouponsPageView 同源判定） */
function isCouponExpired(rec: UserCouponRecord): boolean {
  const exp = rec.coupon?.expireDate;
  if (!exp) return false;
  return new Date(`${exp}T23:59:59`) < new Date();
}

type WalletTab = 'available' | 'used' | 'expired';

interface CouponWalletPanelProps {
  /** 点「去使用」/ 空态「回菜单逛逛」→ 退出券包界面回到菜品滚动区 */
  onBackToMenu: () => void;
  /** 可用券数量变化回调 (供侧边栏券包徽章刷新) */
  onCountChange?: (availableCount: number) => void;
}

const fmtExpire = (rec: UserCouponRecord): string => {
  const exp = rec.coupon?.expireDate;
  if (!exp) return '长期有效';
  return `${exp.slice(5).replace('-', '/')} 截止`;
};

const renderCouponValue = (rec: UserCouponRecord): string => {
  const c = rec.coupon;
  if (!c) return '-';
  if (c.couponType === 'discount_percent') {
    const fold = c.discountValue * 10;
    return `${Number.isInteger(fold) ? fold : fold.toFixed(1)}折`;
  }
  if (c.couponType === 'delivery_free') return '免运费';
  return `¥${c.discountValue}`;
};

const renderThreshold = (rec: UserCouponRecord): string => {
  const c = rec.coupon;
  if (!c) return '';
  if (c.couponType === 'no_threshold' || !c.minSpend) return '无门槛';
  return `满 ¥${c.minSpend} 可用`;
};

const TAB_DEFS: { key: WalletTab; label: string }[] = [
  { key: 'available', label: '可使用' },
  { key: 'used', label: '已使用' },
  { key: 'expired', label: '已过期' }
];

export const CouponWalletPanel: React.FC<CouponWalletPanelProps> = ({
  onBackToMenu,
  onCountChange
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<WalletTab>('available');
  const [userCoupons, setUserCoupons] = useState<UserCouponRecord[]>(() => getUserCouponRecords());
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [claimableCount, setClaimableCount] = useState<number>(() => getClaimableCoupons().length);

  // 商家改券 / 发新券后实时刷新（营销域广播，与 UserCouponsPageView 同源）
  useDomainReload(['marketing'], () => {
    setUserCoupons(getUserCouponRecords());
    setClaimableCount(getClaimableCoupons().length);
  });

  useEffect(() => {
    const availableN = userCoupons.filter(
      (r) => r.status === 'available' && !isCouponExpired(r)
    ).length;
    onCountChange?.(availableN);
  }, [userCoupons, onCountChange]);

  const grouped = useMemo(() => {
    const available: UserCouponRecord[] = [];
    const used: UserCouponRecord[] = [];
    const expired: UserCouponRecord[] = [];
    for (const rec of userCoupons) {
      if (rec.status === 'used') {
        used.push(rec);
      } else if (rec.status === 'expired' || isCouponExpired(rec)) {
        expired.push(rec);
      } else if (rec.status === 'revoked') {
        expired.push(rec);
      } else if (rec.status === 'available') {
        available.push(rec);
      }
    }
    return { available, used, expired };
  }, [userCoupons]);

  const listByTab: Record<WalletTab, UserCouponRecord[]> = grouped;
  const currentList = listByTab[activeTab];

  const handleCopyCode = useCallback(async (code: string) => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopiedCode(code);
      toast.info('券码已复制', code);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1600);
    } else {
      toast.info('复制失败，请手动记录券码');
    }
  }, [toast]);

  const handleOneClickClaim = useCallback(() => {
    const claimable = getClaimableCoupons();
    if (claimable.length === 0) return;
    let okCount = 0;
    for (const c of claimable) {
      const res = claimCouponByCode(c.code, {});
      if (res.success) okCount += 1;
    }
    setUserCoupons(getUserCouponRecords());
    setClaimableCount(getClaimableCoupons().length);
    if (okCount > 0) {
      toast.success('领取成功', `已将 ${okCount} 张可领券收入券包`);
    } else {
      toast.info('暂无可领取的新券');
    }
  }, [toast]);

  const isEmptyAll = userCoupons.length === 0;

  return (
    <div className="w-full min-w-0 bg-white select-none">
      {/* ===== Hero 统计条 ===== */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.18, 0.9, 0.28, 1] }}
        className="mx-2 mt-2 sm:mx-3 rounded-2xl bg-[#181818] text-white px-4 py-3.5 relative overflow-hidden shadow-sm"
      >
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
              <Wallet className="w-4.5 h-4.5 text-white" strokeWidth={1.8} />
            </div>
            <div>
              <div className="text-[13.5px] font-bold tracking-tight leading-tight">我的优惠券包</div>
              <div className="text-[10px] text-white/60 mt-0.5 tabular-nums">
                {grouped.available.length > 0 ? (
                  <>
                    <span className="font-customer-mono">{grouped.available.length}</span> 张可用 ·
                    下单结算时自动抵扣
                  </>
                ) : (
                  '暂无可用券 · 逛逛菜单或领取新券'
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-black text-[10.5px] font-bold cursor-pointer hover:bg-[#E2E2DF] transition-colors"
          >
            去使用
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        {/* 装饰性票券纹理 */}
        <div className="absolute -right-6 -bottom-8 w-28 h-28 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute right-16 -bottom-12 w-20 h-20 rounded-full bg-white/5 pointer-events-none" />
      </motion.div>

      {/* ===== 可领券提示条 ===== */}
      {claimableCount > 0 && (
        <motion.button
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.3 }}
          type="button"
          onClick={handleOneClickClaim}
          className="mx-2 mt-2 sm:mx-3 w-[calc(100%-1rem)] sm:w-[calc(100%-1.5rem)] rounded-xl border border-dashed border-[#181818]/30 bg-[#FFF8EC] px-3.5 py-2.5 flex items-center justify-between cursor-pointer hover:border-[#181818]/60 transition-colors group"
        >
          <div className="flex items-center gap-2">
            <Ticket className="w-3.5 h-3.5 text-[#B87700]" />
            <span className="text-[11px] font-semibold text-[#7A5200]">
              有 <span className="font-customer-mono tabular-nums font-bold">{claimableCount}</span> 张商家新券可领取
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#B87700] group-hover:translate-x-0.5 transition-transform">
            一键领取
            <ArrowRight className="w-3 h-3" />
          </span>
        </motion.button>
      )}

      {/* ===== Tab 切换 ===== */}
      <div className="mx-2 mt-2.5 sm:mx-3 flex items-center gap-1.5">
        {TAB_DEFS.map((t) => {
          const n = listByTab[t.key].length;
          const isActive = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isActive
                  ? 'bg-[#181818] text-white shadow-xs'
                  : 'bg-white text-[#8A9096] border border-[#E2E4E8] hover:border-[#c9cbce]'
              }`}
            >
              <span>{t.label}</span>
              <span className={`tabular-nums text-[9.5px] px-1.5 py-px rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-[#F6F6F4] text-[#A8A6A1]'}`}>
                {n}
              </span>
            </button>
          );
        })}
      </div>

      {/* ===== 券列表 / 空状态 ===== */}
      <div className="mx-2 mt-2.5 mb-3 sm:mx-3 space-y-2 pb-2">
        {isEmptyAll && activeTab === 'available' ? (
          /* 全空状态 */
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="rounded-2xl border border-[#E2E4E8] bg-white px-6 py-10 flex flex-col items-center justify-center text-center gap-3"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#F6F6F4] flex items-center justify-center text-[#71767b]">
              <Ticket className="w-7 h-7" strokeWidth={1.6} />
            </div>
            <div>
              <div className="text-[13px] font-bold text-black">券包还是空的</div>
              <p className="text-[11px] text-[#71767b] mt-1 leading-relaxed">
                领取商家优惠券后，结算时选择即可立减
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToMenu}
              className="mt-1 px-4 py-2 bg-black text-white text-[11px] font-semibold rounded-xl hover:bg-[#37352F] transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              回菜单逛逛
              <ArrowRight className="w-3 h-3" />
            </button>
          </motion.div>
        ) : currentList.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="rounded-2xl border border-dashed border-[#E2E4E8] bg-white px-6 py-9 flex flex-col items-center justify-center text-center gap-2"
          >
            <RefreshCw className="w-5 h-5 text-[#D3D1CB]" />
            <div className="text-[11.5px] text-[#A8A6A1]">
              {activeTab === 'used' ? '还没有使用过的券' : activeTab === 'expired' ? '没有过期或作废的券' : '暂无可用券'}
            </div>
          </motion.div>
        ) : (
          currentList.map((rec, idx) => {
            const c = rec.coupon;
            const isAvailable = activeTab === 'available';
            const isRevoked = rec.status === 'revoked';
            const isUsed = rec.status === 'used';
            return (
              <motion.div
                key={rec.userCouponId}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.04, 0.3), duration: 0.32, ease: [0.18, 0.9, 0.28, 1] }}
                className={`relative flex rounded-2xl overflow-hidden border transition-colors ${
                  isAvailable
                    ? 'border-[#E2E4E8] bg-white shadow-2xs'
                    : 'border-[#ECEEF1] bg-[#FCFCFB]/80'
                }`}
              >
                {/* 左侧票根面额区 */}
                <div
                  className={`w-[92px] shrink-0 flex flex-col items-center justify-center gap-0.5 relative ${
                    isAvailable ? 'bg-[#181818] text-white' : 'bg-[#E2E2DF] text-[#A8A6A1]'
                  }`}
                >
                  {c?.badgeText && isAvailable && (
                    <span className="absolute top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-px rounded-full bg-white/15 border border-white/20 text-[8px] font-bold text-white whitespace-nowrap">
                      {c.badgeText}
                    </span>
                  )}
                  <span className={`font-customer-mono font-bold tabular-nums leading-none ${isAvailable ? 'text-[20px] mt-2' : 'text-[18px]'}`}>
                    {renderCouponValue(rec)}
                  </span>
                  <span className={`text-[9px] leading-tight ${isAvailable ? 'text-white/70' : 'text-[#A8A6A1]'}`}>
                    {renderThreshold(rec)}
                  </span>
                </div>

                {/* 打孔虚线分隔 */}
                <div className="relative w-px">
                  <div className={`absolute inset-y-0 left-0 border-l border-dashed ${isAvailable ? 'border-white/25' : 'border-[#D3D1CB]'}`} />
                  <span className={`absolute -top-1.5 -left-[7px] w-3.5 h-3.5 rounded-full ${isAvailable ? 'bg-white' : 'bg-[#F6F6F4]'}`} />
                  <span className={`absolute -bottom-1.5 -left-[7px] w-3.5 h-3.5 rounded-full ${isAvailable ? 'bg-white' : 'bg-[#F6F6F4]'}`} />
                </div>

                {/* 右侧信息区 */}
                <div className="flex-1 min-w-0 px-3 py-2.5 flex flex-col justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className={`text-[12px] font-bold truncate ${isAvailable ? 'text-black' : 'text-[#A8A6A1]'}`}>
                      {c?.title || '优惠券'}
                    </div>
                    <div className={`text-[9.5px] mt-0.5 truncate ${isAvailable ? 'text-[#71767b]' : 'text-[#A8A6A1]'}`}>
                      {c?.subtitle || '黑曜石流动餐车通用'}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className={`font-customer-mono text-[9px] tabular-nums ${isAvailable ? 'text-[#A8A6A1]' : 'text-[#D3D1CB]'}`}>
                        {fmtExpire(rec)}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(c?.code || '')}
                        title="点击复制券码"
                        className={`font-customer-mono mt-0.5 inline-flex items-center gap-1 text-[9px] tabular-nums cursor-pointer transition-colors ${
                          isAvailable ? 'text-[#71767b] hover:text-black' : 'text-[#D3D1CB] cursor-default'
                        }`}
                      >
                        {copiedCode === c?.code ? (
                          <><Check className="w-2.5 h-2.5 text-[#2b593f]" /> 已复制</>
                        ) : (
                          <><Copy className="w-2.5 h-2.5" /> {c?.code || '----'}</>
                        )}
                      </button>
                    </div>
                    {isAvailable ? (
                      <button
                        type="button"
                        onClick={onBackToMenu}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-black text-white text-[10px] font-bold cursor-pointer hover:bg-[#37352F] transition-colors inline-flex items-center gap-1"
                      >
                        去使用
                        <ArrowRight className="w-2.5 h-2.5" />
                      </button>
                    ) : (
                      <span className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E2DF] text-[#A8A6A1] text-[9.5px] font-bold">
                        {isUsed ? (
                          <>已核销</>
                        ) : isRevoked ? (
                          <><Ban className="w-2.5 h-2.5" /> 已作废</>
                        ) : (
                          <>已过期</>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      {/* ===== 底部规则说明 ===== */}
      <div className="mx-2 mb-4 sm:mx-3 rounded-xl bg-[#FCFCFB] border border-[#ECEEF1] px-3.5 py-3">
        <div className="text-[10px] font-bold text-[#71767b] mb-1.5">用券说明</div>
        <ul className="text-[9.5px] text-[#A8A6A1] leading-relaxed space-y-1 tabular-nums">
          <li>· 结算页选择优惠券后自动抵扣，每单限用一张</li>
          <li>· 券码可在扫码核销时出示，或由店员手动输入核销</li>
          <li>· 过期券与作废券不可恢复，请留意券面有效期</li>
        </ul>
      </div>
    </div>
  );
};
