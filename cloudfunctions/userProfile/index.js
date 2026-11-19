const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();
const _ = db.command;

// 客户端允许修改的非敏感白名单字段
const ALLOWED_MUTABLE_FIELDS = [
  'nickname', 'avatar', 'phone', 'bio', 'gender', 'birthday', 'addresses', 'preferences'
];

exports.main = async (event, context) => {
  const { action, uid, profile = {} } = event;
  const targetUid = uid || profile.uid || 'default_user';
  const collection = db.collection('obsidian_truck_users');

  try {
    if (action === 'get') {
      const res = await collection.where({ uid: targetUid }).get();
      if (res.data && res.data.length > 0) {
        return { code: 0, message: '获取成功', data: res.data[0] };
      }
      return { code: 0, message: '用户不存在，返回默认档案', data: null };
    }

    if (action === 'update') {
      // 严格白名单提取：阻断客户端对 balance, points, membershipTier, role 等核心敏感资产的篡改
      const safePayload = {};
      ALLOWED_MUTABLE_FIELDS.forEach((key) => {
        if (profile[key] !== undefined) {
          safePayload[key] = profile[key];
        }
      });
      safePayload.updatedAt = new Date().toISOString();

      const existing = await collection.where({ uid: targetUid }).get();
      if (existing.data && existing.data.length > 0) {
        const docId = existing.data[0]._id;
        await collection.doc(docId).update(safePayload);
        return { code: 0, message: '个人资料已安全更新 (敏感字段已锁定权威状态)', uid: targetUid };
      } else {
        await collection.add({
          ...safePayload,
          uid: targetUid,
          balance: 0,
          points: 0,
          membershipTier: 'standard',
          isVIPActive: false,
          createdAt: new Date().toISOString()
        });
        return { code: 0, message: '新用户档案已创建', uid: targetUid };
      }
    }

    return { code: 400, message: '未知操作类型 action: ' + action };
  } catch (err) {
    return { code: 500, message: err.message, stack: err.stack };
  }
};