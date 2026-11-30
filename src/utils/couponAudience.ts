/**
 * 定向圈人（Audience Targeting）—— 2026-11-19 新增
 *
 * 背景：原派券只有 4 个写死客群，无法按「钻石 + 累计消费 ≥500 + 60 天未访」这类组合圈人。
 * 本模块只做两件事：① 按条件筛会员；② 把券派给指定会员（写持券人 + 更新计数 + 留痕）。
 *
 * 数据源：obsidian_members_crm（MemberRecord）、obsidian_user_coupons、obsidian_merchant_coupons
 * 设计约束：所有写入必须广播 marketing 域，保证商家多标签/跨设备免刷新。
 */
import type { MemberRecord, MemberTier } from '../types';
import type { CouponItem, UserCouponRecord } from '../types/coupon';
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';
import {
  getMerchantCoupons,
  getUserCouponRecords,
  saveUserCouponRecords,
  validateCouponForTruck,
  MERCHANT_COUPONS_KEY,
  COUPON_OP_LOG_KEY
} from './couponEngine';
/* 【P0 数据减假】去掉 INITIAL_MEMBERS 回退：无会员档案时返回 []，
   不再把 4 条脱敏假手机会员当成真人参与派券。 */

export interface AudienceCondition {
  tiers?: MemberTier[];
  totalSpentMin?: number;
  totalSpentMax?: number;
  orderCountMin?: number;
  orderCountMax?: number;
  registeredFrom?: string; // YYYY-MM-DD
  registeredTo?: string;
  lastVisitWithinDays?: number; // 与 lastVisitBeyondDays 二选一
  lastVisitBeyondDays?: number;
  tags?: string[];
  balanceMin?: number;
  notHoldingCouponId?: string; // 未持有该券
  holdingMinCount?: number; // 持券 ≥ N 张
  phoneSuffix?: string;
}

export const AUDIENCE_PRESETS: Array<{ id: string; label: string; desc: string; condition: AudienceCondition }> = [
  { id: 'all', label: '全部会员', desc: '会员档案全量', condition: {} },
  { id: 'new_customers', label: '新客（7 天内注册）', desc: '注册时间近 7 天', condition: { registeredFrom: daysAgo(7) } },
  { id: 'vip_black', label: '高等级会员', desc: '钻石 / 黄金', condition: { tiers: ['diamond', 'gold'] } },
  { id: 'dormant_customers', label: '沉睡客户', desc: '超 30 天未到访', condition: { lastVisitBeyondDays: 30 } }
];

/** 解析 lastVisit 文案（今天 / 昨天 / N天前）→ 距今天数；无法解析返回 null */
export function parseLastVisitDays(lastVisit?: string): number | null {
  const s = String(lastVisit || '').trim();
  if (!s) return null;
  if (s.startsWith('今天') || s.startsWith('刚刚')) return 0;
  if (s.startsWith('昨天')) return 1;
  const m = s.match(/(\d+)\s*天前/);
  if (m) return Number(m[1]);
  return null;
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

/** 【P1-b】按车读取会员档案：有 truckId 读分车键，无则读裸键（兼容）。
 *  P0 已去 INITIAL_MEMBERS 回退，无数据返回 []。 */
export function getAllMembers(truckId?: string): MemberRecord[] {
  const key = truckId ? `obsidian_members_crm::${truckId}` : 'obsidian_members_crm';
  const list = safeGetStorage<MemberRecord[]>(key, []);
  return Array.isArray(list) ? list : [];
}

/** 按条件筛选会员（条件全为空 = 全量） */
export function filterMembers(
  cond: AudienceCondition,
  members: MemberRecord[] = getAllMembers(),
  userCoupons: UserCouponRecord[] = getUserCouponRecords()
): MemberRecord[] {
  return members.filter((m) => {
    if (cond.tiers && cond.tiers.length > 0 && !cond.tiers.includes(m.tier)) return false;
    if (cond.totalSpentMin != null && m.totalSpent < cond.totalSpentMin) return false;
    if (cond.totalSpentMax != null && m.totalSpent > cond.totalSpentMax) return false;
    if (cond.orderCountMin != null && m.orderCount < cond.orderCountMin) return false;
    if (cond.orderCountMax != null && m.orderCount > cond.orderCountMax) return false;
    if (cond.registeredFrom && String(m.registeredAt || '') < cond.registeredFrom) return false;
    if (cond.registeredTo && String(m.registeredAt || '') > cond.registeredTo) return false;
    if (cond.lastVisitWithinDays != null) {
      const d = parseLastVisitDays(m.lastVisit);
      if (d == null || d > cond.lastVisitWithinDays) return false;
    }
    if (cond.lastVisitBeyondDays != null) {
      const d = parseLastVisitDays(m.lastVisit);
      if (d == null || d < cond.lastVisitBeyondDays) return false;
    }
    if (cond.tags && cond.tags.length > 0) {
      const mt = m.tags || [];
      if (!cond.tags.some((t) => mt.includes(t))) return false;
    }
    if (cond.balanceMin != null && m.balance < cond.balanceMin) return false;
    if (cond.phoneSuffix) {
      const digits = String(m.phone || '').replace(/\D/g, '');
      if (!digits.endsWith(cond.phoneSuffix)) return false;
    }
    if (cond.notHoldingCouponId) {
      const holds = userCoupons.some(
        (r) => r.memberId === m.id && r.couponId === cond.notHoldingCouponId && r.status === 'available'
      );
      if (holds) return false;
    }
    if (cond.holdingMinCount != null) {
      const cnt = userCoupons.filter((r) => r.memberId === m.id && r.status === 'available').length;
      if (cnt < cond.holdingMinCount) return false;
    }
    return true;
  });
}

/** 姓名脱敏：林逸凡 → 林*凡；两字 → 林* */
export function maskName(name?: string): string {
  const n = String(name || '').trim();
  if (!n) return '未标注';
  if (n.length <= 1) return n;
  if (n.length === 2) return `${n[0]}*`;
  return `${n[0]}${'*'.repeat(Math.max(1, n.length - 2))}${n[n.length - 1]}`;
}

/** 手机脱敏：13812348821 → 138****8821 */
export function maskPhone(phone?: string): string {
  const p = String(phone || '');
  if (p.length < 7) return p || '—';
  return `${p.slice(0, 3)}****${p.slice(-4)}`;
}

export interface DispatchResult {
  success: number;
  skipped: number;
  failed: number;
  details: Array<{ memberId: string; memberName: string; status: 'ok' | 'skipped' | 'failed'; reason?: string }>;
}

/**
 * 把券派发给指定会员
 * - 每张券按 perUserLimit 去重（已达上限则跳过）
 * - 库存不足停止并记失败
 * - 写入持券人记录（memberId/Name/Phone + source='dispatch'）
 * - 更新券 issuedCount、写操作日志、广播 marketing
 */
export function dispatchCouponToMembers(
  couponId: string,
  memberIds: string[],
  opts: { quantity?: number; message?: string; operator?: string; truckId?: string }
): DispatchResult {
  const quantity = Math.max(1, Math.floor(opts.quantity || 1));
  const merchantCoupons = getMerchantCoupons();
  const coupon = merchantCoupons.find((c) => c.id === couponId);
  const result: DispatchResult = { success: 0, skipped: 0, failed: 0, details: [] };
  if (!coupon) {
    return { success: 0, skipped: 0, failed: memberIds.length, details: memberIds.map((id) => ({ memberId: id, memberName: '', status: 'failed', reason: '券模板不存在' })) };
  }
  /* 【P1-b】车隔离：券必须适用于当前车，否则整批拒绝（防止专属券派给非适用车） */
  if (opts.truckId) {
    const check = validateCouponForTruck(coupon, opts.truckId);
    if (!check.isApplicable) {
      return {
        success: 0, skipped: 0, failed: memberIds.length,
        details: memberIds.map((id) => ({ memberId: id, memberName: '', status: 'failed' as const, reason: check.reason || '券不适用于当前餐车' }))
      };
    }
  }

  /* 【P1-b】按车读取会员档案（分车键），杜绝跨车派券与裸键假数据 */
  const members = getAllMembers(opts.truckId);
  const memberMap = new Map(members.map((m) => [m.id, m]));
  let records = getUserCouponRecords();
  let issued = coupon.issuedCount || 0;
  const perLimit = coupon.perUserLimit || 3;
  const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });
  const newRecords: UserCouponRecord[] = [];

  for (const memberId of memberIds) {
    const member = memberMap.get(memberId);
    if (!member) {
      result.failed += 1;
      result.details.push({ memberId, memberName: '', status: 'failed', reason: '会员不存在' });
      continue;
    }
    const holding = records.filter(
      (r) => r.memberId === memberId && r.couponId === couponId && r.status === 'available'
    ).length;
    if (holding + quantity > perLimit) {
      result.skipped += 1;
      result.details.push({ memberId, memberName: member.name, status: 'skipped', reason: `已达限领（已持 ${holding} 张 / 上限 ${perLimit}）` });
      continue;
    }
    if (coupon.totalQuantity > 0 && issued + quantity > coupon.totalQuantity) {
      result.failed += 1;
      result.details.push({ memberId, memberName: member.name, status: 'failed', reason: '库存不足' });
      continue;
    }
    for (let i = 0; i < quantity; i++) {
      newRecords.push({
        userCouponId: `uc-dispatch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        couponId: coupon.id,
        coupon: { ...coupon, dispatchMessage: opts.message || coupon.dispatchMessage },
        status: 'available',
        acquiredAt: nowStr,
        memberId: member.id,
        memberName: member.name,
        memberPhone: member.phone,
        /* 【P1-b】券归属车：用于按车统计/作废追责 */
        truckId: opts.truckId,
        source: 'dispatch'
      });
    }
    issued += quantity;
    result.success += 1;
    result.details.push({ memberId, memberName: member.name, status: 'ok' });
  }

  if (newRecords.length > 0) {
    records = [...newRecords, ...records];
    saveUserCouponRecords(records);

    const updatedCoupons = merchantCoupons.map((c) => (c.id === couponId ? { ...c, issuedCount: issued } : c));
    safeSetStorage(MERCHANT_COUPONS_KEY, updatedCoupons);

    // 派发日志（条件快照由调用方补写，这里记录券与结果）
    try {
      const logs = safeGetStorage<any[]>(COUPON_OP_LOG_KEY, []);
      const list = Array.isArray(logs) ? logs : [];
      safeSetStorage(COUPON_OP_LOG_KEY, [
        {
          id: `clog-dispatch-${Date.now()}`,
          at: Date.now(),
          action: 'dispatch',
          couponId: coupon.id,
          couponCode: coupon.code,
          userCouponId: '',
          reason: `派发 ${result.success} 人 × ${quantity} 张（跳过 ${result.skipped} / 失败 ${result.failed}）`,
          operator: opts.operator || '未标注操作人'
        },
        ...list
      ].slice(0, 1000));
    } catch { /* 日志失败不阻断 */ }

    /* 【P1-c】payload 带 truckId，供后续按车统计/审计（券模板与用户券包本身全局，落地保持整表） */
    publishDomainChange('marketing', { coupons: updatedCoupons, userCoupons: records, truckId: opts.truckId });
  }

  return result;
}
