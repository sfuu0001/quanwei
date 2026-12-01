/**
 * entryStamps.ts —— 食客集章福利引擎（2026-12-01 P3）
 * ----------------------------------------------------------------------------
 * remix 集章福利模式迁移（按车隔离 + 幂等防重）：
 *  - 维度：truckId × 本地本人（无食客账号体系，localStorage 即本人，诚实标注）；
 *  - 存储 obsidian_entry_stamps::<truckId>：{ count, countedOrderIds, goal, rewardName, redeemedHistory }；
 *  - 幂等：订单完成 +1 以 countedOrderIds（orderId 集合）防重——重复同步/跨刷新不重复计章；
 *  - 兑礼：集满后清零并生成兑记号（R-xxx 写入历史，凭号至窗口核销）；
 *  - 商家配置 goal(1-12) / rewardName 写路径走 guardTruckWrite（V4 守卫）。
 */
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { guardTruckWrite } from './truckWriteGuard';
import { publishDomainChange } from './realtimeSync';
import type { Order } from '../types';

export interface EntryStampsState {
  /** 当前累计印章数（0..goal） */
  count: number;
  /** 已计入集章的完成订单 id（幂等防重） */
  countedOrderIds: string[];
  /** 集章目标（1-12） */
  goal: number;
  /** 兑换奖品名 */
  rewardName: string;
  /** 兑礼历史（兑记号 → 时间），展示最近一条用于「凭号兑礼」 */
  redeemedHistory: Array<{ code: string; at: string }>;
}

const STAMPS_KEY_PREFIX = 'obsidian_entry_stamps';
const stampsKey = (truckId: string) => `${STAMPS_KEY_PREFIX}::${truckId}`;

const DEFAULT_GOAL = 5;
const DEFAULT_REWARD = '秘制小食一份';

function clampGoal(n: unknown): number {
  const v = Math.trunc(Number(n));
  return Number.isFinite(v) ? Math.min(12, Math.max(1, v)) : DEFAULT_GOAL;
}

function sanitizeState(raw: unknown): EntryStampsState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<EntryStampsState>;
  return {
    count: Math.max(0, Math.trunc(Number(r.count)) || 0),
    countedOrderIds: Array.isArray(r.countedOrderIds) ? r.countedOrderIds.filter((id) => typeof id === 'string').slice(0, 5000) : [],
    goal: clampGoal(r.goal),
    rewardName: typeof r.rewardName === 'string' && r.rewardName.trim() ? r.rewardName.trim().slice(0, 30) : DEFAULT_REWARD,
    redeemedHistory: Array.isArray(r.redeemedHistory) ? r.redeemedHistory.slice(0, 50) : []
  };
}

/** 读取指定车集章状态（读不鉴权） */
export function getEntryStamps(truckId: string): EntryStampsState {
  return sanitizeState(safeGetStorage<unknown>(stampsKey(truckId), null));
}

function saveState(truckId: string, state: EntryStampsState): void {
  safeSetStorage(stampsKey(truckId), state);
  window.dispatchEvent(new CustomEvent('entry-stamps-changed', { detail: { truckId } }));
}

/**
 * 订单完成幂等同步：遍历该车「已完成」订单，未计入的补章。
 * - 订单归属：o.truckId === truckId（无 truckId 的旧单不计，防串车）；
 * - 重复调用 / 跨刷新安全（countedOrderIds 防重）；
 * - 返回本次新增章数（0 = 无新完成单）。
 */
export function syncStampsWithOrders(truckId: string, orders: Order[]): number {
  const state = getEntryStamps(truckId);
  const done = new Set(state.countedOrderIds);
  let added = 0;
  for (const o of orders) {
    if (o.truckId !== truckId) continue;
    if (o.status !== 'completed' || !o.id || done.has(o.id)) continue;
    if (state.count >= state.goal) break; /* 集满后停止累计（兑礼后重新开始） */
    done.add(o.id);
    state.count += 1;
    added += 1;
  }
  if (added > 0) {
    state.countedOrderIds = [...done].slice(-5000);
    saveState(truckId, state);
  }
  return added;
}

/**
 * 兑礼：集满才可兑——清零印章、生成兑记号 R-xxxx 写历史。
 * 未集满返回 { ok:false }；成功返回凭号（前端展示「凭号至窗口兑礼」，核销由商家线下执行）。
 */
export function redeemStamps(truckId: string): { ok: boolean; code?: string; message: string } {
  const state = getEntryStamps(truckId);
  if (state.count < state.goal) {
    return { ok: false, message: `还差 ${state.goal - state.count} 章即可兑换「${state.rewardName}」` };
  }
  const code = `R-${String(Math.floor(1000 + Math.random() * 9000))}`;
  state.redeemedHistory = [{ code, at: new Date().toISOString() }, ...state.redeemedHistory].slice(0, 50);
  state.count = 0;
  saveState(truckId, state);
  return { ok: true, code, message: `兑换成功！凭号 ${code} 至窗口领取「${state.rewardName}」` };
}

/** 商家配置集章目标与奖品（V4 写守卫；不重置当前进度） */
export function setStampConfig(truckId: string, config: { goal?: number; rewardName?: string }): boolean {
  if (!guardTruckWrite(truckId, '集章配置写入')) return false;
  const state = getEntryStamps(truckId);
  if (config.goal !== undefined) state.goal = clampGoal(config.goal);
  if (config.rewardName !== undefined && config.rewardName.trim()) {
    state.rewardName = config.rewardName.trim().slice(0, 30);
  }
  /* 目标调小可能使当前进度超过目标：钳到 goal（保持可兑语义） */
  state.count = Math.min(state.count, state.goal);
  saveState(truckId, state);
  return true;
}
