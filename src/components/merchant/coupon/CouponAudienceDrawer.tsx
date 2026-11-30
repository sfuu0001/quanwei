/**
 * 定向圈人抽屉 —— 条件组合 → 实时命中名单 → 分批发券
 *
 * 2026-11-19 新增。原派券只有 4 个写死客群；本抽屉保留它们作为快捷条件，
 * 并支持等级/消费/频次/注册时间/最近到访/标签/手机尾号/持券情况组合筛选。
 */
import React, { useMemo, useState } from 'react';
import { X, Users, Send, CheckCircle2, AlertTriangle, UserPlus } from 'lucide-react';
import type { MemberRecord, MemberTier } from '../../../types';
import type { CouponItem } from '../../../types/coupon';
import {
  AUDIENCE_PRESETS,
  type AudienceCondition,
  filterMembers,
  getAllMembers,
  maskName,
  maskPhone,
  dispatchCouponToMembers
} from '../../../utils/couponAudience';
import { getUserCouponRecords } from '../../../utils/couponEngine';

interface Props {
  coupons: CouponItem[];
  onClose: () => void;
  showToast?: (msg: string) => void;
  initialCouponId?: string;
  /** 【P1-b】当前操作餐车：派券按车取会员、校验券适用车、打 truckId */
  truckId?: string;
  /** 【P1-b】权威视角只读：禁用派券 */
  readOnly?: boolean;
}

const TIERS: Array<{ id: MemberTier; label: string }> = [
  { id: 'regular', label: '普通' },
  { id: 'silver', label: '白银' },
  { id: 'gold', label: '黄金' },
  { id: 'diamond', label: '钻石' }
];

export const CouponAudienceDrawer: React.FC<Props> = ({ coupons, onClose, showToast, initialCouponId, truckId, readOnly = false }) => {
  /* 【P1-b】按当前车读取会员档案（分车键），权威视角无 truckId 时不派券 */
  const members = useMemo(() => getAllMembers(truckId), [truckId]);
  const userCoupons = useMemo(() => getUserCouponRecords(), []);
  const allTags = useMemo(() => {
    const set = new Set<string>();
    members.forEach((m) => (m.tags || []).forEach((t) => set.add(t)));
    return Array.from(set).slice(0, 12);
  }, [members]);

  const [cond, setCond] = useState<AudienceCondition>({});
  const [couponId, setCouponId] = useState(initialCouponId || coupons[0]?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<ReturnType<typeof dispatchCouponToMembers> | null>(null);

  const matched: MemberRecord[] = useMemo(
    () => filterMembers(cond, members, userCoupons),
    [cond, members, userCoupons]
  );

  const toggleTier = (t: MemberTier) => {
    setCond((c) => {
      const cur = c.tiers || [];
      const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
      return { ...c, tiers: next };
    });
  };
  const toggleTag = (t: string) => {
    setCond((c) => {
      const cur = c.tags || [];
      const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
      return { ...c, tags: next };
    });
  };

  const applyPreset = (id: string) => {
    const p = AUDIENCE_PRESETS.find((x) => x.id === id);
    if (p) setCond(p.condition);
  };

  const doDispatch = () => {
    /* 【P1-b】权威视角只读 + 必须有明确操作车，杜绝无车归属派券 */
    if (readOnly) { showToast?.('权威视角为只读聚合，请切换到具体餐车后派券'); return; }
    if (!truckId) { showToast?.('无法确定当前餐车，派券已取消'); return; }
    if (!couponId) { showToast?.('请选择要发放的券'); return; }
    if (matched.length === 0) { showToast?.('当前条件未命中任何会员'); return; }
    const res = dispatchCouponToMembers(couponId, matched.map((m) => m.id), {
      quantity, message, operator: '当前店长', truckId
    });
    setResult(res);
    showToast?.(`发放完成：成功 ${res.success} 人，跳过 ${res.skipped}，失败 ${res.failed}`);
  };

  const selectedCoupon = coupons.find((c) => c.id === couponId);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-card-bg w-full max-w-[900px] max-h-[90vh] rounded-console border border-border-main shadow-console-2 overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <UserPlus className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <h3 className="font-headline-sm font-bold text-white">定向圈人发券</h3>
            <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-white/10 text-white/80 font-code-sm">AUDIENCE</span>
          </div>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white cursor-pointer transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          {/* 左：条件构建器 */}
          <div className="lg:w-[320px] shrink-0 border-r border-border-main p-space-md space-y-space-sm overflow-y-auto">
            <div>
              <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5">快捷客群</div>
              <div className="flex flex-wrap gap-1">
                {AUDIENCE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    title={p.desc}
                    className="h-7 px-2 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5">会员等级</div>
              <div className="flex flex-wrap gap-1">
                {TIERS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTier(t.id)}
                    className={`h-7 px-2 rounded-console border font-label-micro font-bold cursor-pointer ${
                      (cond.tiers || []).includes(t.id)
                        ? 'bg-dark-container text-white border-dark-container'
                        : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-label-micro uppercase tracking-wider text-text-muted mb-1">累计消费 ≥</label>
                <input
                  type="number" min="0" value={cond.totalSpentMin ?? ''}
                  onChange={(e) => setCond((c) => ({ ...c, totalSpentMin: e.target.value === '' ? undefined : Number(e.target.value) }))}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>
              <div>
                <label className="block font-label-micro uppercase tracking-wider text-text-muted mb-1">消费频次 ≥</label>
                <input
                  type="number" min="0" value={cond.orderCountMin ?? ''}
                  onChange={(e) => setCond((c) => ({ ...c, orderCountMin: e.target.value === '' ? undefined : Number(e.target.value) }))}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>
            </div>

            <div>
              <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5">最近到访</div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setCond((c) => ({ ...c, lastVisitWithinDays: 7, lastVisitBeyondDays: undefined }))}
                  className={`h-7 px-2 rounded-console border font-label-micro font-bold cursor-pointer ${
                    cond.lastVisitWithinDays === 7 ? 'bg-dark-container text-white border-dark-container' : 'bg-card-bg text-text-secondary border-border-main'
                  }`}
                >
                  7 天内来过
                </button>
                <button
                  type="button"
                  onClick={() => setCond((c) => ({ ...c, lastVisitBeyondDays: 30, lastVisitWithinDays: undefined }))}
                  className={`h-7 px-2 rounded-console border font-label-micro font-bold cursor-pointer ${
                    cond.lastVisitBeyondDays === 30 ? 'bg-dark-container text-white border-dark-container' : 'bg-card-bg text-text-secondary border-border-main'
                  }`}
                >
                  超 30 天未访
                </button>
                <button
                  type="button"
                  onClick={() => setCond((c) => ({ ...c, lastVisitWithinDays: undefined, lastVisitBeyondDays: undefined }))}
                  className="h-7 px-2 rounded-console border border-border-main bg-card-bg text-text-muted font-label-micro font-bold cursor-pointer"
                >
                  不限
                </button>
              </div>
            </div>

            {allTags.length > 0 && (
              <div>
                <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5">标签</div>
                <div className="flex flex-wrap gap-1">
                  {allTags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTag(t)}
                      className={`h-7 px-2 rounded-console border font-label-micro cursor-pointer truncate max-w-[140px] ${
                        (cond.tags || []).includes(t)
                          ? 'bg-dark-container text-white border-dark-container font-bold'
                          : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-label-micro uppercase tracking-wider text-text-muted mb-1">手机尾号</label>
                <input
                  value={cond.phoneSuffix ?? ''}
                  onChange={(e) => setCond((c) => ({ ...c, phoneSuffix: e.target.value || undefined }))}
                  placeholder="4 位"
                  maxLength={4}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-1.5 h-8 font-label-micro text-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!cond.notHoldingCouponId}
                    onChange={(e) => setCond((c) => ({ ...c, notHoldingCouponId: e.target.checked ? couponId : undefined }))}
                    className="w-3.5 h-3.5 accent-dark-container"
                  />
                  未持有本券
                </label>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCond({})}
              className="w-full h-8 rounded-console border border-border-main bg-card-bg text-text-muted hover:text-text-prominent hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer"
            >
              重置全部条件
            </button>
          </div>

          {/* 右：命中名单 */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-text-muted" />
                <span className="font-label-sm text-text-secondary">命中</span>
                <span className="font-headline-sm font-bold text-text-prominent tabular-nums">{matched.length}</span>
                <span className="font-label-micro text-text-muted">人</span>
                {members.length === 0 && <span className="font-label-micro text-signal-amber-strong">会员档案为空</span>}
              </div>
              <span className="font-label-micro text-text-muted">名单已脱敏（姓名/手机）</span>
            </div>

            <div className="flex-1 overflow-y-auto">
              {matched.length === 0 ? (
                <div className="py-16 text-center font-label-sm text-text-muted">当前条件未命中会员</div>
              ) : (
                <table className="w-full">
                  <thead className="bg-page-bg sticky top-0">
                    <tr className="font-label-micro uppercase tracking-wider text-text-muted">
                      <th className="text-left p-2">会员</th>
                      <th className="text-left p-2">等级</th>
                      <th className="text-right p-2">累计消费</th>
                      <th className="text-right p-2">频次</th>
                      <th className="text-left p-2">最近到访</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-main">
                    {matched.slice(0, 150).map((m) => (
                      <tr key={m.id} className="font-label-sm hover:bg-page-bg/60">
                        <td className="p-2">
                          <div className="text-text-prominent font-bold">{maskName(m.name)}</div>
                          <div className="font-code-sm text-text-muted">{maskPhone(m.phone)}</div>
                        </td>
                        <td className="p-2">
                          <span className="px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main font-label-micro font-bold text-text-secondary">
                            {m.tierName || m.tier}
                          </span>
                        </td>
                        <td className="p-2 text-right font-code-sm text-text-prominent">¥{m.totalSpent.toFixed(0)}</td>
                        <td className="p-2 text-right font-code-sm text-text-secondary">{m.orderCount}</td>
                        <td className="p-2 text-text-muted">{m.lastVisit || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {matched.length > 150 && (
                <p className="p-2 text-center font-label-micro text-text-light-mono">仅展示前 150 人，发放时按全部 {matched.length} 人执行</p>
              )}
            </div>

            {/* 底部：发券 */}
            <div className="border-t border-border-main bg-page-bg px-space-md py-space-sm shrink-0 space-y-space-sm">
              {result ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-label-sm">
                    <CheckCircle2 className="w-4 h-4 text-signal-live" />
                    <span className="text-text-prominent font-bold">发放完成</span>
                    <span className="text-signal-live-text">成功 {result.success} 人</span>
                    <span className="text-signal-amber-strong">跳过 {result.skipped} 人</span>
                    <span className="text-signal-critical-strong">失败 {result.failed} 人</span>
                  </div>
                  {result.details.filter((d) => d.status !== 'ok').slice(0, 3).map((d, i) => (
                    <p key={i} className="font-label-micro text-text-muted flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-signal-amber" />
                      {maskName(d.memberName)} · {d.reason}
                    </p>
                  ))}
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="h-8 px-2.5 rounded-console border border-border-main bg-card-bg text-text-secondary font-label-micro font-bold uppercase cursor-pointer"
                  >
                    继续圈人
                  </button>
                </div>
              ) : (
                <div className="flex items-end gap-space-sm flex-wrap">
                  <div className="flex-1 min-w-[180px]">
                    <label className="block font-label-micro uppercase tracking-wider text-text-muted mb-1">发放券模板</label>
                    <select
                      value={couponId}
                      onChange={(e) => setCouponId(e.target.value)}
                      className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent focus:outline-none focus:border-dark-container cursor-pointer"
                    >
                      {coupons.map((c) => (
                        <option key={c.id} value={c.id}>{c.code} · {c.title}（剩 {c.totalQuantity > 0 ? Math.max(0, c.totalQuantity - c.issuedCount) : '不限'}）</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-label-micro uppercase tracking-wider text-text-muted mb-1">每人张数</label>
                    <select
                      value={quantity}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                      className="h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent cursor-pointer"
                    >
                      {[1, 2, 3].map((n) => <option key={n} value={n}>{n} 张</option>)}
                    </select>
                  </div>
                  <div className="flex-1 min-w-[160px]">
                    <label className="block font-label-micro uppercase tracking-wider text-text-muted mb-1">赠送文案</label>
                    <input
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={selectedCoupon?.dispatchMessage || '感谢支持，赠您一张券'}
                      className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={matched.length === 0 || !couponId}
                    onClick={doDispatch}
                    className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    发放给 {matched.length} 人 × {quantity} 张
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
