const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

/**
 * 骑手结算订单全链路履约与存证中心云函数
 * 集合名称: obsidian_settled_deliveries
 */
exports.main = async (event, context) => {
  const { action = 'save', orderNo, traceRecord, limit = 50 } = event;
  const cleanOrderNo = (orderNo || (traceRecord && traceRecord.orderNo) || '').replace(/^#/, '');

  const col = db.collection('obsidian_settled_deliveries');

  try {
    // 1. 保存 / 更新结算订单全维存证数据（节点 + 聊天 + 拍照 + 运费明细）
    if (action === 'save' || action === 'sync') {
      if (!traceRecord) {
        return { code: 400, message: '缺少待存证的履约数据体 traceRecord' };
      }

      const docToSave = {
        ...traceRecord,
        orderNo: cleanOrderNo,
        cloudSyncedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const existing = await col.where({ orderNo: cleanOrderNo }).limit(1).get();
      if (existing.data && existing.data.length > 0) {
        await col.doc(existing.data[0]._id).update(docToSave);
        return {
          code: 0,
          message: '结算订单履约存证与沟通记录已在云端更新对齐',
          docId: existing.data[0]._id,
          orderNo: cleanOrderNo,
          syncedAt: docToSave.cloudSyncedAt
        };
      } else {
        const addRes = await col.add({
          ...docToSave,
          createdAt: new Date().toISOString()
        });
        return {
          code: 0,
          message: '结算订单全节点、沟通回溯与送达拍照已成功上链存证至云数据库',
          docId: addRes.id,
          orderNo: cleanOrderNo,
          syncedAt: docToSave.cloudSyncedAt
        };
      }
    }

    // 2. 查询指定订单的履约存证
    if (action === 'get') {
      if (!cleanOrderNo) {
        return { code: 400, message: '请提供待查询的 orderNo' };
      }
      const res = await col.where({ orderNo: cleanOrderNo }).limit(1).get();
      if (res.data && res.data.length > 0) {
        return { code: 0, message: '获取履约存证成功', data: res.data[0] };
      }
      return { code: 0, message: '未找到云端历史存证', data: null };
    }

    // 3. 列表拉取最近结算存证
    if (action === 'list') {
      const res = await col.orderBy('completedTime', 'desc').limit(limit).get();
      return {
        code: 0,
        message: '拉取结算存证列表成功',
        count: (res.data && res.data.length) || 0,
        data: res.data || []
      };
    }

    return { code: 400, message: '未知操作指令 action: ' + action };
  } catch (err) {
    return { code: 500, message: err.message || '云函数执行异常' };
  }
};