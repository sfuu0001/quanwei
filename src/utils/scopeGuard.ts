/**
 * scopeGuard.ts —— 写操作车归属硬护栏（2026-11-30 阶段 0）
 * ----------------------------------------------------------------------------
 * 目的：任何写操作若目标 truckId 不是已注册的真实餐车（如虚拟权威车
 * '__authority__' / 'truck-00'，或拼写错误），一律拒绝，杜绝「幽灵车键」与
 * 「权威视角误写全局数据」。
 *
 * 设计约束：
 * 1) 返回 boolean，**不 throw** —— 调用点没 try/catch 时 throw 会冒泡成白屏；
 * 2) 不 import React / Context —— 纯工具，可在引擎层与组件层共用；
 * 3) 未传 truckId（旧调用形态）视为「全局兼容写」，放行并保持现状——避免
 *    破坏食客端/老代码里不传车上下文的合法路径；
 * 4) 校验源用 getAllTruckConfigs()（真实配置表），它有 6 辆真实车，且不反向
 *    依赖本模块，无循环依赖。
 */
import { getAllTruckConfigs } from './truckLocationEngine';

/** 权威视图的虚拟标识（不写入任何 storage，仅 UI 概念） */
export const AUTHORITY_VIEW_ID = '__authority__';

export function assertWritableTruck(truckId: string | undefined, op: string): boolean {
  // 旧调用形态：不传 truckId → 全局兼容写，放行（维持现状）
  if (truckId === undefined || truckId === '') return true;

  // 虚拟权威车绝不允许作为写入目标
  if (truckId === AUTHORITY_VIEW_ID || truckId === 'truck-00') {
    console.warn(`[ScopeGuard] ${op} 拒绝：权威视角为只读，不可写入 ${truckId}`);
    return false;
  }

  const ok = getAllTruckConfigs().some((t) => t.id === truckId);
  if (!ok) {
    console.warn(`[ScopeGuard] ${op} 拒绝：未注册的餐车 ${truckId}`);
  }
  return ok;
}
