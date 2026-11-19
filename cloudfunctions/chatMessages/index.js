const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

/**
 * 订单三端即时聊天、语音消息与存证中心云函数
 * 集合名称: obsidian_order_chats
 */
exports.main = async (event, context) => {
  const { action = 'list', orderNo, message, messages } = event;
  const cleanOrderNo = (orderNo || '').replace(/^#/, '');

  if (!cleanOrderNo) {
    return { code: 400, message: '必须提供有效的 orderNo 订单号参数' };
  }

  const chatCol = db.collection('obsidian_order_chats');

  try {
    // 1. 发送 / 保存单条聊天消息
    if (action === 'save' || action === 'send') {
      if (!message) {
        return { code: 400, message: '缺少待保存的消息体 message' };
      }
      const msgId = message.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const itemToSave = {
        ...message,
        id: msgId,
        orderNo: cleanOrderNo,
        serverReceivedAt: new Date().toISOString(),
        cloudSyncedAt: new Date().toISOString()
      };

      const res = await chatCol.add(itemToSave);
      return {
        code: 0,
        message: '消息已成功持久化至云端会话中心',
        docId: res.id,
        msgId,
        orderNo: cleanOrderNo
      };
    }

    // 2. 查询指定订单的所有历史消息
    if (action === 'list' || action === 'get') {
      const res = await chatCol
        .where({ orderNo: cleanOrderNo })
        .orderBy('timestamp', 'asc')
        .limit(100)
        .get();

      return {
        code: 0,
        message: '历史会话拉取成功',
        orderNo: cleanOrderNo,
        count: (res.data && res.data.length) || 0,
        data: res.data || []
      };
    }

    // 3. 批量同步订单全量聊天记录
    if (action === 'sync') {
      if (!Array.isArray(messages)) {
        return { code: 400, message: '批量同步需要提供 messages 数组' };
      }

      let savedCount = 0;
      for (const msg of messages) {
        const msgId = msg.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const check = await chatCol.where({ id: msgId }).limit(1).get();
        if (check.data && check.data.length > 0) {
          await chatCol.doc(check.data[0]._id).update({
            ...msg,
            orderNo: cleanOrderNo,
            cloudSyncedAt: new Date().toISOString()
          });
        } else {
          await chatCol.add({
            ...msg,
            id: msgId,
            orderNo: cleanOrderNo,
            cloudSyncedAt: new Date().toISOString(),
            createdAt: new Date().toISOString()
          });
        }
        savedCount++;
      }

      return {
        code: 0,
        message: '批量同步订单聊天数据完成',
        orderNo: cleanOrderNo,
        count: savedCount
      };
    }

    // 4. 清理当前订单测试会话
    if (action === 'clear') {
      const res = await chatCol.where({ orderNo: cleanOrderNo }).remove();
      return {
        code: 0,
        message: '订单会话已重置',
        deletedCount: res.deleted
      };
    }

    return { code: 400, message: `不支持的操作指令: ${action}` };
  } catch (err) {
    return {
      code: 500,
      message: err.message || '云函数执行异常'
    };
  }
};