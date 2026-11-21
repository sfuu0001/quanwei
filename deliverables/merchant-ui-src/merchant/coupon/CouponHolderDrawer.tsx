/**
 * 持券人抽屉 —— 某张券发给了谁、谁核销了、可单条件作废/恢复/删除
 *
 * 背景：UserCouponRecord 2026-11-19 才补 memberId 维度。此前商家只知道「发了 N 张」，
 * 无法定位到人。本抽屉是「指定客户券操作」的唯一入口。
 */
import React, { useMemo, useState } from 'react';
import { X, Users, Search, Ban, RotateCcw, Trash2, AlertTriangle } from 'lucide-react';
import type { CouponItem, UserCouponRecord, UserCouponStatus } from '../../../types/coupon';
import {
  queryUserCouponsByCoupon,
  revokeUserCoupon,
  restoreUserCoupon,
  deleteUserCoupon
} from '../../../utils/couponEngine';
import { useDomainReload } from '../../../utils/useDomainReload';
import { maskName, maskPhone } from '../../../utils/couponAudience';

interface Props {
  coupon: CouponItem;
  onClose: () => void;
  showToast?: (msg: string) => void;
}

const STATUS_META: Record<UserCouponStatus, { label: string; cls: string }> = {
  available: { label: '可用', cls: 'bg-signal-live-surface text-signal-live-text border-signal-live-border' },
  used: { label: '已核销', cls: 'bg-signal-sky-surface text-signal-sky-strong border-signal-sky-border' },
  expired: { label: '已过期', cls: 'bg-page-bg text-text-muted border-border-main' },
  revoked: { label: '已失效', cls: 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border' }
};

const SOURCE_LABEL: Record<string, string> = {
  claim: '自助领取',
  dispatch: '商家派发',
  auto_new_user: '新人自动',
  auto_order: '下单自动',
  migrated: '历史迁移'
};

const REVOKE_REASONS = ['误发冲正', '活动调整', '风控拦截', '客户申请', '其他'];

export const CouponHolderDrawer: React.FC<Props> = ({ coupon, onClose, showToast }) => {
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState<UserCouponStatus | 'all'>('all');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [revoking, setRevoking] = useState<{ id: string; name: string } | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeNote, setRevokeNote] = useState('');

  // 实时联动：商家/顾客任一端变更 → 重读（v11 依赖 useDomainReload 的 storage 落盘 + 回调）
  useDomainReload(['marketing'], () => setVersion((v) => v + 1));

  const { rows, total, unlabeled } = useMemo(
    () => queryUserCouponsByCoupon(coupon.id, { status, keyword, page, pageSize: 50 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [coupon.id, status, keyword, page, version]
  );

  const operator = '当前店长';
  const toast = (m: string) => showToast?.(m);

  const act = (kind: 'restore' | 'delete', row: UserCouponRecord) => {
    if (kind === 'restore') {
      const r = restoreUserCoupon(row.userCouponId, operator);
      toast(r.message);
    } else {
      if (row.status === 'used') { toast('已核销的券不可删除'); return; }
      const r = deleteUserCoupon(row.userCouponId, operator);
      toast(r.message);
    }
    setVersion((v) => v + 1);
  };

  const submitRevoke = () => {
    if (!revoking) return;
    const reason = `${revokeReason || '未选择'}${revokeNote.trim() ? ` · ${revokeNote.trim()}` : ''}`;
    const r = revokeUserCoupon(revoking.id, reason, operator);
    toast(r.message);
    setRevoking(null);
    setRevokeReason('');
    setRevokeNote('');
    setVersion((v) => v + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-card-bg w-full max-w-[760px] max-h-[88vh] rounded-console border border-border-main shadow-console-2 overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <h3 className="font-headline-sm font-bold text-white truncate">持券人 · {coupon.title}</h3>
            <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-white/10 text-white/80 font-code-sm shrink-0">{coupon.code}</span>
          </div>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-space-md py-space-sm border-b border-border-main flex items-center gap-space-sm flex-wrap shrink-0">
          <div className="flex items-center gap-1">
            {(['all', 'available', 'used', 'revoked', 'expired'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => { setStatus(s); setPage(1); }}
                className={`h-7 px-2 rounded-console font-label-micro font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                  status === s
                    ? 'bg-dark-container text-white border-dark-container'
                    : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                }`}
              >
                {s === 'all' ? '全部' : STATUS_META[s].label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={keyword}
              onChange={(e) => { setKeyword(e.target.value); setPage(1); }}
              placeholder="搜索姓名 / 手机号"
              className="w-full h-8 pl-7 pr-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container"
            />
          </div>
          <span className="font-label-micro text-text-muted shrink-0">
            共 <b className="font-code-sm text-text-prominent">{total}</b> 人
            {unlabeled > 0 && <span className="ml-1 text-signal-amber-strong">（含 {unlabeled} 条未标注持券人）</span>}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">
          {rows.length === 0 ? (
            <div className="py-16 text-center font-label-sm text-text-muted">
              暂无持券记录 —— 通过「定向派券」或顾客自助领取后出现在这里
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-page-bg sticky top-0">
                <tr className="font-label-micro uppercase tracking-wider text-text-muted">
                  <th className="text-left p-2">持券人</th>
                  <th className="text-left p-2">手机</th>
                  <th className="text-left p-2">状态</th>
                  <th className="text-left p-2">领取时间</th>
                  <th className="text-left p-2">来源</th>
                  <th className="text-right p-2">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main">
                {rows.map((r) => {
                  const meta = STATUS_META[r.status] || STATUS_META.available;
                  return (
                    <tr key={r.userCouponId} className="font-label-sm hover:bg-page-bg/60">
                      <td className="p-2 text-text-prominent font-bold">{maskName(r.memberName)}</td>
                      <td className="p-2 font-code-sm text-text-secondary">{maskPhone(r.memberPhone)}</td>
                      <td className="p-2">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-console font-label-micro font-bold uppercase tracking-wider border ${meta.cls}`}>
                          {r.status === 'available' && <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-signal-live" />}
                          {meta.label}
                        </span>
                      </td>
                      <td className="p-2 text-text-muted whitespace-nowrap">{r.acquiredAt}</td>
                      <td className="p-2 text-text-secondary">{SOURCE_LABEL[r.source || ''] || '—'}</td>
                      <td className="p-2">
                        <div className="flex items-center justify-end gap-1">
                          {r.status === 'available' && (
                            <button
                              type="button"
                              onClick={() => setRevoking({ id: r.userCouponId, name: r.memberName || '该顾客' })}
                              className="h-7 px-2 rounded-console border border-border-main bg-card-bg text-signal-critical-strong hover:bg-signal-critical-surface font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />作废
                            </button>
                          )}
                          {r.status === 'revoked' && (
                            <button
                              type="button"
                              onClick={() => act('restore', r)}
                              className="h-7 px-2 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />恢复
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={r.status === 'used'}
                            onClick={() => act('delete', r)}
                            title={r.status === 'used' ? '已核销不可删除' : '删除（进回收站）'}
                            className={`w-7 h-7 inline-flex items-center justify-center rounded-console border border-border-main ${
                              r.status === 'used'
                                ? 'text-text-light-mono cursor-not-allowed bg-page-bg'
                                : 'text-text-muted hover:text-signal-critical-strong hover:bg-signal-critical-surface cursor-pointer'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-page-bg border-t border-border-main px-space-md py-space-sm flex items-center justify-between shrink-0">
          <span className="font-label-micro text-text-muted">
            第 {page} 页 · 每页 50 条 · 作废/删除均留痕可审计
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2.5 rounded-console border border-border-main bg-card-bg text-text-secondary font-label-micro font-bold uppercase disabled:opacity-40 cursor-pointer"
            >
              上一页
            </button>
            <button
              type="button"
              disabled={page * 50 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="h-7 px-2.5 rounded-console border border-border-main bg-card-bg text-text-secondary font-label-micro font-bold uppercase disabled:opacity-40 cursor-pointer"
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      {revoking && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-card-bg w-full max-w-sm rounded-console border border-border-main shadow-console-2 overflow-hidden">
            <div className="bg-dark-container px-space-md py-space-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-accent-orange" />
              <span className="font-headline-sm font-bold text-white">作废 {maskName(revoking.name)} 的券</span>
            </div>
            <div className="p-space-md space-y-space-sm">
              <p className="font-label-sm text-text-body">作废后该顾客券包显示「已失效」，不可用于结算；可随时恢复。</p>
              <div>
                <label className="block font-label-micro uppercase tracking-wider text-text-muted mb-1">作废原因 *</label>
                <div className="flex flex-wrap gap-1.5">
                  {REVOKE_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRevokeReason(r)}
                      className={`h-7 px-2 rounded-console border font-label-micro font-bold cursor-pointer transition-colors ${
                        revokeReason === r
                          ? 'bg-dark-container text-white border-dark-container'
                          : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <input
                value={revokeNote}
                onChange={(e) => setRevokeNote(e.target.value)}
                placeholder="补充说明（可选）"
                className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent focus:outline-none focus:border-dark-container"
              />
            </div>
            <div className="bg-page-bg border-t border-border-main px-space-md py-space-sm flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setRevoking(null); setRevokeReason(''); setRevokeNote(''); }}
                className="h-8 px-3 rounded-console border border-border-main bg-card-bg text-text-secondary font-label-micro font-bold uppercase tracking-wider cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!revokeReason}
                onClick={submitRevoke}
                className="h-8 px-3 rounded-console bg-signal-critical-strong text-white font-label-micro font-bold uppercase tracking-wider disabled:opacity-40 cursor-pointer"
              >
                确认作废
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
