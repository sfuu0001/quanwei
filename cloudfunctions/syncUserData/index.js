const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

exports.main = async (event, context) => {
  const { profile, orders } = event;
  const uid = (profile && profile.uid) || 'guest';

  try {
    // 1. 同步个人资料
    if (profile) {
      const userCol = db.collection('obsidian_truck_users');
      const uRes = await userCol.where({ uid }).get();
      if (uRes.data && uRes.data.length > 0) {
        await userCol.doc(uRes.data[0]._id).update({
          ...profile,
          syncedAt: new Date().toISOString()
        });
      } else {
        await userCol.add({
          ...profile,
          uid,
          syncedAt: new Date().toISOString()
        });
      }
    }

    // 2. 批量同步订单
    if (Array.isArray(orders) && orders.length > 0) {
      const orderCol = db.collection('obsidian_truck_orders');
      for (const ord of orders) {
        const oRes = await orderCol.where({ id: ord.id }).get();
        if (!oRes.data || oRes.data.length === 0) {
          await orderCol.add({
            ...ord,
            userUid: uid,
            createdAt: new Date().toISOString()
          });
        }
      }
    }

    return {
      code: 0,
      message: '用户资料与订单双向全量同步成功',
      syncedAt: new Date().toISOString(),
      orderCount: Array.isArray(orders) ? orders.length : 0
    };
  } catch (err) {
    return { code: 500, message: err.message };
  }
};