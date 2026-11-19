/**
 * 堂食结算 → 清台闭环（2026-10-09 阶段三）
 * ----------------------------------------------------------------------------
 * 【原状】
 *   · 结算只生成订单（`App.tsx` 的下单流程），**完全不碰桌台状态**；
 *   · 清台只有两处，且**都只写本地 localStorage**：
 *     - `DynamicTableMorphWidget.handleMerchantResetSession`
 *     - `MerchantTableSessionMonitor`
 *   · 云端 `closeSession` action 早就在分发器里实现好了（`tableSessionCloud.ts`），
 *     但全项目**零调用点** —— 于是别的设备永远不知道这桌已经结账。
 *
 * 【现在】同桌任意一人结算，都会走完这条链：
 *   ① 订单落云（orders 表，order_no 唯一 → 重复结算幂等）
 *   ② 桌台状态 → cleaning（清台）+ 记录 settled_at
 *   ③ 会话上云关闭（closeSession）→ 各端对账后自动退桌
 *   ④ 推进变更信号位，各端 ≤5s 内看到「这桌已清台」
 *
 * 【铁律】任何一步失败都不得影响「订单已生成」这个既成事实；
 * 清台同步失败只回报状态，由界面决定怎么提示，绝不反转下单结果。
 */
import { wbDb } from './wbCloud';
import { callTableLinkRaw } from './tableSessionCloud';
import { bumpSessionRev, writeTableStatus } from './tableStatusCloud';

export interface SettleDineInParams {
  tableCode: string;
  sessionId?: string;
  orderNo: string;
  /** 结算快照（落 orders.items，便于对账与复盘） */
  items: unknown[];
  subtotal: number;
  total: number;
  paidBy?: string;
  paidByName?: string;
}

export interface SettleDineInResult {
  /** 订单是否落云成功 */
  orderSaved: boolean;
  /** 桌台是否已置为保洁（清台） */
  tableCleared: boolean;
  /** 会话是否在云端关闭 */
  sessionClosed: boolean;
  message: string;
}

/**
 * 堂食结算并清台。
 * 调用方无需 await（fire-and-forget），但返回值可用于界面提示。
 */
export async function settleDineInTable(params: SettleDineInParams): Promise<SettleDineInResult> {
  const code = String(params.tableCode || '').trim().toUpperCase();
  if (!code) return { orderSaved: false, tableCleared: false, sessionClosed: false, message: '无桌号' };

  const nowIso = new Date().toISOString();

  // 【2026-10-10 事务化优先】settle_atomic：订单落库 + 清台 + 关会话在一个 PG
  // 事务内（plpgsql EXCEPTION 块 = 子事务，任一步失败整体回滚），order_no 冲突
  // 幂等返回。失败/不可用 → 静默落回下方三步串行（兼容路径永不删除）。
  try {
    const { data, error } = await wbDb.rpc('settle_atomic', {
      p_session_id: params.sessionId || '',
      p_table_code: code,
      p_order: {
        order_no: params.orderNo,
        items: params.items as never,
        subtotal: params.subtotal,
        total: params.total,
        status: 'paid',
        paid_by: params.paidBy || '',
        paid_by_name: params.paidByName || ''
      } as never
    });
    if (!error && data && (data as { code?: number }).code === 0) {
      void writeTableStatus(code, 'cleaning');
      return {
        orderSaved: true,
        tableCleared: true,
        sessionClosed: true,
        message: '已结算并完成清台（原子事务）'
      };
    }
    // code=500（库内错误已回滚）也走串行兜底重试一次
  } catch {
    /* 静默落回串行 */
  }

  // ① 订单落云（order_no 唯一约束 → 重复提交幂等，不会重复记账）
  let orderSaved = false;
  try {
    const { error } = await wbDb
      .from('orders')
      .upsert(
        {
          order_no: params.orderNo,
          table_code: code,
          session_id: params.sessionId || null,
          items: params.items as never,
          subtotal: params.subtotal,
          total: params.total,
          status: 'paid',
          paid_by: params.paidBy || '',
          paid_by_name: params.paidByName || '',
          created_at: nowIso,
          paid_at: nowIso,
          cleared_at: nowIso
        },
        { onConflict: 'order_no' }
      );
    orderSaved = !error;
  } catch {
    orderSaved = false;
  }

  // ② 桌台置为保洁（清台）—— 单一真源，商家端与食客端同读同写
  let tableCleared = false;
  try {
    const { error } = await wbDb
      .from('dining_tables')
      .update({ status: 'cleaning', settled_at: nowIso, updated_at: nowIso, order_items: [] as never })
      .eq('code', code);
    tableCleared = !error;
    if (tableCleared) void writeTableStatus(code, 'cleaning');
  } catch {
    tableCleared = false;
  }

  // ③ 会话上云关闭 —— 别的设备据此自动退桌
  let sessionClosed = false;
  if (params.sessionId) {
    try {
      const res = await callTableLinkRaw<{ code?: number }>({
        action: 'closeSession',
        sessionId: params.sessionId
      });
      sessionClosed = !!res && res.code === 0;
    } catch {
      sessionClosed = false;
    }
  }

  // ④ 推进信号位，让同桌各端下一轮轮询立刻察觉
  bumpSessionRev(code);

  return {
    orderSaved,
    tableCleared,
    sessionClosed,
    message: tableCleared && sessionClosed ? '已结算并完成清台' : '已结算，清台同步未完成'
  };
}
