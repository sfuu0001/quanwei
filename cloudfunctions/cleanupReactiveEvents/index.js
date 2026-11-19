/**
 * cleanupReactiveEvents — 跨设备事件总线过期信封回收
 * 规范来源：infra/tcb-rules/README.md「过期清理（云函数定时触发器）」
 * 不变量（infra/tcb-rules/rules.json）：客户端对 obsidian_reactive_events
 *   只能 create（校验 emittedBy == auth.uid），update/delete 一律 false，
 *   **过期回收只能由本函数（管理端权限）批量删除**。
 * 触发：timer 7 段 cron，每 10 分钟。
 */
const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();
const _ = db.command;

const COLLECTION = 'obsidian_reactive_events';
const BATCH = 200;        // 单次删除上限（避免长事务/超时）
const MAX_ROUNDS = 25;    // 单次触发最多回收 5000 条，余量留给下一轮

exports.main = async () => {
  let deleted = 0;
  let rounds = 0;

  for (; rounds < MAX_ROUNDS; rounds++) {
    const res = await db
      .collection(COLLECTION)
      .where({ expiresAtMs: _.lt(Date.now()) })
      .limit(BATCH)
      .remove();
    const n = res.deleted || 0;
    deleted += n;
    if (n < BATCH) break;
  }

  return { code: 0, deleted, rounds: rounds + 1, at: Date.now() };
};
